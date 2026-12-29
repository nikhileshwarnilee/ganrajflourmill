<?php
if (!defined("STORE_API")) {
    http_response_code(404);
    exit();
}
function commerceOption($id, $defaults = [])
{
    $raw = one("SELECT data FROM settings WHERE id=?", $id);
    return ($raw ? json_decode($raw["data"], true) : []) + $defaults;
}
function writeCommerceOption($id, $value)
{
    query(
        "INSERT INTO settings(id,data) VALUES(?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        $id,
        json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
    );
}
function invoiceOptions()
{
    return commerceOption(9, [
        "auto" => true,
        "customerAccess" => "download",
        "showLogo" => true,
        "prefix" => "INV",
        "gst" => false,
        "tax" => "0",
        "feeTax" => "0",
        "footer" =>
            "Thank you for shopping with us. Please keep your invoice for order enquiries.",
    ]);
}
function taxRate($name)
{
    $rate = field($name, 5);
    check(
        preg_match('/^\d{1,2}(\.\d{1,2})?$/D', $rate),
        "Enter a percentage from 0 to 99.99.",
    );
    return $rate;
}
function saveInvoiceOptions()
{
    global $db;
    $prefix = strtoupper(field("prefix", 8));
    check(
        preg_match('/^[A-Z0-9-]+$/D', $prefix),
        "Use letters, numbers or hyphens in the prefix.",
    );
    $gst = isset($_POST["gst"]);
    if ($gst) {
        check(
            !empty(publicPolicies($db)["gst"]),
            "Save your GSTIN in Business details & policies first.",
        );
    }
    $access = field("customerAccess", 12);
    check(in_array($access, ["off", "view", "download"], true));
    writeCommerceOption(9, [
        "customerAccess" => $access,
        "auto" => isset($_POST["auto"]),
        "showLogo" => isset($_POST["showLogo"]),
        "prefix" => $prefix,
        "gst" => $gst,
        "tax" => taxRate("tax"),
        "feeTax" => taxRate("feeTax"),
        "footer" => field("footer", 500, false),
    ]);
    send();
}
function issueInvoice($id, $run, $automatic = true)
{
    global $db;
    $prefs = invoiceOptions();
    if ($automatic && !$prefs["auto"]) {
        return;
    }
    $order = one("SELECT * FROM orders WHERE id=? FOR UPDATE", $id);
    if (
        $automatic &&
        ($order["demo"] || $order["method"] === "Razorpay Test")
    ) {
        return;
    }
    check(
        $order && !$order["demo"] && $order["method"] !== "Razorpay Test",
        "Invoices are only available for real deliveries.",
    );
    $trip = $run
        ? one(
            "SELECT * FROM delivery_runs WHERE id=? AND order_id=?",
            $run,
            $id,
        )
        : null;
    if (!$run && !$order["run_no"] && $order["status"] === "Delivered") {
        $trip = $order;
    }
    check($trip && ($run || $order["paid"]), "Choose a completed delivery.");
    $existing = one(
        "SELECT id FROM shop_invoices WHERE order_id=? AND run_id=?",
        $id,
        $run,
    );
    if ($existing) {
        return $existing["id"];
    }
    $seller = array_intersect_key(
        publicPolicies($db),
        array_flip(["legal", "phone", "address", "email", "gst", "fssai"]),
    );
    $shop = commerceOption(1);
    $number = $prefs["prefix"] . "-" . $id . "-" . $run;
    $document = [
        "seller" => $seller,
        "logo" => $prefs["showLogo"] ? $shop["logo"] ?? "" : "",
        "recipient" => $order["recipient"],
        "address" => $order["address"],
        "phone" => $order["phone"],
        "delivered" => $trip["delivered_at"],
        "method" => $trip["collection_method"] ?: $order["method"],
        "items" => json_decode($trip["items"], true),
        "total" => $trip["total"],
        "fee" => $trip["fee"],
        "footer" => $prefs["footer"],
        "tax" => null,
    ];
    if ($prefs["gst"] && $seller["gst"]) {
        $productTax = round(
            (($trip["total"] - $trip["fee"]) * 100 * $prefs["tax"]) /
                (100 + $prefs["tax"]),
        );
        $feeTax = round(
            ($trip["fee"] * 100 * $prefs["feeTax"]) / (100 + $prefs["feeTax"]),
        );
        $paise = $productTax + $feeTax;
        $document["tax"] = [
            "rate" => $prefs["tax"],
            "feeRate" => $prefs["feeTax"],
            "base" => $trip["total"] * 100 - $paise,
            "cgst" => intdiv($paise, 2),
            "sgst" => $paise - intdiv($paise, 2),
        ];
    }
    query(
        "INSERT INTO shop_invoices(order_id,run_id,number,issued,document) VALUES(?,?,?,NOW(),?)",
        $id,
        $run,
        $number,
        json_encode($document, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
    );
    return (int) $db->lastInsertId();
}
function noticeTypes()
{
    return [
        "placed" => "Order confirmed",
        "payment" => "Payment updates",
        "preparing" => "Preparation started",
        "ready" => "Ready for pickup",
        "dispatch" => "Out for delivery",
        "partial" => "Partial delivery",
        "delivered" => "Delivery completed",
        "failed" => "Delivery failed",
        "retry" => "Rescheduled or ETA changed",
        "cancel" => "Cancellation updates",
        "refund" => "Refund updates",
    ];
}
function noticeOptions()
{
    $all = array_keys(noticeTypes());
    return commerceOption(10, [
        "customer" => $all,
        "owner" => array_values(
            array_diff($all, ["preparing", "ready", "dispatch"]),
        ),
        "customerMail" => false,
        "ownerMail" => false,
        "customerPush" => false,
        "ownerPush" => false,
        "deliveryPush" => false,
    ]);
}
function saveNoticeOptions()
{
    global $me;
    $next = [];
    foreach (["owner", "customer"] as $who) {
        $next[$who] = array_values(
            array_intersect(array_keys(noticeTypes()), $_POST[$who] ?? []),
        );
        foreach (["Mail", "Push"] as $mode) {
            $next[$who . $mode] = isset($_POST[$who . $mode]);
        }
    }
    $next["deliveryPush"] = isset($_POST["deliveryPush"]);
    if ($next["customerPush"] || $next["ownerPush"] || $next["deliveryPush"]) {
        ensurePushKeys($me["email"]);
    }
    writeCommerceOption(10, $next);
    send();
}
function driverAlert($id, $title)
{
    if (!$id) {
        return;
    }
    query(
        "INSERT INTO shop_alerts(user_id,order_id,topic,title,body,created) VALUES(?,0,'assignment',?,'Open My deliveries for your current list.',NOW())",
        $id,
        $title,
    );
    $alert = (int) $GLOBALS["db"]->lastInsertId();
    if (
        noticeOptions()["deliveryPush"] &&
        one("SELECT device FROM shop_devices WHERE user_id=?", $id)
    ) {
        query(
            "INSERT INTO shop_outbox(alert_id,channel,next_try) VALUES(?,'Push',NOW())",
            $alert,
        );
        $GLOBALS["wakeQueue"] = true;
    }
}
function notifyOrder($id, $topic, $title, $extra = "", $only = null)
{
    $o = one(
        "SELECT customer,total,method,demo,status FROM orders WHERE id=?",
        $id,
    );
    if (!$o || $o["demo"] || $o["method"] === "Razorpay Test") {
        return;
    }
    $prefs = noticeOptions();
    $body = "Order #" . $id . ($extra !== "" ? " · " . $extra : "");
    $mailReady = (bool) one("SELECT id FROM settings WHERE id=7");
    foreach (
        query(
            "SELECT id,role,verified,email FROM users WHERE active=1 AND (role='owner' OR (id=? AND role IN ('guest','customer')))",
            $o["customer"],
        )->fetchAll()
        as $u
    ) {
        $who = $u["role"] === "owner" ? "owner" : "customer";
        if (
            ($only && $only !== $who) ||
            !in_array($topic, $prefs[$who], true)
        ) {
            continue;
        }
        query(
            "INSERT INTO shop_alerts(user_id,order_id,topic,title,body,created) VALUES(?,?,?,?,?,NOW())",
            $u["id"],
            $id,
            $topic,
            $title,
            $body,
        );
        $alert = (int) $GLOBALS["db"]->lastInsertId();
        foreach (["Mail", "Push"] as $mode) {
            if (!$prefs[$who . $mode]) {
                continue;
            }
            if (
                $mode === "Mail" &&
                (!$mailReady || !$u["verified"] || !$u["email"])
            ) {
                continue;
            }
            if (
                $mode === "Push" &&
                !one(
                    "SELECT user_id FROM shop_devices WHERE user_id=?",
                    $u["id"],
                )
            ) {
                continue;
            }
            query(
                "INSERT INTO shop_outbox(alert_id,channel,next_try) VALUES(?,?,NOW())",
                $alert,
                $mode,
            );
            $GLOBALS["wakeQueue"] = true;
        }
    }
}
function notifyCase($id, $kind)
{
    if (
        str_starts_with($kind, "Refund") ||
        $kind === "Late UPI credit verified"
    ) {
        $topic = "refund";
    } elseif (str_contains(strtolower($kind), "cancel")) {
        $topic = "cancel";
    } elseif ($kind === "Delivery failed") {
        $topic = "failed";
    } elseif ($kind === "Extra items picked up") {
        $topic = "dispatch";
    } elseif ($kind === "Redelivery scheduled") {
        $topic = "retry";
    } else {
        return;
    }
    $o = one(
        "SELECT refund_due,refund_state,retry_at FROM orders WHERE id=?",
        $id,
    );
    $extra =
        $topic === "retry"
            ? "Retry " . $o["retry_at"] . " IST"
            : ($o["refund_due"]
                ? "Refund ₹" . $o["refund_due"] . " · " . $o["refund_state"]
                : "");
    notifyOrder($id, $topic, $kind, $extra);
}

// Keep subscriptions scoped to the signed-in account. Push messages carry no customer data.
function ensurePushKeys($email)
{
    if (one("SELECT id FROM settings WHERE id=11")) {
        return;
    }
    check(
        filter_var($email, FILTER_VALIDATE_EMAIL),
        "Set an owner contact email first.",
    );
    $opts = [
        "private_key_type" => OPENSSL_KEYTYPE_EC,
        "curve_name" => "prime256v1",
    ];
    if (!empty($GLOBALS["c"]["openssl_config"])) {
        $opts["config"] = $GLOBALS["c"]["openssl_config"];
    }
    $key = openssl_pkey_new($opts);
    check(
        $key && openssl_pkey_export($key, $pem, null, $opts),
        "Configure PHP OpenSSL before enabling device notifications.",
    );
    $ec = openssl_pkey_get_details($key)["ec"];
    $public = rtrim(
        strtr(
            base64_encode(
                chr(4) .
                    str_pad($ec["x"], 32, chr(0), STR_PAD_LEFT) .
                    str_pad($ec["y"], 32, chr(0), STR_PAD_LEFT),
            ),
            "+/",
            "-_",
        ),
        "=",
    );
    query(
        "INSERT IGNORE INTO settings(id,data) VALUES(11,?)",
        sealCredentials([
            "public" => $public,
            "private" => $pem,
            "contact" => "mailto:" . $email,
        ]),
    );
}
function pushKeys()
{
    $row = one("SELECT data FROM settings WHERE id=11");
    return $row ? openCredentials($row["data"]) : [];
}
function pushOrigin($url)
{
    check(
        preg_match(
            '~^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)/[A-Za-z0-9_:/?=.\~%+&-]+$~D',
            $url,
            $match,
        ),
        "Unsupported browser push service.",
    );
    return "https://" . $match[1];
}
function subscriptionEndpoint()
{
    // Support browsers still running the previous page during a deployment.
    if (isset($_POST["endpoint"])) {
        $url = field("endpoint", 3000);
    } else {
        $host = field("provider", 253);
        $resource = field("resource", 3000);
        check(
            preg_match('/^[a-z0-9.-]+$/D', $host) &&
                str_starts_with($resource, "/"),
            "Invalid push subscription.",
        );
        $url = "https://" . $host . $resource;
        check(strlen($url) <= 3000, "Push subscription is too long.");
    }
    pushOrigin($url);
    return $url;
}
function sendDevicePush($user)
{
    check(
        function_exists("curl_init"),
        "Enable PHP cURL on the server to send push notifications.",
    );
    require_once __DIR__ . "/../mailer/php-jwt/src/JWT.php";
    $keys = pushKeys();
    check(
        isset($keys["private"], $keys["public"], $keys["contact"]),
        "Save the notification settings to initialize push.",
    );
    $failure = "";
    $accepted = 0;
    foreach (
        query("SELECT * FROM shop_devices WHERE user_id=?", $user)->fetchAll()
        as $device
    ) {
        $url = $device["endpoint"];
        $token = \Firebase\JWT\JWT::encode(
            [
                "aud" => pushOrigin($url),
                "exp" => time() + 3600,
                "sub" => $keys["contact"],
            ],
            $keys["private"],
            "ES256",
        );
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => "",
            CURLOPT_HTTPHEADER => [
                "TTL: 3600",
                "Content-Length: 0",
                "Authorization: vapid t=" . $token . ", k=" . $keys["public"],
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 4,
            CURLOPT_FOLLOWLOCATION => false,
        ]);
        curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if (in_array($code, [404, 410])) {
            query("DELETE FROM shop_devices WHERE device=?", $device["device"]);
        } elseif ($code < 200 || $code >= 300) {
            $failure = match ($code) {
                0
                    => "The server could not reach the push provider. Check outbound HTTPS on the hosting account.",
                401,
                403
                    => "Push credentials rejected. Turn alerts off and on again on the receiving device.",
                429 => "Push provider is busy. Try again later.",
                default => "Push provider returned HTTP " . $code . ".",
            };
        } else {
            $accepted++;
        }
    }
    check(!$failure, $failure);
    return $accepted;
}
function drainNotices($limit = 8)
{
    $prefs = noticeOptions();
    $brand = commerceOption(1)["brand"] ?: "Shop";
    $jobs = query(
        "SELECT q.id,q.channel,a.user_id,a.title,a.body,a.topic,u.role,u.email,u.verified,u.active FROM shop_outbox q JOIN shop_alerts a ON a.id=q.alert_id JOIN users u ON u.id=a.user_id WHERE q.next_try<=NOW() AND q.attempts<5 ORDER BY q.id LIMIT " .
            (int) $limit,
    )->fetchAll();
    foreach ($jobs as $j) {
        if (
            !query(
                "UPDATE shop_outbox SET next_try=DATE_ADD(NOW(),INTERVAL 5 MINUTE), attempts=attempts+1 WHERE id=? AND next_try<=NOW() AND attempts<5",
                $j["id"],
            )->rowCount()
        ) {
            continue;
        }
        try {
            $who = in_array($j["role"], ["owner", "delivery"])
                ? $j["role"]
                : "customer";
            if (
                $j["active"] &&
                $prefs[$who . $j["channel"]] &&
                ($who === "delivery"
                    ? $j["topic"] === "assignment"
                    : in_array($j["topic"], $prefs[$who], true))
            ) {
                if ($j["channel"] === "Mail" && $j["verified"] && $j["email"]) {
                    $smtp = smtpSettings();
                    check(
                        $smtp && empty($smtp["hostingMail"]),
                        "SMTP unavailable.",
                    );
                    sendStoreMail(
                        $smtp,
                        $j["email"],
                        $brand . " · " . $j["title"],
                        $j["title"] .
                            "\n\n" .
                            $j["body"] .
                            "\n\n" .
                            ($who === "owner"
                                ? "Open Orders in the owner panel for details."
                                : "Open My orders in the shop for the latest details.") .
                            "\n" .
                            $brand,
                    );
                } elseif ($j["channel"] === "Push") {
                    sendDevicePush($j["user_id"]);
                }
            }
            query("DELETE FROM shop_outbox WHERE id=?", $j["id"]);
        } catch (Throwable $e) {
            error_log("Store notification delivery failed for job " . $j["id"]);
        }
    }
}
function inbox($user)
{
    return [
        "newCount" => one(
            "SELECT COUNT(*) n FROM shop_alerts WHERE user_id=? AND seen=0",
            $user,
        )["n"],
        "rows" => query(
            "SELECT id,order_id,title,body,seen,created FROM shop_alerts WHERE user_id=? ORDER BY id DESC LIMIT 100",
            $user,
        )->fetchAll(),
    ];
}
function commerceState($owner, $uid, $role)
{
    $settings = noticeOptions();
    $result = [
        "invoices" => [],
        "inbox" => ["newCount" => 0, "rows" => []],
        "pushKey" => "",
    ];
    if ($uid) {
        $result["deviceIds"] = query(
            "SELECT device FROM shop_devices WHERE user_id=?",
            $uid,
        )->fetchAll(PDO::FETCH_COLUMN);
        $result["inbox"] = inbox($uid);
        if (
            $role !== "delivery" &&
            ($owner || invoiceOptions()["customerAccess"] !== "off")
        ) {
            $result["invoices"] = query(
                "SELECT i.id,i.number,i.order_id,i.run_id,i.issued FROM shop_invoices i JOIN orders o ON o.id=i.order_id WHERE " .
                    ($owner ? "1" : "o.customer=" . (int) $uid) .
                    " ORDER BY i.id DESC",
            )->fetchAll();
        }
        if (
            $settings[
                $role === "delivery"
                    ? "deliveryPush"
                    : ($owner
                        ? "ownerPush"
                        : "customerPush")
            ]
        ) {
            try {
                $result["pushKey"] = pushKeys()["public"] ?? "";
            } catch (Throwable $e) {
                error_log("Store push configuration unavailable");
            }
        }
    }
    if ($owner) {
        $result["invoiceSettings"] = invoiceOptions();
        $result["noticeSettings"] = $settings;
        $result["pushTargets"] = query(
            "SELECT u.id,u.name,u.role,COUNT(*) devices FROM shop_devices d JOIN users u ON u.id=d.user_id WHERE u.active=1 AND u.role IN ('owner','delivery','customer') GROUP BY u.id,u.name,u.role ORDER BY u.name",
        )->fetchAll();
        $result["topics"] = noticeTypes();
        $result["queue"] = one(
            "SELECT COUNT(*) pending,COALESCE(SUM(attempts>=5),0) failed FROM shop_outbox",
        );
    }
    return $result;
}
function commerceActions($a, $id)
{
    global $db, $uid, $owner, $role, $me;
    if ($owner) {
        if ($a === "testPush") {
            $target = one(
                "SELECT role FROM users WHERE id=? AND active=1 AND role IN ('owner','delivery','customer')",
                $id,
            );
            check(
                $target && noticeOptions()[$target["role"] . "Push"],
                "Enable and save alerts for this panel first.",
            );
            check(
                one("SELECT device FROM shop_devices WHERE user_id=?", $id),
                "No subscribed device for this account.",
            );
            authLimit("test-push:" . $uid, 12);
            query(
                "INSERT INTO shop_alerts(user_id,order_id,topic,title,body,created) VALUES(?,0,'test','Test notification','Your store sent a test. No order has changed.',NOW())",
                $id,
            );
            $accepted = sendDevicePush($id);
            check(
                $accepted,
                "Subscription expired. Enable alerts on the device again.",
            );
            send(["accepted" => $accepted]);
        }
        if ($a === "invoiceSettings") {
            saveInvoiceOptions();
        }
        if ($a === "noticeSettings") {
            saveNoticeOptions();
        }
        if ($a === "retryNotices") {
            query(
                "UPDATE shop_outbox SET attempts=0,next_try=NOW() WHERE attempts>=5",
            );
            $GLOBALS["wakeQueue"] = true;
            send();
        }
        if ($a === "issueInvoice") {
            $db->beginTransaction();
            $invoice = issueInvoice(
                $id,
                number(field("run"), 0, 2147483647),
                false,
            );
            $db->commit();
            send(["invoice" => $invoice]);
        }
    }
    if (!$me) {
        return;
    }
    if ($a === "invoice") {
        check($role !== "delivery");
        $access = invoiceOptions()["customerAccess"];
        check($owner || $access !== "off", "Invoice unavailable.");
        $row = one(
            "SELECT i.* FROM shop_invoices i JOIN orders o ON i.order_id=o.id WHERE i.id=? AND (o.customer=? OR ?=1)",
            $id,
            $uid,
            (int) $owner,
        );
        check($row, "Invoice unavailable.");
        $row["canDownload"] = $owner || $access === "download";
        $row["document"] = json_decode($row["document"], true);
        send($row);
    }
    if ($a === "inbox") {
        send(inbox($uid));
    }
    if ($a === "readOrderAlerts") {
        query(
            "UPDATE shop_alerts SET seen=1 WHERE user_id=? AND order_id=? AND id<=?",
            $uid,
            $id,
            number(field("through"), 1, PHP_INT_MAX),
        );
        send(inbox($uid));
    }
    if ($a === "readAlerts") {
        query(
            "UPDATE shop_alerts SET seen=1 WHERE user_id=? AND id<=?",
            $uid,
            $id,
        );
        send(inbox($uid));
    }
    if ($a === "deviceStatus") {
        send([
            "subscribed" => (bool) one(
                "SELECT device FROM shop_devices WHERE device=? AND user_id=?",
                hash("sha256", field("endpoint", 3000)),
                $uid,
            ),
        ]);
    }
    if ($a === "subscribe" || $a === "unsubscribe") {
        $url = subscriptionEndpoint();
        $device = hash("sha256", $url);
        if ($a === "unsubscribe") {
            query(
                "DELETE FROM shop_devices WHERE device=? AND user_id=?",
                $device,
                $uid,
            );
        } else {
            check(
                noticeOptions()[
                    $role === "delivery"
                        ? "deliveryPush"
                        : ($owner
                            ? "ownerPush"
                            : "customerPush")
                ],
            );
            check(
                one(
                    "SELECT COUNT(*) n FROM shop_devices WHERE user_id=? AND device<>?",
                    $uid,
                    $device,
                )["n"] < 6,
                "Device limit reached.",
            );
            query(
                "INSERT INTO shop_devices(device,user_id,endpoint) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)",
                $device,
                $uid,
                $url,
            );
        }
        send(["device" => $device]);
    }
}
