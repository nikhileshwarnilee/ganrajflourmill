<?php
require_once __DIR__ . "/workflow.php";
function fulfillmentSetup($db)
{
    if (
        !$db
            ->query("SHOW COLUMNS FROM orders LIKE 'collection_method'")
            ->fetch()
    ) {
        $db->exec(
            "ALTER TABLE orders ADD collection_method VARCHAR(24) NULL, ADD proof_count TINYINT NOT NULL DEFAULT 0, ADD otp_policy VARCHAR(12) NOT NULL DEFAULT 'Off', ADD otp_verified BOOLEAN NOT NULL DEFAULT 0",
        );
    }
    $db->exec("CREATE TABLE IF NOT EXISTS delivery_codes(order_id INT PRIMARY KEY, code CHAR(6) NOT NULL, failures INT DEFAULT 0, last_failure DATETIME NULL) ENGINE=InnoDB;
 CREATE TABLE IF NOT EXISTS delivery_proofs(order_id INT, slot TINYINT, mime VARCHAR(24) NOT NULL, image MEDIUMBLOB NOT NULL, PRIMARY KEY(order_id,slot)) ENGINE=InnoDB;");
    workflowSetup($db);
}
function deliveryOptions()
{
    return json_decode(
        one("SELECT data FROM settings WHERE id=3")["data"] ?? "{}",
        true,
    ) + [
        "otp" => "Optional",
        "dispatch" => "full",
        "methods" => ["Cash"],
        "instructions" => "",
        "proof" => false,
    ];
}
function saveDeliveryOptions($section)
{
    one("SELECT id FROM settings WHERE id=3 FOR UPDATE");
    $options = deliveryOptions();
    if ($section === "pickupRules") {
        $dispatch = field("dispatchPolicy");
        check(in_array($dispatch, ["full", "split", "both"], true));
        $otp = field("otpPolicy");
        check(
            in_array($otp, ["Off", "Optional", "Required"], true),
            "Choose a delivery OTP policy.",
        );
        if ($dispatch !== $options["dispatch"]) {
            updatePolicy($dispatch);
        }
        $options["dispatch"] = $dispatch;
        $options["otp"] = $otp;
    } else {
        $methods = array_values(
            array_filter(
                ["Cash", "UPI", "Card"],
                fn($key) => isset($_POST["accept" . $key]),
            ),
        );
        check($methods, "Enable at least one collection method.");
        $options["methods"] = $methods;
        $options["instructions"] = field("instructions", 500, false);
        $options["proof"] = isset($_POST["requireProof"]);
    }
    query(
        "INSERT INTO settings(id,data) VALUES(3,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        json_encode($options, JSON_THROW_ON_ERROR),
    );
}
function serveProof()
{
    $file = one(
        "SELECT mime,image FROM delivery_proofs WHERE order_id=? AND run_id=? AND slot=?",
        (int) ($_GET["id"] ?? 0),
        (int) ($_GET["run"] ?? 0),
        (int) ($_GET["slot"] ?? 0),
    );
    check($file, "Image unavailable.");
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header("Cross-Origin-Resource-Policy: same-origin");
    header("Content-Type: " . $file["mime"]);
    echo $file["image"];
    exit();
}
function deliveryProofs($cod, $required)
{
    $files = $_FILES["proof"] ?? [];
    $images = [];
    check(!$files || is_array($files["error"]), "Choose payment photos again.");
    foreach ($files["error"] ?? [] as $i => $error) {
        if ($error === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        check(
            $cod && count($images) < 3,
            "Attach up to three photos for COD only.",
        );
        $path = $files["tmp_name"][$i];
        check(
            $error === UPLOAD_ERR_OK &&
                is_uploaded_file($path) &&
                filesize($path) <= 2097152,
            "Choose an image up to 2 MB per photo.",
        );
        $info = @getimagesize($path);
        check(
            $info &&
                in_array(
                    $info[2],
                    [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP],
                    true,
                ) &&
                $info[0] * $info[1] <= 25000000,
            "Use a JPG, PNG or WebP photo up to 25 megapixels.",
        );
        $bytes = file_get_contents($path);
        check($bytes !== false, "Upload failed. Choose photos again.");
        $images[] = [$info["mime"], $bytes];
    }
    check(
        !$cod || !$required || $images,
        "Attach payment proof to complete delivery.",
    );
    return $images;
}
function confirmHandover($o, $to)
{
    global $db;
    $id = $o["id"];
    $options = deliveryOptions();
    if ($to === "Out for delivery") {
        query(
            "UPDATE orders SET otp_policy=? WHERE id=?",
            $options["otp"],
            $id,
        );
        if ($options["otp"] !== "Off") {
            query(
                "INSERT INTO delivery_codes(order_id,code) VALUES(?,?)",
                $id,
                (string) random_int(100000, 999999),
            );
        }
        return;
    }
    $cod = $o["method"] === "COD";
    $method = $cod ? field("collection", 24, false) : null;
    check(
        !$cod || in_array($method, $options["methods"], true),
        "Choose an enabled collection method. Refresh if the choices changed.",
    );
    check($cod || $o["paid"], "Prepayment has not been confirmed.");
    $images = deliveryProofs($cod, $options["proof"]);
    $otp = field("deliveryCode", 6, false);
    check(
        $otp !== "" || $o["otp_policy"] !== "Required",
        "Ask the customer for the delivery OTP.",
    );
    if ($otp !== "") {
        $row = one(
            "SELECT *,last_failure>NOW()-INTERVAL 10 MINUTE AS recent FROM delivery_codes WHERE order_id=? FOR UPDATE",
            $id,
        );
        check(
            $row && (!$row["recent"] || $row["failures"] < 5),
            "OTP verification locked. Try again in 10 minutes.",
        );
        if (!hash_equals($row["code"], $otp)) {
            query(
                "UPDATE delivery_codes SET failures=?,last_failure=NOW() WHERE order_id=?",
                $row["recent"] ? $row["failures"] + 1 : 1,
                $id,
            );
            // Only the failed attempt is persisted. No payment or status change has been made.
            $db->commit();
            check(
                false,
                "Incorrect delivery OTP. Check the customer's order page.",
            );
        }
    }
    foreach ($images as $i => [$mime, $bytes]) {
        query(
            "INSERT INTO delivery_proofs(order_id,slot,mime,image) VALUES(?,?,?,?)",
            $id,
            $i + 1,
            $mime,
            $bytes,
        );
    }
    query("DELETE FROM delivery_codes WHERE order_id=?", $id);
    query(
        "UPDATE orders SET collection_method=?,proof_count=?,otp_verified=? WHERE id=?",
        $method,
        count($images),
        (int) ($otp !== ""),
        $id,
    );
}
