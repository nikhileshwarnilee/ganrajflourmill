const dispatchOptions = {
  full: "Complete orders only",
  split: "Send ready items first",
  both: "Choose separately for each order",
};
const orderLines = (o) =>
  items(o).map((p, i) => ({ ...p, i, stage: o.work[i] }));
const packs = (list) => list.reduce((n, p) => n + p.qty, 0);
const notDone = (o) => orderLines(o).filter((p) => p.stage !== "Delivered");
const loadItems = (o) => notDone(o).filter((p) => p.stage === o.status);
const partial = (o) => loadItems(o).length < notDone(o).length;
const tripTotal = (o) =>
  loadItems(o).reduce((v, p) => v + p.price * p.qty, o.run_no ? 0 : o.fee);
const pickupParams = (o) => ({
  id: o.id,
  status: "Out for delivery",
  run: o.run_no,
  version: o.case_version,
  manifest: loadItems(o)
    .map((p) => p.i)
    .join(","),
});
const labelItems = (list) =>
  list.map((p) => `${p.qty} × ${esc(p.name)} · ${esc(p.pack)}`).join("<br>");
function readiness(o) {
  if (!live(o)) return "";
  const line = orderLines(o),
    waiting = packs(
      line.filter((p) => ["Placed", "Preparing"].includes(p.stage)),
    ),
    ready = packs(line.filter((p) => p.stage === "Ready")),
    done = packs(line.filter((p) => p.stage === "Delivered")),
    out = packs(line) - waiting - ready - done;
  return [
    waiting && waiting + " pending",
    ready && ready + " ready",
    out && out + " on the way",
    done && done + " delivered",
  ]
    .filter(Boolean)
    .join(" · ");
}
function upiView(o) {
  if (o.status !== "UPI pending") return "";
  const u = JSON.parse(o.upi_details),
    ref = o.upi_ref || "",
    base = hidden("id", o.id) + hidden("current", ref);
  return panel(
    "UPI · " + money(o.total),
    (u.demo
      ? "<p><b>Simulation only. Do not send money.</b> Use DEMO" +
        o.id +
        "000 as a test reference.</p>"
      : "") +
      `<div class="payBox">${u.qr ? `<img src="${siteRoot}${esc(u.qr)}" alt="Store UPI QR code">` : ""}<div>
 ${u.upiId ? `<p>UPI ID <b>${esc(u.upiId)}</b></p>` : ""}
 ${u.phone ? `<p>UPI number <b>${esc(u.phone)}</b></p>` : ""}
 ${u.demo ? (ref ? "<p>Demo reference submitted. The owner can simulate confirming this order.</p>" : "") : owner ? "<p>Check your bank statement for the exact amount and reference before releasing this order.</p>" : ref ? "<p>Reference submitted. Waiting for the store to verify payment. Please do not pay again.</p>" : "<p>Pay the full order amount once, then enter the transaction reference from your UPI app. Preparation starts after store verification.</p>"}
 </div></div>` +
      form(
        owner ? "upiConfirm" : "upiReference",
        base +
          input(
            "reference",
            "UPI transaction reference",
            "text",
            ref,
            true,
            'pattern="[A-Za-z0-9]{6,32}" maxlength="32"',
          ) +
          (owner
            ? '<label><input type="checkbox" required name="verified"> ' +
              (u.demo
                ? "Simulate a verified credit"
                : "I verified the credit") +
              "</label>"
            : ""),
        owner
          ? "Confirm payment & release order"
          : ref
            ? "Update reference"
            : "Submit reference",
      ),
  );
}
function tripRow(r) {
  return `<div class="trip"><b>Order #${r.order_id} · Trip ${r.id} ${r.demo ? "· Demo" : ""}</b>
 ${tripClock(r)}<small>${esc(r.delivered_at)} · ${esc(r.driver)}</small><p>${labelItems(items(r))}</p>
 <b>${money(r.total)} · ${r.collection_method || "Prepaid"}</b> ${r.fee ? " including " + money(r.fee) + " delivery" : ""}
 <small>${r.otp_verified ? "OTP verified" : r.otp_policy === "Optional" ? "OTP skipped" : "OTP off"}${r.settled_at ? " · Received " + esc(r.settled_at) : ""}</small>${paymentProof({ ...r, id: r.order_id, run: r.id })}</div>`;
}
function workView(o) {
  const trips = data.runs.filter((r) => r.order_id === o.id);
  const history = trips.length
    ? panel("Completed deliveries", trips.map(tripRow).join(""))
    : "";
  if (!live(o)) return history;
  const sending = ["Ready", "Out for delivery"].includes(o.status);
  const canChoose =
    owner &&
    data.collection.dispatch === "both" &&
    o.status !== "Out for delivery" &&
    notDone(o).length > 1;
  return (
    panel(
      readiness(o),
      (sending
        ? `<div class="manifest"><b>${partial(o) ? "Partial delivery" : "Complete delivery"} · ${o.paid ? "Prepaid" : money(tripTotal(o)) + " due"}</b><p>${labelItems(loadItems(o))}</p></div>`
        : "") +
        (staff ? extraNotice(o) : "") +
        (owner && notDone(o).length > 1
          ? `<p>${dispatchOptions[data.collection.dispatch]}${data.collection.dispatch === "both" ? (o.split_ok ? " · Partial allowed" : " · Hold together") : ""}</p>`
          : "") +
        (canChoose
          ? btn(
              o.split_ok ? "Hold until all ready" : "Allow partial delivery",
              `orderPolicy(${o.id},${o.split_ok ? 0 : 1})`,
              "outline",
            )
          : "") +
        (owner
          ? `<div class="workLines">${orderLines(o)
              .map(
                (p) =>
                  `<div class="line"><div>${labelItems([p])}<small>${p.stage}</small></div>${["Placed", "Preparing"].includes(p.stage) ? btn(p.stage === "Placed" ? "Prepare" : "Mark ready", `oneLine(${p.i},'${p.stage === "Placed" ? "Preparing" : "Ready"}')`, "outline") : ""}</div>`,
              )
              .join("")}</div>`
          : ""),
    ) + history
  );
}

function orderStatus(o) {
  if (o.status === "Out for delivery" && o.door_at)
    return "Heading to doorstep";
  if (o.refund_state && !driver)
    return o.refund_state === "Refunded"
      ? "Refunded"
      : "Refund · " + o.refund_state;
  if (o.status === "Ready" && partial(o)) return "Part ready";
  if (o.status === "UPI pending" && o.upi_ref)
    return owner ? "Verify UPI" : "UPI review";
  return o.status;
}
