<?php
if (PHP_SAPI !== "cli") {
    exit();
}
$c = require "config.php";
$db = new PDO($c["dsn"], $c["user"], $c["password"]);
$db->exec("CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100), email VARCHAR(190) UNIQUE, pass VARCHAR(255), role VARCHAR(20), active BOOLEAN DEFAULT 1, verified BOOLEAN DEFAULT 0, code VARCHAR(255), expires DATETIME);
CREATE TABLE settings(id INT PRIMARY KEY, data TEXT);
CREATE TABLE products(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120),category VARCHAR(60),pack VARCHAR(60),price INT,available BOOLEAN NOT NULL DEFAULT 1,details TEXT,image VARCHAR(150),active BOOLEAN DEFAULT 1);
CREATE TABLE orders(id INT AUTO_INCREMENT PRIMARY KEY, customer INT, recipient VARCHAR(100), phone VARCHAR(15), address TEXT, items TEXT, fee INT,total INT, method VARCHAR(20), paid BOOLEAN DEFAULT 0, status VARCHAR(30), rider INT, gateway VARCHAR(100) UNIQUE,payment VARCHAR(100) UNIQUE,created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(customer),INDEX(rider));
CREATE TABLE attempts(ip VARCHAR(64), stamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(ip,stamp));");
$settings = [
    "brand" => "Pune Pantry",
    "color" => "#204f38",
    "accent" => "#b94b21",
    "background" => "#faf0dc",
    "logo" => "",
    "hero" => "food0.jpg",
    "headline" => "Taste of home,",
    "highlight" => "delivered.",
    "intro" =>
        "Fresh flours, traditional snacks and everyday favourites, delivered to your doorstep in Pune.",
    "about" =>
        "We bring together the everyday staples and teatime treats of a Maharashtrian kitchen. Explore our selection of flours, snacks, sweets and chutneys.",
    "address" => "Pune, Maharashtra",
    "contact" => "",
    "hours" => "Daily, 9 am to 7 pm",
    "policy" =>
        "For questions about delivery, cancellations or refunds, contact the shop with your order number.",
    "pins" =>
        "411001,411002,411003,411004,411005,411006,411007,411008,411009,411011,411012,411013,411014,411015,411016,411020,411021,411028,411030,411037,411038,411040,411041,411045,411046,411048,411051,411052,411057,411058,411060",
    "fee" => 40,
    "free" => 499,
];
$db->prepare("INSERT INTO settings VALUES(1,?)")->execute([
    json_encode($settings),
]);
foreach (
    [
        [
            1,
            "Whole Wheat Atta",
            "Flours",
            "1 kg",
            65,
            "Finely milled whole wheat for soft rotis and parathas. Contains wheat.",
        ],
        [
            2,
            "Bhajani Chakli",
            "Snacks",
            "200 g",
            120,
            "Crisp spirals of roasted grains and spices, perfect with chai.",
        ],
        [
            3,
            "Poha Chivda",
            "Snacks",
            "250 g",
            110,
            "Thin rice flakes tossed with curry leaves, peanuts and spices. Contains peanuts.",
        ],
        [
            4,
            "Besan Ladoo",
            "Sweets",
            "250 g",
            180,
            "Roasted gram flour, ghee and cardamom with a nut garnish. Contains dairy and nuts.",
        ],
        [
            5,
            "Jowar Atta",
            "Flours",
            "1 kg",
            85,
            "Sorghum flour for traditional jowar bhakri.",
        ],
        [
            6,
            "Mini Bhakarwadi",
            "Snacks",
            "200 g",
            130,
            "Crunchy bite-sized rolls with a sweet and spicy filling.",
        ],
        [
            7,
            "Lasun Chutney",
            "Chutneys",
            "100 g",
            75,
            "Dry garlic chutney with roasted peanuts and red chilli. Contains peanuts.",
        ],
        [
            8,
            "Thalipeeth Bhajani",
            "Flours",
            "500 g",
            95,
            "Roasted multigrain flour for savoury Maharashtrian pancakes.",
        ],
    ]
    as [$id, $name, $cat, $pack, $price, $details]
) {
    $db->prepare(
        "INSERT INTO products(name,category,pack,price,details,image) VALUES(?,?,?,?,?,?)",
    )->execute([$name, $cat, $pack, $price, $details, "food$id.jpg"]);
}
$password = bin2hex(random_bytes(12));
$db->prepare(
    "INSERT INTO users(name,email,pass,role,verified) VALUES('Owner','owner@pantry.local',?,'owner',1)",
)->execute([password_hash($password, PASSWORD_DEFAULT)]);
echo "owner@pantry.local\n$password\n";

require __DIR__ . "/upgrade.php";
