<?php
function caseSetup($db)
{
    if (!$db->query("SHOW COLUMNS FROM orders LIKE 'held_status'")->fetch()) {
        $db->exec(
            "ALTER TABLE orders ADD held_status VARCHAR(30), ADD retry_at DATETIME, ADD case_version INT NOT NULL DEFAULT 0, ADD refund_due INT NOT NULL DEFAULT 0, ADD refund_state VARCHAR(20), ADD refund_ref VARCHAR(64), ADD UNIQUE KEY refund_reference(refund_ref), ADD INDEX retry_due(status,retry_at)",
        );
    }
    $db->exec(
        "CREATE TABLE IF NOT EXISTS order_events(id INT AUTO_INCREMENT PRIMARY KEY,order_id INT NOT NULL,actor INT,kind VARCHAR(60),note VARCHAR(500),stamp DATETIME NOT NULL,INDEX(order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    );
}
function cancellationPolicy()
{
    return json_decode(
        one("SELECT data FROM settings WHERE id=4")["data"] ?? "{}",
        true,
    ) + [
        "until" => "Placed",
        "minutes" => 0,
        "automatic" => false,
        "inPanel" => false,
        "note" => "",
    ];
}
function savePolicy()
{
    $until = field("until");
    check(in_array($until, ["Disabled", "Placed", "Preparing", "Ready"], true));
    $minutes = number(field("minutes"), 0, 10080);
    $automatic = isset($_POST["automatic"]);
    $inPanel = isset($_POST["inPanel"]);
    $note = field("note", 500, false);
    query(
        "INSERT INTO settings(id,data) VALUES(4,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        json_encode(
            compact("until", "minutes", "automatic", "note", "inPanel"),
        ),
    );
    send();
}
function caseEvent($id, $kind, $note = "", $actor = null)
{
    query(
        "INSERT INTO order_events(order_id,actor,kind,note,stamp) VALUES(?,?,?,?,NOW())",
        $id,
        $actor,
        $kind,
        $note,
    );
    query("UPDATE orders SET case_version=case_version+1 WHERE id=?", $id);
    notifyCase($id, $kind);
}
function eventList($role, $uid)
{
    $where = match ($role) {
        "owner" => "1",
        "delivery" => "e.actor=" . (int) $uid,
        default => "o.customer=" . (int) $uid,
    };
    return query(
        "SELECT e.order_id,e.kind,e.note,e.stamp,u.role FROM order_events e JOIN orders o ON o.id=e.order_id LEFT JOIN users u ON u.id=e.actor WHERE $where ORDER BY e.id DESC",
    )->fetchAll();
}
function customerCancel($o, $policy)
{
    $stages = ["Disabled" => 0, "Placed" => 1, "Preparing" => 2, "Ready" => 3];
    $rank = in_array($o["status"], ["UPI pending", "Awaiting payment"], true)
        ? 1
        : $stages[$o["status"]] ?? 99;
    return !$o["run_no"] &&
        !$o["retry_at"] &&
        $o["method"] !== "Razorpay Test" &&
        $rank <= $stages[$policy["until"]] &&
        (!$policy["minutes"] || $o["age_seconds"] <= $policy["minutes"] * 60);
}
function releaseDue()
{
    global $db;
    if (
        !one(
            "SELECT id FROM orders WHERE status='Scheduled' AND retry_at<=NOW() LIMIT 1",
        )
    ) {
        return;
    }
    $db->beginTransaction();
    foreach (
        query(
            "SELECT * FROM orders WHERE status='Scheduled' AND retry_at<=NOW() ORDER BY id FOR UPDATE",
        )->fetchAll()
        as $o
    ) {
        saveWork($o, workLines($o), $o["rider"]);
        caseEvent($o["id"], "Redelivery released");
    }
    $db->commit();
}
function refundTotal($o)
{
    if (!$o["paid"] || $o["method"] === "COD") {
        return 0;
    }
    $value = $o["run_no"] ? 0 : $o["fee"];
    $work = workLines($o);
    foreach (json_decode($o["items"], true) as $i => $p) {
        if ($work[$i] !== "Delivered") {
            $value += $p["qty"] * $p["price"];
        }
    }
    return $value;
}
function closeOrder($o, $note)
{
    global $uid;
    $id = $o["id"];
    $due = refundTotal($o);
    $lines = array_map(
        fn($v) => $v === "Delivered" ? $v : "Cancelled",
        workLines($o),
    );
    query(
        "UPDATE orders SET status='Cancelled',held_status=NULL,retry_at=NULL,work=?,refund_due=?,refund_state=? WHERE id=?",
        json_encode($lines),
        $due,
        $due ? "Due" : null,
        $id,
    );
    caseEvent(
        $id,
        $o["run_no"] ? "Remaining items cancelled" : "Order cancelled",
        $note,
        $uid,
    );
}
function handleCase($id)
{
    global $db, $owner, $role, $uid;
    $action = field("operation");
    $db->beginTransaction();
    $o = one(
        "SELECT *,TIMESTAMPDIFF(SECOND,created,NOW()) age_seconds FROM orders WHERE id=? FOR UPDATE",
        $id,
    );
    check(
        $o &&
            ($owner ||
                ($role === "delivery"
                    ? $o["rider"] == $uid
                    : $o["customer"] == $uid)),
    );
    check(
        $o["status"] === field("stage") &&
            $o["case_version"] === number(field("version"), 0),
        "Order changed. Refresh before continuing.",
    );
    $stage = $o["status"];
    $note = field("reason", 500, false);
    $lines = workLines($o);
    if ($action === "fail") {
        check(
            $role === "delivery" &&
                $stage === "Out for delivery" &&
                isset($_POST["returned"]) &&
                $note !== "",
            "Confirm that no items or money changed hands.",
        );
        check(number(field("run"), 0) === $o["run_no"]);
        $lines = array_map(
            fn($v) => $v === "Out for delivery" ? "Ready" : $v,
            $lines,
        );
        query(
            "UPDATE orders SET door_at=NULL,status='Delivery failed',work=?,picked_at=NULL,retry_at=NULL,otp_policy='Off' WHERE id=?",
            json_encode($lines),
            $id,
        );
        query("DELETE FROM delivery_codes WHERE order_id=?", $id);
        if (
            !one(
                "SELECT id FROM orders WHERE rider=? AND status='Out for delivery' LIMIT 1",
                $uid,
            )
        ) {
            query("DELETE FROM driver_location WHERE rider=?", $uid);
        }
        caseEvent(
            $id,
            "Delivery failed",
            mb_substr(trim($note . " " . field("details", 400, false)), 0, 500),
            $uid,
        );
    } elseif ($action === "request") {
        $policy = cancellationPolicy();
        check(
            in_array($role, ["customer", "guest"], true) &&
                customerCancel($o, $policy) &&
                $note !== "",
            "Cancellation window closed. Contact the shop.",
        );
        if (
            $policy["automatic"] &&
            $stage === "Placed" &&
            $o["method"] === "COD"
        ) {
            closeOrder($o, $note);
        } else {
            query(
                "UPDATE orders SET held_status=status,status='Cancellation requested',work=? WHERE id=?",
                json_encode($lines),
                $id,
            );
            caseEvent($id, "Cancellation requested", $note, $uid);
        }
    } else {
        check($owner);
        if ($action === "schedule") {
            check(in_array($stage, ["Scheduled", "Delivery failed"], true));
            $rider = number(field("rider"), 1);
            checkDriver($rider);
            $time = field("retry", 16, false);
            if ($time !== "") {
                $dt = DateTimeImmutable::createFromFormat(
                    "!Y-m-d\\TH:i",
                    $time,
                    new DateTimeZone("Asia/Kolkata"),
                );
                check(
                    $dt &&
                        $dt->format("Y-m-d\\TH:i") === $time &&
                        $dt->getTimestamp() > time(),
                    "Select a future Pune time or leave blank for immediate release.",
                );
                query(
                    "UPDATE orders SET status='Scheduled',retry_at=?,rider=? WHERE id=?",
                    $dt->format("Y-m-d H:i:s"),
                    $rider,
                    $id,
                );
            } else {
                saveWork($o, $lines, $rider);
                query("UPDATE orders SET retry_at=NOW() WHERE id=?", $id);
            }
            retryTiming($o, $time !== "" ? $dt->getTimestamp() : time());
            caseEvent(
                $id,
                "Redelivery scheduled",
                mb_substr(
                    trim(
                        ($time
                            ? str_replace("T", " ", $time) . " IST"
                            : "Immediate") .
                            " " .
                            $note,
                    ),
                    0,
                    500,
                ),
                $uid,
            );
        } elseif ($action === "decline") {
            check(
                $stage === "Cancellation requested" && $note !== "",
                "Give a reason for declining.",
            );
            $restore = $o["held_status"];
            if (in_array($restore, ["Placed", "Preparing", "Ready"])) {
                $restore = workStatus(
                    $o,
                    $lines,
                    deliveryOptions()["dispatch"],
                );
            }
            query(
                "UPDATE orders SET status=?,held_status=NULL WHERE id=?",
                $restore,
                $id,
            );
            caseEvent($id, "Cancellation declined", $note, $uid);
        } elseif ($action === "cancel") {
            check(
                in_array(
                    $stage,
                    [
                        "Cancellation requested",
                        "UPI pending",
                        "Awaiting payment",
                        "Placed",
                        "Preparing",
                        "Ready",
                        "Delivery failed",
                        "Scheduled",
                        "Payment review",
                    ],
                    true,
                ) &&
                    $o["method"] !== "Razorpay Test" &&
                    $note !== "" &&
                    isset($_POST["confirm"]),
                "Review this cancellation first.",
            );
            check(
                $o["run_no"] === number(field("run"), 0),
                "Trip changed. Refresh the order.",
            );
            if ($o["method"] === "UPI" && !$o["paid"]) {
                check(
                    ($o["upi_ref"] ?? "") === field("current", 32, false),
                    "UPI reference changed. Refresh the order.",
                );
                check(
                    !(isset($_POST["received"]) && isset($_POST["unpaid"])),
                    "Choose only one UPI payment outcome.",
                );
                if (isset($_POST["received"])) {
                    $o = lateUPI($o);
                } else {
                    check(
                        isset($_POST["unpaid"]),
                        "Verify whether payment arrived before cancelling.",
                    );
                }
            }
            closeOrder($o, $note);
        } elseif ($action === "lateUPI") {
            check(
                $stage === "Cancelled" &&
                    !$o["paid"] &&
                    $o["method"] === "UPI" &&
                    isset($_POST["received"]),
            );
            lateUPI($o);
            query(
                "UPDATE orders SET refund_due=total,refund_state='Due' WHERE id=?",
                $id,
            );
            caseEvent($id, "Late UPI credit verified", "Refund due", $uid);
        } else {
            check(
                $stage === "Cancelled" &&
                    $o["refund_due"] > 0 &&
                    $o["refund_state"] !== "Refunded",
            );
            processRefund($o, $action);
        }
    }
    $db->commit();
    send();
}
function lateUPI($o)
{
    $ref = strtoupper(field("credit", 32));
    check(
        preg_match('/^[A-Z0-9]{6,32}$/D', $ref) &&
            !one("SELECT id FROM orders WHERE payment=?", "UPI-" . $ref),
        "Enter an unused, verified UPI reference.",
    );
    query(
        "UPDATE orders SET paid=1,upi_ref=?,payment=? WHERE id=?",
        $ref,
        "UPI-" . $ref,
        $o["id"],
    );
    $o["paid"] = 1;
    return $o;
}

function processRefund($o, $action)
{
    global $uid, $db;
    $id = $o["id"];
    if ($o["method"] === "UPI") {
        check($action === "record" && isset($_POST["confirm"]));
        $ref = strtoupper(field("reference", 32));
        check(
            preg_match('/^[A-Z0-9]{6,32}$/D', $ref) &&
                $ref !== $o["upi_ref"] &&
                !one("SELECT id FROM orders WHERE refund_ref=?", $ref),
            "Use a unique outgoing transaction reference.",
        );
        $state = "Refunded";
    } else {
        check($o["method"] === "Razorpay" && !$o["demo"] && $o["payment"]);
        useGateway("live");
        if ($action === "sendRefund") {
            check(
                cancellationPolicy()["inPanel"] &&
                    $o["refund_state"] === "Due" &&
                    isset($_POST["confirm"]),
            );
            // Commit the claim before external I/O. Ambiguous results need reconciliation, never a blind second POST.
            query(
                "UPDATE orders SET refund_state='Check gateway' WHERE id=?",
                $id,
            );
            caseEvent(
                $id,
                "Refund submitted",
                "Awaiting gateway verification",
                $uid,
            );
            $db->commit();
            try {
                $result = razor(
                    "payments/" . rawurlencode($o["payment"]) . "/refund",
                    [
                        "amount" => $o["refund_due"] * 100,
                        "speed" => "normal",
                        "receipt" => "cancel-" . $id,
                    ],
                );
            } catch (Throwable $e) {
                check(
                    false,
                    "Result unknown. Check Razorpay for this payment, then enter the refund ID here. Do not send twice.",
                );
            }
            $db->beginTransaction();
            $fresh = one(
                "SELECT refund_state FROM orders WHERE id=? FOR UPDATE",
                $id,
            );
            check(
                $fresh["refund_state"] === "Check gateway",
                "Refresh the refund status.",
            );
        } else {
            check($action === "syncRefund");
            $rid =
                $o["refund_state"] === "Pending"
                    ? $o["refund_ref"]
                    : field("reference", 55);
            check(
                preg_match('/^rfnd_[A-Za-z0-9]+$/D', $rid),
                "Enter a Razorpay refund ID.",
            );
            $result = razor("refunds/" . rawurlencode($rid));
            check($result["id"] === $rid);
        }
        check(
            ($result["payment_id"] ?? null) === $o["payment"] &&
                $result["amount"] === $o["refund_due"] * 100 &&
                $result["currency"] === "INR",
            "Refund does not match this order. Verify in Razorpay.",
        );
        $ref = $result["id"];
        $state = match ($result["status"]) {
            "processed" => "Refunded",
            "failed" => "Failed",
            default => "Pending",
        };
    }
    query(
        "UPDATE orders SET refund_ref=?,refund_state=? WHERE id=?",
        $ref,
        $state,
        $id,
    );
    caseEvent(
        $id,
        $state === "Refunded" ? "Refund completed" : "Refund " . $state,
        $ref,
        $uid,
    );
}
