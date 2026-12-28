<?php
require_once __DIR__ . "/catalog.php";
function pageTitles()
{
    return [
        "about" => "About us",
        "contact" => "Contact us",
        "shipping" => "Shipping & delivery",
        "returns" => "Returns & replacements",
        "refunds" => "Cancellations & refunds",
        "privacy" => "Privacy policy",
        "terms" => "Terms & conditions",
    ];
}
function policyDefaults()
{
    return [
        "legal" => "Ganraj Flour Mill",
        "address" => "Shop 4, Market Lane, Kothrud, Pune, Maharashtra 411038",
        "phone" => "+91 00000 00000",
        "email" => "support@example.com",
        "hours" => "Monday to Saturday, 9 am to 7 pm IST",
        "fssai" => "",
        "gst" => "",
        "published" => false,
        "about" =>
            "At Ganraj Flour Mill in Pune, our shelves start with the everyday ingredients of a Maharashtrian kitchen. Choose whole wheat atta for soft chapatis, jowar for bhakri or a roasted multigrain blend for thalipeeth.\n\nFor tea time, explore bhajani chakli, poha chivda and bite-sized bhakarwadi. Each product lists its pack sizes and price so you can put together a weekly order or try a smaller pack first.\n\nCheck your delivery PIN before ordering. Our local team packs each order and delivers to the address you provide.",
        "contact" =>
            "For help with an order, include the order number, delivery area and a short description of the issue. We aim to reply within one working day. For damaged or incorrect products, keep the packaging and a photograph of the label.\n\nNever send passwords, payment PINs or card details. Share a delivery code only with your driver at handover.",
        "shipping" =>
            "We deliver within the Pune PIN codes listed below. Enter the flat number, building, street, area and a working phone number at checkout. Delivery charges are shown before you place the order.\n\nYour order page shows the expected delivery date and any revised estimate. Orders may arrive together or in separate deliveries as items are packed. A split order incurs the delivery fee only once.\n\nIf we cannot reach you, contact the shop with your order number to arrange another attempt.",
        "returns" =>
            "Check the seal, pack size and quantity at delivery. If an item is damaged, expired, missing or different from what you ordered, contact us as soon as possible, preferably within 24 hours. Please keep the pack, label and photos. Do not consume food with a broken seal or signs of spoilage.\n\nWe review the issue and offer a replacement or refund where appropriate. For food safety, we do not accept change-of-mind returns of opened food. Please arrange any return with the shop first. This policy does not restrict your statutory rights.",
        "refunds" =>
            "Open My orders and select the order to request cancellation while the cancellation option is available. If the option has closed, contact the shop. We will confirm which items can still be cancelled. Items already delivered are handled under our returns policy.\n\nFor approved cancellations or returns, we aim to initiate the refund within 3 working days. Online refunds go back to the original payment method. Allow 5 to 7 working days after initiation for your bank to reflect the credit. For cash payments we agree on the refund method with you. Unpaid items need no refund.\n\nIf a payment is debited without an order confirmation, send us the payment reference and order number before paying again.",
        "privacy" =>
            "We use your name, email, phone number, saved addresses, order history and payment references to manage your account, verify sign-ins, fulfil orders and handle support or refunds. Session cookies keep you signed in. Browser storage remembers your basket, favourites and delivery PIN.\n\nWe share relevant details with the assigned delivery driver, our hosting and email providers, and the selected payment provider. Razorpay processes online payments when enabled. We do not ask you to enter card details or a UPI PIN on our own forms. Drivers may record a receipt image as payment proof.\n\nWe keep records needed for orders, accounting and dispute resolution. Contact the shop to request access, correction or deletion of personal information, subject to applicable retention requirements. Sign out on shared devices.",
        "terms" =>
            "These terms apply to purchases from our Pune store. Please provide accurate contact and delivery information and order only if you can enter into a binding purchase agreement. Keep your account credentials private.\n\nPrices are listed in Indian rupees for the selected pack. Review quantities, delivery charges and the total before placing your order. Availability may change. If we cannot supply an item, we will contact you about a replacement or refund.\n\nCheck the product label for ingredients, allergens, storage and best-before information. If you have an allergy, confirm the ingredients and handling with us before ordering.\n\nOur delivery, returns, cancellation and privacy policies form part of these terms. Contact the shop to resolve concerns. Applicable consumer rights remain unaffected.",
    ];
}
function publicPolicies($db)
{
    $raw = $db->query("SELECT data FROM settings WHERE id=8")->fetchColumn();
    $saved = $raw ? json_decode($raw, true) : [];
    $pages = $saved + policyDefaults();
    $headings = [
        "about" => "From our Pune shop",
        "contact" => "Help with an order",
        "shipping" => "Before you order",
        "returns" => "Check your delivery",
        "refunds" => "Cancelling an order",
        "privacy" => "How we use your information",
        "terms" => "Ordering from our shop",
    ];
    foreach (pageTitles() as $key => $title) {
        if (!empty($saved["rich"]) && isset($saved[$key])) {
            $pages[$key] = cleanDescription($pages[$key]);
            continue;
        }
        // Existing plain text must never be interpreted as markup.
        $body = isset($saved[$key]) ? "" : "<h3>" . $headings[$key] . "</h3>";
        foreach (preg_split("/\R\s*\R/u", $pages[$key]) as $paragraph) {
            $body .=
                "<p>" .
                nl2br(
                    htmlspecialchars(
                        $paragraph,
                        ENT_QUOTES | ENT_SUBSTITUTE,
                        "UTF-8",
                    ),
                    false,
                ) .
                "</p>";
        }
        $pages[$key] = $body;
    }
    return $pages;
}
function savePolicies()
{
    global $db;
    $d = policyDefaults();
    foreach ($d as $k => $v) {
        if ($k === "published") {
            continue;
        }
        if (isset(pageTitles()[$k])) {
            $title = pageTitles()[$k];
            $d[$k] = cleanDescription(field($k, 20000));
            $text = tidyLabel(
                html_entity_decode(
                    strip_tags($d[$k]),
                    ENT_QUOTES | ENT_HTML5,
                    "UTF-8",
                ),
            );
            check(
                $text !== "" && mb_strlen($text) <= 5000,
                "$title needs 1 to 5,000 characters.",
            );
            continue;
        }
        $d[$k] = field($k, 300, !in_array($k, ["gst", "fssai"], true));
    }
    $d["rich"] = true;
    $d["published"] = isset($_POST["published"]);
    if ($d["published"]) {
        $sample = policyDefaults();
        check(
            filter_var($d["email"], FILTER_VALIDATE_EMAIL) &&
                !preg_match(
                    '/@(example\.(com|org|net)|.+\.invalid)$/i',
                    $d["email"],
                ) &&
                preg_match(
                    '/^(?:91)?[6-9][0-9]{9}$/',
                    preg_replace("/\D/", "", $d["phone"]),
                ) &&
                $d["address"] !== $sample["address"],
            "Replace the sample address, support email and mobile number before opening checkout.",
        );
    }
    $d["updated"] = gmdate("Y-m-d", time() + 19800);
    $value = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    check(strlen($value) < 65000, "Shorten the policy text.");
    query(
        "INSERT INTO settings(id,data) VALUES(8,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
        $value,
    );
    send();
}
