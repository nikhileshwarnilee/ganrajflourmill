# Local workspace

The local XAMPP site is installed. Start Apache and MySQL and open http://localhost/ecommerce%20site/ with /admin/ or /delivery/ for the staff panels. On this machine only, localhost can perform first use with admin as both ID and password without the private hosted code. Do not upload this workspace or its local config.php. Use the separate release in the Downloads folder. The launch database is the installation source for this release. The old install.php is for the original development build only.

## Catalogue controls

- Create categories and measurement units under Products → Categories and Products → Units of measure. Renaming a category updates its products. Used units retain their labels. Deleting a category or unit also archives its linked variants after review.
- Choose the default unit in Units of measure. In the product editor, Use as default chooses the source for the next variant during that editing session. Add variant picks up the unit. Copy default copies its price and availability too. Enter the new quantity before saving. Equivalent kg/g and litre/ml sizes count as duplicates.
- Product list checkboxes save immediately. The product editor saves all changes with Save product. The description toolbar supports headings, emphasis, lists and clearing formatting. Paste inserts plain text. The PHP DOM extension must be enabled.
- Customers can type part of a PIN code and select a match from the configured list. The product editor uses the same searchable dropdown for categories and units.

## Project folders

- `frontend/` contains the storefront, checkout, customer login and starter images.
- `admin/` contains the owner dashboard, inventory, dispatch and store management.
- `delivery/` contains the driver dashboard, assignments, history and mobile navigation.
- `shared/` contains the common page layout, styles, fonts, order views and staff utilities.
- `uploads/` stores owner-uploaded images. Keep its contents when updating the site.

# Ganraj Flour Mill | Client handover

## Upload a fresh store

1. Create an empty MySQL or MariaDB database using utf8mb4. Import database.sql once using phpMyAdmin. This is a new installation with two unclaimed staff accounts and a starter catalogue. Never import it over an operating shop.
2. Use Apache with .htaccess overrides, HTTPS, a supported PHP 8.x release, sessions, PDO MySQL, OpenSSL, cURL, DOM, mbstring, file uploads and a current CA bundle. Set upload_max_filesize to at least 2 MB and post_max_size to at least 10 MB. The mail library is bundled. No Composer install or Node server is needed.
3. Upload only site.zip, extract it at the web root or in one subfolder and delete the uploaded ZIP. Keep the three panels together. Check the hidden .htaccess files in the root, uploads and mailer. Allow PHP to write to uploads. Keep database.sql, this guide and Owner-login.txt outside public web directories.
4. Edit the deployed config.php. Replace YOUR_DATABASE, YOUR_DATABASE_USER and YOUR_DATABASE_PASSWORD with the hosting credentials. Set the database host if different from localhost. Keep the supplied payment_key and setup hashes private and unchanged. Leave local_setup false. Use the hosting panel to enforce HTTPS and turn off PHP display_errors.
5. Confirm the shop opens at /frontend/, owner panel at /admin/ and driver panel at /delivery/ under the installation path. Confirm /config.php, /auth.php and /mailer/ are blocked. Use the same canonical domain throughout. Back up config.php, the database and uploads together. Losing the encryption key makes saved payment and SMTP credentials unreadable.

## First use

- Temporary ID and password are both admin for the owner and the initial driver. Each hosted panel also asks for its own private first-use code from Owner-login.txt. Give only the delivery code to the driver. Claim both accounts promptly. Keep the original file private and retire it once both accounts are activated.
- Each person enters a name, unique working email address and new password. Use 10 or more characters. The temporary credentials stop working for that panel after setup. My account lets users change their name, email and password. The owner can add more drivers in Store settings → Delivery → Delivery team.
- Never give the owner login to drivers. If a driver will not be using the service immediately, the owner can disable their account under Store settings → Delivery → Delivery team.

## Finding settings

Open Store settings to search by topic, such as logo, PIN, OTP or refund. Each page saves separately and returns to the directory through its Store settings link.

- Website & business includes branding, banners, business details, website pages and email.
- Delivery includes PIN codes, fees, timing, pickup rules, delivery OTP, driver accounts and the default driver.
- Orders & payments includes cancellation and refund rules, checkout payments, driver collections, invoices and order notifications.

Daily tasks remain in the work menu.

- Products → Categories, Units of measure or Archive
- Preparation → Daily production sheet
- Driver panel → Account for app installation on supported devices

### Homepage banners and website pages

- Store settings → Homepage banners lets you add, hide, reorder and remove up to 10 banners. Each needs a headline and a landscape JPG, PNG or WebP photo up to 2 MB. Place the subject on the right. Choose manual changes or a rotation interval and select Save banners. Hide all banners to start with Quick shop. If the host limits uploads, save smaller batches or set PHP post_max_size to 24M or higher.
- Store settings → Business details & policies → Website pages has a separate editor for each page. Select text to format it or use the list and heading tools. Paste inserts plain text. Save business details & pages and use View saved page to check the result.

## Owner checklist

1. Review Products, Categories and Units of measure. Verify each image, pack size, price, ingredient, allergen and availability with the shop. Replace sample catalogue content as needed. Check the service PINs, ₹40 delivery fee and ₹499 free delivery threshold in Store settings → Delivery areas & fees.
2. Check the logo, shop name, address, hours, delivery schedule, cancellation rules and payment collection options. The starting settings require a delivery OTP and a payment photo on COD. Only request receipt evidence. Customers need their original browser session to see guest orders and the delivery OTP. Encourage account sign-in before ordering, especially for overnight delivery.
3. Open Store settings → Business details & policies. Replace the sample address, support mobile and email. Confirm the legal name and add applicable FSSAI and GST identifiers. Review all seven editable pages and refund timelines with the business. Use View saved page to see the public version. Click Save business details & pages. Keep public checkout paused until the owner approves the information.
4. Open Store settings → Email & SMTP. Supply the provider hostname, secure port, username, app password, authorised sender name and address, and optional reply-to. Choose STARTTLS (usually 587) or TLS on connect (usually 465). Allow outbound mail on the selected port. Use a sender domain configured with the mail provider. The server must trust the provider certificate.
5. Press Send test code. Enter the code received at the owner's sign-in email. The shop switches email delivery on only after verification. Passwords stay hidden when reopening settings. Test a customer registration and both staff sign-ins. Each requires a password and a six-digit email code valid for ten minutes. Forgot password uses a separate code. Before SMTP activation staff can sign in with email and password, and customers can order as guests when checkout is open.
6. When ready, tick the public checkout approval in Business details & policies and save. This removes the sample notice. Confirm checkout with a controlled order. If needed, untick the same option to pause new public orders without deleting any records.

## Website addresses for merchant review

Add the following paths to the shop installation URL. They open directly without login or JavaScript.

| Page | Path |
| --- | --- |
| Shop and pack prices | /frontend/ |
| About us | /frontend/info.php?page=about |
| Contact us | /frontend/info.php?page=contact |
| Shipping and delivery | /frontend/info.php?page=shipping |
| Returns and replacements | /frontend/info.php?page=returns |
| Cancellations and refunds | /frontend/info.php?page=refunds |
| Privacy | /frontend/info.php?page=privacy |
| Terms | /frontend/info.php?page=terms |

## Payments and verification

Cash on delivery starts enabled. Manual UPI is available after the owner enters a payment destination in Store settings → Checkout payments. Verify payments against the shop bank account before accepting a reference. The launch database contains no Razorpay credentials.

- Check the public domain and Hosted Checkout access with Razorpay. Follow [Razorpay Hosted Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/hosted/integration-steps/).
- Choose Razorpay Test Mode in Store settings → Checkout payments. Enter the test key ID and secret. Configure payment.captured on the HTTPS webhook URL shown for that mode and set the same webhook secret in both places. Use automatic capture. The callback is /api.php?a=return relative to the install root.
- With access restricted to testers during testing, check success, cancellation, delayed confirmation and webhook delivery. Test payments never enter production or dispatch. Switch off test mode after checking.
- After merchant activation, enter the live key ID, secret and separate live webhook secret. Check the live URL and payment.captured subscription in the dashboard. Test one authorised payment and settlement before wider use. If the gateway is not ready keep it off. The merchant's Razorpay and SMTP provider terms and charges apply.
- Review Cancellations & retries. For any refund verify the original credit first. Check the payment dashboard before initiating or retrying a transfer. Record the reference only after successful processing. Do not issue the same refund in two places.

## Customer app

Serve the shop over HTTPS. Customers can choose Install app on the homepage or in the footer. On iPhone and iPad, open the site in Safari and use Share → Add to Home Screen. Only the reconnect page is stored by the customer service worker. Shopping, payments and order status require internet access. The customer app is scoped to /frontend/ and separate from the delivery app. Its name and colour come from the shop settings. The wheat icons are bundled PNG files in frontend/.

## Invoices and notifications

For a running installation, back up the database and files first. Import only shared/commerce.sql before deploying these updated files. This creates four tables without replacing existing rows. The fresh database.sql already includes them.

- In Store settings → Business details & policies, verify the legal name, address, contact details and registration numbers before billing. Store settings → Invoices controls automatic creation, the prefix, logo, footer and optional inclusive GST breakdown. The local CGST and SGST option uses one rate for every product and a separate delivery rate. Leave it off for mixed rates. Review the invoice format and rates with your accountant.
- One successful handover creates one invoice. No delivery fee is added to later trips. Turn automatic creation off to issue invoices from completed orders manually. Previously delivered orders can also be issued manually. The original snapshot is retained. Use Reports → Invoice register to search by number, download a PDF or print. Customers open the invoice from My orders. Guests need their original session.
- Store settings → Order notifications controls which events appear in customer and owner inboxes. Email and device alerts start off. Turn them on separately for each audience. The latest 100 updates appear in Notifications. Open an order to mark its updates read.
- To email verified account addresses, activate Email & SMTP. Guest orders have no verified email. Email notifications contain order updates. Invoice downloads require the shop session.
- For device alerts, use HTTPS. Enable the channel in settings and opt in under Notifications on each device. Customers find Notifications under My orders. On iPhone open the installed web app. Use a personal device. Browser push services receive a wake-up request without order information. Allow outbound HTTPS and configure PHP OpenSSL for P-256 keys. Back up config.php with the database. Test delivery on the production browsers and domain.
- Queue processing starts after an order change. Schedule the hosting control panel to run `php /absolute/path/to/api.php notices` every minute using the site's PHP version. This drains larger batches and retries failed sends even during quiet periods. Jobs retry at five-minute intervals up to five attempts. After correcting an outage, use Retry failed alerts under Order notifications. Check the PHP error log if a channel is unavailable.
- The release bundles html2pdf.js 0.14.0 for browser PDF exports and firebase/php-jwt 7.3.1 for Web Push signing. No separate package install is needed.

## Owner reports

Open Reports in the owner menu. The four cards open today's orders, sales, packs or trips. Other dated reports start with the last 30 days in Pune time. Choose All dates for lifetime totals. Use the column headings to sort and search to narrow a table before exporting or printing. CSV files may contain customer details. Keep them private.

- Sales use the day each trip was delivered, including partial deliveries. Product and category sales exclude delivery charges. Delivered sales include fees. A later cancellation of the remaining packs leaves earlier trips in the totals.
- Order and payment reports use the order date and show current outcomes. They include unpaid attempts. Payment amounts include cash still held by drivers. They do not measure bank settlement, expenses or profit.
- Driver collections use delivery dates. Order activity and failed attempts use event dates. Driver performance measures trips. Delivery performance measures final orders against the original or latest deadline.
- Demo and Razorpay Test orders are excluded. Older deliveries without a recorded date appear only under All dates. Availability reflects the current catalogue.

## Daily operations

- Use Preparation to select a product and pack sizes across orders. Mark packs ready, then assign a driver or use Dispatch → Assign by area. The default driver is managed under Store settings → Delivery → Delivery team.
- Shop pickup lists the quantities still at the shop. A returning driver can collect extra packs for the same active delivery until doorstep handover. The delivery fee and OTP stay unchanged. In My route, select the building and customer, check the packs and tap Take to door. Confirm the delivery only after receiving any money due and handing over the correct packs.
- If no goods or money changed hands, record a failed attempt and arrange a retry. Use Collections to reconcile cash received by the shop. Use Delivery performance to review deadlines, delays and daily or weekly results.
- If SMTP becomes unavailable, the hosting administrator should restore the mail connection using the provider dashboard. Keep a verified owner mailbox and protected server backups. Never share sign-in codes, SMTP credentials or gateway secrets with support callers.
