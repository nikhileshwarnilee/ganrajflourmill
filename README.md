# Store handover

The storefront is served by index.php at the root. No build step is required. Use PHP 8.2 or newer with PDO MySQL, mbstring, DOM, OpenSSL, fileinfo, cURL and sessions, and a MySQL 8 or compatible MariaDB database. Use HTTPS for the live site.

## Install on a domain

1. Create an empty database and a dedicated database user. Import database.sql once in phpMyAdmin. Select the new database before importing. The script contains no DROP, CREATE DATABASE or USE statements. It creates 17 tables, three unclaimed logins, five units, basic store and delivery settings, one banner and PIN 411001. No products, order history, customer addresses, alerts, invoices or payment credentials are included.
2. Use a private cPanel Git checkout outside public_html. The deployment target in .cpanel.yml is `/home3/fkwxcbmy/public_html/contysi.com/website/ganraj/`. Click Update from Remote, then Deploy HEAD Commit. The first deployment creates the directory and runs deploy/first-install.php using PHP CLI to generate config.php if missing. If moving an existing shop, restore its private config.php and uploads from backup to preserve credentials. Updates preserve the existing config.php, uploads and hosting rules. Keep the hidden .htaccess files. Keep SQL files, source control, backups and this guide outside public_html. Use the deployed directory as the base for the panel paths below.
3. Edit the four database values at the top of config.php. Keep local_setup false on hosting. Each panel has a private first-use code in the setup array. Give each person only their own code. The payment_key protects stored credentials. Back up config.php privately with the database and uploads. Never reuse these secrets for another client.
4. Enable index.php as directory index, disable directory listings, allow PHP to write uploads and prevent scripts running there. Apache should allow .htaccess. On other servers configure equivalent rules to deny config.php, server, mailer, hidden files, SQL and backups. Verify they cannot be downloaded.
5. Open /admin/ and choose Set up account. Enter the setup password admin and the private owner code. Replace the temporary credentials with a unique personal email and a password of 10 to 72 bytes. Sign-in uses email and password in all panels. Under Store settings open Email & SMTP, enter the real sender details and verify the code sent to the owner. Mail enables password resets, optional email verification and confirmation of account changes. Customers can register, sign in and order before verification. Check staff mailboxes before enabling.
6. At /delivery/ choose Set up account and use the setup password admin and private delivery code. After SMTP activation claim the optional initial customer at /#login/3 using the customer code. The initial customer uses admin as ID and password plus the private customer code. Choose distinct email addresses and passwords. After setup both staff panels require the registered email and password. Each temporary ID is retired on setup. Customers normally register at /#register. Guests can order without registration. Later changes are under Account.
7. Set the store name, logo, delivery areas, fees, delivery rules, invoice and notification preferences. Replace draft business details, review all policy pages and publish them to open hosted checkout. Add categories, products and packs. Cash on delivery is enabled by default. Configure UPI or Razorpay in Payments if needed. Use the generated webhook URL for payment.captured and test before enabling live mode.
8. For queued notification retries schedule php /absolute/path/to/api.php notices every few minutes using your hosting scheduler. Test a full order, delivery, invoice and refund workflow before launch.

## Email recovery after deployment

Keep the live config.php out of Git and preserve the existing payment_key. New SMTP saves in public_html automatically use a private .ganraj-mail.key in the account home when PHP has permission to create it. Include this hidden file in your private backup. Older records and hosts without home directory access use the config.php storage key. Restoring a database requires restoring its matching keys.

If the stored mail configuration becomes unreadable, the app tries PHP mail for verification codes. Sign in with the owner email and password, then open Store settings → Email & SMTP. Re-enter the full details and verify the new connection. Review queued notifications and retry failed alerts after restoring SMTP. Only verification and reset codes use the fallback.

If hosting mail is disabled or delivery fails, restore the original keys from a private backup or ask the host to enable local PHP mail delivery. Do not remove settings rows or import database.sql to fix email. Check payment and push settings separately if their key also changed.

## Managing deliveries

Open Delivery team to edit a driver's name, email or password. Leave the password blank to keep it. Changing email or password signs the driver out and clears saved push subscriptions. Drivers should enable alerts again after signing back in.

Choose another active driver on the current driver's card and click Reassign all. This transfers the open orders together. For trips already underway, hand over the packs first and check the confirmation. Completed runs and cash stay with the original driver. The transfer does not change the default driver. If the list changes before submission, refresh and review it again.

During a delivery the browser can request location permission. Sharing runs while the app is visible and an order is out for delivery. Drivers can stop sharing or resume from Account on an active trip. Dispatch, Delivery team and the order show the latest shared coordinates for up to 90 seconds. Opening Google Maps sends that point to Google.

## Testing notifications

In Order notifications, enable the desired panel switches and save. On the receiving device open Notifications, or Alerts for drivers. After customer sign-in or registration, the website and installed app offer alerts if the current device is not subscribed. Customers can defer this and enable alerts later in My orders → Notifications. Only owners and drivers see Test this device, which checks browser permission and sends a local notification. Allow device alerts registers the device for push. Refresh the owner's notification settings, select a subscribed account under Test push delivery and send a test. A service acceptance still needs confirmation on the recipient's device. Tests appear in the inbox and do not create orders.

## Removing a driver

Open Delivery team in Store settings and select Delete. Resolve any open assignments before confirming. The driver loses access and disappears from assignments. Past reports and cash receipts still refer to the original driver. The email stays reserved. Use Disable instead for a temporary break.

## Local development

The existing XAMPP project uses ganraj_sample on localhost. Its practice accounts accept admin as ID and password in each panel. These aliases are for local testing only. The previous pune_pantry database is separate. To start empty, import database.sql into a new empty database, change $database in config.php and remove the local_aliases line. Alternatively back up and recreate the same database before importing. Never import over live tables. Clear browser site data after switching databases to discard saved carts, sessions and PWA state.

## Project map

- index.php, info.php, manifest.php, sw.js and offline.html serve the storefront and its installable app.
- frontend holds customer scripts, icons and catalogue artwork.
- admin and delivery are independent panel directories. Rename either directory at the root without changing the files inside. Use its new URL with a trailing slash. Update bookmarks and reinstall affected apps or enable notifications again after changing paths.
- shared contains the common layout, JavaScript, styles, font and PDF library.
- api.php handles requests, payment callbacks and the notification queue. server contains the PHP modules for authentication, products, policies, payments, invoices, orders and deliveries.
- mailer contains bundled mail and push dependencies. uploads stores uploaded images. Payment proof images are private database records.
- config.php contains installation-specific configuration. Business preferences are editable in the owner panel.

## Invoice permissions

In Store settings → Invoices → Customer access, Off removes customer access including direct invoice links. View only hides app print and PDF controls. View, download PDF and print enables both. A browser can still print or copy a visible document. Automatic invoice creation is a separate setting. Split deliveries have separate invoices under My orders → order details.
