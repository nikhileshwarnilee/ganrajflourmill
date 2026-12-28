// Store settings is the single directory for configuration pages.
const settingGroups = [
  [
    "Website & business",
    [
      [
        "appearance",
        "settings",
        "Brand & colours",
        "Shop name, logo size and website colours",
        "design color theme",
      ],
      [
        "banners",
        "sheet",
        "Homepage banners",
        "Images, headlines, display order and rotation",
        "hero carousel slider slides promotions welcome text",
      ],
      [
        "policies",
        "sheet",
        "Business details & policies",
        "Address, support contacts, website pages and checkout approval",
        "phone email legal rich text pages privacy about us returns GST FSSAI contact terms shipping refund publish",
      ],
      [
        "smtp",
        "user",
        "Email & SMTP",
        "Sender address, verification codes and password recovery",
        "sign in auth login email OTP",
      ],
    ],
  ],
  [
    "Delivery",
    [
      [
        "areas",
        "pin",
        "Delivery areas & fees",
        "Serviceable PIN codes, charges and free delivery",
        "pincode postcode zone shipping cost",
      ],
      [
        "timingSettings",
        "clock",
        "Delivery timing",
        "Delivery days, daily deadline and late alerts",
        "estimate delay ETA time schedule yellow red",
      ],
      [
        "pickupRules",
        "truck",
        "Pickup & delivery OTP",
        "Full or partial orders and doorstep verification",
        "dispatch split preparation driver confirmation code",
      ],
      [
        "team",
        "team",
        "Delivery team",
        "Driver accounts and default driver",
        "staff rider assign",
      ],
    ],
  ],
  [
    "Orders & payments",
    [
      [
        "invoiceSettings",
        "sheet",
        "Invoices",
        "Automatic billing, number prefix, GST and footer",
        "receipt pdf tax",
      ],
      [
        "noticeSettings",
        "bell",
        "Order notifications",
        "Customer and owner inbox, email and device alerts",
        "push reminders notifications",
      ],
      [
        "cancelPolicy",
        "alert",
        "Cancellation & refund rules",
        "When customers can cancel and who approves refunds",
        "returns retries money",
      ],
      [
        "payments",
        "wallet",
        "Checkout payments",
        "Razorpay, manual UPI, QR code and pay on delivery",
        "gateway online COD cash",
      ],
      [
        "collectionRules",
        "wallet",
        "Driver collections",
        "Cash, UPI, card and payment photos at delivery",
        "COD proof receipt instructions",
      ],
    ],
  ],
];
const settingPages = new Set(
  settingGroups.flatMap(([, items]) => items.map(([key]) => key)),
);
function settings() {
  return (
    head("Store settings") +
    `<div class="tools settingSearch"><input type="search" aria-label="Search store settings" placeholder="Search by topic, e.g. logo or PIN" oninput="filterSettings(this.value)"></div>
 <div class="settingGroups">${settingGroups
   .map(
     ([group, items]) => `<section class="settingGroup"><h2>${group}</h2>
 ${items.map(([key, symbol, title, hint, keywords]) => `<a href="#${key}" data-words="${group} ${keywords}"><i>${icon(symbol)}</i><span><b>${title}</b><small>${hint}</small></span>${icon("arrow")}</a>`).join("")}</section>`,
   )
   .join("")}</div>
 <p id="noSettings" role="status" hidden>No settings found. Try a shorter search.</p>`
  );
}
function filterSettings(value) {
  const words = value.trim().toLowerCase().split(/\s+/);
  for (const group of document.querySelectorAll(".settingGroup")) {
    for (const item of group.querySelectorAll("a")) {
      const text = (
        item.dataset.words +
        " " +
        item.querySelector("b").textContent +
        " " +
        item.querySelector("small").textContent
      ).toLowerCase();
      item.hidden = !words.every((w) => text.includes(w));
    }
    group.hidden = !group.querySelector("a:not([hidden])");
  }
  $("#noSettings").hidden = !!document.querySelector(
    ".settingGroup:not([hidden])",
  );
}
function relatedNavigation() {
  const catalogue = ["products", "categories", "units", "archive"];
  const routes = {
    orders: ["kitchen", "issues"],
    kitchen: ["production"],
    production: ["kitchen"],
    products: catalogue,
    categories: catalogue,
    units: catalogue,
    archive: catalogue,
  };
  const keys = routes[route];
  if (!keys) return;
  const labels = {
    kitchen: ["box", "Prepare by product"],
    production: ["sheet", "Daily production sheet"],
    issues: ["alert", "Cancellations & retries"],
    products: ["box", "Products"],
    categories: ["All", "Categories"],
    units: ["scale", "Units of measure"],
    archive: ["archive", "Archive"],
  };
  const links = keys
    .map((key) => {
      const [symbol, title] = labels[key];
      return `<a href="#${key}" ${route === key ? 'aria-current="page"' : ""}>${icon(symbol)}${title}</a>`;
    })
    .join("");
  const anchor = $("main .head");
  anchor?.insertAdjacentHTML(
    "afterend",
    `<div role="navigation" aria-label="Related pages" class="relatedNav noPrint">${links}</div>`,
  );
}
function areas() {
  return (
    back("settings", "Store settings") +
    head("Delivery areas & fees") +
    form(
      "areas",
      panel(
        "Where you deliver",
        area("pins", "Delivery PIN codes", s.pins.split(",").join(", ")) +
          "<small>Use six digits per PIN. Separate codes with commas or new lines. Only listed PIN codes can check out.</small>",
      ) +
        panel(
          "Delivery charges",
          '<div class="duo">' +
            input("fee", "Delivery fee (₹)", "number", s.fee) +
            input("free", "Free delivery from (₹)", "number", s.free) +
            "</div><p>Enter 0 for free delivery on every order. Split deliveries are charged only once.</p>",
        ),
      "Save areas & fees",
    )
  );
}
function pickupRules() {
  const c = data.collection;
  return (
    back("settings", "Store settings") +
    head("Pickup & delivery OTP") +
    form(
      "pickupRules",
      panel(
        "When drivers can pick up",
        `<label>Order pickup<select name="dispatchPolicy">${Object.entries(
          dispatchOptions,
        )
          .map(
            ([k, l]) =>
              `<option value="${k}" ${k === c.dispatch ? "selected" : ""}>${l}</option>`,
          )
          .join("")}</select></label>
 <p>Complete orders wait for all items. Partial delivery lets a driver take packed items first. To decide for each order, choose separately and allow partial delivery during preparation or on the order page.</p><small>Changing this rule also updates orders waiting for pickup.</small>`,
      ) +
        panel(
          "Confirm delivery at the door",
          `<label>Delivery OTP<select name="otpPolicy">${["Off", "Optional", "Required"].map((v) => `<option ${v === c.otp ? "selected" : ""}>${v}</option>`).join("")}</select></label><p>Customers find the code in My orders. When required, drivers need it to finish delivery. Changes apply at the next pickup.</p>`,
        ),
      "Save pickup & OTP rules",
    )
  );
}
function collectionRules() {
  const c = data.collection;
  return (
    back("settings", "Store settings") +
    head("Driver collections") +
    form(
      "collectionRules",
      panel(
        "Payment methods at the door",
        `<div class="flex">${["Cash", "UPI", "Card"].map((v) => `<label><input type="checkbox" name="accept${v}" ${c.methods.includes(v) ? "checked" : ""}> ${v}</label>`).join("")}</div>
 <p>Drivers hand cash to the owner. Verify UPI and card payments in your own account.</p>${area("instructions", "Payment instructions for drivers (optional)", c.instructions, false)}`,
      ) +
        panel(
          "Payment proof",
          `<label><input type="checkbox" name="requireProof" ${c.proof ? "checked" : ""}> Require a receipt photo for pay-on-delivery orders</label><p>Photos appear on the owner’s order page. Never photograph card details or PINs.</p>`,
        ),
      "Save collection rules",
    )
  );
}

let slideSequence = 0;
function banners() {
  return (
    back("settings", "Store settings") +
    head(
      "Homepage banners",
      '<a href="../frontend/" class="outline" target="_blank" rel="noopener">View shop ' +
        icon("arrow") +
        "</a>",
    ) +
    form(
      "banners",
      hidden("bannerVersion", s.bannerVersion || 0) +
        panel(
          "Display on the homepage",
          `<label>Change banner<select name="seconds">${[0, 4, 6, 8, 10, 15, 20, 30].map((n) => `<option value="${n}" ${n === (s.seconds ?? 6) ? "selected" : ""}>${n ? "Every " + n + " seconds" : "Manually"}</option>`).join("")}</select></label>
 <p>Use up to 10 landscape photos with the subject on the right. Hide all banners to start with Quick shop. Changes take effect when you save.</p>`,
        ) +
        `<div id="slideRows">${s.banners.map(slideRow).join("")}</div>
 <button type="button" id="addSlide" class="outline" onclick="appendHomepageSlide()" ${s.banners.length >= 10 ? "disabled" : ""}>${icon("plus")} Add banner</button>`,
      "Save banners",
    )
  );
}
function slideRow(b, k) {
  return `<section class="panel slideRow">
 <div class="row"><h2>Banner</h2><label><input type="checkbox" name="visible${k}" ${b.visible ? "checked" : ""}> Show on website</label></div>
 ${hidden("slides[]", k)}
 <div class="slideFields"><div>
 <img src="${esc(b.image || "")}" ${b.image ? "" : "hidden"} alt="Banner preview">
 ${input("image" + k, "Photo · JPG, PNG or WebP up to 2 MB", "file", "", !b.image, 'onchange="previewSlide(this)"')}
 </div><div>
 ${input("headline" + k, "Headline", "text", b.headline, true, 'maxlength="90"')}
 ${input("highlight" + k, "Second line (optional)", "text", b.highlight, false, 'maxlength="90"')}
 ${area("intro" + k, "Short introduction (optional)", b.intro, false)}
 </div></div>
 <div class="flex"><button type="button" class="outline" onclick="moveSlide(this,-1)">↑ Move up</button><button type="button" class="outline" onclick="moveSlide(this,1)">↓ Move down</button>
 <button type="button" class="link" onclick="moveSlide(this,0)">Remove</button></div></section>`;
}
function previewSlide(field) {
  const img = field.closest(".slideRow").querySelector("img");
  field.setCustomValidity(
    field.files[0]?.size > 2000000 ? "Choose a photo up to 2 MB." : "",
  );
  if (!field.validity.valid) return;
  if (!field.files.length) return;
  const reader = new FileReader();
  reader.onload = () => {
    img.src = reader.result;
    img.hidden = false;
  };
  reader.readAsDataURL(field.files[0]);
}
function appendHomepageSlide() {
  const list = $("#slideRows");
  if (list.children.length >= 10) return;
  list.insertAdjacentHTML(
    "beforeend",
    slideRow({ visible: true }, "new" + ++slideSequence),
  );
  $("#addSlide").disabled = list.children.length >= 10;
  list.lastElementChild.querySelector("input[type=file]").focus();
}
function moveSlide(button, step) {
  const row = button.closest(".slideRow");
  if (!step) row.remove();
  else if (step < 0) row.previousElementSibling?.before(row);
  else row.nextElementSibling?.after(row);
  $("#addSlide").disabled = $("#slideRows").children.length >= 10;
  if (step) row.scrollIntoView({ block: "nearest" });
}
