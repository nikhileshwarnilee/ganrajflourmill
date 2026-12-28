<?php
if (PHP_SAPI !== "cli") {
    exit();
}
require_once __DIR__ . "/catalog.php";
$c = require "config.php";
$db = new PDO($c["dsn"], $c["user"], $c["password"]);
$db->exec(file_get_contents(__DIR__."/shared/commerce.sql"));
if (!$db->query("SHOW COLUMNS FROM orders LIKE 'picked_at'")->fetch()) {
    $db->exec(
        "ALTER TABLE orders ADD picked_at DATETIME NULL, ADD delivered_at DATETIME NULL, ADD settled_at DATETIME NULL",
    );
}
if (!$db->query("SHOW COLUMNS FROM products LIKE 'available'")->fetch()) {
    $db->exec("ALTER TABLE products ADD available BOOLEAN NOT NULL DEFAULT 1");
    // Preserve the old counts for rollback, but never change or display them again.
    if ($db->query("SHOW COLUMNS FROM products LIKE 'stock'")->fetch()) {
        $db->exec("UPDATE products SET available=0 WHERE stock<=0");
    }
}
if ($db->query("SHOW COLUMNS FROM products LIKE 'parent'")->fetch()) {
    catalogSetup($db);
    exit();
}
$db->exec(
    "ALTER TABLE products ADD parent INT NOT NULL DEFAULT 0, ADD INDEX(parent)",
);
$db->beginTransaction();
$settings = json_decode(
    $db->query("SELECT data FROM settings WHERE id=1")->fetchColumn(),
    true,
);
foreach (
    [
        "color" => ["#204f38", "#6135cf"],
        "accent" => ["#b94b21", "#271549"],
        "background" => ["#faf0dc", "#ece2ff"],
        "hero" => ["food0.jpg", "feast.jpg"],
        "headline" => ["Taste of home,", "Pune favourites,"],
        "highlight" => ["delivered.", "at your doorstep."],
        "intro" => [
            "Fresh flours, traditional snacks and everyday favourites, delivered to your doorstep in Pune.",
            "Fresh flours, handmade snacks & traditional sweets.",
        ],
    ]
    as $key => [$old, $new]
) {
    if ($settings[$key] === $old) {
        $settings[$key] = $new;
    }
}
$db->prepare("UPDATE settings SET data=? WHERE id=1")->execute([
    json_encode($settings),
]);
foreach (
    [
        1 => ["5 kg", 310],
        2 => ["400 g", 225],
        3 => ["500 g", 210],
        4 => ["500 g", 350],
        5 => ["2 kg", 160],
        6 => ["400 g", 245],
        7 => ["200 g", 140],
        8 => ["1 kg", 180],
    ]
    as $id => [$pack, $price]
) {
    $db->prepare(
        "INSERT INTO products(parent,name,category,pack,price,details,image,active) SELECT id,name,category,?,?,details,image,active FROM products WHERE id=? AND image=?",
    )->execute([$pack, $price, $id, "food$id.jpg"]);
}
$db->commit();

catalogSetup($db);
