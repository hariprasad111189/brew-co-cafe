# Brew & Co.

Responsive café demo with an INR menu, customer sign-in, account-specific history, a kitchen queue, private feedback, order analytics, receipts, table QR codes and an installable storefront. No payment processing.

## Local preview

1. Use Node.js 24 with built-in SQLite. No npm packages are required to run the demo.
2. From this folder run `node demo.cjs`.
3. Open http://127.0.0.1:3045/ for customers and http://127.0.0.1:3045/owner for the dashboard. Use the disposable owner key printed locally. Never share it.
4. Create an invented test account and place a local order. In Kitchen accept it, mark ready and complete it. Check Orders for the receipt and review. Check Analytics and Table QR in the dashboard.
5. Stop with Ctrl+C to discard all demo data. SMS and password recovery are simulated locally. For persistent development run `node server.js` on port 3000 with a local SQLite database.

## Architecture and tests

Vanilla JavaScript, CSS and HTML run in the browser. Node and SQLite support local tests. Cloudflare Workers and D1 support hosted storage. Firebase handles hosted email authentication. GET /api/menu and /api/picks are public. Account sessions protect /api/orders and /api/reviews. Owner authorization protects /api/owner/menu, /api/owner/orders and /api/owner/analytics.

Run node test_firebase.mjs, node test_picks.mjs and node test_mobile.cjs for isolated checks. Python tests require Playwright and Chrome. Run python test.py, python test_accounts.py, python test_owner.py, python test_banner.py, python test_kitchen.py and python test_business.py.

## Configuration and privacy

This source snapshot excludes production configuration, identities, credentials, data, logs and access scripts. Test fixtures are synthetic. Copy wrangler.example.jsonc to ignored wrangler.jsonc and supply your own origin and database binding. Use a secret manager for CAFE_OWNER_KEY and FIREBASE_WEB_KEY. Never commit secrets or exported databases. Hosted schema files are schema.sql, menu.sql and firebase.sql. accounts.sql is local only.

The QR codes point to a reserved invalid domain. Configure your own origin privately and rebuild with make_tables.py using ReportLab before distribution. Do not commit generated deployment-specific codes. Resolve any browser safety warnings before use. See PHOTOS.md for Unsplash photo links and INR.md for illustrative prices.
