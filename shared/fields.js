let comboNumber = 0;
function combo(name, label, options, current = "", hint = "Search…") {
  const key = "combo" + ++comboNumber;
  const chosen = options.includes(current) ? current : "";
  return `<div class="combo"><label for="${key}">${label}</label>
 <div class="comboField"><input type="text" name="${name}" required id="${key}" autocomplete="off" value="${esc(chosen)}" placeholder="${esc(hint)}" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${key}list" ${name === "pin" ? 'inputmode="numeric"' : ""}>${icon("down")}</div>
 <div class="choices" role="listbox" id="${key}list" hidden>${options.map((opt, i) => `<div role="option" id="${key}opt${i}" data-option="${esc(opt)}">${esc(opt)}</div>`).join("")}<small hidden>No matching options</small></div></div>`;
}
function comboClose(field) {
  const list = field.closest(".combo").querySelector(".choices");
  list.hidden = true;
  field.setAttribute("aria-expanded", "false");
  field.removeAttribute("aria-activedescendant");
}
function comboOpen(field, filter = "") {
  const list = field.closest(".combo").querySelector(".choices");
  let visible = 0;
  for (let opt of list.querySelectorAll("[data-option]")) {
    opt.hidden = !opt.dataset.option
      .toLowerCase()
      .includes(filter.trim().toLowerCase());
    opt.setAttribute("aria-selected", "false");
    if (!opt.hidden) visible++;
  }
  list.querySelector("small").hidden = visible !== 0;
  const rect = field.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom;
  list.classList.toggle("above", below < 215 && rect.top > below);
  list.hidden = false;
  list.scrollTop = 0;
  field.setAttribute("aria-expanded", "true");
  field.removeAttribute("aria-activedescendant");
}
function comboSelect(field, opt) {
  field.value = opt.dataset.option;
  field.setCustomValidity("");
  comboClose(field);
  field.dispatchEvent(new Event("change", { bubbles: true }));
}
function checkCombo(field) {
  const list = field.closest(".combo").querySelectorAll("[data-option]");
  const exact = Array.from(list).find(
    (o) => o.dataset.option.toLowerCase() === field.value.trim().toLowerCase(),
  );
  if (exact) field.value = exact.dataset.option;
  field.setCustomValidity(exact ? "" : "Select an option from the list.");
}
document.addEventListener("focusin", (e) => {
  if (e.target.matches(".combo input")) {
    e.target.select();
    comboOpen(e.target);
  }
});
document.addEventListener("focusout", (e) => {
  if (e.target.matches(".combo input")) {
    checkCombo(e.target);
    comboClose(e.target);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.matches(".combo input")) {
    e.target.setCustomValidity("");
    comboOpen(e.target, e.target.value);
  }
});
document.addEventListener("mousedown", (e) => {
  if (e.target.closest(".choices [data-option]")) e.preventDefault();
});
document.addEventListener("click", (e) => {
  const opt = e.target.closest(".choices [data-option]");
  if (opt) {
    comboSelect(opt.closest(".combo").querySelector("input"), opt);
    return;
  }
  if (
    e.target.matches(".combo input") &&
    e.target.getAttribute("aria-expanded") === "false"
  )
    comboOpen(e.target);
});
document.addEventListener("keydown", (e) => {
  let input = e.target;
  if (!input.matches(".combo input")) return;
  if (e.key === "Escape") {
    e.preventDefault();
    return comboClose(input);
  }
  if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
  let list = input.closest(".combo").querySelector(".choices");
  if (list.hidden && e.key === "Enter") return;
  e.preventDefault();
  if (list.hidden) comboOpen(input);
  let opts = [...list.querySelectorAll("[data-option]:not([hidden])")];
  let n = opts.findIndex((o) => o.getAttribute("aria-selected") === "true");
  if (!opts.length) return;
  if (e.key === "Enter")
    return comboSelect(
      input,
      n < 0
        ? opts.find(
            (o) =>
              o.dataset.option.toLowerCase() ===
              input.value.trim().toLowerCase(),
          ) || opts[0]
        : opts[n],
    );
  n =
    e.key === "ArrowDown"
      ? (n + 1) % opts.length
      : n <= 0
        ? opts.length - 1
        : n - 1;
  opts.forEach((o, i) =>
    o.setAttribute("aria-selected", i === n ? "true" : "false"),
  );
  input.setAttribute("aria-activedescendant", opts[n].id);
  opts[n].scrollIntoView({ block: "nearest" });
});
