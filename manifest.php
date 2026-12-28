<?php
header("Content-Type: application/manifest+json; charset=utf-8");
header("Cache-Control: no-cache");
try {
    $config = require __DIR__ . "/config.php";
    $db = new PDO($config["dsn"], $config["user"], $config["password"]);
    $shop = json_decode($db->query("SELECT data FROM settings WHERE id=1")->fetchColumn(), true);
} catch (Throwable $error) {
    http_response_code(503);
    exit;
}
$name = trim($shop["brand"] ?? "") ?: "Flour shop";
echo json_encode([
    "id" => "./",
    "name" => $name,
    "short_name" => mb_strimwidth($name, 0, 18),
    "lang" => "en-IN",
    "description" => "Order atta, snacks and sweets for home delivery in Pune.",
    "start_url" => "./",
    "scope" => "./",
    "display" => "standalone",
    "background_color" => "#ffffff",
    "theme_color" => $shop["color"] ?? "#6135cf",
    "categories" => ["shopping","food"],
    "icons" => [
        ["src"=>"./frontend/shop-192.png","sizes"=>"192x192","type"=>"image/png"],
        ["src"=>"./frontend/shop-512.png","sizes"=>"512x512","type"=>"image/png"],
        ["src"=>"./frontend/shop-512.png","sizes"=>"512x512","type"=>"image/png","purpose"=>"maskable"]
    ],
    "shortcuts" => [
        ["name"=>"My orders","url"=>"./#orders"],
        ["name"=>"My cart","url"=>"./#checkout"],
        ["name"=>"Favourites","url"=>"./#saved"]
    ]
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
