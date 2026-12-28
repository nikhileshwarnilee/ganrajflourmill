const issueStages = [
  "Delivery failed",
  "Scheduled",
  "Cancellation requested",
  "Payment review",
];
const needsAttention = (o) =>
  issueStages.includes(o.status) ||
  (o.refund_due && o.refund_state !== "Refunded");
const allowClose = (o) =>
  o.method !== "Razorpay Test" &&
  ((live(o) && o.status !== "Out for delivery") ||
    [...issueStages, "UPI pending", "Awaiting payment"].includes(o.status));
const caseLink = (o, action, label, cls = "outline") =>
  href("action/" + o.id + "/" + action, label, cls);
const tickField = (k, l, required = true) =>
  `<label><input type="checkbox" name="${k}" ${required ? "required" : ""}> ${l}</label>`;
function cancellationTerms() {
  const p = data.policy;
  return (
    (p.until === "Disabled"
      ? "Contact the shop to discuss cancellations."
      : `Customer cancellation is available ${p.until === "Placed" ? "before preparation" : p.until === "Preparing" ? "until items are ready" : "before the first pickup"}${p.minutes ? " within " + p.minutes + " minutes of ordering" : ""}. ${p.automatic ? "New COD orders cancel immediately. Other requests require approval." : "Requests require store approval."}`) +
    " " +
    "Approved prepaid cancellations refund undelivered items and the delivery fee before the first completed trip. " +
    esc(p.note)
  );
}
function dueIfCancelled(o) {
  if (!o.paid || o.method === "COD") return 0;
  return notDone(o).reduce((n, p) => n + p.qty * p.price, o.run_no ? 0 : o.fee);
}
function caseSummary(o) {
  const history = data.events.filter((e) => e.order_id === o.id);
  let actions = "",
    notice = "";
  if (o.status === "Cancellation requested") {
    notice =
      "Preparation and pickup are on hold until the owner reviews this request.";
    if (owner)
      actions +=
        caseLink(o, "cancel", "Review cancellation", "primary") +
        caseLink(o, "decline", "Decline request");
  } else if (!driver && (owner ? allowClose(o) : o.can_cancel)) {
    actions += caseLink(
      o,
      "cancel",
      o.run_no
        ? "Cancel remaining items"
        : owner ||
            (data.policy.automatic &&
              o.status === "Placed" &&
              o.method === "COD")
          ? "Cancel order"
          : "Request cancellation",
      "danger",
    );
  }
  if (driver && o.status === "Out for delivery")
    actions += caseLink(o, "fail", "Report failed delivery", "danger");
  if (o.status === "Delivery failed" || o.status === "Scheduled") {
    notice =
      o.status === "Scheduled"
        ? "Next pickup from " +
          esc(o.retry_at) +
          " IST. Refresh the list at that time."
        : "Delivery was unsuccessful. Waiting for the shop to arrange another attempt.";
    if (owner)
      actions += caseLink(o, "schedule", "Reschedule delivery", "primary");
  }
  if (o.status === "Cancelled" && !driver) {
    notice = o.run_no
      ? "Remaining items cancelled. Completed deliveries stay on record."
      : "Order cancelled.";
    if (!o.refund_due) notice += " No refund due for unpaid items.";
    if (owner && o.method === "UPI" && !o.paid)
      actions += caseLink(o, "lateUPI", "Record late UPI credit");
  }
  if (o.refund_due && !driver) {
    notice += `<h3>Refund · ${money(o.refund_due)} ${badge(o.refund_state)}</h3>${o.refund_ref ? "Reference " + esc(o.refund_ref) : ""}`;
    if (owner && o.refund_state !== "Refunded")
      actions += caseLink(o, "refund", "Manage refund", "primary");
  }
  if (!staff && live(o) && !o.can_cancel)
    notice +=
      o.run_no || o.retry_at || o.status === "Out for delivery"
        ? " Customer cancellation is closed after pickup."
        : " " + cancellationTerms();
  if (!actions && !history.length && !notice) return "";
  return `<section class="panel caseBox">${notice ? `<p>${notice}</p>` : ""}<div class="actions">${actions}</div>${history.map((e) => `<div class="event"><b>${esc(e.kind)}</b><small>${esc(e.stamp)} · ${esc(e.role || "system")}</small>${esc(e.note)}</div>`).join("")}</section>`;
}
function caseForm(o, operation, body, label) {
  return form(
    "caseAction",
    hidden("id", o.id) +
      hidden("operation", operation) +
      hidden("stage", o.status) +
      hidden("version", o.case_version) +
      hidden("run", o.run_no) +
      hidden("current", o.upi_ref || "") +
      body,
    label,
  );
}
function casePage(o, mode) {
  const reason = area(
    "reason",
    "Reason visible to customer and shop · up to 500 characters",
  );
  const credit =
    tickField(
      "received",
      "I verified a UPI credit in the shop account",
      mode === "lateUPI",
    ) +
    input(
      "credit",
      "Incoming UPI reference if received",
      "text",
      o.upi_ref || "",
      mode === "lateUPI",
    );
  let title, body;
  if (mode === "fail" && driver && o.status === "Out for delivery") {
    title = "Report failed delivery";
    body = caseForm(
      o,
      "fail",
      `<p>${labelItems(loadItems(o))}</p><label>Reason<select name="reason" required><option value="">Choose reason</option>${["Customer unavailable", "Incorrect address", "Customer refused", "Payment unavailable", "OTP unavailable", "Vehicle or weather issue", "Damaged package", "Other"].map((k) => "<option>" + k + "</option>").join("")}</select></label>` +
        area("details", "Notes for customer and shop", "", false) +
        tickField(
          "returned",
          "I have all items and collected no payment. I will return them to the shop.",
        ),
      "Report failed attempt",
    );
  } else if (mode === "schedule" && owner) {
    title = "Reschedule delivery";
    body = caseForm(
      o,
      "schedule",
      `<p>Check that the goods were returned and are fit for redelivery. Leave the time blank to release now.</p><label>Driver<select name="rider" required>${driverOptions(o.rider)}</select></label><label>Earliest pickup · Pune time<input name="retry" type="datetime-local"></label>` +
        area(
          "reason",
          "Delivery instructions visible to the customer",
          "",
          false,
        ),
      "Save redelivery",
    );
  } else if (mode === "decline" && owner) {
    title = "Decline cancellation";
    body = caseForm(o, "decline", reason, "Decline & resume order");
  } else if (mode === "cancel" && (owner ? allowClose(o) : o.can_cancel)) {
    title = o.run_no
      ? "Cancel remaining items"
      : owner
        ? "Review cancellation"
        : "Cancel order";
    const due = dueIfCancelled(o);
    const ask = owner && o.method === "UPI" && !o.paid;
    body =
      `<p>${owner ? "Check the items and payment before cancelling." : cancellationTerms()}</p><div class="manifest">${labelItems(notDone(o))}</div><p>${due ? "Refund due on approval · " + money(due) : ask ? "Verify the original credit of " + money(o.total) + " before proceeding." : o.method === "COD" ? "No payment collected for these items." : "Any verified payment must be refunded."}</p>` +
      caseForm(
        o,
        owner ? "cancel" : "request",
        reason +
          (ask
            ? credit +
              tickField("unpaid", "I checked that no payment arrived", false)
            : "") +
          (owner
            ? tickField(
                "confirm",
                "Cancel these items and record any refund due",
              )
            : ""),
        owner
          ? "Confirm cancellation"
          : data.policy.automatic && o.method === "COD" && o.status === "Placed"
            ? "Cancel order"
            : "Submit cancellation request",
      );
  } else if (mode === "lateUPI" && owner) {
    title = "Late UPI payment";
    body = caseForm(o, mode, credit, "Record credit & open refund");
  } else if (mode === "refund" && owner && o.refund_due) {
    title = "Refund " + money(o.refund_due);
    const manual = o.method === "UPI";
    body = `<p>${o.demo ? "Demo order. Do not send money." : manual ? "Return funds to the original payer through your UPI app. Verify success before recording the outgoing reference." : "Original payment · " + esc(o.payment)} </p>`;
    if (manual)
      body += caseForm(
        o,
        "record",
        input("reference", "Outgoing UPI transaction reference") +
          tickField(
            "confirm",
            o.demo
              ? "Simulate completed refund"
              : "I returned the full amount to the original payer",
          ),
        "Record completed refund",
      );
    else {
      if (o.refund_state === "Due" && data.policy.inPanel)
        body += caseForm(
          o,
          "sendRefund",
          tickField(
            "confirm",
            "I checked for existing refunds and authorise a real Razorpay refund",
          ),
          "Send " + money(o.refund_due) + " via Razorpay",
        );
      if (!data.policy.inPanel && o.refund_state === "Due")
        body +=
          "<p>Issue the refund from the Razorpay dashboard or enable in-panel refunds in Cancellation settings.</p>";
      body +=
        `<p>Already submitted? Verify the refund ID in Razorpay. If the result is uncertain, check with the gateway before sending funds again.</p>` +
        caseForm(
          o,
          "syncRefund",
          o.refund_state === "Pending"
            ? esc(o.refund_ref)
            : input("reference", "Razorpay refund ID"),
          "Check refund status",
        );
    }
  } else return orderPage();
  return (
    back("order/" + id, "Return to order") +
    '<div class="narrow">' +
    panel(title + " · #" + id, body) +
    "</div>"
  );
}
function issues() {
  const list = data.orders.filter(
    (o) => needsAttention(o) || o.status === "Cancelled",
  );
  return (
    head("Cancellations & retries", btn("Refresh", "refresh()", "outline")) +
    [
      ["Requests", (o) => o.status === "Cancellation requested"],
      [
        "Refunds & payment review",
        (o) =>
          o.status === "Payment review" ||
          (o.refund_due && o.refund_state !== "Refunded"),
      ],
      ["Failed deliveries", (o) => o.status === "Delivery failed"],
      ["Scheduled", (o) => o.status === "Scheduled"],
      [
        "Closed cancellations",
        (o) => o.status === "Cancelled" && !needsAttention(o),
      ],
    ]
      .map(([label, fn]) =>
        panel(
          label + " · " + list.filter(fn).length,
          orderRows(list.filter(fn)),
        ),
      )
      .join("")
  );
}
function cancelPolicy() {
  const p = data.policy;
  return (
    back("settings", "Store settings") +
    head("Cancellation & refund rules") +
    panel(
      "Customer requests",
      form(
        "cancelSettings",
        `<label>Latest eligible stage<select name="until">${Object.entries({
          Disabled: "Contact shop only",
          Placed: "Before preparation",
          Preparing: "Through preparation",
          Ready: "Until first pickup",
        })
          .map(
            ([k, v]) =>
              `<option value="${k}" ${k === p.until ? "selected" : ""}>${v}</option>`,
          )
          .join("")}</select></label>` +
          input(
            "minutes",
            "Time limit in minutes · 0 for stage only",
            "number",
            p.minutes,
            true,
            'max="10080"',
          ) +
          tickField(
            "automatic",
            "Automatically cancel newly placed, unpaid COD orders on request",
            false,
          ) +
          tickField(
            "inPanel",
            "Allow the owner to issue live Razorpay refunds here. Leave off to issue refunds in Razorpay and verify them here.",
            false,
          ) +
          area(
            "note",
            "Additional policy displayed to customers",
            p.note,
            false,
          ) +
          "<p>Other requests pause work until you approve or decline. Prepaid refunds cover undelivered items and the delivery fee if no trip has been completed. Refunds always require owner action.</p>",
        "Save cancellation settings",
      ),
    )
  );
}
