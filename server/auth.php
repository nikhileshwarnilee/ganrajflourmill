<?php
// Account challenges stay in the same browser session and are bound to its panel.
function authLimit($key, $max = 25)
{
    query("DELETE FROM attempts WHERE stamp<NOW()-INTERVAL 10 MINUTE");
    check(
        one("SELECT COUNT(*) n FROM attempts WHERE ip=?", $key)["n"] < $max,
        "Too many attempts. Try again in 10 minutes.",
    );
    query("INSERT INTO attempts(ip) VALUES(?)", $key);
}
function validEmail($key = "email")
{
    $email = strtolower(field($key, 190));
    check(
        filter_var($email, FILTER_VALIDATE_EMAIL) &&
            !str_ends_with($email, ".invalid"),
        "Enter a valid email address.",
    );
    return $email;
}
function newPassword()
{
    $v = field("password", 72);
    check(
        strlen($v) >= 10 && strlen($v) <= 72,
        "Use a password of 10 to 72 bytes.",
    );
    return password_hash($v, PASSWORD_DEFAULT);
}
// For the standard cPanel layout keep the mail key outside public_html and Git.
// Other layouts and existing settings continue to use the installation key.
function mailStorageKey($create)
{
    if (basename(dirname(__DIR__)) !== "public_html") {
        return null;
    }
    $file = dirname(__DIR__, 2) . "/.ganraj-mail.key";
    if ($create && !@is_file($file)) {
        $old = umask(0077);
        try {
            $handle = @fopen($file, "xb");
        } finally {
            umask($old);
        }
        if ($handle) {
            try {
                $key = random_bytes(32);
                check(
                    fwrite($handle, $key) === 32,
                    "Cannot save the mail key.",
                );
            } finally {
                fclose($handle);
            }
        }
    }
    $key = @file_get_contents($file);
    return is_string($key) && strlen($key) === 32 ? $key : null;
}
function sealMailSettings($config)
{
    $key = mailStorageKey(true);
    return $key
        ? "mail1:" . sealCredentials($config, $key)
        : sealCredentials($config);
}
function smtpSettings()
{
    $row = one("SELECT data FROM settings WHERE id=7");
    if (!$row) {
        return [];
    }
    try {
        $value = (string) $row["data"];
        if (str_starts_with($value, "mail1:")) {
            $key = mailStorageKey(false);
            check($key !== null);
            $settings = openCredentials(substr($value, 6), $key);
        } else {
            $settings = openCredentials($value);
        }
        check(
            is_array($settings) &&
                isset(
                    $settings["host"],
                    $settings["password"],
                    $settings["sender"],
                ),
        );
        return $settings;
    } catch (DomainException | JsonException $e) {
        // A broken record must never look like a new installation with OTP disabled.
        return ["hostingMail" => true];
    }
}
function sendStoreMail($config, $email, $subject, $body)
{
    require_once __DIR__ . "/../mailer/Exception.php";
    require_once __DIR__ . "/../mailer/PHPMailer.php";
    require_once __DIR__ . "/../mailer/SMTP.php";
    try {
        $m = new \PHPMailer\PHPMailer\PHPMailer(true);
        if (!empty($config["hostingMail"])) {
            $m->isMail();
            $m->CharSet = "UTF-8";
            $host = gethostname();
            $from = "noreply@" . $host;
            if (!filter_var($from, FILTER_VALIDATE_EMAIL)) {
                $from = ini_get("sendmail_from");
            }
            $m->setFrom($from, "Store verification", false);
            $m->addAddress($email);
            $m->Subject = $subject;
            $m->Body = $body;
            $m->send();
            return;
        }
        $m->isSMTP();
        $m->Timeout = 12;
        $m->Timelimit = 20;
        $m->Host = $config["host"];
        $m->Port = $config["port"];
        $m->SMTPAuth = true;
        $m->SMTPSecure = $config["security"];
        $m->Username = $config["username"];
        $m->Password = $config["password"];
        $m->CharSet = "UTF-8";
        $m->setFrom($config["sender"], $config["senderName"]);
        if ($config["reply"]) {
            $m->addReplyTo($config["reply"]);
        }
        $m->addAddress($email);
        $m->Subject = $subject;
        $m->Body = $body;
        $m->send();
    } catch (Throwable $e) {
        if (!empty($config["hostingMail"])) {
            throw new DomainException(
                "Verification email is unavailable. The store owner needs to restore email delivery on the hosting account.",
            );
        }
        throw new DomainException(
            "Email could not be sent. Check the SMTP host, TLS port, sender and app password or contact the shop.",
        );
    }
}
function startChallenge($pending, $config)
{
    check(
        $config,
        "Email verification is not configured yet. Please contact the store.",
    );
    $email = $pending["email"];
    authLimit(hash("sha256", "send:" . $email), 6);
    $code = (string) random_int(100000, 999999);
    $label = [
        "reset" => "reset your password",
        "account" => "change your account",
        "setup" => "activate your account",
        "smtp" => "activate shop email",
        "confirmEmail" => "verify your email address",
    ][$pending["action"]];
    sendStoreMail(
        $config,
        $email,
        "Your verification code",
        "Use " .
            $code .
            " to " .
            $label .
            ". This code expires in 10 minutes. Never share it with anyone, including a delivery driver. If you did not request this, ignore this message.",
    );
    $_SESSION["challenge"] = $pending + [
        "hash" => password_hash($code, PASSWORD_DEFAULT),
        "until" => time() + 600,
        "tries" => 5,
    ];
    send(["verify" => $email, "purpose" => $pending["action"]]);
}
function configureSmtp()
{
    global $me;
    $old = smtpSettings();
    $host = strtolower(field("host", 253));
    $port = number(field("port"), 1, 65535);
    $security = field("security");
    check(
        filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME) &&
            (str_contains($host, ".") || $host === "localhost") &&
            !filter_var($host, FILTER_VALIDATE_IP) &&
            in_array($security, ["tls", "ssl"], true),
        "Use a valid SMTP hostname and secure connection.",
    );
    $sender = validEmail("sender");
    $senderName = field("senderName");
    $reply = field("reply", 190, false) ? validEmail("reply") : "";
    $username = field("username", 255);
    $password = $_POST["smtpPassword"] ?? "";
    if ($password === "") {
        check(
            ($old["host"] ?? "") === $host &&
                $old["username"] === $username &&
                $old["port"] === $port &&
                $old["security"] === $security,
            "Enter the SMTP password for this server and account.",
        );
        $password = $old["password"];
    }
    check(
        is_string($password) && strlen($password) <= 1024,
        "Check SMTP password.",
    );
    $config = compact(
        "host",
        "port",
        "security",
        "sender",
        "senderName",
        "reply",
        "username",
        "password",
    );
    startChallenge(
        [
            "action" => "smtp",
            "id" => $me["id"],
            "email" => $me["email"],
            "config" => sealMailSettings($config),
        ],
        $config,
    );
}
function signInUser($user)
{
    session_regenerate_id(true);
    $_SESSION = [
        "token" => bin2hex(random_bytes(24)),
        "uid" => $user["id"],
        "driverEmail" => $user["email"] ?? null,
        "loginStamp" => hash("sha256", $user["pass"]),
    ];
    send();
}
function finishAuth($p, $verified)
{
    global $db, $portal, $uid, $owner;
    $action = $p["action"];
    if ($action === "smtp") {
        check($owner && $uid === $p["id"]);
        query(
            "INSERT INTO settings(id,data) VALUES(7,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
            $p["config"],
        );
        query("UPDATE users SET verified=1 WHERE id=?", $uid);
        send(["done" => "smtp"]);
    }
    $db->beginTransaction();
    $email = $p["email"];
    if ($action === "register") {
        check($portal === "shop");
        check(
            !one("SELECT id FROM users WHERE email=? FOR UPDATE", $email),
            "Email already registered. Please sign in.",
        );
        query(
            "INSERT INTO users(name,email,pass,role,verified) VALUES(?,?,?,'customer',0)",
            $p["name"],
            $email,
            $p["pass"],
        );
        $id = (int) $db->lastInsertId();
    } else {
        $id = $p["id"];
        $u = one("SELECT * FROM users WHERE id=? AND active=1 FOR UPDATE", $id);
        check(
            $u &&
                $u["role"] === ($portal === "shop" ? "customer" : $portal) &&
                $u["pass"] === $p["prior"] &&
                $u["email"] === $p["previousEmail"],
            "Account changed. Sign in again.",
        );
        if ($action === "setup" || $action === "account") {
            check($action === "setup" ? $u["email"] === null : $uid === $id);
            check(
                !one(
                    "SELECT id FROM users WHERE email=? AND id<>?",
                    $email,
                    $id,
                ),
                "Email already in use.",
            );
            query(
                "UPDATE users SET name=?,email=?,pass=?,verified=? WHERE id=?",
                $p["name"],
                $email,
                $p["pass"],
                (int) ($verified || ($email === $u["email"] && $u["verified"])),
                $id,
            );
        } elseif ($action === "reset") {
            check($verified);
            query(
                "UPDATE users SET pass=?,verified=1 WHERE id=?",
                newPassword(),
                $id,
            );
        } elseif ($action === "confirmEmail") {
            check($verified && $uid === $id);
            query("UPDATE users SET verified=1 WHERE id=?", $id);
            $db->commit();
            send(["done" => "confirmEmail"]);
        } else {
            check(false, "Start again to continue.");
        }
    }
    $user = one("SELECT id,pass,email FROM users WHERE id=?", $id);
    $db->commit();
    if ($action === "reset") {
        send(["done" => "reset"]);
    }
    signInUser($user);
}
function handleAuth($action)
{
    global $portal, $owner, $uid, $me, $c;
    authLimit($_SERVER["REMOTE_ADDR"]);
    $role = $portal === "shop" ? "customer" : $portal;
    if ($action === "verify") {
        $p = $_SESSION["challenge"] ?? null;
        check(
            $p && $p["until"] >= time() && $p["tries"] > 0,
            "Request a new code by starting again.",
        );
        $_SESSION["challenge"]["tries"]--;
        check(
            password_verify(field("code", 6), $p["hash"]),
            "Incorrect code. Check the most recent email.",
        );
        if ($p["action"] === "reset") {
            check(
                strlen(field("password", 72)) >= 10,
                "Use at least 10 characters.",
            );
        }
        unset($_SESSION["challenge"]);
        finishAuth($p, true);
    }
    unset($_SESSION["challenge"]);
    if ($action === "smtp") {
        check($owner);
        configureSmtp();
    }
    if ($action === "confirmEmail") {
        check(
            $me && $me["role"] !== "guest" && !$me["verified"] && $me["email"],
        );
        $account = one(
            "SELECT pass,email FROM users WHERE id=? AND active=1",
            $uid,
        );
        check($account && $account["email"] === $me["email"]);
        startChallenge(
            [
                "action" => $action,
                "id" => $uid,
                "email" => $account["email"],
                "previousEmail" => $account["email"],
                "prior" => $account["pass"],
            ],
            smtpSettings(),
        );
    }
    if ($action === "login" && strtolower(field("email", 190)) === "admin") {
        $temp = one(
            "SELECT * FROM users WHERE role=? AND email IS NULL AND active=1",
            $role,
        );
        // A local preview alias uses the same password and OTP checks as an email login.
        if (!$temp && localSetup() && !empty($c["local_aliases"][$role])) {
            $_POST["email"] = $c["local_aliases"][$role];
        } else {
            if ($role !== "customer") {
                check(
                    $temp,
                    "Sign in with your registered email address and password. The admin ID is only for first setup.",
                );
                check(
                    !empty($_POST["setupKey"]) || localSetup(),
                    "Choose Set up account to activate this panel.",
                );
            }
            check(
                $temp && password_verify(field("password", 72), $temp["pass"]),
                "Check your setup password and try again.",
            );
            if (!localSetup()) {
                check(
                    !empty($c["setup"][$role]) &&
                        hash_equals(
                            $c["setup"][$role],
                            field("setupKey", 100, false),
                        ),
                    "Enter the private first-use code for this panel.",
                );
            }
            session_regenerate_id(true);
            $_SESSION["claim"] = ["id" => $temp["id"], "until" => time() + 900];
            send(["setup" => true]);
        }
    }
    $email = validEmail();
    $user = one("SELECT * FROM users WHERE email=?", $email);
    if ($action === "register" || $action === "rider") {
        check($action === "rider" ? $owner : $portal === "shop");
        check(!$user, "Email already registered. Sign in instead.");
        $name = field("name");
        $pass = newPassword();
        if ($action === "rider") {
            query(
                "INSERT INTO users(name,email,pass,role,verified) VALUES(?,?,?,'delivery',0)",
                $name,
                $email,
                $pass,
            );
            send();
        }
        finishAuth(compact("action", "email", "name", "pass"), false);
    }
    if ($action === "setup" || $action === "account") {
        if ($action === "setup") {
            check(
                ($_SESSION["claim"]["until"] ?? 0) > time(),
                "Temporary sign-in expired. Start again.",
            );
            $id = $_SESSION["claim"]["id"];
        } else {
            check($me && $me["role"] !== "guest");
            $id = $uid;
        }
        $u = one(
            "SELECT * FROM users WHERE id=? AND role=? AND active=1",
            $id,
            $role,
        );
        check(
            $u &&
                ($action === "setup"
                    ? $u["email"] === null
                    : password_verify(field("current", 72), $u["pass"])),
            "Check your current password or sign in again.",
        );
        check(!$user || $user["id"] === $id, "Email already in use.");
        $name = field("name");
        $pass =
            $action === "account" && empty($_POST["password"])
                ? $u["pass"]
                : newPassword();
        $p = compact("id", "action", "email", "name", "pass") + [
            "prior" => $u["pass"],
            "previousEmail" => $u["email"],
        ];
        $config = smtpSettings();
        if ($config && ($action === "account" || $role !== "customer")) {
            startChallenge($p, $config);
        }
        finishAuth($p, false);
    }
    if (
        $action === "reset" &&
        (!$user || !$user["active"] || $user["role"] !== $role)
    ) {
        send(["verify" => $email, "purpose" => "reset"]);
    }
    check(
        $user &&
            $user["active"] &&
            $user["role"] === $role &&
            ($action === "reset" ||
                password_verify(field("password", 72), $user["pass"])),
        "Invalid email or password.",
    );
    if ($action === "login") {
        signInUser($user);
    }
    check($action === "reset");
    $p = compact("action", "email") + [
        "id" => $user["id"],
        "prior" => $user["pass"],
        "previousEmail" => $user["email"],
    ];
    startChallenge($p, smtpSettings());
}
function localSetup()
{
    global $c;
    return !empty($c["local_setup"]) &&
        in_array($_SERVER["REMOTE_ADDR"] ?? "", ["127.0.0.1", "::1"], true) &&
        empty($_SERVER["HTTP_X_FORWARDED_FOR"]) &&
        empty($_SERVER["HTTP_FORWARDED"]) &&
        preg_match(
            '/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/iD',
            $_SERVER["HTTP_HOST"] ?? "",
        );
}
