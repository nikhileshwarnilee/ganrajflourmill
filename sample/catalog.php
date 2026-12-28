<?php
require_once __DIR__ . "/operations.php";
// Master labels and product names are compared after normalizing spacing and case.
function tidyLabel($value)
{
    return trim(preg_replace("/\s+/u", " ", $value));
}
function labelKey($value)
{
    return mb_strtolower(tidyLabel($value), "UTF-8");
}
function packParts($pack)
{
    if (
        preg_match('/^(\d+(?:\.\d+)?)\s*(.+?)$/uD', trim($pack), $parts) &&
        !is_numeric($parts[2])
    ) {
        return [$parts[1], trim($parts[2])];
    }
    return ["1", trim($pack)];
}
function packKey($amount, $unit)
{
    $key = labelKey($unit);
    [$group, $factor] = match ($key) {
        "kg", "kilogram", "kilograms" => ["weight", 1000],
        "g", "gm", "grams", "gram" => ["weight", 1],
        "l", "liter", "liters", "litre", "litres", "ltr" => ["volume", 1000],
        "ml", "millilitre", "millilitres" => ["volume", 1],
        "pcs", "piece", "pieces", "pc" => ["count", 1],
        default => ["custom:" . $key, 1],
    };
    return $group . ":" . (int) round((float) $amount * 1000) * $factor;
}
function renderDescription($node)
{
    if ($node instanceof DOMText) {
        return htmlspecialchars(
            $node->nodeValue,
            ENT_QUOTES | ENT_SUBSTITUTE,
            "UTF-8",
        );
    }
    if (!($node instanceof DOMElement)) {
        return "";
    }
    $tag = strtolower($node->tagName);
    if (
        in_array(
            $tag,
            ["script", "style", "iframe", "object", "svg", "math", "template"],
            true,
        )
    ) {
        return "";
    }
    if ($tag === "br") {
        return "<br>";
    }
    $html = "";
    foreach ($node->childNodes as $child) {
        $html .= renderDescription($child);
    }
    if (
        !in_array(
            $tag,
            [
                "p",
                "div",
                "strong",
                "b",
                "i",
                "em",
                "u",
                "s",
                "strike",
                "ol",
                "ul",
                "li",
                "h3",
                "h4",
                "blockquote",
            ],
            true,
        )
    ) {
        return $html;
    }
    return "<$tag>" . $html . "</$tag>";
}
function cleanDescription($value)
{
    $dom = new DOMDocument();
    $dom->loadHTML(
        '<!doctype html><html><head><meta charset="UTF-8"></head><body>' .
            $value .
            "</body></html>",
        LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING,
    );
    return renderDescription($dom->getElementsByTagName("body")->item(0));
}
function catalogSetup($db)
{
    if (!$db->query("SHOW COLUMNS FROM products LIKE 'rich'")->fetch()) {
        $db->exec("ALTER TABLE products ADD rich BOOLEAN NOT NULL DEFAULT 0");
    }
    $db->exec(
        "CREATE TABLE IF NOT EXISTS catalog_master(id INT AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(12) NOT NULL,label VARCHAR(60) NOT NULL, preferred BOOLEAN NOT NULL DEFAULT 0, UNIQUE KEY(kind,label)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    );
    operationsSetup($db);
    $db->beginTransaction();
    $seed = $db->prepare(
        "INSERT IGNORE INTO catalog_master(kind,label) VALUES(?,?)",
    );
    if (!$db->query("SELECT id FROM catalog_master LIMIT 1")->fetch()) {
        foreach (["kg", "g", "pcs", "litres", "ml"] as $unit) {
            $seed->execute(["unit", $unit]);
        }
        $db->exec(
            "UPDATE catalog_master SET preferred=1 WHERE kind='unit' AND label='kg'",
        );
    }
    foreach (
        $db->query(
            "SELECT category,pack FROM products WHERE archived_at IS NULL",
        )
        as $p
    ) {
        $seed->execute(["category", $p["category"]]);
        $seed->execute(["unit", packParts($p["pack"])[1]]);
    }
    $db->commit();
}
function catalogLock()
{
    global $db;
    $db->beginTransaction();
    one("SELECT id FROM settings WHERE id=1 FOR UPDATE");
}
function masterSave($id)
{
    global $db;
    catalogLock();
    $kind = field("kind", 12);
    check(in_array($kind, ["category", "unit"], true));
    $old = $id
        ? one(
            "SELECT * FROM catalog_master WHERE id=? AND kind=? AND archived_at IS NULL",
            $id,
            $kind,
        )
        : null;
    check(!$id || $old, "Refresh the master list.");
    $action = field("operation");
    $used = false;
    if ($id) {
        if ($kind === "unit") {
            foreach (
                query("SELECT pack FROM products WHERE archived_at IS NULL")
                as $p
            ) {
                if (
                    labelKey(packParts($p["pack"])[1]) ===
                    labelKey($old["label"])
                ) {
                    $used = true;
                    break;
                }
            }
        } else {
            $used = (bool) one(
                "SELECT id FROM products WHERE category=? LIMIT 1",
                $old["label"],
            );
        }
    }
    check($action === "save", "Use the archive confirmation page.");
    $label = tidyLabel(field("label", $kind === "unit" ? 30 : 60));
    check(
        $label !== "" &&
            ($kind !== "unit" ||
                preg_match('/^[\p{L}][\p{L}\p{M}\p{N} .\/-]*$/uD', $label)),
        "Use a unit starting with a letter.",
    );
    check(
        !one(
            "SELECT id FROM catalog_master WHERE kind=? AND label=? AND id<>?",
            $kind,
            $label,
            $id,
        ),
        "This entry already exists.",
    );
    if ($id) {
        if ($kind === "unit" && $used) {
            check(
                $old["label"] === $label,
                "This unit is in use. Add a new unit instead.",
            );
        }
        if ($kind === "category") {
            query(
                "UPDATE products SET category=? WHERE category=? AND archived_at IS NULL",
                $label,
                $old["label"],
            );
        }
        query("UPDATE catalog_master SET label=? WHERE id=?", $label, $id);
    } else {
        query(
            "INSERT INTO catalog_master(kind,label) VALUES(?,?)",
            $kind,
            $label,
        );
        $id = (int) $db->lastInsertId();
    }
    if ($kind === "unit" && isset($_POST["preferred"])) {
        query(
            "UPDATE catalog_master SET preferred=(id=?) WHERE kind='unit'",
            $id,
        );
    }
    $db->commit();
    send();
}
function saveAvailability($id)
{
    global $db;
    catalogLock();
    $status = field("status");
    check(in_array($status, ["available", "hidden", "unavailable"], true));
    check(
        one(
            "SELECT id FROM products WHERE id=? AND archived_at IS NULL FOR UPDATE",
            $id,
        ),
        "Pack not found.",
    );
    query(
        "UPDATE products SET active=?,available=? WHERE id=?",
        (int) ($status !== "hidden"),
        (int) ($status === "available"),
        $id,
    );
    $db->commit();
    send();
}
function saveProduct($id)
{
    global $db;
    catalogLock();
    $existing = $id
        ? query(
            "SELECT * FROM products WHERE archived_at IS NULL AND ((id=? AND parent=0) OR parent=?) ORDER BY id FOR UPDATE",
            $id,
            $id,
        )->fetchAll()
        : [];
    check(!$id || count($existing) > 0, "Product not found.");
    $name = tidyLabel(field("name"));
    check($name !== "", "Enter a product name.");
    foreach (
        query(
            "SELECT DISTINCT name FROM products WHERE IF(parent=0,id,parent)<>?",
            $id,
        )
        as $other
    ) {
        check(
            labelKey($other["name"]) !== labelKey($name),
            "A product with this name already exists. Edit it to add a variant.",
        );
    }
    $category = one(
        "SELECT label FROM catalog_master WHERE archived_at IS NULL AND kind='category' AND label=?",
        field("category", 60),
    );
    check($category, "Choose a category from the category master.");
    $details = cleanDescription(field("details", 16000));
    check(
        tidyLabel(html_entity_decode(strip_tags($details))) !== "",
        "Enter a product description.",
    );
    $amounts = $_POST["amount"] ?? [];
    check(
        is_array($amounts) &&
            count($amounts) >= max(count($existing), 1) &&
            count($amounts) <= 30,
        "Include all saved packs. Up to 30 variants are supported.",
    );
    $keys = [];
    $packs = [];
    if ($id) {
        foreach (
            query(
                "SELECT pack FROM products WHERE (id=? OR parent=?) AND archived_at IS NOT NULL",
                $id,
                $id,
            )
            as $removed
        ) {
            $keys[packKey(...packParts($removed["pack"]))] = true;
        };
    }
    foreach ($amounts as $k => $amount) {
        check(
            is_string($amount) &&
                preg_match('/^\d{1,7}(?:\.\d{1,3})?$/D', $amount) &&
                $amount > 0,
            "Enter a positive size with up to three decimal places.",
        );
        $size = rtrim(
            rtrim(number_format((float) $amount, 3, ".", ""), "0"),
            ".",
        );
        $unit = one(
            "SELECT label FROM catalog_master WHERE archived_at IS NULL AND kind='unit' AND label=?",
            $_POST["unit"][$k] ?? "",
        );
        check($unit, "Select a unit from the unit master.");
        $key = packKey($size, $unit["label"]);
        check(
            !isset($keys[$key]),
            "This size already exists or was archived. Select a different size.",
        );
        $keys[$key] = true;
        $packs[$k] = $size . " " . $unit["label"];
        $row = $existing[$k] ?? null;
        check(
            ($row["id"] ?? 0) == number($_POST["sku"][$k] ?? "", 0, 2147483647),
            "Packs changed. Reload before saving.",
        );
        number($_POST["price"][$k] ?? "", 1);
        check(
            in_array(
                $_POST["availability"][$k] ?? "",
                ["available", "unavailable", "hidden"],
                true,
            ),
            "Select one availability per pack.",
        );
    }
    $img = photo("image", $existing[0]["image"] ?? "food0.jpg");
    foreach ($packs as $k => $pack) {
        $status = $_POST["availability"][$k];
        $values = [
            $name,
            $category["label"],
            $pack,
            $_POST["price"][$k],
            (int) ($status === "available"),
            $details,
            $img,
            (int) ($status !== "hidden"),
        ];
        $sql =
            "name=?,category=?,pack=?,price=?,available=?,details=?,rich=1,image=?,active=?";
        if (isset($existing[$k])) {
            $values[] = $existing[$k]["id"];
            query("UPDATE products SET $sql WHERE id=?", ...$values);
        } else {
            $values[] = $id;
            query("INSERT INTO products SET $sql,parent=?", ...$values);
            if (!$id) {
                $id = (int) $db->lastInsertId();
            }
        }
    }
    $db->commit();
    send();
}
