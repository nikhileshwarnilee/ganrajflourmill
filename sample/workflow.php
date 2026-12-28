<?php
require_once __DIR__ . "/timing.php";
require_once __DIR__ . "/exceptions.php";
function workflowSetup($db)
{
    caseSetup($db);
    if (!$db->query("SHOW COLUMNS FROM orders LIKE 'work'")->fetch()) {
        $db->exec(
            "ALTER TABLE orders ADD work TEXT NULL, ADD split_ok BOOLEAN NOT NULL DEFAULT 0, ADD run_no INT NOT NULL DEFAULT 0, ADD upi_details TEXT NULL, ADD upi_ref VARCHAR(32) NULL, ADD demo BOOLEAN NOT NULL DEFAULT 0",
        );
    }
    if (
        !$db->query("SHOW COLUMNS FROM delivery_proofs LIKE 'run_id'")->fetch()
    ) {
        $db->exec(
            "ALTER TABLE delivery_proofs ADD run_id INT NOT NULL DEFAULT 0, DROP PRIMARY KEY, ADD PRIMARY KEY(order_id,run_id,slot)",
        );
    }
    $db->exec(
        "CREATE TABLE IF NOT EXISTS delivery_runs(id INT AUTO_INCREMENT PRIMARY KEY,order_id INT NOT NULL, rider INT NOT NULL, items TEXT NOT NULL, total INT NOT NULL, fee INT NOT NULL, collection_method VARCHAR(24), otp_verified BOOLEAN, otp_policy VARCHAR(12),proof_count INT, picked_at DATETIME, delivered_at DATETIME, settled_at DATETIME, INDEX(order_id),INDEX(rider)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    );
    if (!$db->query("SHOW COLUMNS FROM orders LIKE 'door_at'")->fetch()) {
        $db->exec("ALTER TABLE orders ADD door_at DATETIME NULL");
    }
    timingSetup($db);
}
function workLines($o)
{
    if ($o["work"] !== null) {
        return json_decode($o["work"], true, 512, JSON_THROW_ON_ERROR);
    }
    return array_fill(
        0,
        count(json_decode($o["items"], true)),
        in_array($o["status"], [
            "Preparing",
            "Ready",
            "Out for delivery",
            "Delivered",
        ])
            ? $o["status"]
            : "Placed",
    );
}
function canSplit($o, $policy)
{
    return $policy === "split" || ($policy === "both" && $o["split_ok"]);
}
function workStatus($o, $lines, $policy)
{
    if (in_array("Out for delivery", $lines, true)) {
        return "Out for delivery";
    }
    $remaining = array_diff($lines, ["Delivered"]);
    if (!$remaining) {
        return "Delivered";
    }
    if (
        in_array("Ready", $lines, true) &&
        (canSplit($o, $policy) || !array_diff($remaining, ["Ready"]))
    ) {
        return "Ready";
    }
    return array_diff($lines, ["Placed"]) ? "Preparing" : "Placed";
}
function manifest($o, $lines, $stage)
{
    $list = [];
    $fee = $o["run_no"] ? 0 : $o["fee"];
    $total = $fee;
    foreach (json_decode($o["items"], true) as $i => $item) {
        if ($lines[$i] !== $stage) {
            continue;
        }
        $list[] = $item;
        $total += $item["price"] * $item["qty"];
    }
    return [json_encode($list), $total, $fee];
}
function checkDriver($rider)
{
    check(
        one(
            "SELECT id FROM users WHERE id=? AND active=1 AND role='delivery' FOR UPDATE",
            $rider,
        ),
        "Choose an active driver.",
    );
}
function saveWork($o, $lines, $rider)
{
    $stage = workStatus($o, $lines, deliveryOptions()["dispatch"]);
    timedStage($o, $stage);
    query(
        "UPDATE orders SET work=?,status=?,rider=?,split_ok=? WHERE id=?",
        json_encode($lines),
        $stage,
        $rider,
        $o["split_ok"],
        $o["id"],
    );
    if (
        $stage !== $o["status"] &&
        in_array($stage, ["Preparing", "Ready"]) &&
        in_array($o["status"], ["Placed", "Preparing"])
    ) {
        notifyOrder(
            $o["id"],
            strtolower($stage),
            $stage === "Ready"
                ? "Order ready for pickup"
                : "Preparation started",
        );
    }
}
function kitchenBatch()
{
    global $db;
    $updates = json_decode(field("updates", 250000), true);
    check(
        is_array($updates) && count($updates) > 0 && count($updates) <= 500,
        "Select up to 500 orders at a time.",
    );
    $action = field("step");
    check(in_array($action, ["Preparing", "Ready", "assign", "policy"], true));
    $rider = (int) ($_POST["rider"] ?? 0);
    $db->beginTransaction();
    ksort($updates, SORT_NUMERIC);
    foreach ($updates as $key => $indices) {
        $o = one(
            "SELECT * FROM orders WHERE id=? FOR UPDATE",
            number($key, 1, 2147483647),
        );
        check(
            $o &&
                in_array(
                    $o["status"],
                    ["Placed", "Preparing", "Ready", "Out for delivery"],
                    true,
                ),
            "Order changed. Refresh preparation.",
        );
        $lines = workLines($o);
        if ($action === "policy") {
            check(
                deliveryOptions()["dispatch"] === "both" &&
                    $o["status"] !== "Out for delivery",
            );
            $o["split_ok"] = number(field("allow"), 0, 1);
        } elseif ($action === "assign") {
            check(
                $rider && $o["status"] === "Ready",
                "Only ready orders can be assigned.",
            );
        } else {
            if (
                !empty($_POST["allow"]) &&
                $o["status"] !== "Out for delivery"
            ) {
                check(
                    deliveryOptions()["dispatch"] === "both",
                    "Pickup policy changed. Refresh preparation.",
                );
                $o["split_ok"] = 1;
            }
            check(is_array($indices) && $indices);
            foreach ($indices as $i) {
                check(
                    is_int($i) &&
                        ($lines[$i] ?? null) ===
                            ($action === "Ready" ? "Preparing" : "Placed"),
                    "Item changed. Refresh preparation.",
                );
                $lines[$i] = $action;
            }
        }
        $driver = $o["rider"];
        if (
            $rider &&
            $action !== "policy" &&
            $o["status"] !== "Out for delivery" &&
            ($action === "assign" || !$driver)
        ) {
            checkDriver($rider);
            $driver = $rider;
        }
        saveWork($o, $lines, $driver);
    }
    $db->commit();
    send();
}
function dispatchOrder($o, $to)
{
    global $db, $role, $uid, $owner;
    $id = $o["id"];
    $from = $o["status"];
    $lines = workLines($o);
    $rider = $o["rider"];
    if ($owner) {
        check(
            ($from === "Placed" && $to === "Preparing") ||
                (in_array($from, ["Ready", "Preparing"]) && $to === "Ready"),
        );
        if ($to === "Ready") {
            $rider = number(field("rider"), 1);
            checkDriver($rider);
            if (
                $from === "Preparing" &&
                !in_array("Ready", $lines, true) &&
                !in_array("Placed", $lines, true)
            ) {
                $lines =
                    array_fill_keys(
                        array_keys($lines, "Preparing", true),
                        "Ready",
                    ) + $lines;
            }
        } else {
            $lines = array_fill(0, count($lines), "Preparing");
        }
        ksort($lines);
        saveWork($o, $lines, $rider);
    } else {
        check(
            $role === "delivery" &&
                $uid == $rider &&
                (($from === "Ready" && $to === "Out for delivery") ||
                    ($from === "Out for delivery" && $to === "Delivered")),
            "Assignment changed. Refresh your deliveries.",
        );
        check(
            number(field("run"), 0) === $o["run_no"] &&
                number(field("version"), 0) === $o["case_version"],
            "Delivery changed. Refresh the list.",
        );
        if ($to === "Out for delivery") {
            startPickup($o, field("manifest", 5000));
        } else {
            [$items, $total, $fee] = manifest($o, $lines, $from);
            check($items !== "[]");
            confirmHandover($o, $to);
            query(
                "INSERT INTO delivery_runs(order_id,rider,items,total,fee,collection_method,otp_verified,otp_policy,proof_count,picked_at,delivered_at,due_epoch) SELECT id,rider,?,?,?,collection_method,otp_verified,otp_policy,proof_count,picked_at,NOW(),? FROM orders WHERE id=?",
                $items,
                $total,
                $fee,
                json_decode($o["timing"] ?? "null", true)["due"] ?? null,
                $id,
            );
            $run = $db->lastInsertId();
            query(
                "UPDATE delivery_proofs SET run_id=? WHERE order_id=? AND run_id=0",
                $run,
                $id,
            );
            foreach ($lines as &$line) {
                if ($line === $from) {
                    $line = "Delivered";
                }
            }
            unset($line);
            $stage = workStatus($o, $lines, deliveryOptions()["dispatch"]);
            if ($stage === "Delivered") {
                query(
                    "UPDATE orders SET door_at=NULL,work=?,status='Delivered',paid=1,delivered_at=NOW(),run_no=run_no+1 WHERE id=?",
                    json_encode($lines),
                    $id,
                );
            } else {
                query(
                    "UPDATE orders SET door_at=NULL,work=?,status=?,run_no=run_no+1,picked_at=NULL,collection_method=NULL,proof_count=0,otp_policy='Off',otp_verified=0 WHERE id=?",
                    json_encode($lines),
                    $stage,
                    $id,
                );
            }
            $invoice = issueInvoice($id, (int) $run);
            $done = $stage === "Delivered";
            notifyOrder(
                $id,
                $done ? "delivered" : "partial",
                $done
                    ? "Delivery completed"
                    : "Part of your order was delivered",
                "Delivered ₹" .
                    $total .
                    ($invoice ? " · Invoice available" : ""),
            );
            if (
                !one(
                    "SELECT id FROM orders WHERE rider=? AND status='Out for delivery' LIMIT 1",
                    $rider,
                )
            ) {
                query("DELETE FROM driver_location WHERE rider=?", $rider);
            }
        }
    }
    $db->commit();
    send();
}
function updatePolicy($policy)
{
    foreach (
        query(
            "SELECT * FROM orders WHERE status IN ('Ready','Preparing') ORDER BY id FOR UPDATE",
        )->fetchAll()
        as $o
    ) {
        $lines = workLines($o);
        timedStage($o, workStatus($o, $lines, $policy));
        query(
            "UPDATE orders SET work=?,status=? WHERE id=?",
            json_encode($lines),
            workStatus($o, $lines, $policy),
            $o["id"],
        );
    }
}
function orderRuns($role, $uid)
{
    $where = match ($role) {
        "owner" => "1",
        "delivery" => "r.rider=" . (int) $uid,
        default => "o.customer=" . (int) $uid,
    };
    return query(
        "SELECT r.*,o.method,o.demo,u.name driver FROM delivery_runs r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=r.rider WHERE $where ORDER BY r.id DESC",
    )->fetchAll();
}

function manualPayment($a, $id)
{
    global $db, $portal, $owner, $uid;
    $db->beginTransaction();
    $o = one(
        "SELECT * FROM orders WHERE id=? AND method='UPI' AND status='UPI pending' AND paid=0 FOR UPDATE",
        $id,
    );
    check($o, "Refresh the order. Payment status has changed.");
    $ref = strtoupper(field("reference", 32));
    check(
        preg_match('/^[A-Z0-9]{6,32}$/D', $ref),
        "Enter a 6–32 character payment reference.",
    );
    if ($a === "upiReference") {
        check($o["customer"] == $uid && $portal === "shop");
        query("UPDATE orders SET upi_ref=? WHERE id=?", $ref, $id);
        if ($ref !== $o["upi_ref"]) {
            notifyOrder(
                $id,
                "payment",
                "UPI reference submitted",
                "Verify the payment in your bank account",
                "owner",
            );
        }
    } else {
        check(
            $owner && isset($_POST["verified"]),
            "Verify the credit in your bank account first.",
        );
        check(
            ($o["upi_ref"] ?? "") === field("current", 32, false),
            "Reference changed. Refresh this order before verifying.",
        );
        check(
            !one("SELECT id FROM orders WHERE payment=?", "UPI-" . $ref),
            "This reference has already been used.",
        );
        query(
            "UPDATE orders SET upi_ref=?,payment=?,paid=1,status='Placed' WHERE id=?",
            $ref,
            "UPI-" . $ref,
            $id,
        );
        notifyOrder(
            $id,
            "placed",
            "UPI payment verified and order confirmed",
            "₹" . $o["total"],
        );
    }
    $db->commit();
    send();
}

// Caller holds the order lock. Single-order and consolidated loads share this transition.
function startPickup($o, $manifest)
{
    global $uid, $role;
    $lines = workLines($o);
    check(
        $role === "delivery" &&
            $o["rider"] == $uid &&
            $o["status"] === "Ready" &&
            workStatus($o, $lines, deliveryOptions()["dispatch"]) === "Ready" &&
            implode(",", array_keys($lines, "Ready", true)) === $manifest,
        "Pickup list changed. Refresh to check items.",
    );
    timedStage($o, "Out for delivery");
    confirmHandover($o, "Out for delivery");
    $lines = array_map(
        fn($stage) => $stage === "Ready" ? "Out for delivery" : $stage,
        $lines,
    );
    query(
        "UPDATE orders SET work=?,status='Out for delivery',picked_at=NOW(),door_at=NULL WHERE id=?",
        json_encode($lines),
        $o["id"],
    );
    notifyOrder($o["id"], "dispatch", "Delivery on the way");
}

// Called only after pickupLoad locks and verifies the exact ready lines for this rider.
function extendPickup($o, $indices)
{
    global $uid;
    $lines = workLines($o);
    check(
        $o["status"] === "Out for delivery" &&
            $o["rider"] == $uid &&
            !$o["door_at"] &&
            in_array("Out for delivery", $lines, true),
        "This trip is no longer available for extra pickup. Refresh the route.",
    );
    $items = json_decode($o["items"], true);
    $added = [];
    foreach ($indices as $i) {
        $lines[$i] = "Out for delivery";
        $p = $items[$i];
        $added[] = $p["qty"] . " × " . $p["name"] . " · " . $p["pack"];
    }
    // Keep the current OTP, original pickup timestamp, fee and deadline.
    query("UPDATE orders SET work=? WHERE id=?", json_encode($lines), $o["id"]);
    caseEvent(
        $o["id"],
        "Extra items picked up",
        mb_substr(
            "Delivery " . ($o["run_no"] + 1) . " · " . implode(", ", $added),
            0,
            500,
        ),
        $uid,
    );
}

function pickupLoad()
{
    global $db, $uid;
    $batch = json_decode(field("orders", 500000), true);
    check(
        is_array($batch) && count($batch) > 0 && count($batch) <= 500,
        "Select 1 to 500 orders.",
    );
    ksort($batch, SORT_NUMERIC);
    $db->beginTransaction();
    $locked = [];
    foreach ($batch as $key => $row) {
        check(is_int($key) && is_array($row), "Invalid pickup entry.");
        $o = one(
            "SELECT * FROM orders WHERE id=? FOR UPDATE",
            number($key, 1, 2147483647),
        );
        $append = ($row["append"] ?? false) === true;
        check(
            $o &&
                $o["rider"] == $uid &&
                $o["status"] === ($append ? "Out for delivery" : "Ready") &&
                ($row["run"] ?? null) === $o["run_no"] &&
                ($row["version"] ?? null) === $o["case_version"],
            "An assignment changed. Refresh and check the load again.",
        );
        $items = json_decode($o["items"], true);
        $indices = array_keys(workLines($o), "Ready", true);
        $expected = array_map(
            fn($i) => [$i, (int) $items[$i]["id"], (int) $items[$i]["qty"]],
            $indices,
        );
        check(
            $expected && $expected === ($row["lines"] ?? null),
            "Ready packs changed. Refresh before loading.",
        );
        $locked[] = [$o, $indices, $append];
    }
    foreach ($locked as [$o, $indices, $append]) {
        if ($append) {
            extendPickup($o, $indices);
        } else {
            startPickup($o, implode(",", $indices));
        }
    }
    $db->commit();
    send();
}
function moveAtStop($id)
{
    global $db, $uid;
    $db->beginTransaction();
    $o = one("SELECT * FROM orders WHERE id=? FOR UPDATE", $id);
    $take = number(field("take"), 0, 1);
    check(
        $o &&
            $o["rider"] == $uid &&
            $o["status"] === "Out for delivery" &&
            ($o["door_at"] === null) === (bool) $take &&
            $o["run_no"] === number(field("run")) &&
            $o["case_version"] === number(field("version")),
        "This stop changed. Refresh the route.",
    );
    query(
        "UPDATE orders SET door_at=IF(?=1,NOW(),NULL) WHERE id=?",
        $take,
        $id,
    );
    caseEvent(
        $id,
        $take ? "Heading to doorstep" : "Back in vehicle",
        "Delivery " . ($o["run_no"] + 1),
        $uid,
    );
    $db->commit();
    send();
}
