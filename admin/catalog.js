const choicesFor = (kind) => data.masters.filter((x) => x.kind === kind);
const unitList = () => choicesFor("unit").map((x) => x.label);
const defaultUnit = () =>
  choicesFor("unit").find((x) => x.preferred)?.label || unitList()[0] || "";
const normalizeLabel = (v) => v.trim().replace(/\s+/g, " ").toLowerCase();
function masterPage() {
  const unit = route === "units",
    kind = unit ? "unit" : "category",
    title = unit ? "Unit" : "Category",
    entries = choicesFor(kind),
    item = entries.find((e) => e.id === id);
  const uses = (x) =>
    data.products.filter(
      (v) => normalizeLabel(v[kind]) === normalizeLabel(x.label),
    ).length;
  if (id && !item) return empty("Entry not found", href(route, "Back"));
  const actions =
    hidden("kind", kind) +
    hidden("id", id) +
    hidden("operation", "save") +
    input(
      "label",
      unit ? "Unit label" : "Category name",
      "text",
      item?.label || "",
      true,
      (unit && item && uses(item) ? "readonly " : "") +
        'maxlength="' +
        (unit ? 30 : 60) +
        '"',
    ) +
    (unit
      ? '<label><input type="checkbox" name="preferred" ' +
        (item?.preferred ? "checked disabled" : "") +
        "> Default unit for new products</label>"
      : "") +
    (item && uses(item)
      ? "<small>" +
        (unit
          ? "Used units keep their labels. Add a new unit for a different measurement."
          : "Renaming this category updates all its products.") +
        "</small>"
      : "");
  return (
    head(unit ? "Units of measure" : "Categories") +
    '<div class="masterGrid">' +
    panel(
      (item ? "Edit " : "Add ") + kind,
      form("master", actions, item ? "Save changes" : "Add " + kind) +
        (item ? href(route, "Cancel", "back") : "") +
        (item
          ? href("remove/" + item.id + "/" + kind, "Delete " + kind, "danger")
          : ""),
    ) +
    panel(
      (unit ? "Units" : "Categories") + " · " + entries.length,
      '<input aria-label="Search entries" type="search" placeholder="Search ' +
        (unit ? "units" : "categories") +
        '" oninput="filterMaster(this.value)">' +
        entries
          .map((x) =>
            href(
              route + "/" + x.id,
              "<div><b>" +
                esc(x.label) +
                "</b><small>" +
                uses(x) +
                " packs</small></div>" +
                (x.preferred ? badge("Default") : "") +
                "Edit " +
                icon("arrow"),
              "line masterEntry",
            ),
          )
          .join(""),
    ) +
    "</div>"
  );
}
function filterMaster(term) {
  document
    .querySelectorAll(".masterEntry")
    .forEach(
      (el) =>
        (el.hidden = !el
          .querySelector("b")
          .textContent.toLowerCase()
          .includes(term.trim().toLowerCase())),
    );
}
const packStatus = (v) =>
  !v.active ? "hidden" : v.available === 0 ? "unavailable" : "available";
const states = {
  available: "Available",
  unavailable: "Out of stock",
  hidden: "Hide",
};
function checks(v, i = null) {
  const status = packStatus(v);
  return `<div class="checks" role="group" aria-label="Availability for ${esc(v.pack || "new variant")}" data-state="${status}" data-id="${i === null ? v.id : 0}">
 ${i === null ? "" : hidden("availability[]", status)}
 ${Object.entries(states)
   .map(
     ([k, label]) =>
       `<label><input type="checkbox" value="${k}" ${status === k ? "checked" : ""} onchange="markState(this)">${label}</label>`,
   )
   .join("")}</div>`;
}
function paintChecks(group, status) {
  group.dataset.state = status;
  group
    .querySelectorAll("[type=checkbox]")
    .forEach((el) => (el.checked = el.value === status));
  const value = group.querySelector("[type=hidden]");
  if (value) value.value = status;
}
async function markState(el) {
  const wrap = el.closest(".checks"),
    old = wrap.dataset.state,
    skuId = +wrap.dataset.id;
  paintChecks(wrap, el.value);
  if (!skuId || old === el.value) return;
  wrap.querySelectorAll("input").forEach((e) => (e.disabled = true));
  try {
    await api("availability", { id: skuId, status: el.value });
    let p = product(skuId);
    p.active = Number(el.value !== "hidden");
    p.available = Number(el.value === "available");
    if (wrap.isConnected) {
      $("#availabilityNote").textContent =
        p.name + " · " + p.pack + " · " + states[el.value] + " saved";
      if ($("#stock").selectedIndex) filterStock();
    }
  } catch (e) {
    paintChecks(wrap, old);
    message(e.message, true);
  } finally {
    wrap.querySelectorAll("input").forEach((e) => (e.disabled = false));
  }
}
function products() {
  return (
    head("Products", href("edit", icon("plus") + "Add product", "primary")) +
    `<div class="tools"><input id="query" type="search" placeholder="Find a product or category" aria-label="Search inventory" oninput="filterStock()"><select id="stock" onchange="filterStock()" aria-label="Availability"><option>All packs</option><option ${id ? "selected" : ""}>Out of stock</option><option>Hidden</option><option>Available</option></select></div>
 <p id="availabilityNote" role="status">Changes to availability save immediately.</p>
 <div id="stockRows">${inventory("", id)}</div>`
  );
}
function inventory(q, mode) {
  const state = ["", "unavailable", "hidden", "available"][mode];
  return (
    [...groups]
      .map(([k, vs]) => {
        let p = vs[0],
          visible = vs.filter((v) => !state || packStatus(v) === state);
        if (
          !visible.length ||
          !(p.name + " " + p.category).toLowerCase().includes(q)
        )
          return "";
        return `<section class="panel packList"><div class="line"><img src="${p.image}" alt=""><div>${href("edit/" + k, esc(p.name))}<small>${esc(p.category)}</small></div>${href("edit/" + k, "Edit product", "outline")}${href("remove/" + k + "/product", "Delete product", "danger")}</div>${visible.map((v) => `<div class="row packRow"><b>${esc(v.pack)} · ${money(v.price)}</b>${checks(v)}${href("remove/" + v.id + "/variant", "Delete variant", "danger")}</div>`).join("")}</section>`;
      })
      .join("") || empty("No matching packs")
  );
}
function filterStock() {
  $("#stockRows").innerHTML = inventory(
    $("#query").value.trim().toLowerCase(),
    $("#stock").selectedIndex,
  );
}
function setAvailability(state) {
  document.querySelectorAll("#packs .checks").forEach((el) => {
    if (el.dataset.state !== "hidden") paintChecks(el, state);
  });
}
function variant(v, i) {
  return `<div class="packEditor">${hidden("sku[]", v.id || 0)}
 <div class="row"><b>Variant ${i + 1}</b><label><input type="radio" name="copySource" value="${i}" ${i === 0 ? "checked" : ""}> Use as default</label></div>
 <div class="packFields">${input("amount[]", "Quantity", "number", v.amount || "", true, 'step="0.001" max="9999999.999" inputmode="decimal"')}${combo("unit[]", "Unit", unitList(), v.unit || defaultUnit(), "Find unit")}${input("price[]", "Price (₹)", "number", v.price ?? "", true, 'max="100000"')}</div>${checks(v, i)}${v.id ? href("remove/" + v.id + "/variant", "Delete variant", "danger") : ""}</div>`;
}
function addPack(copy = false) {
  let el = $("#packs"),
    n = el.children.length;
  if (n >= 30) return message("Maximum 30 variants.", true);
  let row = el
    .querySelector("input[name=copySource]:checked")
    .closest(".packEditor");
  let v = { active: 1, unit: row.querySelector('[name="unit[]"]').value };
  if (copy) {
    v.price = row.querySelector('[name="price[]"]').value;
    const state = row.querySelector(".checks").dataset.state;
    v.available = Number(state === "available");
    v.active = Number(state !== "hidden");
  }
  el.insertAdjacentHTML("beforeend", variant(v, n));
  el.lastElementChild.querySelector('[name="amount[]"]').focus();
}
function undoPack() {
  let el = $("#packs");
  if (el.children.length > Math.max(1, group(id).length))
    el.lastElementChild.remove();
  if (!el.querySelector("input:checked[type=radio]"))
    el.querySelector("input[type=radio]").checked = true;
  productWarnings();
}
function richEditor(content, key = "details", title = "Product description") {
  const tools = [
    ["bold", "<b>B</b>", "Bold"],
    ["italic", "<em>I</em>", "Italic"],
    ["underline", "<u>U</u>", "Underline"],
    ["insertUnorderedList", "• List", "Bullet list"],
    ["insertOrderedList", "1. List", "Numbered list"],
    ["formatBlock", "Heading", "Heading"],
    ["paragraph", "Text", "Normal paragraph"],
    ["removeFormat", "Clear", "Clear formatting"],
  ];
  return `${key === "details" ? '<div class="richLabel">Description, ingredients & allergens</div>' : ""}
 <div class="editorBox"><div class="toolbar" role="toolbar" aria-label="Text formatting">${tools.map(([cmd, label, title]) => `<button type="button" title="${title}" aria-label="${title}" onmousedown="event.preventDefault()" onclick="formatText(this,'${cmd}')">${label}</button>`).join("")}</div>
 <div id="${key === "details" ? "editor" : "page-" + key}" class="description" contenteditable="true" role="textbox" aria-label="${esc(title)}" aria-multiline="true" ondrop="event.preventDefault()" onpaste="plainPaste(event)">${content || ""}</div></div>${hidden(key, "")}`;
}
function plainPaste(e) {
  e.preventDefault();
  document.execCommand(
    "insertText",
    false,
    e.clipboardData.getData("text/plain"),
  );
}
function formatText(button, cmd) {
  button.closest(".editorBox").querySelector(".description").focus();
  if (cmd === "paragraph")
    return document.execCommand("formatBlock", false, "p");
  if (cmd === "removeFormat") document.execCommand("formatBlock", false, "p");
  document.execCommand(cmd, false, cmd === "formatBlock" ? "h3" : null);
}
function edit() {
  let list = group(id),
    p = list[0] || {};
  if (id && !p.id) return empty("Product not found");
  return (
    back("products", "Products") +
    head(id ? "Edit product" : "New product") +
    form(
      "product",
      hidden("id", id) +
        panel(
          "Product information",
          '<div class="duo">' +
            input(
              "name",
              "Name",
              "text",
              p.name || "",
              true,
              'maxlength="100"',
            ) +
            combo(
              "category",
              "Category",
              choicesFor("category").map((x) => x.label),
              p.category,
              "Search categories",
            ) +
            '</div><div id="nameWarning" role="status"></div>' +
            richEditor(p.details) +
            (p.image
              ? '<img class="thumb" src="' + p.image + '" alt="Current photo">'
              : "") +
            input(
              "image",
              "Product image · JPG, PNG or WebP up to 2 MB",
              "file",
              "",
              !id,
            ),
        ) +
        panel(
          "Variants & availability",
          '<p>New variants use the default row’s unit. Copy default also carries over its price and availability. Enter a different quantity for each pack.</p><div class="flex">' +
            btn(
              "Mark all visible packs out of stock",
              "setAvailability('unavailable')",
              "outline",
            ) +
            btn(
              "Make all visible packs available",
              "setAvailability('available')",
              "outline",
            ) +
            '</div><div id="packs">' +
            (list.length ? list : [{ active: 1 }]).map(variant).join("") +
            '</div><div id="packWarning" role="status"></div><div class="flex">' +
            btn("Add variant", "addPack()", "outline") +
            btn("Copy default", "addPack(true)", "outline") +
            btn("Undo added variant", "undoPack()", "link") +
            "</div>",
        ),
      "Save product",
    )
  );
}
function equivalent(amount, u) {
  const unit = normalizeLabel(u);
  let types = [
    ["weight", 1000, "kg kilogram kilograms"],
    ["weight", 1, "g gm gram grams"],
    ["volume", 1000, "litre litres l liter liters ltr"],
    ["volume", 1, "ml millilitre millilitres"],
    ["count", 1, "pc pcs piece pieces"],
  ];
  const [name, factor] = types.find((t) => t[2].split(" ").includes(unit)) || [
    "other:" + unit,
    1,
  ];
  return name + ":" + Math.round(+amount * 1000) * factor;
}
function productWarnings() {
  const name = normalizeLabel($("[name=name]").value);
  let duplicate = data.products.find(
    (p) => (p.parent || p.id) !== id && normalizeLabel(p.name) === name,
  );
  $("#nameWarning").innerHTML = duplicate
    ? "A product with this name already exists. " +
      href(
        "edit/" + (duplicate.parent || duplicate.id),
        "Edit existing product",
        "link",
      )
    : "";
  let seen = new Map(),
    note = "";
  document.querySelectorAll(".packEditor").forEach((row, i) => {
    const amount = row.querySelector('[name="amount[]"]').value,
      unit = row.querySelector('[name="unit[]"]').value;
    if (!amount || !unit) return;
    const key = equivalent(amount, unit);
    if (seen.has(key))
      note =
        "Variants " +
        seen.get(key) +
        " and " +
        (i + 1) +
        " have the same pack size. Choose a different size.";
    seen.set(key, i + 1);
  });
  $("#packWarning").textContent = note;
  return !duplicate && !note;
}
for (let event of ["input", "change"])
  document.addEventListener(event, (e) => {
    if (e.target.closest("form[data-action=product]")) productWarnings();
  });
function validateProduct() {
  if (!productWarnings()) {
    ($("#nameWarning").textContent
      ? $("#nameWarning")
      : $("#packWarning")
    ).scrollIntoView({ block: "center" });
    return false;
  }
  const editor = $("#editor");
  if (!editor.innerText.trim()) {
    editor.focus();
    message("Enter a description.", true);
    return false;
  }
  $("[name=details]").value = editor.innerHTML;
  return true;
}
