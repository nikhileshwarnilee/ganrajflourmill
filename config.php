<?php
// Edit the database connection here. Use a dedicated database and user on hosting.
$host = 'localhost';
$database = 'ganraj_sample';
$username = 'root';
$password = '';

return [
    "dsn" => "mysql:host=$host;dbname=$database;charset=utf8mb4",
    "user" => $username,
    "password" => $password,
    // Only enable on a development machine. Hosted first use requires a private code.
    "local_setup" => true,
    "openssl_config" => "C:/xampp/apache/conf/openssl.cnf",
    "local_aliases" => ["owner"=>"owner@example.test", "delivery"=>"driver@example.test", "customer"=>"aarav@example.test"],
    "setup" => [
        "owner" => "71Zehq-XTG32OaaTrGYijvY8",
        "delivery" => "KJ6bLauIwM5xK_ncvGyoCV08",
        "customer" => "g-cWlMSRs23O9AAbA6eQYd25",
    ],
    // Back this up privately. Changing it breaks saved SMTP and payment credentials.
    "payment_key" => "n9vpx0BjD9dnf5qbyFyLt9eBXVIN4aJcdD0CZ1b+eyo=",
];
