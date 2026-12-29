<?php
require_once __DIR__ . "/fulfillment.php";
function destination($settings)
{
    $v = [];
    foreach (
        [
            "recipient",
            "phone",
            "flat",
            "building",
            "street",
            "area",
            "landmark",
            "city",
            "pin",
            "instructions",
            "label",
        ]
        as $key
    ) {
        $v[$key] = field(
            $key,
            $key === "instructions" ? 300 : 100,
            !in_array(
                $key,
                ["building", "landmark", "instructions", "label"],
                true,
            ),
        );
    }
    check(
        in_array($v["pin"], explode(",", $settings["pins"]), true),
        "Select a supported PIN code.",
    );
    check(
        preg_match('/^[6-9][0-9]{9}$/D', $v["phone"]),
        "Enter a valid mobile number.",
    );
    return $v;
}
function addressLine($v)
{
    return implode(
        ", ",
        array_filter(
            array_map(fn($key) => $v[$key], [
                "flat",
                "building",
                "street",
                "area",
                "landmark",
                "city",
                "pin",
            ]),
            "strlen",
        ),
    );
}
function writeAddress($uid, $id, $v)
{
    $encoded = json_encode($v, JSON_THROW_ON_ERROR);
    if ($id) {
        check(
            one(
                "SELECT id FROM customer_addresses WHERE customer=? AND id=?",
                $uid,
                $id,
            ),
            "Address unavailable.",
        );
        query(
            "UPDATE customer_addresses SET details=? WHERE customer=? AND id=?",
            $encoded,
            $uid,
            $id,
        );
    } else {
        check(
            one(
                "SELECT COUNT(*) n FROM customer_addresses WHERE customer=?",
                $uid,
            )["n"] < 50,
            "Remove an unused address before saving more.",
        );
        query(
            "INSERT INTO customer_addresses(customer,details) VALUES(?,?)",
            $uid,
            $encoded,
        );
    }
}
function customerBlock($id)
{
    global $db;
    $db->beginTransaction();
    $u = one(
        "SELECT id FROM users WHERE id=? AND role IN ('customer','guest') FOR UPDATE",
        $id,
    );
    check($u, "Customer unavailable.");
    $block = number(field("block"), 0, 1);
    query("UPDATE users SET active=? WHERE id=?", 1 - $block, $id);
    query("DELETE FROM customer_blocks WHERE customer=?", $id);
    if ($block) {
        query(
            "INSERT INTO customer_blocks(customer,phone) SELECT DISTINCT customer,phone FROM orders WHERE customer=? AND phone<>''",
            $id,
        );
    }
    $db->commit();
    send();
}
function archiveEntry($id)
{
    global $db;
    catalogLock();
    $kind = field("kind");
    check(in_array($kind, ["product", "variant", "category", "unit"], true));
    if ($kind === "category" || $kind === "unit") {
        $master = one(
            "SELECT * FROM catalog_master WHERE id=? AND kind=? AND archived_at IS NULL",
            $id,
            $kind,
        );
        check($master, "Entry unavailable.");
        query(
            "UPDATE catalog_master SET preferred=0,archived_at=NOW() WHERE id=?",
            $id,
        );
        if ($master["preferred"]) {
            query(
                "UPDATE catalog_master SET preferred=1 WHERE kind='unit' AND archived_at IS NULL ORDER BY id LIMIT 1",
            );
        }
    }
    $affected = [];
    foreach (
        query(
            "SELECT id,parent,category,pack FROM products WHERE archived_at IS NULL ORDER BY id FOR UPDATE",
        )
        as $row
    ) {
        $match = match ($kind) {
            "product" => ($row["parent"] ?: $row["id"]) == $id,
            "variant" => $row["id"] == $id,
            "unit" => labelKey(packParts($row["pack"])[1]) ===
                labelKey($master["label"]),
            "category" => labelKey($row["category"]) ===
                labelKey($master["label"]),
        };
        if ($match) {
            $affected[] = $row["id"];
        }
    }
    check(isset($master) || $affected, "Product or variant unavailable.");
    check(
        count($affected) === number(field("count")),
        "The affected packs changed. Please refresh and review again.",
    );
    foreach ($affected as $sku) {
        query(
            "UPDATE products SET archived_at=NOW(),active=0,available=0 WHERE id=?",
            $sku,
        );
    }
    $db->commit();
    send();
}
function editDriver($id)
{
    global $db;
    $name = field("name");
    $email = validEmail();
    $password = field("password", 72, false) === "" ? null : newPassword();
    $db->beginTransaction();
    $driver = one(
        "SELECT * FROM users WHERE id=? AND role='delivery' FOR UPDATE",
        $id,
    );
    check($driver, "Driver no longer on the team.");
    $changed = $email !== $driver["email"];
    check($driver["email"] || $password, "Set a password for this new login.");
    check(
        !one(
            "SELECT id FROM users WHERE email=? AND id<>? FOR UPDATE",
            $email,
            $id,
        ),
        "This email is already in use.",
    );
    query(
        "UPDATE users SET name=?,email=?,pass=?,verified=? WHERE id=?",
        $name,
        $email,
        $password ?? $driver["pass"],
        $changed ? 0 : $driver["verified"],
        $id,
    );
    if ($changed || $password) {
        query("DELETE FROM driver_location WHERE rider=?", $id);
        query("DELETE FROM shop_devices WHERE user_id=?", $id);
    }
    $db->commit();
    send();
}

function transferDriverOrders($from)
{
    global $db, $uid;
    $to = number(field("target"), 1, 2147483647);
    check($from !== $to, "Select a different driver.");
    $db->beginTransaction();
    $rows = query(
        "SELECT id,status,case_version,door_at,run_no FROM orders WHERE rider=? AND status IN ('Placed','Preparing','Ready','Out for delivery','Scheduled','Cancellation requested','Delivery failed') ORDER BY id DESC FOR UPDATE",
        $from,
    )->fetchAll();
    $snapshot = array_map(
        fn($o) => [
            $o["id"],
            $o["status"],
            $o["case_version"],
            $o["door_at"],
            $o["run_no"],
        ],
        $rows,
    );
    check(
        $rows && $snapshot === json_decode(field("batch", 1000000), true),
        "Assignments changed. Refresh and check the list again.",
    );
    check(
        !in_array("Out for delivery", array_column($rows, "status"), true) ||
            isset($_POST["handover"]),
        "Confirm the collected packs have changed hands.",
    );
    $drivers = query(
        "SELECT id,active,email FROM users WHERE id IN (?,?) AND role='delivery' ORDER BY id FOR UPDATE",
        $from,
        $to,
    )->fetchAll();
    $target = array_column($drivers, null, "id")[$to] ?? null;
    check(
        count($drivers) === 2 &&
            $target &&
            $target["active"] &&
            $target["email"],
        "Select an active driver with a login.",
    );
    foreach ($rows as $row) {
        query(
            "UPDATE orders SET rider=?,door_at=NULL WHERE id=?",
            $to,
            $row["id"],
        );
        caseEvent(
            $row["id"],
            "Driver reassigned",
            "Driver #$from to #$to",
            $uid,
        );
    }
    query("DELETE FROM driver_location WHERE rider=?", $from);
    driverAlert($to, count($rows) . " orders assigned to you");
    driverAlert($from, count($rows) . " orders moved to another driver");
    $db->commit();
    send(["moved" => count($rows)]);
}

function recordPosition($uid)
{
    global $db;
    $lat = filter_var(field("lat"), FILTER_VALIDATE_FLOAT);
    $lon = filter_var(field("lon"), FILTER_VALIDATE_FLOAT);
    $accuracy = number(field("accuracy"), 0, 50000000);
    check(
        $lat !== false && $lon !== false && abs($lat) <= 90 && abs($lon) <= 180,
        "Invalid location.",
    );
    $db->beginTransaction();
    check(
        one(
            "SELECT id FROM orders WHERE rider=? AND status='Out for delivery' LIMIT 1 FOR UPDATE",
            $uid,
        ),
        "No active delivery.",
    );
    query(
        "REPLACE INTO driver_location(rider,latitude,longitude,accuracy,recorded) VALUES(?,?,?,?,NOW())",
        $uid,
        $lat,
        $lon,
        $accuracy,
    );
    $db->commit();
    send();
}
function livePositions()
{
    query(
        "DELETE FROM driver_location WHERE recorded < NOW()-INTERVAL 90 SECOND",
    );
    return query(
        "SELECT l.*,u.name,TIMESTAMPDIFF(SECOND,l.recorded,NOW()) age FROM driver_location l JOIN users u ON u.id=l.rider AND u.active=1 WHERE EXISTS(SELECT 1 FROM orders o WHERE o.rider=l.rider AND o.status='Out for delivery')",
    )->fetchAll();
}
