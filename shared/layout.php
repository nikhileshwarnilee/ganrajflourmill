<?php
if (!isset($portal, $script)) { http_response_code(404); exit; }
?>
<!doctype html>
<html lang="en-IN" data-portal="<?= $portal ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ganraj Flour Mill</title>
<link rel="preload" as="font" href="../shared/jakarta.woff2" crossorigin>
<link rel="stylesheet" href="../shared/style.css?v=35">
<?php if ($portal === 'shop'): ?>
<link rel="manifest" href="./manifest.php">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./shop-180.png">
<link rel="icon" href="./shop-192.png">
<script defer src="./app.js?v=35"></script>
<?php elseif ($portal === 'delivery'): ?>
<link rel="stylesheet" href="./delivery.css?v=35">
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#6135cf">
<link rel="apple-touch-icon" href="./driver-192.png">
<script defer src="./tools.js?v=35"></script>
<?php endif; ?>
<link rel="stylesheet" href="../shared/launch.css?v=35">
<script defer src="../shared/access.js?v=35"></script>
<script defer src="../shared/core.js?v=35"></script>
<script defer src="../shared/fields.js?v=35"></script>
<link rel="stylesheet" href="../shared/catalog.css?v=35">
<link rel="stylesheet" href="../shared/destinations.css?v=35">
<script defer src="../shared/destinations.js?v=35"></script>
<link rel="stylesheet" href="../shared/workflow.css?v=35">
<script defer src="../shared/workflow.js?v=35"></script>
<script defer src="../shared/cases.js?v=35"></script>
<?php if($portal!=="shop"): ?><script defer src="../shared/sheets.js?v=35"></script><?php endif; ?>
<link rel="stylesheet" href="../shared/timing.css?v=35">
<script defer src="../shared/timing.js?v=35"></script>
<?php if($portal==="owner"): ?><script defer src="./performance.js?v=35"></script><script defer src="./reports.js?v=35"></script><?php endif; ?>
<?php if($portal!=="delivery"): ?><script defer src="../shared/commerce.js?v=35"></script><link rel="stylesheet" href="../shared/commerce.css?v=35"><?php endif; ?>
<script defer src="../shared/orders.js?v=35"></script>
<?php if ($portal !== 'shop'): ?>
<link rel="stylesheet" href="../shared/staff.css?v=35">
<link rel="stylesheet" href="../shared/rounds.css?v=35">
<script defer src="../shared/rounds.js?v=35"></script>
<script defer src="../shared/staff.js?v=35"></script>
<?php endif; ?>
<?php if ($portal === "owner"): ?><script defer src="./settings.js?v=35"></script><script defer src="./launch.js?v=35"></script><script defer src="./kitchen.js?v=35"></script><script defer src="./catalog.js?v=35"></script><script defer src="./records.js?v=35"></script><?php elseif($portal==="shop"): ?><script defer src="./addresses.js?v=35"></script><?php endif; ?>
<script defer src="./<?= $script ?>?v=35"></script>
<script defer src="../shared/start.js?v=35"></script>
</head>
<body><header></header><main></main><footer></footer></body>
</html>