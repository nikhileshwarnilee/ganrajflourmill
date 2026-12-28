<?php
// Only the API includes this module. Payment credentials never enter the public store settings.
function paymentKey()
{
    global $c;
    $key = base64_decode($c["payment_key"] ?? "", true);
    check(
        $key !== false && strlen($key) === 32,
        "Configure a payment storage key in config.php first.",
    );
    return $key;
}
function sealCredentials($secrets, $key = null)
{
    $nonce = random_bytes(12);
    $cipher = openssl_encrypt(
        json_encode($secrets, JSON_THROW_ON_ERROR),
        "aes-256-gcm",
        $key ?? paymentKey(),
        OPENSSL_RAW_DATA,
        $nonce,
        $tag,
    );
    check($cipher !== false, "Could not protect payment settings.");
    return base64_encode($nonce . $tag . $cipher);
}
function credentials($mode)
{
    global $paymentConfig, $c;
    $value = $paymentConfig[$mode] ?? "";
    if (!$value) {
        if (
            str_starts_with($c["key"] ?? "", "rzp_" . $mode . "_") &&
            !empty($c["secret"])
        ) {
            return array_intersect_key(
                $c,
                array_flip(["key", "secret", "webhook"]),
            );
        }
        return null;
    }
    return openCredentials($value);
}
function openCredentials($value, $key = null)
{
    $raw = base64_decode($value, true);
    check(
        $raw !== false && strlen($raw) > 28,
        "Stored credentials are incomplete.",
    );
    $json = openssl_decrypt(
        substr($raw, 28),
        "aes-256-gcm",
        $key ?? paymentKey(),
        OPENSSL_RAW_DATA,
        substr($raw, 0, 12),
        substr($raw, 12, 16),
    );
    check(
        $json !== false,
        "Cannot open encrypted settings. Check the payment storage key.",
    );
    return json_decode($json, true, 512, JSON_THROW_ON_ERROR);
}
function useGateway($mode)
{
    global $c;
    $keys = credentials($mode);
    check($keys, "Payment credentials are missing.");
    foreach ($keys as $field => $value) {
        $c[$field] = $value;
    }
}
function orderMode($o)
{
    return $o["method"] === "Razorpay Test" ? "test" : "live";
}
function savePayments()
{
    global $paymentConfig, $db;
    $mode = field("mode");
    check(
        in_array($mode, ["off", "test", "live"], true),
        "Invalid payment mode.",
    );
    $paymentConfig["cod"] = isset($_POST["cod"]);
    check(
        $paymentConfig["cod"] || $mode === "live",
        "Keep cash on delivery enabled unless live online payments are available.",
    );
    $paymentConfig["mode"] = $mode;
    $upiId = field("upiId", 100, false);
    $phone = field("upiPhone", 10, false);
    check(
        !$upiId ||
            preg_match('/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/D', $upiId),
        "Enter a valid UPI ID.",
    );
    check(
        !$phone || preg_match('/^[6-9][0-9]{9}$/D', $phone),
        "Use a 10-digit UPI mobile number.",
    );
    $old = $paymentConfig["upi"] ?? [];
    check(
        empty($old["qr"]) ||
            isset($_POST["clearQr"]) ||
            ($_FILES["upiQr"]["error"] ?? 4) !== 4 ||
            ($upiId === ($old["upiId"] ?? "") &&
                $phone === ($old["phone"] ?? "")),
        "Replace or remove the old QR image when changing your UPI details.",
    );
    $qr = photo(
        "upiQr",
        isset($_POST["clearQr"]) ? "" : $paymentConfig["upi"]["qr"] ?? "",
    );
    $paymentConfig["upi"] = compact("upiId", "phone", "qr");
    if (in_array($mode, ["test", "live"], true)) {
        $key = field("key", 100, false);
        $secret = field("secret", 255, false);
        $webhook = field("webhook", 255, false);
        if ($key || $secret || $webhook) {
            check(
                str_starts_with($key, "rzp_" . $mode . "_") && $secret,
                "Provide a matching Razorpay key ID and secret.",
            );
            check(
                $mode !== "live" || $webhook,
                "Enter the live webhook secret.",
            );
            check(
                !one(
                    "SELECT id FROM orders WHERE method=? AND status='Awaiting payment' LIMIT 1",
                    $mode === "test" ? "Razorpay Test" : "Razorpay",
                ),
                "Resolve pending payments before replacing keys.",
            );
            $paymentConfig[$mode] = sealCredentials(
                compact("key", "secret", "webhook"),
            );
        }
        check(
            credentials($mode),
            "Enter Razorpay credentials to enable this mode.",
        );
        if ($mode === "live") {
            check(
                !empty($_SERVER["HTTPS"]) &&
                    $_SERVER["HTTPS"] !== "off" &&
                    empty($GLOBALS["c"]["local_setup"]),
                "Live payments require HTTPS with local setup disabled.",
            );
            check(
                !empty(credentials("live")["webhook"]),
                "Configure a live webhook secret.",
            );
        }
    }
    query(
        "INSERT INTO settings(id,data) VALUES(2,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        json_encode($paymentConfig, JSON_THROW_ON_ERROR),
    );
    send();
}
