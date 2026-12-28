<?php
require dirname(__DIR__)."/policies.php";
ini_set("display_errors","0");
header("Content-Type: text/html; charset=UTF-8");
header("X-Content-Type-Options: nosniff");
function h($v){return htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,"UTF-8");}
$titles=pageTitles();
$key=$_GET["page"]??"about";
if(!is_string($key)||!isset($titles[$key])){http_response_code(404);exit("Page not found");}
try{
 $c=require dirname(__DIR__)."/config.php";
 $db=new PDO($c["dsn"],$c["user"],$c["password"]);
 $s=json_decode($db->query("SELECT data FROM settings WHERE id=1")->fetchColumn(),true);
 $p=publicPolicies($db);
 $t=json_decode($db->query("SELECT data FROM settings WHERE id=5")->fetchColumn()?:'{}',true);
}catch(Throwable $e){http_response_code(503);exit("The store is temporarily unavailable.");}
$brand=$s["brand"]?:$p["legal"];
?>
<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=h($titles[$key]." · ".$brand)?></title>
<link rel="stylesheet" href="../shared/style.css?v=29"><link rel="stylesheet" href="../shared/catalog.css?v=29"><link rel="stylesheet" href="../shared/launch.css?v=29">
</head><body class="policyPage" style="--color:<?=h($s["color"])?>">
<header><div class="wrap row"><a href="./" class="brand"><?php if($s["logo"]): ?><img src="../<?=h($s["logo"])?>" data-size="<?=h($s["logoSize"]??"auto")?>" alt="<?=h($brand)?>"><?php endif; if(!$s["logo"]||empty($s["hideBrand"]))echo h($brand);?></a><a href="./" class="outline">Back to shop</a></div></header>
<main class="wrap infoLayout">
<nav aria-label="Shop information"><?php foreach($titles as $k=>$title):?><a href="?page=<?=$k?>" <?=$k===$key?'aria-current="page"':''?>><?=h($title)?></a><?php endforeach;?></nav>
<section class="panel"><small><?=h($brand)?> · Pune <?=isset($p["updated"])?" · Updated ".h($p["updated"]):""?></small><h1><?=h($titles[$key])?></h1>
<?php if(!$p["published"]):?><p class="sampleNote">Preview · Sample business details and policies are awaiting shop approval.</p><?php endif;?>
<div class="description policyBody"><?=$p[$key]?></div>
<?php if($key==="shipping"):?>
<h2>Delivery charges</h2><p>₹<?=(int)$s["fee"]?> per order · Free from ₹<?=(int)$s["free"]?>.</p>
<?php if(($t["unit"]??"days")==="days"):$days=$t?($t["queue"]+$t["prep"]+$t["travel"]):1;?>
<p>Initial estimate <?= $days ? "within ".$days." calendar day".($days===1?"":"s") : "the same day" ?> by <?=h($t["close"]??"20:00")?> IST. At or after this time, counting starts the following day.</p><?php endif;?>
<h2>Serviceable PIN codes</h2><p><?=h(str_replace(",",", ",$s["pins"]))?></p><?php endif;?>
<div class="businessInfo"><h2><?=h($p["legal"])?></h2><p><?=h($p["address"])?><br><?=h($p["hours"])?></p>
<?php if($p["published"]):?><a class="link" href="tel:<?=h(preg_replace('/[^0-9+]/','',$p["phone"]))?>"><?=h($p["phone"])?></a> · <a class="link" href="mailto:<?=h($p["email"])?>"><?=h($p["email"])?></a>
<?php else:?><?=h($p["phone"]." · ".$p["email"])?><?php endif;?>
<?php foreach(["fssai"=>"FSSAI","gst"=>"GSTIN"] as $k=>$l)if($p[$k])echo "<p>".$l." ".h($p[$k])."</p>";?>
</div></section></main></body></html>