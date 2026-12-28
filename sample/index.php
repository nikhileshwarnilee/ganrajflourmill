<?php
require __DIR__.'/config.php';
?>
<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Practice store · Ganraj Flour Mill</title>
<style>
@font-face{font-family:Jakarta;src:url(shared/jakarta.woff2)}
*{box-sizing:border-box}
body{font:15px/1.6 Jakarta,sans-serif;margin:0;background:#f6f6fb;color:#20193b}
main{max-width:1110px;margin:auto;padding:30px 24px 54px}
header,section{display:flex;align-items:center;justify-content:space-between;gap:16px}
header img{width:min(54%,226px)}
header b{color:#815011;background:#ffedc9;padding:6px 12px;border-radius:18px;font-size:12px}
.hero{background:linear-gradient(90deg,#f3eaff 0%,#f3eaffee 37%,transparent 70%),url(frontend/images/atta-online.jpg) 82% center/cover;border-radius:22px;padding:clamp(26px,4vw,48px);margin:32px 0 22px}
h1,h2,p{margin:0}
h1{letter-spacing:-.055em;line-height:1.1;font-size:clamp(32px,4.5vw,52px);margin-bottom:14px}
p{color:#524d66}
.hero p{max-width:48%}
nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
a{color:#5830b5;text-decoration:none;font-weight:750}
nav a,article{background:white;border:1px solid #e2e0ed;border-radius:19px;padding:24px}
nav a{display:flex;flex-direction:column;gap:14px;transition:.16s}
nav a:hover,nav a:focus-visible{border-color:currentColor;transform:translateY(-3px)}
nav a:nth-child(2){color:#067253}
nav a:nth-child(3){color:#1658a0}
nav strong{display:flex;align-items:center;gap:12px;font-size:21px;letter-spacing:-.04em}
nav svg{width:28px;height:28px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
nav p{font-weight:500;font-size:14px;flex:1}
nav b{font-size:14px}
article{margin-top:22px}
h2{font-size:21px;margin-bottom:12px;letter-spacing:-.03em}
section{border-top:1px solid #eceaf1;padding:14px 0}
section:last-child{padding-bottom:0}
section a{flex:none}
section p{font-size:14px}
small{display:block;margin-top:18px;color:#676176}
@media(max-width:720px){nav{grid-template-columns:1fr;gap:12px}main{padding:22px 15px}.hero{background-position:72%;padding:24px 18px}.hero p{max-width:72%;font-size:13px}.hero h1{max-width:65%}nav a{padding:18px;gap:9px}section{align-items:start;flex-direction:column;gap:5px}}
</style></head>
<body><main><header><img src="uploads/0e6cff6168729bb79d5bb759c393ba8d.png" alt="Ganraj Flour Mill"><b>Practice store</b></header>
<div class="hero"><h1>Try an order<br>from start to finish.</h1><p>Choose a panel and click <b>Sign in</b>. Each panel uses the same sample orders. No money or messages leave this practice store.</p></div>
<nav>
<a href="frontend/#login"><strong><svg viewBox="0 0 24 24"><path d="M4 8h16l2 13H2L4 8ZM8 10V6a4 4 0 1 1 8 0v4"/></svg>Customer</strong><p>Aarav Patil · Shop, check delivery codes and download invoices.</p><b>Open shop →</b></a>
<a href="admin/"><strong><svg viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>Owner</strong><p>Neha Kulkarni · Prepare orders, assign deliveries and review sales.</p><b>Open owner panel →</b></a>
<a href="delivery/"><strong><svg viewBox="0 0 24 24"><path d="M3 17H1V5h13v12H7m7-9h4l4 5v4h-2m-6 0h2"/><circle cx="5" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg>Driver</strong><p>Rohan Shinde · Load packed items, follow a route and confirm delivery.</p><b>Open delivery panel →</b></a>
</nav>
<article><h2>Orders to try</h2>
<section><p><b>#61 · Add to a trip</b><br>Pick up the extra pack for Aarav, then open My route. Check My orders in his customer account or use the practice OTP 654321.</p><a href="delivery/#load">Shop pickup →</a></section>
<section><p><b>#48 · Finish a split order</b><br>One item has already arrived. Pack the remaining items and assign a driver.</p><a href="admin/#order/48">Open order →</a></section>
<section><p><b>#33 · Check two invoices</b><br>Compare two deliveries and see how the fee appears only on the first.</p><a href="frontend/#order/33">View invoices →</a></section>
<section><p><b>Review the business</b><br>Select All dates to see the full practice history.</p><a href="admin/#reports">View reports →</a></section></article>
<small>Local sample database · Simulated payment, mail, location and delivery proof. Use fictional details only. Your changes here stay separate from the main store.</small>
</main></body></html>