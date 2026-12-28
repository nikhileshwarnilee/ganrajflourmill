<?php
if (!isset($portal, $script)) { http_response_code(404); exit; }
$base = $portal === 'shop' ? './' : '../';
?>
<!doctype html>
<html lang="en-IN" data-portal="<?= $portal ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ganraj Flour Mill</title>
<link rel="preload" as="font" href="<?= $base ?>shared/jakarta.woff2" crossorigin>
<link rel="stylesheet" href="<?= $base ?>shared/style.css?v=36">
<?php if ($portal === 'shop'): ?>
<link rel="manifest" href="./manifest.php">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./frontend/shop-180.png">
<link rel="icon" href="./frontend/shop-192.png">
<script defer src="./frontend/app.js?v=36"></script>
<?php elseif ($portal === 'delivery'): ?>
<link rel="stylesheet" href="./delivery.css?v=36">
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./driver-192.png">
<script defer src="./tools.js?v=36"></script>
<?php endif; ?>
<link rel="stylesheet" href="<?= $base ?>shared/launch.css?v=36">
<script defer src="<?= $base ?>shared/access.js?v=36"></script>
<script defer src="<?= $base ?>shared/core.js?v=36"></script>
<script defer src="<?= $base ?>shared/fields.js?v=36"></script>
<link rel="stylesheet" href="<?= $base ?>shared/catalog.css?v=36">
<link rel="stylesheet" href="<?= $base ?>shared/destinations.css?v=36">
<script defer src="<?= $base ?>shared/destinations.js?v=36"></script>
<link rel="stylesheet" href="<?= $base ?>shared/workflow.css?v=36">
<script defer src="<?= $base ?>shared/workflow.js?v=36"></script>
<script defer src="<?= $base ?>shared/cases.js?v=36"></script>
<?php if($portal!=="shop"): ?><script defer src="<?= $base ?>shared/sheets.js?v=36"></script><?php endif; ?>
<link rel="stylesheet" href="<?= $base ?>shared/timing.css?v=36">
<script defer src="<?= $base ?>shared/timing.js?v=36"></script>
<?php if($portal==="owner"): ?><script defer src="./performance.js?v=36"></script><script defer src="./reports.js?v=36"></script><?php endif; ?>
<?php if($portal!=="delivery"): ?><script defer src="<?= $base ?>shared/commerce.js?v=37"></script><link rel="stylesheet" href="<?= $base ?>shared/commerce.css?v=36"><?php endif; ?>
<script defer src="<?= $base ?>shared/orders.js?v=36"></script>
<?php if ($portal !== 'shop'): ?>
<link rel="stylesheet" href="<?= $base ?>shared/staff.css?v=36">
<link rel="stylesheet" href="<?= $base ?>shared/rounds.css?v=36">
<script defer src="<?= $base ?>shared/rounds.js?v=36"></script>
<script defer src="<?= $base ?>shared/staff.js?v=36"></script>
<?php endif; ?>
<?php if ($portal === "owner"): ?><script defer src="./settings.js?v=36"></script><script defer src="./launch.js?v=37"></script><script defer src="./kitchen.js?v=36"></script><script defer src="./catalog.js?v=36"></script><script defer src="./records.js?v=36"></script><?php elseif($portal==="shop"): ?><script defer src="./frontend/addresses.js?v=36"></script><?php endif; ?>
<script defer src="./<?= $script ?>?v=36"></script>
<script defer src="<?= $base ?>shared/start.js?v=36"></script>
</head>
<body><header></header><main></main><footer></footer></body>
</html>