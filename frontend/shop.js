function portalPages() {
  return {
    shop,
    invoice: invoicePage,
    notices,
    install: installPage,
    product: detail,
    area: deliveryInfo,
    saved: shop,
    checkout,
    addresses: addressBook,
    address: addressEdit,
    forget: addressEdit,
    orders,
    order: orderPage,
    action: reviewAction,
    account,
    login: auth,
    register: auth,
    about,
  };
}
document.onkeydown = (e) => {
  if (
    e.key === "/" &&
    $(".search input") &&
    !e.target.matches("input,textarea,select")
  ) {
    e.preventDefault();
    $(".search input").focus();
  }
};
function search(value) {
  term = value;
  cat = "";
  if (route !== "shop") {
    history.pushState(null, "", "#shop");
    render();
    $(".search input").focus();
  }
  grid();
}
function shop() {
  return `${route === "saved" ? back("", "Shop") : installStrip() + homepageBanners()}
 <section class="catalog"><div class="row"><div class="title"><h2>${route === "saved" ? "Favourites" : "Quick shop"}</h2><span id="results"></span></div>
 <label class="sort">${icon("sort")}<select aria-label="Sort products" onchange="sort=this.value;grid()">
 ${["Sort by", "Price: low to high", "Price: high to low", "Name A–Z", "In stock first"].map((v, i) => `<option value="${i}" ${i == sort ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
 <div id="filters"></div><div id="cards"></div></section><div id="fast"></div>`;
}
function grid() {
  const list = [...groups.keys()],
    cats = ["", ...new Set(list.map((k) => sku(k).category))];
  if ($(".hero")) $(".hero").hidden = !!term;
  $("#filters").innerHTML =
    cats
      .map(
        (c, i) =>
          `<button class="${cat === c ? "on" : ""}" data-category="${esc(c)}" onclick="cat=this.dataset.category;grid()">${i ? `<img src="${data.products.find((p) => p.category === c).image}" alt="">` : icon("All")}${esc(c || "All products")}</button>`,
      )
      .join("") +
    (route === "shop"
      ? href("saved", icon("heart") + "Favourites", "favLink")
      : "");
  const filtered = list.filter((k) => {
    let p = sku(k);
    return (
      (route !== "saved" || saved.includes(k)) &&
      (!cat || p.category === cat) &&
      [p.name, p.category, ...group(k).map((v) => v.pack)]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase())
    );
  });
  if (+sort)
    filtered.sort((a, b) => {
      let x = sku(a),
        y = sku(b);
      return [
        0,
        x.price - y.price,
        y.price - x.price,
        x.name.localeCompare(y.name),
        Number(!!y.available) - Number(!!x.available),
      ][sort];
    });
  $("#results").textContent =
    filtered.length + " item" + (filtered.length === 1 ? "" : "s");
  $("#cards").innerHTML =
    (!list.length && route === "shop"
      ? empty(
          "Our catalogue is coming soon",
          "Please check back for products and prices.",
        )
      : "") ||
    filtered.map((k) => `<article id="p${k}">${card(k)}</article>`).join("") ||
    empty(
      route === "saved" ? "No matching favourites" : "No products found",
      btn("Show all products", "term=cat='';go('shop')"),
    );
  fast();
}
function card(k, full = false) {
  let p = sku(k);
  return `<div class="photo ${p.available ? "" : "unavailable"}">${href("product/" + k, `<img src="${p.image}" alt="${esc(p.name)}">`)}
 <button aria-label="Save ${esc(p.name)}" aria-pressed="${saved.includes(k)}" onclick="favourite(${k})">${icon("heart")}</button></div>
 <div class="desc"><small>${esc(p.category)}</small>${href("product/" + k, esc(p.name), "name")}
 ${full ? `<div class="description">${p.details}</div><p>${p.available ? "Available" : "Out of stock"}</p>` : ""}
 <div class="row price"><strong>${money(p.price)}</strong><select aria-label="Pack size for ${esc(p.name)}" onchange="selected[${k}]=+this.value;redraw(${k})">${group(
   k,
 )
   .map(
     (v) =>
       `<option value="${v.id}" ${v.id === p.id ? "selected" : ""}>${esc(v.pack)}${v.available || v.id === p.id ? "" : " · Out of stock"}</option>`,
   )
   .join("")}</select></div>
 ${step(p, full)}</div>`;
}
function step(p, full = false) {
  let qty = cart[p.id] || 0;
  return !p.available
    ? '<button class="outline sold" disabled>Out of stock</button>'
    : `<div class="buy">${qty ? `<div class="step">${btn("−", "change(" + p.id + ",-1)", "minus")}<input class="qty" inputmode="numeric" aria-label="Quantity of ${esc(p.name)} ${esc(p.pack)}" value="${qty}" maxlength="2" onfocus="this.select()" onchange="setQty(${p.id},this)" onkeydown="if(event.key==='Enter')this.blur()"><button type="button" onclick="change(${p.id},1)" ${qty >= 50 ? "disabled" : ""}>+</button></div>` : btn(icon("plus") + "Add to cart", "change(" + p.id + ",1)", "add")}${full ? btn("Buy now", `buyNow(${p.id})`) : ""}</div>`;
}
function buyNow(pid) {
  if (!cart[pid]) change(pid, 1);
  go("checkout");
}
function favourite(k) {
  saved = saved.includes(k) ? saved.filter((n) => n !== k) : [...saved, k];
  localStorage.setItem("ganrajSaved", JSON.stringify(saved));
  if (route === "saved") grid();
  else redraw(k);
}
function redraw(k) {
  let el = $("#p" + k);
  if (el) el.innerHTML = card(k, route === "product");
}
function detail() {
  return (
    back("", "Continue shopping") +
    (group(id).length
      ? `<section class="detail" id="p${id}">${card(id, true)}</section><div id="fast"></div>`
      : empty("Product unavailable"))
  );
}
function count() {
  return Object.values(cart).reduce((a, b) => a + b, 0);
}
function persist() {
  localStorage.setItem("ganrajBasket", JSON.stringify(cart));
  if ($("#count")) $("#count").textContent = count();
}
function setQty(pid, el) {
  const max = 50;
  if (!/^\d+$/.test(el.value) || +el.value > max) {
    el.value = cart[pid];
    return message("Enter a quantity between 0 and " + max + ".", true);
  }
  change(pid, +el.value - cart[pid]);
}
function swapPack(old, el) {
  const next = +el.value,
    n = cart[old] + (cart[next] || 0);
  const p = product(next);
  if (!p.available || n > 50) {
    el.value = old;
    return message("Choose an available pack, up to 50 per order.", true);
  }
  delete cart[old];
  cart[next] = n;
  selected[p.parent || p.id] = next;
  change(next, 0);
}
function change(pid, d) {
  let p = product(pid),
    n = (cart[pid] || 0) + d;
  if (!p?.available || n > 50) return;
  if (n <= 0) delete cart[pid];
  else cart[pid] = n;
  persist();
  if (route === "checkout") {
    if (!count()) return render();
    $("#summary").innerHTML = summary();
    $("#payTotal").textContent = money(totals().total);
  } else {
    redraw(p.parent || p.id);
    fast();
  }
}
function totals() {
  const sub = Object.keys(cart).reduce(
      (v, n) => v + product(n).price * cart[n],
      0,
    ),
    fee = sub >= s.free ? 0 : s.fee;
  return { sub, fee, total: sub + fee };
}
function fast() {
  if ($("#fast"))
    $("#fast").innerHTML = count()
      ? href(
          "checkout",
          `<span>${icon("bag")}${count()} · ${money(totals().sub)}</span>Checkout ${icon("arrow")}`,
          "primary fast",
        )
      : "";
}
function summary() {
  let { sub, fee, total } = totals();
  return (
    "<h2>Your cart</h2>" +
    Object.keys(cart)
      .map((pid) => {
        let p = product(pid);
        return `<div class="line"><img src="${p.image}" alt=""><div><b>${esc(p.name)}</b><select class="cartPack" aria-label="Change pack for ${esc(p.name)}" onchange="swapPack(${pid},this)">${group(
          p.parent || p.id,
        )
          .map(
            (v) =>
              `<option value="${v.id}" ${v.id == pid ? "selected" : ""} ${v.available ? "" : "disabled"}>${esc(v.pack)} · ${money(v.price)}</option>`,
          )
          .join("")}</select></div>${step(p)}</div>`;
      })
      .join("") +
    `<p class="row">Subtotal<b>${money(sub)}</b></p><p class="row">Delivery<b>${fee ? money(fee) : "Free"}</b></p>${fee ? `<small>Add ${money(s.free - sub)} for free delivery</small>` : ""}<h3 class="row">Total<span>${money(total)}</span></h3>`
  );
}
function pinList(preferred = "") {
  return combo(
    "pin",
    "PIN code",
    s.pins.split(",").filter(Boolean),
    preferred || localStorage.getItem("punePin") || "",
    "Search PIN codes",
  );
}
function checkout() {
  if (!data.shopOpen)
    return empty(
      "Orders will open soon",
      href("", "Continue browsing", "primary"),
    );
  if (!count())
    return empty("Your cart is empty", href("", "Shop products", "primary"));

  return (
    back("", "Continue shopping") +
    head("Checkout") +
    `<div class="split"><section class="panel" id="summary">${summary()}</section><section class="panel"><h2>Delivery details</h2>
 ${!signed() && data.mailReady ? "<p>Guest checkout · " + href("login/1", "Sign in to use your saved details", "link") + "</p>" : ""}
 ${form(
   "checkout",
   deliveryChoices() +
     paymentChoice() +
     '<small class="checkoutLinks">By ordering, you agree to our ' +
     infoLink("terms") +
     ". Read our " +
     infoLink("privacy") +
     ", " +
     infoLink("shipping") +
     " and " +
     infoLink("refunds") +
     ".</small>",
   '<span id="orderLabel">' +
     (data.gateway.cod ? "Place order" : "Continue to payment") +
     '</span> · <span id="payTotal">' +
     money(totals().total) +
     "</span>",
 )}</section></div>`
  );
}
function deliveryInfo() {
  return (
    back("", "Shop") +
    `<div class="narrow">${panel("Delivery areas", `<p>Delivery costs ${money(s.fee)} and is free from ${money(s.free)}.</p>${form("pin", pinList(), "Use this PIN code")}<p>${esc(data.sitePages.hours)}</p><p>${infoLink("shipping")}</p>`)}</div>`
  );
}
function about() {
  location.replace("./info.php?page=about");
  return infoLink("about");
}
function auth() {
  const reg = route === "register",
    suffix = id ? "/" + id : "";
  return (
    back(id === 1 ? "checkout" : "", id === 1 ? "Checkout" : "Shop") +
    '<div class="narrow">' +
    panel(
      reg ? "Create account" : "Sign in",
      !data.mailReady && (reg || !data.localLogin)
        ? "<p>Email sign-in will be available when the shop activates email. You can still order as a guest.</p>" +
            href(id === 1 ? "checkout" : "", "Continue as guest", "primary")
        : form(
            reg ? "register" : "login",
            reg
              ? input("name", "Full name") +
                  input("email", "Email address", "email") +
                  newPassField()
              : loginFields(),
            reg ? "Create account" : "Sign in",
          ) +
            (reg ? "" : recoverLink()) +
            (data.mailReady
              ? "<p>" +
                href(
                  (reg ? "login" : "register") + suffix,
                  reg
                    ? "Already registered? Sign in"
                    : "New here? Create account",
                  "link",
                ) +
                "</p>"
              : ""),
    ) +
    (user.role === "guest"
      ? "<p>Save your guest order number before signing in. Guest orders are available only in this session.</p>"
      : "") +
    "</div>"
  );
}
async function pay(oid) {
  const opts = await api("pay", { id: oid }),
    f = document.createElement("form");
  f.method = "POST";
  f.action = "https://api.razorpay.com/v1/checkout/embedded";
  const fields = {
    key_id: opts.key,
    order_id: opts.order_id,
    amount: opts.amount,
    currency: "INR",
    name: shopName(),
    callback_url: new URL("./api.php?a=return", location.href).href,
    cancel_url: new URL("./#order/" + oid, location.href).href,
    "prefill[contact]": data.orders.find((o) => o.id == oid).phone,
  };
  if (user.email) fields["prefill[email]"] = user.email;
  f.innerHTML = Object.entries(fields)
    .map(([k, v]) => hidden(k, v))
    .join("");
  document.body.append(f);
  f.submit();
}
function reorder() {
  let skipped = false;
  for (let item of items(order())) {
    let p = product(item.id);
    if (!p?.available || p.pack !== item.pack) {
      skipped = true;
      continue;
    }
    let n = (cart[item.id] || 0) + item.qty;
    cart[item.id] = Math.min(50, n);
    if (n > cart[item.id]) skipped = true;
  }
  persist();
  history.pushState(null, "", "#checkout");
  render();
  if (skipped)
    message(
      "Some packs are unavailable or limited. Please check the quantities.",
      true,
    );
}

function paymentChoice() {
  const g = data.gateway;
  const options = {
    off: g.manual
      ? `<option value="UPI">UPI · pay after placing order</option>`
      : "",
    test: '<option value="Razorpay Test">Razorpay · test payment only</option>',
    live: '<option value="Razorpay">Pay online with Razorpay</option>',
  };
  return (
    '<label>Payment method<select required name="method" onchange="paymentLabel(this.value)">' +
    (g.cod
      ? `<option value="COD">COD · ${data.collection.methods.join(" / ")}</option>`
      : "") +
    options[g.mode] +
    "</select></label><small>" +
    cancellationTerms() +
    "</small>"
  );
}
function paymentLabel(v) {
  $("#orderLabel").textContent =
    v === "Razorpay Test"
      ? "Test payment"
      : v === "COD" || v === "UPI"
        ? "Place order"
        : "Continue to payment";
}

function homepageBanners() {
  if (!s.banners.length) return "";
  const multiple = s.banners.length > 1;
  return `<section class="hero" aria-label="Shop highlights">
 <div class="slideDeck">${s.banners
   .map(
     (b, i) => `<div class="shopSlide" aria-hidden="${!!i}">
 <img src="${esc(b.image)}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
 <div class="pitch"><div class="eyebrow">${icon("truck")} ${s.fee && s.free ? "Free delivery on orders from " + money(s.free) : "Free delivery across service areas"}</div>
 <h1>${esc(b.headline)}${b.highlight ? "<br><em>" + esc(b.highlight) + "</em>" : ""}</h1>
 ${b.intro ? "<p>" + esc(b.intro) + "</p>" : ""}</div></div>`,
   )
   .join("")}</div>
 ${
   multiple
     ? `<div class="bannerNav">
 <button aria-label="Previous banner" onclick="advanceBanner(-1,true)">‹</button>
 <span>1 / ${s.banners.length}</span>
 <button aria-label="Next banner" onclick="advanceBanner(1,true)">›</button>
 ${s.seconds ? '<button id="pauseBanner" aria-label="Pause banners" onclick="pauseBanners(!bannerPaused)">Ⅱ</button>' : ""}</div>`
     : ""
 }</section>`;
}
let bannerTimer, bannerPaused, bannerIndex;
function pauseBanners(value) {
  bannerPaused = value;
  const button = $("#pauseBanner");
  if (button) {
    button.textContent = value ? "▶" : "Ⅱ";
    button.setAttribute("aria-label", value ? "Play banners" : "Pause banners");
  }
}
function advanceBanner(step, manual = false) {
  const slides = document.querySelectorAll(".shopSlide");
  if (slides.length < 2) return;
  if (manual) pauseBanners(true);
  slides[bannerIndex].setAttribute("aria-hidden", "true");
  bannerIndex = (bannerIndex + step + slides.length) % slides.length;
  slides[bannerIndex].setAttribute("aria-hidden", "false");
  $(".bannerNav span").textContent = bannerIndex + 1 + " / " + slides.length;
}
function startBanners() {
  clearInterval(bannerTimer);
  if (!$(".bannerNav")) return;
  bannerIndex = 0;
  pauseBanners(matchMedia("(prefers-reduced-motion: reduce)").matches);
  let start;
  const deck = $(".slideDeck");
  deck.ontouchstart = (e) => {
    start = e.touches[0].clientX;
  };
  deck.ontouchend = (e) => {
    const diff = start - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 55) advanceBanner(Math.sign(diff), true);
  };
  if (s.seconds)
    bannerTimer = setInterval(() => {
      if (
        !bannerPaused &&
        !document.hidden &&
        !$(".hero").hidden &&
        !$(".hero:hover")
      )
        advanceBanner(1);
    }, s.seconds * 1000);
}
