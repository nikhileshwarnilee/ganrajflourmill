<?php
if (!isset($portal, $script)) { http_response_code(404); exit; }
?>
<!doctype html>
<html lang="en-IN" data-portal="<?= $portal ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ganraj Flour Mill · Practice</title>
<style>.trainingLabel{background:#fff0cf;color:#704309;text-align:center;font:700 12px/1.5 system-ui;padding:6px 10px}.trainingLabel a{color:inherit;text-decoration:underline}.staff .trainingLabel{position:relative;z-index:1}@media print{.trainingLabel{display:none}}</style>
<link rel="preload" as="font" href="../shared/jakarta.woff2" crossorigin>
<link rel="stylesheet" href="../shared/style.css?v=36">
<?php if ($portal === 'shop'): ?>
<link rel="manifest" href="./manifest.php">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./shop-180.png">
<link rel="icon" href="./shop-192.png">
<script defer src="./app.js?v=36"></script>
<?php elseif ($portal === 'delivery'): ?>
<link rel="stylesheet" href="./delivery.css?v=36">
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./driver-192.png">
<script defer src="./tools.js?v=36"></script>
<?php endif; ?>
<link rel="stylesheet" href="../shared/launch.css?v=36">
<script defer src="../shared/access.js?v=36"></script>
<script defer src="../shared/core.js?v=36"></script>
<script defer src="../shared/fields.js?v=36"></script>
<link rel="stylesheet" href="../shared/catalog.css?v=36">
<link rel="stylesheet" href="../shared/destinations.css?v=36">
<script defer src="../shared/destinations.js?v=36"></script>
<link rel="stylesheet" href="../shared/workflow.css?v=36">
<script defer src="../shared/workflow.js?v=36"></script>
<script defer src="../shared/cases.js?v=36"></script>
<?php if($portal!=="shop"): ?><script defer src="../shared/sheets.js?v=36"></script><?php endif; ?>
<link rel="stylesheet" href="../shared/timing.css?v=36">
<script defer src="../shared/timing.js?v=36"></script>
<?php if($portal==="owner"): ?><script defer src="./performance.js?v=36"></script><script defer src="./reports.js?v=36"></script><?php endif; ?>
<?php if($portal!=="delivery"): ?><script defer src="../shared/commerce.js?v=36"></script><link rel="stylesheet" href="../shared/commerce.css?v=36"><?php endif; ?>
<script defer src="../shared/orders.js?v=36"></script>
<?php if ($portal !== 'shop'): ?>
<link rel="stylesheet" href="../shared/staff.css?v=36">
<link rel="stylesheet" href="../shared/rounds.css?v=36">
<script defer src="../shared/rounds.js?v=36"></script>
<script defer src="../shared/staff.js?v=36"></script>
<?php endif; ?>
<?php if ($portal === "owner"): ?><script defer src="./settings.js?v=36"></script><script defer src="./launch.js?v=36"></script><script defer src="./kitchen.js?v=36"></script><script defer src="./catalog.js?v=36"></script><script defer src="./records.js?v=36"></script><?php elseif($portal==="shop"): ?><script defer src="./addresses.js?v=36"></script><?php endif; ?>
<script defer src="./<?= $script ?>?v=36"></script>
<script defer src="../shared/start.js?v=36"></script>
</head>
<body><div class="trainingLabel">Sample store · No real payments or emails · <a href="../">Switch panel</a></div><header></header><main></main><footer></footer></body>
</html>