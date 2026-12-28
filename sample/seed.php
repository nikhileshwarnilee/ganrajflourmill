<?php
if(PHP_SAPI!=='cli')exit;
chdir(__DIR__);
define('STORE_API',true);
date_default_timezone_set("Asia/Kolkata");
require "policies.php";
require "payments.php";
require "shared/commerce.php";
$c=require "config.php";
$db=new PDO($c['dsn'],$c['user'],$c['password'],[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
function query($sql,...$args){global $db;$q=$db->prepare($sql);$q->execute($args);return $q;}
function one($sql,...$args){return query($sql,...$args)->fetch();}
function check($ok,$msg="Practice seed failed"){if(!$ok)throw new RuntimeException($msg);}
function stamp($t){return $t?date('Y-m-d H:i:s',$t):null;}
function encodeRow($v){return json_encode($v,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);}
function addRecord($table,$values){
 global $db;
 query("INSERT INTO $table (".implode(",",array_keys($values)).") VALUES(".implode(",",array_fill(0,count($values),"?")).")",...array_values($values));
 return (int)$db->lastInsertId();
}
$db->exec("SET time_zone='+05:30'");
check(one("SELECT database() db")['db']==='ganraj_sample'&&!one('SELECT id FROM orders LIMIT 1')&&!one("SELECT id FROM users WHERE email is not null"),'Requires a fresh practice database.');
$db->beginTransaction();
$now=time();
$pass=password_hash("Practice123!",PASSWORD_DEFAULT);
foreach([1=>['Neha Kulkarni','owner'],2=>['Rohan Shinde','driver']] as $id=>[$name,$email])query('UPDATE users SET name=?,email=?,pass=?,verified=1 WHERE id=?',$name,$email.'@example.test',$pass,$id);
$other=addRecord("users",['name'=>'Pranav More','email'=>'pranav@example.test','role'=>'delivery','pass'=>$pass,'verified'=>1]);
addRecord("users",['name'=>'Nilesh Desai','email'=>'nilesh@example.test','role'=>'delivery','pass'=>$pass,'active'=>0]);
$upi=['upiId'=>'sample-only@invalid','phone'=>'9000000000','qr'=>'uploads/practice-qr.png'];
writeCommerceOption(2,['mode'=>'off','cod'=>true,'upi'=>$upi]);
writeCommerceOption(3,['dispatch'=>'both','otp'=>'Required','methods'=>['Cash','UPI','Card'],'proof'=>true,'instructions'=>'Practice only. Do not collect money. Use the sample receipt for photo confirmation.']);
writeCommerceOption(4,['until'=>'Preparing','minutes'=>0,'automatic'=>false,'note'=>'Requests are reviewed before dispatch. Keep your order number ready.','inPanel'=>false]);
$plan=timingDefaults()+[];
$plan['queue']=1;$plan['travel']=1;$plan['warn']=1;
writeCommerceOption(5,$plan);
writeCommerceOption(6,2);
$smtp=['host'=>'smtp.example.test','port'=>587,'security'=>'tls','username'=>'orders@example.test','password'=>'simulated','sender'=>'orders@example.test','senderName'=>'Ganraj Practice Store','reply'=>'care@example.test'];
query('INSERT INTO settings(id,data) VALUES(7,?)',sealCredentials($smtp));
$pages=publicPolicies($db);
$pages['rich']=true;$pages['legal']='Ganraj Flour Mill · Sample store';$pages['phone']='+91 90000 00000';$pages['email']='care@example.test';
$pages['address']='Shop 4, Shivtara Arcade, Paud Road, Kothrud, Pune 411038';
$pages['gst']='SAMPLE-GSTIN';$pages['fssai']='SAMPLE-FSSAI';$pages['published']=true;$pages['updated']=date('Y-m-d');
$pages['contact'].='<h3>Visiting the shop</h3><p>Use the street entrance near the bus stop. Our sample customer care team handles:</p><ul><li>Delivery changes</li><li>Pack sizes and availability</li><li>Returns and payment enquiries</li></ul>';
$pages['about'].='<h3>Our favourites</h3><ul><li>Whole wheat atta for everyday rotis</li><li>Bhajani chakli for tea time</li><li>Besan ladoo for celebrations</li></ul>';
writeCommerceOption(8,$pages);
writeCommerceOption(9,['prefix'=>'SAMPLE','auto'=>true,'showLogo'=>true,'gst'=>true,'tax'=>'5','feeTax'=>'5','footer'=>'Sample invoice for training only. All amounts, taxes and registration details are illustrative. No payment is due.']);
$alerts=noticeOptions();$alerts["owner"]=array_keys(noticeTypes());writeCommerceOption(10,$alerts);
query("UPDATE catalog_master SET preferred=(label='kg') WHERE kind='unit'");
query("INSERT INTO catalog_master(kind,label) VALUES ('unit','box'),('category','Gift boxes')");
query("INSERT INTO catalog_master(kind,label,archived_at) VALUES ('unit','bundle',NOW()-INTERVAL 5 DAY),('category','Winter specials',NOW()-INTERVAL 4 DAY)");
query("INSERT INTO products(name,category,pack,price,available,active,details,image,parent,archived_at) SELECT name,category,'2 kg',125,0,0,details,image,1,NOW()-INTERVAL 3 DAY FROM products WHERE id=1");
query("INSERT INTO products(name,category,pack,price,available,active,details,image,parent) SELECT name,category,'3 kg',190,0,1,details,image,1 FROM products WHERE id=1");
query("INSERT INTO products(name,category,pack,price,available,active,details,image,parent) SELECT 'Diwali Ladoo Box','Gift boxes','1 box',480,0,0,details,image,0 FROM products WHERE id=4");
query("UPDATE products SET available=0 WHERE id IN(7,15)");
$products=query('SELECT id,name,category,pack,price FROM products WHERE id<=16')->fetchAll(PDO::FETCH_UNIQUE|PDO::FETCH_ASSOC);
$people=['Aarav Patil','Meera Joshi','Tanvi Shah','Sagar Bhosale','Aditi Kulkarni','Isha More','Sameer Deshmukh','Rutuja Nair','Sneha Jadhav','Omkar Kale','Maya Rao','Akshay Pawar','Priya Jain','Rahul Naik','Avni Shah','Ankit Mali'];
$sites=[
 ['Kothrud','411038','Sahyadri Heights','Paud Road','Near the community garden'],
 ['Kothrud','411038','Megh Malhar','Karve Road','Next to the bus stop'],
 ['Baner','411045','Orchid Residency','Baner Road','Opposite the sports park'],
 ['Aundh','411007','Green View','ITI Road','Beside the library'],
 ['Shivajinagar','411005','Riverside Enclave','Model Colony Road','Near the main gate'],
 ['Koregaon Park','411001','Banyan Court','North Main Road','Lane 4 entrance'],
 ['Hadapsar','411028','Mango Grove','Magarpatta Road','Next to the playground']];
function sampleAddress($i,$office=false){
 global $people,$sites;
 [$area,$pin,$building,$street,$landmark]=$sites[$office?4:([0,0,1,2,2,3,4,5,6,4,1,0,2,5,3,6][$i])];
 return ['recipient'=>$people[$i],'phone'=>sprintf('900000%04d',$i+1),'flat'=>($office?'Office ':'Flat ').(101+$i*31),'building'=>$building,'street'=>$street,'area'=>$area,'landmark'=>$landmark,'city'=>'Pune','pin'=>$pin,'instructions'=>['Call from the gate.','Use the lift beside reception.','Please ring the bell once.','Leave with the recipient only.'][$i%4],'label'=>$office?'Office':'Home'];
}
foreach($people as $i=>$name){
 $customers[$i]=addRecord("users",['name'=>$name,'role'=>'customer','email'=>strtolower(explode(" ",$name)[0]).'@example.test','verified'=>1,'active'=>$i!==15?1:0,'pass'=>$pass]);
 if($i<5)addRecord('customer_addresses',['customer'=>$customers[$i],'details'=>encodeRow(sampleAddress($i,true))]);
 addRecord("customer_addresses",['customer'=>$customers[$i],'details'=>encodeRow(sampleAddress($i))]);
}
addRecord('customer_blocks',['customer'=>$customers[15],'phone'=>sampleAddress(15)['phone']]);
$proof=file_get_contents("uploads/practice-slip.png");
function sampleOrder($index,$status,$age,$method='COD',$pattern='',$driver=2,$pay='Cash',$late=false){
 global $now,$db,$customers,$products,$plan,$upi,$proof,$other;
 static $seq=0;
 $seq++;
 $start=$now-$age;
 $location=sampleAddress($index);
 $t=initialTiming($plan,$start);
 $finish=$status==='Delivered'?min($now-60,$t['due']+($late?25200:-16200)):null;
 if($finish&&$finish<$start)$finish=$start+1800;
 $codes=[1,[2,3,4,6,8,10,12][$seq%7],[5,9,11,13,14,16][$seq%6]];
 if($seq%4===0)$codes[]=$codes[1]===3?4:3;
 $lines=[];$sub=0;
 foreach($codes as $j=>$pid){
 $p=['id'=>$pid]+$products[$pid];
 $p['qty']=$j?1:1+$seq%3;$sub+=$p['qty']*$p['price'];$lines[]=$p;
 }
 $fee=$sub>=499?0:40;
 $total=$sub+$fee;
 $progress=in_array($status,['Preparing','Ready','Out for delivery','Delivered','Scheduled','Delivery failed']);
 $picked=$status==='Out for delivery'?$now-1200-$seq*3:($finish?$finish-2600:null);
 if($progress)$t['prep']=$start+300;
 if($progress&&$status!=='Preparing')$t['ready']=$start+900;
 if($picked)$t['pickup']=$picked;
 $step=match($status){'Scheduled','Delivery failed'=>'Ready','Cancelled'=>'Cancelled','Cancellation requested'=>'Preparing','UPI pending'=>'Placed',default=>$status};
 $work=array_fill(0,count($lines),$step);
 if($pattern==='mixed')$work[0]='Ready';
 if($pattern==='partial')$work[count($lines)-1]='Preparing';
 if($pattern==='extra')$work[1]='Ready';
 if($pattern==='remainder')$work[0]='Delivered';
 $retry=$status==='Scheduled'?$now+86400:null;
 if($retry){$t['source']='retry';$t['due']=$retry+10800;$t['note']='Rescheduled for a second delivery attempt.';}
 $paid=$method==='COD'?$status==='Delivered':$status!=='UPI pending';
 $due=$status==='Cancelled'&&$paid?$total:0;
 $ref='SAMPLE'.(810000+$seq);
 $hold=$status==='Cancellation requested';
 $driver=($progress||$pattern==='remainder')?$driver:null;
 $parts=[];
 if($status==='Delivered')$parts=$pattern==='split'?[[$lines[0]],array_slice($lines,1)]:[$lines];
 elseif($pattern==='remainder')$parts=[[$lines[0]]];
 $cod=$method==='COD';
 $id=addRecord('orders',[
 'customer'=>$customers[$index],'recipient'=>$location['recipient'],'phone'=>$location['phone'],'address'=>addressLine($location),'destination'=>encodeRow($location),'items'=>encodeRow($lines),'fee'=>$fee,'total'=>$total,'method'=>$method,'paid'=>(int)$paid,'status'=>$status,'rider'=>$driver,'created'=>stamp($start),'picked_at'=>stamp($picked),'delivered_at'=>stamp($finish),
 'work'=>encodeRow($work),'timing'=>encodeRow($t),'run_no'=>count($parts),'split_ok'=>(int)in_array($pattern,['split','partial','extra','remainder']),
 'otp_policy'=>$picked?'Required':'Off','otp_verified'=>(int)!!$finish,'collection_method'=>$finish&&$cod?$pay:null,'proof_count'=>$finish&&$cod?1:0,
 'payment'=>$paid&&!$cod?$ref:null,'gateway'=>$method==='Razorpay'?'SAMPLE-ORDER-'.$seq:null,
 'upi_ref'=>$method==='UPI'?$ref:null,'upi_details'=>$method==='UPI'?encodeRow($upi):null,
 'held_status'=>$hold?'Preparing':null,'retry_at'=>stamp($retry),'refund_due'=>$due,'refund_state'=>$due?$pattern:null,'refund_ref'=>$due&&$pattern==='Refunded'?'SAMPLE-REF-'.$seq:null]);
 if($status==='Out for delivery')addRecord('delivery_codes',['order_id'=>$id,'code'=>"654321"]);
 foreach($parts as $i=>$part){
 $amount=array_sum(array_map(fn($v)=>$v['price']*$v['qty'],$part))+($i?0:$fee);
 $at=$finish?$finish-(count($parts)-1-$i)*7200:$start+2000;
 $run=addRecord("delivery_runs",["order_id"=>$id,"rider"=>$driver,"items"=>encodeRow($part),"total"=>$amount,"fee"=>$i?0:$fee,"collection_method"=>$cod?$pay:null,"otp_policy"=>"Required","otp_verified"=>1,"proof_count"=>$cod?1:0,"picked_at"=>stamp($at-900),"delivered_at"=>stamp($at),"settled_at"=>$cod&&$pay==='Cash'&&$at<$now-3*86400?stamp($at+7200):null,"due_epoch"=>$t['due']]);
 if($cod)addRecord("delivery_proofs",["order_id"=>$id,"run_id"=>$run,"slot"=>1,"mime"=>"image/png","image"=>$proof]);
 $invoice=issueInvoice($id,$run);
 query("UPDATE shop_invoices SET issued=? WHERE id=?",stamp($at),$invoice);
 }
 $actor=$customers[$index];
 $event=function($kind,$note,$op,$when)use($id){addRecord("order_events",['order_id'=>$id,'kind'=>$kind,'note'=>$note,'actor'=>$op,'stamp'=>stamp($when)]);};
 if($hold||$status==='Cancelled')$event('Cancellation requested','Ordered the wrong pack size.',$actor,$start+600);
 if($status==='Cancelled')$event('Order cancelled','Approved before pickup.',1,$start+1200);
 if($due&&$pattern==='Refunded')$event('Refund completed','SAMPLE-REF-'.$seq,1,$start+2400);
 if(in_array($status,['Delivery failed','Scheduled']))$event('Delivery failed',$retry?'Recipient requested another day.':'No answer at the gate.',$driver,$start+3600);
 if($retry)$event('Redelivery scheduled','Return after the customer confirms availability.',1,$start+5000);
 if($pattern==='extra')$event('Extra items packed','Ready to add to the existing trip.',1,$now-120);
 $topic=match($status){'Ready'=>'ready','Preparing'=>'preparing','Delivered'=>'delivered','Cancelled'=>$due?'refund':'cancel','UPI pending'=>'payment','Out for delivery'=>'dispatch','Scheduled'=>'retry','Cancellation requested'=>'cancel','Delivery failed'=>'failed',default=>'placed'};
 $title=noticeTypes()[$topic];
 if($pattern==='extra')$title='More packs ready for pickup';
 if($pattern==='partial')$title='Part of the order is ready';
 if($due)$title=$pattern==='Refunded'?'Refund completed':'Refund awaiting action';
 foreach([$actor,1] as $target)addRecord('shop_alerts',['user_id'=>$target,'order_id'=>$id,'topic'=>$topic,'title'=>$title,'body'=>"Practice order #$id · $status · ₹$total",'created'=>stamp($finish?:($picked?:$start+600)),'seen'=>(int)($age>86400*3)]);
 return $id;
}
// Vary actual completion days and payment methods across multiple report periods.
foreach([86,75,63,52,46,40,35,32,29,28,27,26,25,24,23,22,21,20,19,18,17,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1] as $i=>$days){
 sampleOrder($i%16,'Delivered',$days*86400+12000,['COD','UPI','COD','Razorpay','COD'][$i%5],$i%8===0?'split':'',$i%4===2?$other:2,['Cash','UPI','Card','Cash'][$i%4],$i%5===0);
}
sampleOrder(0,'Delivered',15000,'COD','split',2,'Cash');
sampleOrder(2,'Delivered',9600,'COD','',2,'UPI');
sampleOrder(1,'Delivered',5500,'COD','',2,'Card');
sampleOrder(0,'Cancelled',8*86400,'UPI','Refunded');
sampleOrder(6,'Cancelled',6*86400,'COD');
sampleOrder(7,'Cancelled',86400,'UPI','Due');
sampleOrder(5,'Scheduled',86400*2);
sampleOrder(3,'Delivery failed',86400*4);
sampleOrder(4,'Cancellation requested',8100,'UPI');
sampleOrder(0,'UPI pending',2200,'UPI');
sampleOrder(0,'Preparing',38000,'COD','remainder');
sampleOrder(4,'Preparing',86400+3700,'UPI','mixed');
sampleOrder(5,'Preparing',8700,'COD','mixed');
sampleOrder(1,'Preparing',4800,'COD');
sampleOrder(6,'Ready',172800,'UPI','',$other);
sampleOrder(0,'Ready',3800);
sampleOrder(1,'Ready',13800,'COD','partial');
sampleOrder(3,'Ready',8600,'UPI');
sampleOrder(2,'Ready',86400+5200,'COD','partial');
sampleOrder(9,'Out for delivery',12700,'UPI','',$other);
sampleOrder(3,'Out for delivery',14400,'COD');
sampleOrder(2,'Out for delivery',11200,'UPI');
sampleOrder(1,'Out for delivery',9300,'COD');
sampleOrder(0,'Out for delivery',86400+4500,'COD','extra');
foreach([1,3,4,5,0] as $i)sampleOrder($i,'Placed',1100+$i*360,$i===5?'UPI':'COD');
$db->commit();
echo "Practice orders: ".one("select count(*) n from orders")["n"].PHP_EOL;
