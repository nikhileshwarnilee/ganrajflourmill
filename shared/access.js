const siteTitles = {
  about: "About us",
  contact: "Contact us",
  shipping: "Shipping & delivery",
  returns: "Returns & replacements",
  refunds: "Cancellations & refunds",
  privacy: "Privacy policy",
  terms: "Terms & conditions",
};
const infoLink = (key) =>
  `<a href="./info.php?page=${key}">${siteTitles[key]}</a>`;
function shopFooter() {
  return `<div class="wrap shopFooter"><div>${brand()}<p>${esc(data.sitePages.hours)}</p>${href("area", "Delivery areas")} · ${href("saved", "Favourites")}${user.role === "guest" ? btn("End guest session", "logout()", "link") : ""}</div>
<nav><b>Customer care</b>${shopInstalled ? "" : '<a class="shopInstall" href="#install">Install app</a>'}${["about", "contact", "shipping", "returns"].map(infoLink).join("")}</nav>
<nav><b>Shop policies</b>${["refunds", "privacy", "terms"].map(infoLink).join("")}</nav></div>`;
}
const newPassField = (required = true) =>
  input(
    "password",
    required
      ? "New password · 10+ characters"
      : "New password · leave blank to keep current",
    "password",
    "",
    required,
    'minlength="10" maxlength="72" autocomplete="new-password"',
  );
function loginFields() {
  const allowId =
    portal === "shop" && (data.localLogin || (data.firstUse && id === 3));
  return (
    input(
      "email",
      allowId ? "Email or temporary ID" : "Email address",
      allowId || portal !== "shop" ? "text" : "email",
      "",
      true,
      'autocomplete="username"',
    ) +
    input(
      "password",
      "Password",
      "password",
      "",
      true,
      'autocomplete="current-password"',
    ) +
    (data.needsKey && portal === "shop" && id === 3
      ? input(
          "setupKey",
          "Private first-use code · temporary login only",
          "password",
          "",
          false,
          'autocomplete="off"',
        )
      : "")
  );
}
function recoverLink() {
  return data.mailReady
    ? btn("Forgot password?", "accessStep('reset')", "link recover")
    : "";
}
function accessStep(step, email = "", purpose = "") {
  const cancel = btn("Go back", "render()", "outline");
  let title, fields;
  if (step === "setup") {
    title =
      "Set up your " +
      (portal === "owner"
        ? "owner"
        : portal === "shop"
          ? "customer"
          : "driver") +
      " account";
    fields = form(
      "setup",
      input("name", "Full name") +
        input("email", "Your email", "email") +
        newPassField() +
        "<small>After setup, sign in with your email address. " +
        (portal === "shop"
          ? "You can verify your email later in Account."
          : data.mailReady
            ? "We’ll email a code to confirm this address."
            : "You’ll verify the email when the store enables SMTP.") +
        "</small>",
      "Continue",
    );
  } else if (step === "reset") {
    title = "Reset password";
    fields = form(
      "reset",
      input("email", "Account email", "email"),
      "Send reset code",
    );
  } else {
    title = purpose === "smtp" ? "Confirm email delivery" : "Verify your email";
    fields = form(
      "verify",
      "<p>" +
        (purpose === "reset"
          ? "If an account exists, a code was sent to "
          : "Enter the code sent to ") +
        "<b>" +
        esc(email) +
        "</b>. It expires in 10 minutes.</p>" +
        input(
          "code",
          "6-digit email code",
          "text",
          "",
          true,
          'inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code"',
        ) +
        (purpose === "reset" ? newPassField() : ""),
      purpose === "smtp"
        ? "Verify & enable SMTP"
        : purpose === "reset"
          ? "Set new password"
          : "Verify & continue",
    );
  }
  $("main").innerHTML =
    (staff ? staffBar() : "") +
    '<div id="message" role="status"></div><div class="narrow accessStep">' +
    panel(title, fields + cancel) +
    "</div>";
  window.scrollTo(0, 0);
  $("main input")?.focus();
}
function emailStatus() {
  if (user.verified) return '<p class="badge green">Email verified</p>';
  return panel(
    "Verify your email",
    "<p>" +
      esc(user.email) +
      "</p>" +
      (data.mailReady
        ? form(
            "confirmEmail",
            "<p>Confirm your address for password recovery and email updates." +
              (staff ? "" : " You can keep shopping without verifying.") +
              "</p>",
            "Send verification code",
          )
        : "<small>Email verification will be available when the shop enables email.</small>"),
  );
}
function account() {
  if (!signed())
    return head("My account") + href("login", "Sign in", "primary");
  return (
    head("My account", btn("Sign out", "logout()", "outline")) +
    '<div class="narrow">' +
    emailStatus() +
    panel(
      "Account details",
      form(
        "account",
        input("name", "Name", "text", user.name) +
          input("email", "Email address", "email", user.email) +
          input(
            "current",
            "Current password",
            "password",
            "",
            true,
            'autocomplete="current-password"',
          ) +
          newPassField(false) +
          (data.mailReady
            ? "<small>Confirm changes with a code sent to the email above.</small>"
            : "<small>Email verification will start once the owner sets up shop email.</small>"),
        "Update account",
      ),
    ) +
    "</div>"
  );
}
