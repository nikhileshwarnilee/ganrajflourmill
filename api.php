<?php
require_once __DIR__ . "/server/catalog.php";
ini_set("display_errors", "0");
header("Content-Type: application/json");
header("Cache-Control: no-store");
header("X-Content-Type-Options: nosniff");
$callback = ($_GET["a"] ?? "") === "return";
$portal = $_GET["portal"] ?? "shop";
if (!in_array($portal, ["owner", "delivery", "shop"], true)) {
    http_response_code(400);
    exit();
}
$c = require __DIR__ . "/config.php";
if (!$callback) {
    $instance = substr(hash("sha256", __DIR__ . $c["dsn"]), 0, 12);
    session_name("pantry_" . $instance . "_" . $portal);
    session_start([
        "cookie_httponly" => true,
        "cookie_samesite" => "Lax",
        "cookie_secure" =>
            !empty($_SERVER["HTTPS"]) && $_SERVER["HTTPS"] !== "off",
        "use_strict_mode" => true,
    ]);
}
$_SESSION["token"] ??= bin2hex(random_bytes(24));
require_once __DIR__ . "/server/payments.php";
require_once __DIR__ . "/server/auth.php";
require_once __DIR__ . "/server/policies.php";
define("STORE_API", true);
require_once __DIR__ . "/server/commerce.php";
function send($data = [])
{
    echo json_encode(
        $data + ["token" => $_SESSION["token"]],
        JSON_INVALID_UTF8_SUBSTITUTE,
    );
    exit();
}
function check($ok, $msg = "Access denied")
{
    if (!$ok) {
        throw new DomainException($msg);
    }
}
function query($sql, ...$args)
{
    global $db;
    $s = $db->prepare($sql);
    $s->execute($args);
    return $s;
}
function one($sql, ...$args)
{
    return query($sql, ...$args)->fetch();
}
function field($k, $max = 100, $required = true)
{
    $v = trim($_POST[$k] ?? "");
    check((!$required || $v !== "") && mb_strlen($v) <= $max, "Check $k");
    return $v;
}
function number($v, $min = 0, $max = 100000)
{
    check(
        ctype_digit((string) $v) && $v >= $min && $v <= $max,
        "Enter a whole number from $min to $max",
    );
    return (int) $v;
}
function photo($key, $old)
{
    if (!isset($_FILES[$key]) || $_FILES[$key]["error"] === 4) {
        return $old;
    }
    $f = $_FILES[$key];
    check(!$f["error"] && $f["size"] <= 2000000, "Image must be under 2 MB");
    $ext =
        [2 => "jpg", 3 => "png", 18 => "webp"][
            @getimagesize($f["tmp_name"])[2] ?? 0
        ] ?? null;
    check($ext, "Choose a JPG, PNG or WebP image");
    $path = "uploads/" . bin2hex(random_bytes(16)) . "." . $ext;
    check(
        move_uploaded_file($f["tmp_name"], __DIR__ . "/" . $path),
        "Upload failed",
    );
    return $path;
}
function bannerRows($settings)
{
    return $settings["banners"] ?? [
        [
            "image" => $settings["hero"],
            "headline" => $settings["headline"],
            "highlight" => $settings["highlight"],
            "intro" => $settings["intro"],
            "visible" => true,
        ],
    ];
}
function saveBanners(&$settings)
{
    $old = bannerRows($settings);
    check(
        field("bannerVersion") === (string) ($settings["bannerVersion"] ?? 0),
        "Banners changed in another window. Reload before saving.",
    );
    $keys = $_POST["slides"] ?? [];
    check(
        is_array($keys) &&
            count($keys) <= 10 &&
            count(array_unique($keys)) === count($keys),
        "Choose up to 10 banners.",
    );
    $seconds = number(field("seconds"), 0, 30);
    check(
        !$seconds || $seconds >= 4,
        "Choose manual or at least four seconds.",
    );
    $rows = [];
    foreach ($keys as $key) {
        check(
            is_string($key) && preg_match('/^(?:[0-9]|new[0-9]+)$/D', $key),
            "Invalid banner.",
        );
        $prior = $old[$key] ?? [];
        $row = ["visible" => isset($_POST["visible" . $key])];
        foreach (
            ["headline" => 90, "highlight" => 90, "intro" => 350]
            as $name => $limit
        ) {
            $value = field($name . $key, 2500, $name === "headline");
            check(
                mb_strlen($value) <= $limit ||
                    $value === ($prior[$name] ?? null),
                "Shorten the banner $name to $limit characters.",
            );
            $row[$name] = $value;
        }
        $row["image"] = $prior["image"] ?? "";
        check(
            $row["image"] || !empty($_FILES["image" . $key]["size"]),
            "Choose an image for each new banner.",
        );
        $rows[] = $row;
    }
    foreach (array_values($keys) as $i => $key) {
        $rows[$i]["image"] = photo("image" . $key, $rows[$i]["image"]);
    }
    $settings["banners"] = $rows;
    $settings["seconds"] = $seconds;
    $settings["bannerVersion"] = ($settings["bannerVersion"] ?? 0) + 1;
    unset($settings["headline"], $settings["highlight"], $settings["intro"]);
    $settings["hero"] = "feast.jpg";
    foreach ($rows as $row) {
        if ($row["visible"]) {
            $settings["hero"] = $row["image"];
            break;
        }
    }
}
function razor($path, $body = null)
{
    global $c;
    $ch = curl_init("https://api.razorpay.com/v1/" . $path);
    curl_setopt_array($ch, [
        CURLOPT_USERPWD => $c["key"] . ":" . $c["secret"],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ["Content-Type: application/json"],
    ]);
    if ($body) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    $r = json_decode(curl_exec($ch), true);
    check(
        $r && (isset($r["id"]) || isset($r["items"])),
        "Razorpay unavailable. Check your orders before retrying.",
    );
    return $r;
}
function capture($p)
{
    $o = one("SELECT * FROM orders WHERE gateway=?", $p["order_id"]);
    check(
        $o &&
            $p["status"] === "captured" &&
            $p["currency"] === "INR" &&
            $p["amount"] == $o["total"] * 100,
        "Payment not confirmed. Check orders again shortly.",
    );
    global $db;
    $db->beginTransaction();
    $changed = query(
        "UPDATE orders SET paid=1,payment=?,refund_due=IF(status='Cancelled',total,refund_due),refund_state=IF(status='Cancelled','Due',refund_state),held_status=IF(status='Cancellation requested','Placed',held_status),case_version=case_version+1,status=CASE WHEN status IN ('Cancelled','Cancellation requested') THEN status WHEN method='Razorpay Test' THEN 'Test complete' WHEN status='Expired' THEN 'Payment review' ELSE 'Placed' END WHERE id=? AND paid=0 AND status IN ('Awaiting payment','Expired','Cancellation requested','Cancelled')",
        $p["id"],
        $o["id"],
    )->rowCount();
    if ($changed) {
        $fresh = one("SELECT status FROM orders WHERE id=?", $o["id"]);
        if ($fresh["status"] === "Placed") {
            notifyOrder(
                $o["id"],
                "placed",
                "Payment received and order confirmed",
                "₹" . $o["total"],
            );
        } else {
            notifyOrder(
                $o["id"],
                "payment",
                "Late payment received",
                "Review payment and refund status",
            );
        }
    }
    $db->commit();
}
try {
    $db = new PDO($c["dsn"], $c["user"], $c["password"], [
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $db->exec("SET time_zone='+05:30'");
    if (PHP_SAPI === "cli" && ($argv[1] ?? "") === "notices") {
        drainNotices(100);
        exit();
    }
    register_shutdown_function(function () use ($db) {
        if (empty($GLOBALS["wakeQueue"]) || $db->inTransaction()) {
            return;
        }
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        if (function_exists("fastcgi_finish_request")) {
            fastcgi_finish_request();
        }
        try {
            drainNotices();
        } catch (Throwable $e) {
            error_log("Store notification queue unavailable");
        }
    });
    $a = $_GET["a"] ?? "state";
    $paymentConfig = json_decode(
        one("SELECT data FROM settings WHERE id=2")["data"] ?? "{}",
        true,
    );
    if ($callback) {
        $o = one(
            "SELECT * FROM orders WHERE gateway=?",
            field("razorpay_order_id"),
        );
        check($o);
        useGateway(orderMode($o));
        $pid = field("razorpay_payment_id");
        check(
            $o &&
                $c["secret"] &&
                hash_equals(
                    hash_hmac(
                        "sha256",
                        $o["gateway"] . "|" . $pid,
                        $c["secret"],
                    ),
                    field("razorpay_signature"),
                ),
        );
        $p = razor("payments/" . rawurlencode($pid));
        check($p["order_id"] === $o["gateway"]);
        capture($p);
        header("Location: ./#order/" . $o["id"], true, 303);
        exit();
    }
    if ($a === "hook") {
        $raw = file_get_contents("php://input");
        $event = json_decode($raw, true);
        if (($event["event"] ?? "") === "payment.captured") {
            $target = one(
                "SELECT method FROM orders WHERE gateway=?",
                $event["payload"]["payment"]["entity"]["order_id"] ?? "",
            );
            check($target);
            useGateway(orderMode($target));
        } else {
            useGateway(($_GET["mode"] ?? "live") === "test" ? "test" : "live");
        }
        check(
            $c["webhook"] &&
                hash_equals(
                    hash_hmac("sha256", $raw, $c["webhook"]),
                    $_SERVER["HTTP_X_RAZORPAY_SIGNATURE"] ?? "",
                ),
        );
        $event = json_decode($raw, true);
        if ($event["event"] === "payment.captured") {
            capture($event["payload"]["payment"]["entity"]);
        }
        send();
    }
    if ($a !== "state" && $a !== "proof") {
        check(
            $_SERVER["REQUEST_METHOD"] === "POST" &&
                hash_equals($_SESSION["token"], $_POST["token"] ?? ""),
            "Please refresh this page.",
        );
    }
    $uid = $_SESSION["uid"] ?? 0;
    $me = one(
        "SELECT id,name,email,role,verified,pass FROM users WHERE id=? AND active=1",
        $uid,
    );
    if (
        $me &&
        ($me["role"] === "guest"
            ? empty($_SESSION["storeGuest"])
            : !$me["email"] ||
                ($me["role"] === "delivery" &&
                    ($_SESSION["driverEmail"] ?? "") !== $me["email"]) ||
                ($_SESSION["loginStamp"] ?? "") !== hash("sha256", $me["pass"]))
    ) {
        unset($_SESSION["uid"]);
        $uid = 0;
        $me = false;
    }
    if ($me) {
        unset($me["pass"]);
    }
    if (
        $me &&
        ($portal === "shop"
            ? !in_array($me["role"], ["customer", "guest"], true)
            : $me["role"] !== $portal)
    ) {
        unset($_SESSION["uid"]);
        $me = false;
        $uid = 0;
    }
    $role = $me["role"] ?? "guest";
    $owner = $role === "owner";
    if ($portal !== "shop") {
        check(
            in_array(
                $a,
                ["state", "login", "logout", "verify", "setup", "reset"],
                true,
            ) ||
                ($me && $role === $portal),
            "Sign in to this panel first.",
        );
    }
    if ($a === "proof") {
        check($owner && $_SERVER["REQUEST_METHOD"] === "GET");
        serveProof();
    }
    $settings = json_decode(
        one("SELECT data FROM settings WHERE id=1")["data"],
        true,
    );
    $mode = $paymentConfig["mode"] ?? "off";
    if (!in_array($mode, ["live", "test", "off"], true)) {
        $mode = "off";
    }
    $online = in_array($mode, ["live", "test"], true);
    $cod = ($paymentConfig["cod"] ?? true) || $mode !== "live";
    $gateway = ["mode" => $mode, "cod" => $cod];
    $upi = $paymentConfig["upi"] ?? [];
    $manual =
        $mode === "off" &&
        (!empty($upi["upiId"]) || !empty($upi["phone"]) || !empty($upi["qr"]));
    $gateway["manual"] = $manual;
    if ($owner) {
        $gateway["upi"] = $paymentConfig["upi"] ?? [];
        foreach (["test", "live"] as $env) {
            $gateway[$env] =
                !empty($paymentConfig[$env]) ||
                str_starts_with($c["key"] ?? "", "rzp_" . $env . "_");
        }
    }
    $id = (int) ($_POST["id"] ?? 0);
    commerceActions($a, $id);
    if ($a === "positions") {
        check($owner);
        send(["positions" => livePositions()]);
    }
    if ($a === "position" || $a === "stopPosition") {
        check($role === "delivery");
        if ($a === "position") {
            recordPosition($uid);
        }
        query("DELETE FROM driver_location WHERE rider=?", $uid);
        send();
    }
    if ($a === "timingSettings") {
        check($owner);
        saveTiming();
    }
    if ($a === "reviseTiming") {
        check($owner);
        reviseTiming($id);
    }
    if ($a === "caseAction") {
        check($me);
        handleCase($id);
    }
    if ($a === "cancelSettings") {
        check($owner);
        savePolicy();
    }
    if ($a === "state") {
        if ($me) {
            releaseDue();
        }
        $policy = cancellationPolicy();
        $events = $me ? eventList($role, $uid) : [];
        if ($owner || $role === "delivery") {
            query(
                "DELETE FROM driver_location WHERE recorded < NOW()-INTERVAL 90 SECOND",
            );
        }
        $addresses = [];
        if ($role === "customer") {
            foreach (
                query(
                    "SELECT id,details FROM customer_addresses WHERE customer=? ORDER BY id DESC",
                    $uid,
                )
                as $entry
            ) {
                $addresses[] =
                    ["id" => $entry["id"]] +
                    json_decode($entry["details"], true);
            }
        }
        $customers = $owner
            ? query(
                "SELECT id,name,email,role,active FROM users WHERE role IN ('customer','guest') ORDER BY id DESC",
            )->fetchAll()
            : [];
        $archive = $owner
            ? query(
                "SELECT id,'variant' kind,name label,pack,category,archived_at FROM products WHERE archived_at IS NOT NULL UNION ALL SELECT id,kind,label,NULL,NULL,archived_at FROM catalog_master WHERE archived_at IS NOT NULL ORDER BY archived_at DESC",
            )->fetchAll()
            : [];
        $products =
            $portal === "delivery"
                ? []
                : query(
                    "SELECT id,parent,name,category,pack,price,available,details,rich,image,active FROM products WHERE archived_at IS NULL" .
                        ($owner ? "" : " AND active=1") .
                        " ORDER BY id",
                )->fetchAll();
        $masters = $owner
            ? query(
                "SELECT id,kind,label,preferred FROM catalog_master WHERE archived_at IS NULL ORDER BY label",
            )->fetchAll()
            : [];
        foreach ($products as &$p) {
            if ($owner) {
                [$p["amount"], $p["unit"]] = packParts($p["pack"]);
            }
            $p["details"] = $p["rich"]
                ? cleanDescription($p["details"])
                : nl2br(
                    htmlspecialchars(
                        $p["details"],
                        ENT_QUOTES | ENT_SUBSTITUTE,
                        "UTF-8",
                    ),
                    false,
                );
        }
        unset($p);
        $timingPolicy = timingPolicy();
        $serverNow = time();
        $collection = deliveryOptions();
        if (!$owner && $role !== "delivery") {
            unset($collection["instructions"]);
        }
        $customerCode =
            $portal === "shop"
                ? ",(SELECT code FROM delivery_codes WHERE order_id=o.id AND o.status='Out for delivery') AS delivery_code"
                : "";
        $runs = $me ? orderRuns($role, $uid) : [];
        $orders = $me
            ? query(
                "SELECT o.*,TIMESTAMPDIFF(SECOND,o.created,NOW()) age_seconds,u.name AS driver$customerCode FROM orders o LEFT JOIN users u ON u.id=o.rider WHERE " .
                    ($owner
                        ? "1"
                        : ($role === "delivery"
                                ? "o.status IN ('Ready','Out for delivery','Delivered','Cancelled','Delivery failed','Scheduled') AND o.rider="
                                : "o.customer=") . (int) $uid) .
                    " ORDER BY o.id DESC",
            )->fetchAll()
            : [];
        foreach ($orders as &$entry) {
            $entry["timing"] = json_decode($entry["timing"] ?? "null", true);
            if ($owner) {
                $entry["checkpoint"] = currentCheckpoint($entry);
            }
            $entry["work"] = workLines($entry);
            $entry["can_cancel"] = customerCancel($entry, $policy);
            if ($role === "delivery") {
                unset($entry["refund_ref"]);
            }
            if ($role === "delivery") {
                unset($entry["upi_ref"], $entry["upi_details"]);
            }
            $entry["destination"] = $entry["destination"]
                ? json_decode($entry["destination"], true)
                : null;
        }
        unset($entry);
        if (!$owner) {
            foreach ($orders as &$row) {
                unset($row["gateway"], $row["payment"]);
                if (
                    $role === "delivery" &&
                    !in_array($row["status"], ["Ready", "Out for delivery"])
                ) {
                    $row["phone"] = "";
                    $row["address"] = "";
                    $row["destination"] = null;
                }
            }
            unset($row);
        }
        $riders = $owner
            ? query(
                "SELECT id,name,email,active FROM users WHERE role='delivery'",
            )->fetchAll()
            : [];
        $mailReady = (bool) one("SELECT id FROM settings WHERE id=7");
        $smtp = $owner && $mailReady ? smtpSettings() : [];
        unset($smtp["password"]);
        $sitePages = publicPolicies($db);
        $rows = bannerRows($settings);
        $settings["banners"] = $owner
            ? $rows
            : array_values(array_filter($rows, fn($row) => $row["visible"]));
        $shopOpen = localSetup() || $sitePages["published"];
        $localLogin = localSetup();
        $firstUse =
            !$me &&
            (bool) one(
                "SELECT id FROM users WHERE email IS NULL AND role=? AND active=1",
                $portal === "shop" ? "customer" : $portal,
            );
        $needsKey = $firstUse && !localSetup();
        $driverPreference = $owner
            ? query("SELECT data FROM settings WHERE id=6")->fetchColumn()
            : false;
        $driverPreference =
            $driverPreference === false ? "auto" : (int) $driverPreference;
        $activeDrivers = array_column(
            array_filter($riders, fn($r) => $r["active"]),
            "id",
        );
        $defaultRider =
            $driverPreference === "auto"
                ? (count($activeDrivers) === 1
                    ? $activeDrivers[0]
                    : null)
                : (in_array($driverPreference, $activeDrivers, true)
                    ? $driverPreference
                    : null);
        send(
            commerceState($owner, $me ? $uid : 0, $role) +
                compact(
                    "sitePages",
                    "mailReady",
                    "smtp",
                    "firstUse",
                    "localLogin",
                    "needsKey",
                    "driverPreference",
                    "defaultRider",
                    "gateway",
                    "collection",
                    "timingPolicy",
                    "serverNow",
                    "runs",
                    "events",
                    "policy",
                    "masters",
                    "addresses",
                    "archive",
                    "customers",
                    "shopOpen",
                    "me",
                    "settings",
                    "products",
                    "orders",
                    "riders",
                    "online",
                ),
        );
    }
    if ($a === "logout") {
        if ($role === "delivery") {
            query("DELETE FROM driver_location WHERE rider=?", $uid);
        }
        $_SESSION = ["token" => bin2hex(random_bytes(24))];
        session_regenerate_id(true);
        send();
    }
    if (
        in_array(
            $a,
            [
                "login",
                "verify",
                "confirmEmail",
                "register",
                "account",
                "setup",
                "rider",
                "reset",
                "smtp",
            ],
            true,
        )
    ) {
        handleAuth($a);
    }
    if ($a === "policies") {
        check($owner);
        savePolicies();
    }
    check($me || ($a === "checkout" && !$uid));
    if ($a === "address" || $a === "removeAddress") {
        check($role === "customer");
        if ($a === "removeAddress") {
            query(
                "DELETE FROM customer_addresses WHERE customer=? AND id=?",
                $uid,
                $id,
            );
        } else {
            writeAddress($uid, $id, destination($settings));
        }
        send();
    }
    if ($a === "reconcile") {
        check($owner);
        $o = one(
            "SELECT *,created<NOW()-INTERVAL 30 MINUTE AS stale FROM orders WHERE id=? AND status='Awaiting payment'",
            $id,
        );
        check($o, "Refresh orders.");
        useGateway(orderMode($o));
        $payments = razor(
            "orders/" . rawurlencode($o["gateway"]) . "/payments",
        )["items"];
        foreach ($payments as $p) {
            if ($p["status"] === "captured") {
                capture($p);
                send();
            }
        }
        foreach ($payments as $p) {
            check(
                in_array($p["status"], ["failed", "refunded"]),
                "Payment still in progress. Check the payment in Razorpay.",
            );
        }
        check(
            $o["stale"],
            "Wait at least 30 minutes before expiring an order.",
        );
        $db->beginTransaction();
        check(
            query(
                "UPDATE orders SET status='Expired' WHERE id=? AND status='Awaiting payment'",
                $id,
            )->rowCount(),
            "Payment status changed. Refresh orders.",
        );

        $db->commit();
        send();
    }
    if ($a === "checkout") {
        check(
            localSetup() || publicPolicies($db)["published"],
            "Online orders will open after the shop confirms its business details.",
        );
        check($portal === "shop");
        $source = "checkout:" . $_SERVER["REMOTE_ADDR"];
        query("DELETE FROM attempts WHERE stamp<NOW()-INTERVAL 10 MINUTE");
        check(
            one("SELECT COUNT(*) n FROM attempts WHERE ip=?", $source)["n"] <
                40,
            "Too many checkout attempts. Please try again later.",
        );
        query("INSERT INTO attempts(ip) VALUES(?)", $source);
        check(in_array($role, ["customer", "guest"]));
        $destination = destination($settings);
        $phone = $destination["phone"];
        $method = field("method");
        $isGateway =
            $online &&
            $method === ($mode === "test" ? "Razorpay Test" : "Razorpay");
        check(
            ($method === "COD" && $cod) ||
                ($method === "UPI" && $manual) ||
                $isGateway,
            "Payment options changed. Refresh checkout.",
        );
        if ($isGateway) {
            useGateway($mode);
        }
        $cart = json_decode(field("cart", 5000), true);
        check(is_array($cart) && count($cart), "Empty cart");
        ksort($cart);
        $db->beginTransaction();
        if ($uid) {
            check(
                one(
                    "SELECT id FROM users WHERE id=? AND active=1 FOR UPDATE",
                    $uid,
                ),
                "Account unavailable.",
            );
        }
        check(
            !one(
                "SELECT customer FROM customer_blocks WHERE phone=? LIMIT 1",
                $phone,
            ),
            "Ordering is unavailable for this phone number. Contact the store.",
        );
        if (!$uid) {
            query(
                "INSERT INTO users(name,role,active) VALUES(?, 'guest', 1)",
                field("recipient"),
            );
            $uid = (int) $db->lastInsertId();
        }
        if ($isGateway) {
            one("SELECT id FROM users WHERE id=? FOR UPDATE", $uid);
            check(
                !one(
                    "SELECT id FROM orders WHERE customer=? AND status='Awaiting payment'",
                    $uid,
                ),
                "Finish your pending payment in My orders first.",
            );
        }
        $total = 0;
        $items = [];
        foreach ($cart as $pid => $qty) {
            $qty = number($qty, 1, 50);
            $p = one(
                "SELECT * FROM products WHERE id=? AND archived_at IS NULL AND active=1 FOR UPDATE",
                number($pid, 1, 2147483647),
            );
            check(
                $p && $p["available"],
                "This pack is out of stock. Refresh the shop to update your cart.",
            );

            $total += $qty * $p["price"];
            $items[] = [
                "id" => $pid,
                "name" => $p["name"],
                "pack" => $p["pack"],
                "category" => $p["category"],
                "price" => $p["price"],
                "qty" => $qty,
            ];
        }
        $fee = $total >= $settings["free"] ? 0 : $settings["fee"];
        $total += $fee;
        check(
            $total == (int) field("total"),
            "Prices changed. Refresh before ordering.",
        );
        if ($role === "customer" && isset($_POST["save_address"])) {
            writeAddress($uid, 0, $destination);
        }
        query(
            "INSERT INTO orders(customer,recipient,phone,address,destination,items,fee,total,method,status) VALUES(?,?,?,?,?,?,?,?,?,?)",
            $uid,
            field("recipient"),
            $phone,
            addressLine($destination),
            json_encode($destination, JSON_THROW_ON_ERROR),
            json_encode($items),
            $fee,
            $total,
            $method,
            $method === "COD"
                ? "Placed"
                : ($method === "UPI"
                    ? "UPI pending"
                    : "Awaiting payment"),
        );
        $id = (int) $db->lastInsertId();
        writeTiming(
            $id,
            initialTiming(
                timingPolicy(),
                (int) one(
                    "SELECT UNIX_TIMESTAMP(created) ts FROM orders WHERE id=?",
                    $id,
                )["ts"],
            ),
        );
        if ($method === "UPI") {
            query(
                "UPDATE orders SET upi_details=? WHERE id=?",
                json_encode($upi),
                $id,
            );
        }
        if ($isGateway) {
            $r = razor("orders", [
                "amount" => $total * 100,
                "currency" => "INR",
                "receipt" => "order_" . $id,
            ]);
            query("UPDATE orders SET gateway=? WHERE id=?", $r["id"], $id);
        }
        if ($method === "COD") {
            notifyOrder(
                $id,
                "placed",
                "Order confirmed",
                "Pay on delivery · ₹" . $total,
            );
        }
        if ($method === "UPI") {
            notifyOrder($id, "payment", "UPI payment pending", "₹" . $total);
        }
        $db->commit();
        $_SESSION["uid"] = $uid;
        if ($role === "guest") {
            $_SESSION["storeGuest"] = true;
        }
        send(["id" => $id]);
    }
    if ($a === "pay" || $a === "confirm") {
        $o = one(
            "SELECT * FROM orders WHERE id=? AND customer=? AND method IN ('Razorpay','Razorpay Test')",
            $id,
            $uid,
        );
        check($o);
        check(
            $mode === orderMode($o),
            "Payment mode changed. Contact the shop.",
        );
        useGateway(orderMode($o));
        if ($a === "pay") {
            check(!$o["paid"] && $o["status"] === "Awaiting payment");
            send([
                "order_id" => $o["gateway"],
                "key" => $c["key"],
                "amount" => $o["total"] * 100,
            ]);
        }
        $pid = field("razorpay_payment_id");
        check(
            $online &&
                hash_equals(
                    hash_hmac(
                        "sha256",
                        $o["gateway"] . "|" . $pid,
                        $c["secret"],
                    ),
                    field("razorpay_signature"),
                ),
            "Invalid payment signature",
        );
        $p = razor("payments/" . rawurlencode($pid));
        check($p["order_id"] === $o["gateway"]);
        capture($p);
        send();
    }
    if ($a === "pickupLoad" || $a === "moveAtStop") {
        check($role === "delivery");
        if ($a === "pickupLoad") {
            pickupLoad();
        }
        moveAtStop($id);
    }
    if ($a === "status") {
        $db->beginTransaction();
        $o = one("SELECT * FROM orders WHERE id=? FOR UPDATE", $id);
        check($o);
        dispatchOrder($o, field("status"));
    }
    if (in_array($a, ["upiReference", "upiConfirm"], true)) {
        manualPayment($a, $id);
    }
    check($owner);
    if ($a === "kitchen") {
        kitchenBatch();
    }
    if ($a === "settleRun") {
        check(
            query(
                "UPDATE delivery_runs SET settled_at=NOW() WHERE id=? AND collection_method='Cash' AND settled_at IS NULL",
                $id,
            )->rowCount() === 1,
            "Receipt already recorded or unavailable.",
        );
        send();
    }
    if ($a === "archive") {
        archiveEntry($id);
    }
    if ($a === "block") {
        customerBlock($id);
    }
    if ($a === "payments") {
        savePayments();
    }
    if ($a === "settle") {
        check(
            query(
                "UPDATE orders SET settled_at=NOW() WHERE id=? AND run_no=0 AND method='COD' AND paid=1 AND status='Delivered' AND COALESCE(collection_method,'Cash')='Cash' AND settled_at IS NULL AND rider IS NOT NULL",
                $id,
            )->rowCount() === 1,
            "This collection is unavailable or already recorded.",
        );
        send();
    }
    if ($a === "defaultDriver") {
        $choice = field("driverPreference");
        $db->beginTransaction();
        if ($choice === "auto") {
            query("DELETE FROM settings WHERE id=6");
        } else {
            $driver = number($choice, 0, 2147483647);
            if ($driver) {
                checkDriver($driver);
            }
            query(
                "INSERT INTO settings(id,data) VALUES(6,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
                $driver,
            );
        }
        $db->commit();
        send();
    }
    if ($a === "editDriver") {
        editDriver($id);
    }
    if ($a === "reassignAll") {
        transferDriverOrders($id);
    }
    if ($a === "deleteDriver") {
        $db->beginTransaction();
        check(
            one(
                "SELECT id FROM users WHERE id=? AND role='delivery' FOR UPDATE",
                $id,
            ),
            "Driver no longer on the team.",
        );
        $assigned = one(
            "SELECT id FROM orders WHERE rider=? AND status IN ('Placed','Preparing','Ready','Out for delivery','Scheduled','Cancellation requested') LIMIT 1 FOR UPDATE",
            $id,
        );
        check(
            !$assigned,
            "Resolve open order #" .
                ($assigned["id"] ?? "") .
                " before deleting this driver.",
        );
        // Historical orders and delivery_runs join this user by ID, regardless of role.
        query(
            "UPDATE users SET active=0,role='archived_delivery',pass=NULL,code=NULL,expires=NULL WHERE id=?",
            $id,
        );
        query("DELETE FROM driver_location WHERE rider=?", $id);
        query("DELETE FROM shop_devices WHERE user_id=?", $id);
        query(
            "UPDATE settings SET data='0' WHERE id=6 AND data=?",
            (string) $id,
        );
        $db->commit();
        send();
    }
    if ($a === "toggle") {
        $db->beginTransaction();
        query(
            "UPDATE users SET active=1-active WHERE role='delivery' AND id=? AND NOT EXISTS(SELECT 1 FROM orders WHERE rider=? AND status IN ('Ready','Out for delivery','Scheduled'))",
            $id,
            $id,
        )->rowCount() or check(false, "Reassign or finish deliveries first");
        query(
            "UPDATE settings SET data='0' WHERE id=6 AND data=?",
            (string) $id,
        );
        $db->commit();
        send();
    }
    if ($a === "pickupRules" || $a === "collectionRules") {
        $db->beginTransaction();
        saveDeliveryOptions($a);
        $db->commit();
        send();
    }
    if (in_array($a, ["appearance", "areas", "banners"], true)) {
        // Read the latest shared row under lock so a separate form cannot undo another save.
        $db->beginTransaction();
        $settings = json_decode(
            one("SELECT data FROM settings WHERE id=1 FOR UPDATE")["data"],
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        if ($a === "banners") {
            saveBanners($settings);
        } elseif ($a === "areas") {
            $codes = array_unique(
                preg_split(
                    "/[\s,]+/",
                    field("pins", 2500),
                    -1,
                    PREG_SPLIT_NO_EMPTY,
                ),
            );
            check(count($codes) > 0, "Enter at least one PIN code.");
            foreach ($codes as $code) {
                check(
                    preg_match('/^[1-9][0-9]{5}$/D', $code),
                    "Use six-digit PIN codes separated by commas or new lines.",
                );
            }
            $settings["pins"] = implode(",", $codes);
            foreach (["fee", "free"] as $key) {
                $settings[$key] = number(field($key));
            }
        } else {
            $settings["hideBrand"] = isset($_POST["hideBrand"]);
            $settings["logoSize"] = field("logoSize");
            check(
                in_array(
                    $settings["logoSize"],
                    ["compact", "auto", "large"],
                    true,
                ),
                "Choose a logo size.",
            );
            $settings["brand"] = field("brand", 2500, false);
            foreach (["color", "accent", "background"] as $key) {
                $value = field($key);
                check(
                    preg_match('/^#[a-f0-9]{6}$/i', $value),
                    "Choose a valid colour.",
                );
                $settings[$key] = $value;
            }
            $settings["logo"] = isset($_POST["remove_logo"])
                ? ""
                : photo("logo", $settings["logo"]);
        }
        query(
            "UPDATE settings SET data=? WHERE id=1",
            json_encode($settings, JSON_THROW_ON_ERROR),
        );
        $db->commit();
        send();
    }
    if ($a === "master") {
        masterSave($id);
    }
    if ($a === "availability") {
        saveAvailability($id);
    }
    if ($a === "product") {
        saveProduct($id);
    }
    check(false);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    if ($callback) {
        header("Location: ./#orders", true, 303);
        exit();
    }
    http_response_code(400);
    if (!($e instanceof DomainException)) {
        error_log($e->getMessage());
    }
    send([
        "error" =>
            $e instanceof DomainException
                ? $e->getMessage()
                : "Unable to save. Check server configuration or try again.",
    ]);
}
