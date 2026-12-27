# Brew & Co.

A mobile-friendly café ordering demo with a 29-item menu, INR pricing, customer accounts and a private kitchen dashboard. Customers can follow an order from checkout to pickup. The owner can manage availability, prepare orders and see what sells.

**Demo only.** The app does not collect payments, prepare food or dispatch couriers.

## Which version am I looking at?

| Version | What to expect |
| --- | --- |
| [Repository snapshot](#run-locally) | The original single-café demo. The setup, workflow and test commands below apply to this checkout. |
| [Hosted demo](#hosted-links) | Multiple outlets, guest dine-in, customized orders, scheduling and live tracking. |
| [Development preview](#development-preview) | New owner operations, feedback, account controls and mobile improvements. These changes have been tested locally. This documentation update does not publish their source or deploy them. |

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

Cloudflare hosts the deployed app, so it runs without a local terminal. The original café requires a separate owner key. Creating an outlet grants access only to that outlet. Never put an owner key in a URL, issue, screenshot or commit.

## Latest hosted features

| Feature | How it works |
| --- | --- |
| Independent outlets | Each account can create one outlet. Its menu starts empty. Select **+ Add item** to publish the first product. Each outlet has a customer link, kitchen queue and analytics. The original café has 29 items, including nine burgers. |
| Member registration | New customer and outlet accounts require first name, last name, birth date, email and password. The server validates the full date and retains only the month and day for birthday greetings. Existing accounts can still sign in. |
| Welcome banner | The banner greets members by name, shows a message selected by account and day, and celebrates birthdays. |
| Settings and alerts | Open **Alerts** on the welcome banner or **My profile → Settings & alerts**. Manage in-app alerts, browser notifications, location options and dark mode. Preferences are local to the browser. |
| Order notifications | In-app alerts are on by default. Browser notifications require permission. Keep the storefront open and visible for status checks about every 12 seconds. There is no background push service. |
| Delivery checkout | Choose **Delivery** and enter a sample address. To attach a pin, enable the location option in settings, then select **Use my location** at checkout. Manual entry still works if permission is denied. |

The kitchen can see the delivery address and optional pin while the ticket is active. Completion, rejection or cancellation removes those details from the current order record. Open tickets and earlier backups may retain them. Use fictional details for demos.

## Hosted customer experience

- **Browse first.** Search by product, price or category. Try `capuccino`, `veg burger` or `under 150`. Filter by diet or customer rating.
- **Choose a service.** Guest dine-in requires a name and party size. No table QR or account is required. Takeaway and delivery demo require email sign-in. Registration signs customers in automatically and keeps the cart.
- **Customize and review the bill.** Choose coffee options or burger extras, add instructions and adjust quantities. Swipe up on the floating cart, undo a removal or save items for later in the same tab. The server validates prices, availability and the existing demo coupon `BREW10`.
- **Order now or later.** Request a time from 10 minutes to 7 days ahead. Staff manage scheduled orders manually. Customers can cancel before acceptance, track progress, view receipts, report a problem and reorder at current prices.
- **Rate completed purchases.** Public product ratings show verified averages and counts. Comments stay private. Guest history depends on the original browser and expires after 7 days, or 30 days if selected.

## Development preview

These features are in the newer development workspace only. This section describes how to evaluate them once that source is available.

### Owner workspace

| Area | What to try |
| --- | --- |
| Overview | Check completed orders, INR order value, active tickets and average rating for today in India. Review top sellers and recent feedback. |
| Outlet settings | Display hours and location, pause orders or cap simultaneous tickets. Zero allows unlimited tickets. Hours are informational. Scheduled orders occupy a slot immediately. |
| Kitchen | Follow estimated due times, identify delayed tickets, print tickets, choose an alert tone and provide rejection reasons. Staff control acceptance, preparation, almost ready, pickup and demo dispatch stages. |
| Menu studio | Create categories, duplicate products, preview edits, upload photos, set prep times, bulk mark sold out and archive or restore products. Restored products start sold out. |
| Inventory | Record quantities with units and low-stock thresholds. Staff adjust stock manually. |
| Team | Account-owned outlets can grant and revoke kitchen or analytics access. Kitchen staff see ticket and delivery details. Analysts see reports and private feedback. Neither role can edit products. |
| Reports | Export daily totals for today, 7 days or 30 days as CSV. Compare distinct and repeat signed-in customers without exposing account identifiers. |
| Activity | Inspect the latest 100 menu and operations changes. This rolling history is unsuitable for compliance auditing. |

Upload only photos you have permission to publish. The browser compresses JPEG, PNG and WebP files up to 5 MB. The demo supports ten uploaded photos per outlet. Gallery images remain available.

### Customer experience and privacy

- **Tracking** uses stage-specific animations for receipt printing, acceptance, coffee pouring, burger assembly, steaming food, pickup, demo delivery, completion and cancellation.
- **Feedback** includes product history, emoji reactions, quick tags, optional taste, packaging and service scores, private owner replies and a 24-hour product feedback edit window.
- **My profile** brings orders, receipts, favorites, reviews and settings together. Birthday is optional. Customers can clear search history, sign out other sessions and change passwords through recovery. Account deletion requires the current password and retains order records and feedback. Outlet owners must resolve ownership first.
- **Preferences** include a tab-local display name and sample delivery address. The browser remembers preferred outlet, order type and language. Selecting a language does not translate the interface.
- **Mobile improvements** include loading placeholders, pull to refresh, sticky categories on taller phones, image zoom, product sharing, recent items, remembered choices, a back-to-top shortcut, password visibility, offline status, reduced motion and higher contrast.

### Offers and Brew Rewards

The owner planning tool previews campaigns, expiration dates and membership tiers. Drafts stay in the current tab. No new discounts, referral payments, spendable points or redemption benefits are active.

### Verification and rollout

All 19 development test suites passed locally using isolated data, browser automation and a simulated Firebase service. Checks included competing orders for one remaining kitchen slot, revoked staff access, photo upload and display, guest checkout, private feedback and mobile layouts. Physical phone testing and live account deletion were outside these checks. The development tests are separate from the [tests bundled here](#tests).

Before rollout, back up both menu tables and verify restoration. The first owner save converts the legacy product array into an object containing products and outlet settings. Older readers cannot load that format. Keep a compatible rollback build. Test recovery if Firebase deletion succeeds but D1 cleanup fails.

## Run locally

Use **Node.js 24** with built-in SQLite. No package installation, cloud account or production credential is required for the demo.

1. Clone or download this repository and open a terminal in the folder containing `demo.cjs`.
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

The following QR flow exists only in this older checkout.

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

### Additional endpoints in later versions

| Route | Purpose |
| --- | --- |
| `/api/outlets`, `/api/outlet` | Manage the signed-in owner’s outlet and resolve public outlet details |
| `/api/quote`, `/api/ratings` | Calculate the cart bill and retrieve public product aggregates |
| `/api/dine-in`, `/api/guest-review` | Place guest orders and access guest tickets using proof of ownership |
| `/api/auth/other-sessions`, `/api/auth/delete` | Development preview session management and password-confirmed deletion |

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
