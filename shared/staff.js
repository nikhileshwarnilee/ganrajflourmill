function panelSymbol(title) {
  for (const [pattern, name] of [
    [/cancel|failed|refund|block|remove/i, "alert"],
    [/cash|paid|upi|payment|collection|receipt|razorpay/i, "wallet"],
    [/address|location|area/i, "pin"],
    [/driver|team/i, "team"],
    [/timing|time|schedule|deadline/i, "clock"],
    [/delivery|pickup|dispatch/i, "truck"],
    [/product|variant|pack|item/i, "box"],
    [/order/i, "bag"],
    [/profile|customer|account|password/i, "user"],
  ])
    if (pattern.test(title)) return name;
  return staffSymbol();
}
Object.assign(icons, {
  building: "M2 21h20M5 21V3h14v18M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-6h4v6",
  door: "M3 21h18M6 21V3h12v18M14 12h1",
  wallet: "M21 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h16V8M21 12h-5v4h5",
  phone: "M5 3h4l2 5-3 2a16 16 0 0 0 6 6l2-3 5 2v4l-2 2A19 19 0 0 1 3 5Z",
  sheet: "M5 4h14v17H5zM9 2h6v4H9zM9 11h6M9 16h6",
  alert: "M12 3 2 21h20ZM12 9v5m0 3v.1",
  refresh: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
  scale: "M4 4h16l2 16H2ZM8 9a6 6 0 0 1 8 0M12 12l2-4",
  team: "M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21a7 6 0 0 1 14 0M17 5q6 3 0 7m1 4q4 1 4 5",
  archive: "M3 4h18v5H3ZM5 9v11h14V9M10 13h4",
});
function staffSymbol() {
  return (
    {
      load: "box",
      round: "pin",
      routes: "pin",
      account: "user",
      order: "bag",
      action: "sheet",
      edit: "box",
      invoice: "sheet",
      invoiceSettings: "sheet",
      noticeSettings: "bell",
      performance: "chart",
      timingSettings: "clock",
      cancelPolicy: "alert",
      team: "team",
      payments: "wallet",
      addDriver: "team",
      editDriver: "team",
      deleteDriver: "team",
      receipt: "wallet",
      smtp: "settings",
      policies: "sheet",
      appearance: "settings",
      banners: "settings",
      areas: "pin",
      pickupRules: "truck",
      collectionRules: "wallet",
      categories: "All",
      units: "scale",
      archive: "archive",
      production: "sheet",
      changeEta: "clock",
      block: "user",
      remove: "archive",
    }[route] ||
    portalLinks.find(([k]) => k === route)?.[1] ||
    "All"
  );
}
function groupIcon(title) {
  return title === "Fully ready" || title === "Ready for pickup"
    ? "check"
    : title === "Partially ready" || title === "To prepare & assign"
      ? "box"
      : "truck";
}
function sidebar() {
  const links = portalLinks;
  const sections = {
    overview: "Daily work",
    dispatch: "Delivery",
    cash: "Payments & cash",
    products: "Store",
  };
  let section =
    {
      receipt: "cash",
      invoice: "orders",
      performance: "reports",
      changeEta: "orders",
      routes: "dispatch",
      load: "dispatch",
      round: "dispatch",
      production: "kitchen",
      categories: "products",
      units: "products",
      archive: "products",
      order: driver ? "dispatch" : "orders",
      action: driver ? "dispatch" : "orders",
      edit: "products",
      block: "customers",
      remove: "products",
      addDriver: "settings",
      editDriver: "settings",
      deleteDriver: "settings",
    }[route] || route;
  if (owner && settingPages.has(route)) section = "settings";
  return (
    brand() +
    (owner
      ? `<button class="menuSwitch" aria-controls="staffMenu" aria-expanded="false" onclick="this.setAttribute('aria-expanded',this.getAttribute('aria-expanded')!=='true')">${icon("All")} Menu <span>${esc(links.find(([key]) => key === section)?.[2] || "Account")}</span>${icon("down")}</button>`
      : "") +
    '<nav id="staffMenu">' +
    links
      .map(
        ([k, i, l]) =>
          (owner && sections[k]
            ? `<span class="navGroup">${sections[k]}</span>`
            : "") +
          href(
            k,
            icon(i) + l + (k === "notices" ? alertBadge() : ""),
            k === section ? "active" : "",
          ),
      )
      .join("") +
    href(
      "account",
      icon("user") + "Account",
      section === "account" ? "active" : "",
    ) +
    "</nav>" +
    btn("Sign out", "logout()", "signout")
  );
}
function staffBar() {
  return `<div class="row bar"><b>${owner ? "Owner dashboard" : "Delivery panel"}</b>${href("account", "<i>" + esc(user.name.charAt(0)) + "</i>" + esc(user.name))}</div>`;
}
function staffLogin(activate = false) {
  const admin = portal === "owner";
  const setup = activate && data.firstUse;
  const title = admin ? "Admin" : "Delivery";
  const fields = setup
    ? hidden("email", "admin") +
      input(
        "password",
        "Setup password",
        "password",
        "",
        true,
        'autocomplete="off"',
      ) +
      (data.needsKey
        ? input(
            "setupKey",
            "Private setup code",
            "password",
            "",
            true,
            'autocomplete="off"',
          )
        : "")
    : loginFields();
  document.body.className = "portal";
  document.title =
    shopName() + " · " + (admin ? "Admin" : "Delivery") + " login";
  $("header").innerHTML = "";
  $("footer").innerHTML = "";
  $("main").className = "entry";
  $("main").innerHTML = `<section class="entryCard"><div class="entryForm">
 ${brand().replace('href="#"', 'href="../"')}
 <div class="entryLabel">${icon(admin ? "All" : "truck")}${admin ? "Store management" : "Delivery team"}</div>
 <h1>${title} ${setup ? "account setup" : "sign in"}</h1>
 <p>${setup ? "Activate your account to choose your email and password." : admin ? "Manage orders, products and your delivery team." : "Sign in to view your pickups and deliveries."}</p>
 <div id="message" role="status"></div>
 ${form("login", fields, (setup ? "Continue " : "Sign in ") + icon("arrow"))}
 ${setup ? btn("Back to sign in", "staffLogin()", "link") : recoverLink()}
 ${data.firstUse && !setup ? btn("Set up account", "staffLogin(true)", "outline") : ""}
 <div class="row entryFoot"><a href="../">${icon("back")} Shop</a></div>
 </div><div class="entryArt"><img src="${s.hero}" alt=""></div></section>`;
}
const collected = () => [
  ...data.runs
    .filter((r) => r.method === "COD")
    .map((r) => ({ ...r, run: r.id, id: -r.id })),
  ...data.orders.filter(
    (o) =>
      !o.run_no &&
      o.method === "COD" &&
      o.status === "Delivered" &&
      o.paid &&
      o.rider,
  ),
];
const sum = (list) => list.reduce((total, o) => total + o.total, 0);
const cashPayment = (o) =>
  !o.collection_method || o.collection_method === "Cash";
async function pickup(orderId, button) {
  button.disabled = true;
  try {
    await api(
      "status",
      pickupParams(data.orders.find((o) => o.id === orderId)),
    );
    const field = $("#byField")?.value,
      search = $("#query")?.value;
    if (route === "routes")
      return await refresh("routes", "Picked up #" + orderId);
    if (route !== "dispatch") return;
    await refresh("dispatch", "Picked up #" + orderId);
    if (field && $("#byField")) {
      $("#byField").value = field;
      $("#query").value = search;
      filterBoard();
    }
  } catch (err) {
    button.disabled = false;
    message(err.message, true);
  }
}
function assignment(o) {
  const dispatchable = ["Ready", "Out for delivery"].includes(o.status);
  const contents = dispatchable ? loadItems(o) : notDone(o);
  const totalPacks = packs(contents);
  return `<section class="panel assignment">
 <div class="row">${href("order/" + o.id, "<b>Order #" + o.id + "</b>", "link")}${badge(orderStatus(o))}</div>
 <h3>${esc(o.recipient)}${o.demo ? " · Demo" : ""}</h3><small>${readiness(o)}</small>${timingStrip(o)}<div class="manifest">${labelItems(contents)}</div>${extraNotice(o)}<p>${icon("pin")}${esc(o.address)}</p>
 <small>${totalPacks} pack${totalPacks === 1 ? "" : "s"} · ${date(o)}</small>
 <strong>${o.paid ? "Paid online" : (o.demo ? "Practice · " : driver ? "Collect " : "COD · ") + money(dispatchable ? tripTotal(o) : contents.reduce((n, p) => n + p.price * p.qty, o.run_no ? 0 : o.fee))}</strong>
 ${owner ? "<small>" + esc(o.driver || "Not assigned") + "</small>" : ""}
 <div class="row">${o.demo ? "" : '<a href="tel:' + o.phone + '" class="outline">' + icon("phone") + "Call</a>"}${driver && o.status === "Ready" ? btn("Pick up", "pickup(" + o.id + ",this)") : href("order/" + o.id, { Placed: "Prepare", Preparing: "Assign driver", Ready: "View order", "Out for delivery": driver ? "Deliver" : "View order" }[o.status] + icon("arrow"), "primary")}</div></section>`;
}
function board(sections) {
  return `<div class="board ${driver ? "rounds" : ""}">${sections.map(([title, list]) => `<div class="lane-${groupIcon(title)}" data-group="${esc(title)}"><div class="row"><h3>${icon(groupIcon(title))}${title}</h3>${badge(list.length)}</div>${list.length ? list.reverse().map(assignment).join("") : '<div class="vacant">' + icon("check") + "No orders here</div>"}</div>`).join("")}</div>`;
}
function cash() {
  const list = collected(),
    real = list.filter((o) => !o.demo),
    due = real.filter((o) => cashPayment(o) && !o.settled_at),
    settled = real.filter((o) => o.settled_at);
  return (
    head("Collections", btn("Refresh", "refresh()", "outline")) +
    `<div class="ops"><div><span>${owner ? "Cash due from drivers" : "Cash to hand over"}</span><h2>${money(sum(due))}</h2><p>${due.length} pending · ${money(sum(settled))} handed over</p></div>${icon("chart")}</div>` +
    [
      ["Cash pending", due],
      ["Cash received by owner", settled],
      [
        "Paid directly to shop · UPI & card",
        real.filter((o) => !cashPayment(o)),
      ],
      ...(list.some((o) => o.demo)
        ? [
            [
              "Demo collections · excluded from totals",
              list.filter((o) => o.demo),
            ],
          ]
        : []),
    ]
      .map(([title, rows]) =>
        panel(
          title,
          rows
            .map(
              (o) =>
                `<div class="line"><div>${driver && o.run ? `#${o.order_id} · Trip ${o.run}` : href("order/" + (o.order_id || o.id), "#" + (o.order_id || o.id) + " · " + esc(o.driver))}${o.demo ? " · Demo" : ""}<small>${esc(o.collection_method || "Cash")} ${owner && o.proof_count ? href("order/" + (o.order_id || o.id), "View proof (" + o.proof_count + ")", "link") : ""}</small><small>${esc(o.settled_at || o.delivered_at || o.created)}</small></div><strong>${money(o.total)}</strong>${!cashPayment(o) ? badge("Direct") : owner && !o.settled_at ? href("receipt/" + o.id, "Record receipt", "outline") : badge(o.settled_at ? "Received" : "Pending")}</div>`,
            )
            .join("") || "<p>No collections.</p>",
        ),
      )
      .join("")
  );
}
