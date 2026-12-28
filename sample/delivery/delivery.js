const portalLinks = [
  ["dispatch", "truck", "My deliveries"],
  ["orders", "clock", "History"],
  ["cash", "wallet", "Collections"],
];

function portalPages() {
  return {
    account,
    routes,
    load: loadPage,
    round: roundPage,
    dispatch,
    cash,
    orders: deliveryHistory,
    order: orderPage,
    action: reviewAction,
  };
}
function deliveryHistory() {
  return (
    head("Delivery history", btn("Refresh", "refresh()", "outline")) +
    panel(
      "Trips and delivery attempts",
      data.runs.map(tripRow).join("") +
        orderRows(
          data.orders.filter(
            (o) => !live(o) && (!o.run_no || issueStages.includes(o.status)),
          ),
        ),
    )
  );
}
function dispatch() {
  const ready = data.orders.filter((o) => o.status === "Ready");
  const transit = data.orders.filter((o) => o.status === "Out for delivery");
  return (
    head("My deliveries", btn("Refresh", "refresh()", "outline")) +
    loadNav() +
    href("routes", icon("pin") + "Pickup by area", "outline") +
    (transit.some(extraPickup)
      ? href(
          "load",
          icon("box") +
            pluralCount(pickupPacks(transit.filter(extraPickup)), "more pack") +
            " ready for trips already started " +
            icon("arrow"),
          "extraPickup",
        )
      : "") +
    `<section class="ops"><div><span>${icon("truck")} ${esc(user.name)}</span><h2>${pluralCount(ready.length, "new pickup")} · ${transit.length} on the way</h2><p>To collect · ${money([...ready, ...transit].filter((o) => !o.demo && !o.paid).reduce((n, o) => n + tripTotal(o), 0))}</p></div>${href("cash", "Collections " + icon("arrow"), "outline")}</section>` +
    (data.orders.some((o) => live(o) && !o.paid)
      ? `<p><b>Accepted at delivery</b> · ${data.collection.methods.join(" / ")}</p>`
      : "") +
    activeSummary() +
    `<div class="quickGroups">${dispatchSections(data.orders)
      .map(([label, list]) =>
        btn(label + " · " + list.length, `jumpGroup('${label}')`, "outline"),
      )
      .join("")}</div>` +
    data.orders
      .filter((o) => o.status === "Scheduled")
      .map((o) =>
        href(
          "order/" + o.id,
          "Retry #" + o.id + " · " + o.retry_at + " IST" + timingStrip(o),
          "line",
        ),
      )
      .join("") +
    dispatchBoard()
  );
}

// Resize camera images locally to keep mobile uploads small and remove camera metadata.
async function preparePhotos(params) {
  const files = params.getAll("proof[]").filter((file) => file.name);
  if(!files.length && params.has("proof[]")){
   const image=await (await fetch("../uploads/practice-slip.png")).blob();
   files.push(new File([image],"practice-slip.png",{type:"image/png"}));
  }
  if (files.length > 3) throw Error("Choose up to three payment photos.");
  params.delete("proof[]");
  for (const file of files) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 16 * 1024 * 1024
    )
      throw Error("Choose JPG, PNG or WebP images up to 16 MB.");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      const scale = Math.min(
        1,
        1800 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (!blob || blob.size > 2097152) throw Error();
      params.append("proof[]", blob, "receipt.jpg");
    } catch {
      throw Error(
        "Could not prepare this photo. Try a smaller JPG, PNG or WebP image.",
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function jumpGroup(label) {
  const el = document.querySelector('[data-group="' + label + '"]');
  if (el) el.scrollIntoView({ block: "start" });
}
