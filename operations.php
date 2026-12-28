<?php
require_once __DIR__ . "/fulfillment.php";
function operationsSetup($db)
{
    fulfillmentSetup($db);
    foreach (["products", "catalog_master"] as $table) {
        if (
            !$db->query("SHOW COLUMNS FROM $table LIKE 'archived_at'")->fetch()
        ) {
            $db->exec(
                "ALTER TABLE $table ADD archived_at DATETIME DEFAULT NULL",
            );
        }
    }
    if (!$db->query("SHOW COLUMNS FROM orders LIKE 'destination'")->fetch()) {
        $db->exec(
            "ALTER TABLE orders ADD destination TEXT NULL, ADD INDEX(phone)",
        );
    }
    $db->exec("CREATE TABLE IF NOT EXISTS customer_addresses(id INT AUTO_INCREMENT PRIMARY KEY, customer INT NOT NULL, details TEXT NOT NULL, INDEX(customer)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
 CREATE TABLE IF NOT EXISTS driver_location(rider INT PRIMARY KEY, latitude DECIMAL(9,6), longitude DECIMAL(9,6), accuracy INT, recorded DATETIME NOT NULL) ENGINE=InnoDB;
 CREATE TABLE IF NOT EXISTS customer_blocks(customer INT NOT NULL,phone VARCHAR(15) NOT NULL, PRIMARY KEY(customer,phone),INDEX(phone)) ENGINE=InnoDB;");
}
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
