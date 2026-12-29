<?php
// Run only in the private Git checkout. Do not deploy this script to the web root.
if (PHP_SAPI !== "cli" || empty($argv[1]) || !is_dir($argv[1])) {
    exit(1);
}
$file = $argv[1] . "/config.php";
if (is_file($file)) {
    exit(0);
}
$template = <<<'PHP'
<?php
// Set your cPanel database credentials here. Preserve the keys below.
$host = 'localhost';
$database = '';
$username = '';
$password = '';

if ($database === '' || $username === '') {
    http_response_code(503);
    header("Content-Type: application/json");
    exit('{"error":"The shop is awaiting database setup."}');
}

return [
    "dsn" => "mysql:host=$host;dbname=$database;charset=utf8mb4",
    "user" => $username,
    "password" => $password,
    "local_setup" => false,
    "setup" => [
        "owner" => "{owner}",
        "delivery" => "{delivery}",
        "customer" => "{customer}",
    ],
    "payment_key" => "{storage}",
];
PHP;
$contents = strtr($template, [
    "{owner}" => bin2hex(random_bytes(18)),
    "{delivery}" => bin2hex(random_bytes(18)),
    "{customer}" => bin2hex(random_bytes(18)),
    "{storage}" => base64_encode(random_bytes(32)),
]) . "\n";
umask(0077);
$handle = fopen($file, "xb");
if (!$handle || fwrite($handle, $contents) !== strlen($contents) || !fclose($handle)) {
    fwrite(STDERR, "Could not initialize config.php. Check the deployment directory permissions.\n");
    exit(1);
}
echo "Created config.php. Set the database credentials before opening the shop.\n";
