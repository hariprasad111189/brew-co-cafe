# Brew & Co.

A mobile-friendly café ordering demo with a 29-item menu, INR pricing, customer accounts and a private kitchen dashboard. Customers can follow an order from checkout to pickup. The owner can manage availability, prepare orders and see what sells.

**Demo only.** The app does not collect payments, prepare food or dispatch couriers.

**Version note.** The hosted application includes the outlet and member features below. This repository contains an earlier source snapshot. Cloning it gives you the original single-café demo described under [Run locally](#run-locally).

## Hosted links

> [!WARNING]
> Google Safe Browsing previously flagged this hostname. Clearance has not been confirmed. Do not bypass browser warnings, enter credentials, install the app or distribute QR codes until the issue is resolved. [Check the Google safety report](https://transparencyreport.google.com/safe-browsing/search?url=brew-co-cafe.afe--pplication.workers.dev). Use the local preview below for testing.

| Destination | What you can do |
| --- | --- |
| [Customer storefront](https://brew-co-cafe.afe--pplication.workers.dev/) | Browse the menu, customize items and view your orders |
| [Owner dashboard](https://brew-co-cafe.afe--pplication.workers.dev/owner) | Add products, change prices, select photos and mark items sold out |
| [Start an outlet](https://brew-co-cafe.afe--pplication.workers.dev/owner#start-outlet) | Register or sign in from the owner workspace and choose a public café name |
| [My outlet](https://brew-co-cafe.afe--pplication.workers.dev/owner#my-outlet) | Return to your own outlet and find its customer link |
| [Kitchen](https://brew-co-cafe.afe--pplication.workers.dev/owner#kitchen) | Accept, reject, prepare, cancel or complete tickets |
| [Analytics](https://brew-co-cafe.afe--pplication.workers.dev/owner#analytics) | Explore completed order value, popular items and feedback |
| [Table QR](https://brew-co-cafe.afe--pplication.workers.dev/owner#tables) | Preview, print or download QR codes for tables 1–99 |

Cloudflare hosts the deployed app, so it runs without a local terminal. The original café requires a separate owner key. Creating an outlet grants access only to that outlet. Never put an owner key in a URL, issue, screenshot or commit.

## Latest hosted features

| Feature | How it works |
| --- | --- |
| Independent outlets | Each account can create one outlet. Its menu starts empty. Select **+ Add item** to publish the first product. Each outlet has a customer link, kitchen queue and analytics. The 29-item menu and table QR codes belong to the original café. |
| Member registration | New customer and outlet accounts require first name, last name, birth date, email and password. The server validates the full date and retains only the month and day for birthday greetings. Existing accounts can still sign in. |
| Welcome banner | The banner greets members by name, shows a message selected by account and day, and celebrates birthdays. |
| Settings and alerts | Open **Alerts** on the welcome banner or **My profile → Settings & alerts**. Manage in-app alerts, browser notifications, location options and dark mode. Preferences are local to the browser. |
| Order notifications | In-app alerts are on by default. Browser notifications require permission. Keep the storefront open and visible for status checks about every 12 seconds. There is no background push service. |
| Delivery checkout | Choose **Delivery** and enter a sample address. To attach a pin, enable the location option in settings, then select **Use my location** at checkout. Manual entry still works if permission is denied. |

The kitchen can see the delivery address and optional pin while the ticket is active. Completion, rejection or cancellation removes those details from the current order record. Open tickets and earlier backups may retain them. Use fictional details for demos.

## Customer experience

- **Browse first.** Search coffees, burgers, bakery items and more without logging in. Save favorites, switch themes or pause the rotating banner.
- **Build a cart.** Choose available sizes, milk or extras and see the price change. The server checks prices and availability again at checkout.
- **Sign in to order.** New customers register with email and password and sign in automatically. The guest cart carries over. Returning customers can request a password reset.
- **Choose pickup or dine-in.** A table QR code preselects the table number. Confirm it before submitting the order.
- **Track and reorder.** Orders are scoped to the signed-in account. Reorders use current prices. Receipts retain the original prices and currency.
- **Share feedback.** Each completed order accepts one private review with 1–5 stars and an optional comment. Only the customer and owner can read it.
- **Use a mobile shortcut.** Supported browsers offer installation. Offline mode shows a reconnect message. Ordering requires a connection.

## Run locally

Use **Node.js 24** with built-in SQLite. No package installation, cloud account or production credential is required for the demo.

1. Clone or download this private repository and open a terminal in the folder containing `demo.cjs`.
2. Check Node and start the temporary server.

   ```sh
   node --version
   node demo.cjs
   ```

3. Open the [local storefront](http://127.0.0.1:3045/) and [local owner dashboard](http://127.0.0.1:3045/owner) in separate tabs.
4. Unlock the local dashboard using the disposable key printed in the terminal. Use invented customer details and a unique test password.
5. Press **Ctrl+C** to stop. The temporary database and key are discarded. For persistent local development, run `node server.js` on port 3000 instead.

Local recovery and test OTP flows simulate delivery. The hosted app uses email sign-in only.

## Verify the full workflow locally

1. In **Table QR**, select table 7 and choose **Preview this table**. Confirm that the storefront shows table 7.
2. Add a drink, customize it, register at checkout and confirm the dine-in table. Submit a local demo order.
3. Open **Kitchen** and select **Accept & start → Mark ready → Complete**. The kitchen and customer tracking screens refresh about every 12 seconds while visible.
4. In **Orders**, select **Receipt → Print / Save PDF**. Select **Rate order** and submit feedback. The receipt is a demo record, not a tax invoice.
5. In **Analytics**, select **Today** and refresh. Check the item, order value and rating. Reports cover today, 7 or 30 days in India time. They count completed INR orders by date placed and do not represent collected payments.

## Technology and API

The frontend uses HTML, CSS and JavaScript without a build step. Node.js and SQLite provide isolated local development. Cloudflare Workers handles hosted API requests, D1 stores persistent records and Firebase Authentication manages hosted email sign-in.

| Route | Access | Purpose |
| --- | --- | --- |
| `/api/menu`, `/api/picks` | Public | Menu, availability and aggregate recommendations |
| `/api/auth/*` | Account flows | Registration, login, session, logout and recovery |
| `/api/orders`, `/api/reviews` | Customer session | Own order history, checkout and feedback |
| `/api/owner/menu` | Owner | Catalog changes and availability |
| `/api/owner/orders` | Owner | Kitchen queue and status changes |
| `/api/owner/analytics` | Owner | Reports and private feedback |

## Tests

Run the Node checks from the repository root.

```sh
node test_firebase.mjs
node test_picks.mjs
node test_mobile.cjs
```

The browser suites require Python, Playwright and Chrome. They use local test data.

```sh
python test.py
python test_accounts.py
python test_owner.py
python test_kitchen.py
python test_banner.py
python test_business.py
```

The development build passed local checkout, account isolation, owner authorization, kitchen, analytics, receipt, review and offline checks. Physical phone installation and camera scanning still need verification. No live test orders were placed.

## Deployment and privacy

- This repository omits live credentials, customer databases, access scripts and production bindings. The hosted addresses above are included for reference.
- For a separate deployment, copy `wrangler.example.jsonc` to the ignored `wrangler.jsonc`. Configure your own origin and D1 binding. Store credentials in the deployment platform’s secret manager.
- Back up existing data before changes. Hosted schema files are `schema.sql`, `menu.sql` and `firebase.sql`. Use `accounts.sql` only for local development.
- The repository’s bundled QR codes use a placeholder domain. For a separate deployment, set the intended origin in a private build copy of `make_tables.py` and regenerate with ReportLab. Verify the destination before printing.
- Watch Worker, D1 and authentication quotas. Polling and analytics consume requests and database reads.

## Credits

See [photography sources](PHOTOS.md) for the Unsplash menu images and [INR pricing notes](INR.md) for the sample price list. ReportLab generated the QR matrices and Pillow was used for the cup icons.
