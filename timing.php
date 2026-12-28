<?php
// Time points are Unix seconds. Business hours and MySQL DATETIME values use Pune time.
function timingDefaults()
{
    return [
        "anchor" => "placed",
        "unit" => "days",
        "queue" => 0,
        "prep" => 0,
        "travel" => 1,
        "warn" => 0,
        "red" => 1,
        "close" => "20:00",
    ];
}
function timingSetup($db)
{
    if (!$db->query("SHOW COLUMNS FROM orders LIKE 'timing'")->fetch()) {
        $db->exec("ALTER TABLE orders ADD timing TEXT NULL");
    }
    if (
        !$db->query("SHOW COLUMNS FROM delivery_runs LIKE 'due_epoch'")->fetch()
    ) {
        $db->exec("ALTER TABLE delivery_runs ADD due_epoch BIGINT NULL");
    }
    // Historic orders never had a promise. Only project estimates for outstanding work.
    $rows = $db
        ->query(
            "SELECT id,status,UNIX_TIMESTAMP(created) created_ts FROM orders WHERE timing IS NULL AND status IN ('Placed','Preparing','Ready','Out for delivery','Scheduled','Delivery failed','Cancellation requested','UPI pending','Awaiting payment')",
        )
        ->fetchAll(PDO::FETCH_ASSOC);
    $stmt = $db->prepare(
        "UPDATE orders SET timing=? WHERE id=? AND timing IS NULL",
    );
    foreach ($rows as $row) {
        $plan = initialTiming(timingDefaults(), (int) $row["created_ts"]);
        $plan["legacy"] = true;
        $stmt->execute([json_encode($plan), $row["id"]]);
    }
}
function timingPolicy()
{
    $saved = json_decode(
        one("SELECT data FROM settings WHERE id=5")["data"] ?? "{}",
        true,
    );
    // A saved policy from an older installation remains in force until the owner saves days.
    return $saved
        ? $saved + ["unit" => "minutes"] + timingDefaults()
        : timingDefaults();
}
function puneStamp($stamp)
{
    $instant = new DateTimeImmutable("@" . $stamp);
    return $instant->setTimezone(new DateTimeZone("Asia/Kolkata"));
}
function addServiceTime($start, $duration, $p)
{
    if (($p["unit"] ?? null) === "days") {
        $day = puneStamp($start);
        [$hour, $minute] = array_map("intval", explode(":", $p["close"]));
        $deadline = $day->setTime($hour, $minute);
        if ($day >= $deadline) {
            $deadline = $deadline->modify("+1 day");
        }
        return $deadline->modify("+$duration days")->getTimestamp();
    }
    // Previously placed orders retain their original service-hour calculations.
    $minutes = $duration;
    if (!$p["hours"]) {
        return $start + $minutes * 60;
    }
    $t = puneStamp($start);
    $seconds = $minutes * 60;
    while (true) {
        $day = $t->format("Y-m-d");
        $open = new DateTimeImmutable(
            $day . " " . $p["open"],
            $t->getTimezone(),
        );
        $close = new DateTimeImmutable(
            $day . " " . $p["close"],
            $t->getTimezone(),
        );
        if ($t < $open) {
            $t = $open;
        }
        if ($t < $close) {
            $available = $close->getTimestamp() - $t->getTimestamp();
            if ($seconds <= $available) {
                return $t->getTimestamp() + $seconds;
            }
            $seconds -= $available;
        }
        $t = $open->modify("+1 day");
    }
}
function initialTiming($p, $start)
{
    $due = addServiceTime($start, $p["queue"] + $p["prep"] + $p["travel"], $p);
    return [
        "plan" => $p,
        "original" => $due,
        "due" => $due,
        "start" => $start,
        "source" => "placed",
        "prep" => null,
        "ready" => null,
        "pickup" => null,
    ];
}
function currentCheckpoint($o)
{
    $t = $o["timing"];
    if (!$t || $o["run_no"] || $o["retry_at"]) {
        return null;
    }
    $p = $t["plan"];
    if ($o["status"] === "Placed") {
        return addServiceTime($t["start"], $p["queue"], $p);
    }
    if ($o["status"] === "Preparing") {
        return $t["prep"] && $p["anchor"] === "preparing"
            ? addServiceTime($t["prep"], $p["prep"], $p)
            : addServiceTime($t["start"], $p["queue"] + $p["prep"], $p);
    }
    return null;
}
function writeTiming($id, $t)
{
    query(
        "UPDATE orders SET timing=? WHERE id=?",
        json_encode($t, JSON_THROW_ON_ERROR),
        $id,
    );
}
function timedStage($o, $stage)
{
    if (!$o["timing"]) {
        return;
    }
    $t = json_decode($o["timing"], true);
    $p = $t["plan"];
    $now = time();
    $anchor = $p["anchor"];
    if (
        !$t["prep"] &&
        $o["status"] === "Placed" &&
        in_array($stage, ["Preparing", "Ready"], true)
    ) {
        $t["prep"] = $now;
        if ($anchor === "preparing" && $t["source"] === "placed") {
            $t["due"] = addServiceTime($now, $p["prep"] + $p["travel"], $p);
            $t["source"] = "preparing";
        }
    }
    if (
        !$t["ready"] &&
        $stage === "Ready" &&
        $o["status"] !== "Ready" &&
        !$o["run_no"]
    ) {
        $t["ready"] = $now;
        if ($anchor === "ready" && $t["source"] === "placed") {
            $t["due"] = addServiceTime($now, $p["travel"], $p);
            $t["source"] = "ready";
        }
    }
    if (!$t["pickup"] && $stage === "Out for delivery") {
        $t["pickup"] = $now;
    }
    writeTiming($o["id"], $t);
}
function retryTiming($o, $start)
{
    if (!$o["timing"]) {
        return;
    }
    $t = json_decode($o["timing"], true);
    $t["due"] = addServiceTime($start, $t["plan"]["travel"], $t["plan"]);
    $t["source"] = "retry";
    unset($t["note"]);
    writeTiming($o["id"], $t);
}
function saveTiming()
{
    global $db;
    $p = timingDefaults();
    $p["anchor"] = field("anchor");
    check(in_array($p["anchor"], ["placed", "preparing", "ready"], true));
    check(
        ($_POST["unit"] ?? "") === "days",
        "Refresh delivery settings before saving.",
    );
    foreach (["queue", "prep", "travel", "warn", "red"] as $k) {
        $p[$k] = number(field($k), $k === "red" ? 1 : 0, 365);
    }
    $p["close"] = field("close");
    check(
        preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $p["close"]),
        "Choose a valid delivery deadline.",
    );
    $db->beginTransaction();
    query(
        "INSERT INTO settings(id,data) VALUES(5,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        json_encode($p),
    );
    if (isset($_POST["applyOpen"])) {
        foreach (
            query(
                "SELECT id,timing FROM orders WHERE status IN ('Placed','Preparing','Ready','UPI pending','Awaiting payment') AND run_no=0 AND retry_at IS NULL ORDER BY id FOR UPDATE",
            )->fetchAll()
            as $o
        ) {
            $t = json_decode($o["timing"] ?? "null", true);
            if (!$t || $t["source"] === "manual" || $t["pickup"]) {
                continue;
            }
            $t["plan"] = $p;
            $t["due"] = initialTiming($p, $t["start"])["due"];
            $t["source"] = "placed";
            if ($p["anchor"] === "preparing" && $t["prep"]) {
                $t["due"] = addServiceTime(
                    $t["prep"],
                    $p["prep"] + $p["travel"],
                    $p,
                );
                $t["source"] = "preparing";
            } elseif ($p["anchor"] === "ready" && $t["ready"]) {
                $t["due"] = addServiceTime($t["ready"], $p["travel"], $p);
                $t["source"] = "ready";
            }
            writeTiming($o["id"], $t);
        }
    }
    $db->commit();
    send();
}
function reviseTiming($id)
{
    global $db;
    $db->beginTransaction();
    $o = one(
        "SELECT * FROM orders WHERE id=? AND status IN ('Placed','Preparing','Ready','Out for delivery','Scheduled') FOR UPDATE",
        $id,
    );
    check(
        $o && $o["timing"],
        "Refresh this order before editing delivery time.",
    );
    $t = json_decode($o["timing"], true);
    check(
        (string) $t["due"] === field("previous"),
        "Delivery time changed. Refresh and review.",
    );
    $value = field("eta", 16);
    $zone = new DateTimeZone("Asia/Kolkata");
    $dt = DateTimeImmutable::createFromFormat("!Y-m-d\\TH:i", $value, $zone);
    check(
        $dt &&
            $dt->format("Y-m-d\\TH:i") === $value &&
            $dt->getTimestamp() > time() &&
            (!$o["retry_at"] ||
                $dt > new DateTimeImmutable($o["retry_at"], $zone)),
        "Choose a future delivery time after any scheduled pickup.",
    );
    $t["due"] = $dt->getTimestamp();
    $t["source"] = "manual";
    $t["note"] = field("reason", 200);
    writeTiming($id, $t);
    // A schedule edit does not invalidate an in-flight proof or OTP.
    query(
        "INSERT INTO order_events(order_id,actor,kind,note,stamp) VALUES(?,?,?, ?,NOW())",
        $id,
        $GLOBALS["uid"],
        "Delivery time updated",
        $dt->format("d M Y H:i") . " IST · " . $t["note"],
    );
    notifyOrder(
        $id,
        "retry",
        "Delivery time changed",
        $dt->format("d M Y H:i") . " IST",
    );
    $db->commit();
    send();
}
