function launchChecklist() {
  if (data.smtp?.hostingMail)
    return `<section class="panel launchChecklist"><h2>Reconnect store email</h2>
    <p>Verification codes are using the hosting mail service. Reconnect SMTP to resume order emails.</p>
    ${href("smtp", "Reconnect email", "primary")}</section>`;
  if (data.sitePages.published && data.mailReady) return "";
  return `<section class="panel launchChecklist"><h2>Finish store setup</h2>
 ${!data.sitePages.published ? "<p>Replace sample contact details and approve your shop policies before opening public checkout.</p>" : ""}
 ${!data.mailReady ? "<p>Activate email to enable password resets, email verification and order updates.</p>" : ""}
 <div class="launchLinks">${href("settings", icon("settings") + "Store settings", "outline")}</div></section>`;
}
function emailSettings() {
  const m = data.smtp;
  return (
    back("settings", "Store settings") +
    head("Email & SMTP") +
    form(
      "smtp",
      panel(
        "Outgoing mail",
        (m.hostingMail
          ? '<p role="alert">We could not read the previous SMTP settings. Enter all details again, including the app password. Your existing settings will be replaced only after you verify the new connection.</p>'
          : badge(data.mailReady ? "Active" : "Not configured")) +
          "<p>Use a mailbox authorised to send for your shop. We’ll test these settings by emailing a code to <b>" +
          esc(user.email) +
          "</b>. Your current setup stays in place until the code is confirmed.</p>" +
          '<div class="duo">' +
          input(
            "host",
            "SMTP hostname",
            "text",
            m.host || "",
            true,
            'placeholder="smtp.example.com"',
          ) +
          input("port", "Port", "number", m.port || 587) +
          "</div>" +
          `<label>Secure connection<select name="security"><option value="tls">STARTTLS · usually 587</option><option value="ssl" ${m.security === "ssl" ? "selected" : ""}>TLS on connect · usually 465</option></select></label>` +
          '<div class="duo">' +
          input("username", "SMTP username", "text", m.username || "") +
          input(
            "smtpPassword",
            data.mailReady && !m.hostingMail
              ? "App password · blank keeps current"
              : "App password",
            "password",
            "",
            !data.mailReady || !!m.hostingMail,
            'autocomplete="new-password"',
          ) +
          "</div>",
      ) +
        panel(
          "Sender details",
          '<div class="duo">' +
            input(
              "senderName",
              "From name",
              "text",
              m.senderName || shopName(),
            ) +
            input("sender", "From address", "email", m.sender || "") +
            "</div>" +
            input(
              "reply",
              "Reply-to address (optional)",
              "email",
              m.reply || "",
              false,
            ) +
            "<p>Email codes protect password resets and verify account details. Sign-in only requires an email and password. Each code lasts 10 minutes. Confirm access to your staff mailboxes first.</p>",
        ),
      "Send test code",
    )
  );
}
function pageSettings() {
  const p = data.sitePages;
  const f = (k, l, type = "text", req = true) => input(k, l, type, p[k], req);
  return (
    back("settings", "Store settings") +
    head("Business details & policies") +
    form(
      "policies",
      panel(
        "Public contact details",
        badge(p.published ? "Active" : "Preview") +
          "<p>These details appear on every information page. Replace samples with the shop’s verified information.</p>" +
          '<div class="duo">' +
          f("legal", "Registered business name") +
          f("hours", "Customer support hours") +
          f("email", "Support email", "email") +
          f("phone", "Support mobile number", "tel") +
          "</div>" +
          f("address", "Full business address with PIN") +
          '<div class="duo">' +
          f("fssai", "FSSAI number (if applicable)", "text", false) +
          f("gst", "GSTIN (if applicable)", "text", false) +
          "</div>",
      ) +
        panel(
          "Website pages",
          "<p>Format each page below. Paste adds plain text. Save before viewing the public page. Check refund timelines and delivery promises against your shop settings.</p>" +
            Object.entries(siteTitles)
              .map(
                ([key, title]) =>
                  `<details class="policyEditor"><summary>${title}</summary><a class="link" href="../info.php?page=${key}" target="_blank" rel="noopener">View saved page ${icon("arrow")}</a>${richEditor(p[key], key, title)}</details>`,
              )
              .join(""),
        ) +
        panel(
          "Public checkout",
          `<label><input type="checkbox" name="published" ${p.published ? "checked" : ""}> I have reviewed the catalogue, business details and policies. Open public checkout.</label><small>Leave unchecked to show a preview notice and pause public orders. Local setup can still test checkout.</small>`,
        ),
      "Save business details & pages",
    )
  );
}

function collectPages(form) {
  for (const [key, title] of Object.entries(siteTitles)) {
    const box = $("#page-" + key);
    const text = box.textContent.trim();
    if (!text || Array.from(text).length > 5000) {
      box.closest("details").open = true;
      form.querySelector("[role=alert]").textContent =
        title + " needs 1 to 5,000 characters.";
      box.focus();
      message(title + " needs 1 to 5,000 characters.", true);
      return false;
    }
    form.elements.namedItem(key).value = box.innerHTML;
  }
  return true;
}
