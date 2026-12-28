# Eraya — Cafe QR Table Ordering & Token System

A production-ready, serverless web app where guests scan a QR code on their table, browse the menu, place an order, and receive a token number. Reception sees orders in real time, calls tokens (chime + optional voice), and marks them served. Guests pick up at the counter with their token or get table service.

Runs 24/7 on **Cloudflare Workers + Durable Objects** (Free tier) with no PC required, auto-deploying from GitHub.

## Deploy to Cloudflare (production)

One Worker serves both the frontend (`public/` static assets) and the backend (`/api/*` + WebSocket) from a single URL, with all state stored in a SQLite-backed Durable Object.

```bash
npm install
npx wrangler login
npm run deploy
```

That gives a permanent `https://eraya-cafe.<your-subdomain>.workers.dev` URL. For auto-deploy on every push to `main`:
1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import from Git** → select `gunjitdhakar15/eraya-cafe`.
2. Build command: *(none)* — Deploy command: `npm run deploy`.
3. Add secrets (optional, for Razorpay): `npx wrangler secret put RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

Generate/print table QR codes from `https://<your-url>/qrcodes` so they encode the live HTTPS URL.

Local Cloudflare dev (miniflare): `npm run cf:dev` → `http://127.0.0.1:8787` (uses the `test` environment).

## Test vs Production

Two isolated Cloudflare Workers from the same codebase, each with its own Durable Object storage and secrets:

| Environment | Worker | Deploy command | Secrets command |
| --- | --- | --- | --- |
| `test` | `eraya-cafe-test` | `npm run deploy:test` | `npx wrangler secret put RAZORPAY_KEY_ID --env test` |
| `production` | `eraya-cafe` | `npm run deploy` | `npx wrangler secret put RAZORPAY_KEY_ID --env production` |

Test orders, token counters and QR codes never mix with production. Flow: deploy & verify on `test` first, then `npm run deploy` to promote to production. For auto-deploy, connect the repo in Cloudflare Dashboard twice — the `test` branch with deploy command `npm run deploy:test`, and `main` with `npm run deploy`.

## Pages

| Page | URL | Purpose |
| --- | --- | --- |
| Guest menu | `/?table=T01` | Scan-landing page with table pre-selected |
| Guest token ticket | `/track/<order-id>` | Live order status & token |
| Reception dashboard | `/reception` | Live queue, call tokens, bell alerts |
| Printable table QR codes | `/qrcodes` | Generate, download PNG, print table QR cards |

## Flow

0. **Eraya Home** (`/`) — first landing page with **Continue as customer** (no sign-in) and **Staff login** (email + password sign-in, with a one-click demo fill on the test environment). QR scans (`/?table=T04`) skip Home and open the customer menu directly.
1. **Print table QR codes** from `/qrcodes` (organizer only) and place one on each table. Each code opens `/?table=T04`.
2. **Guest scans** → table pre-selected; browses 24 items, filters, chooses size/milk/extras and notes.
3. **Cart** → picks **Table service** or **Counter pickup**, **Pay at counter** or **Pay online** (Razorpay), optional name.
4. **Token generated** → daily sequential `#001`, `#002`, … and live ticket: *Placed → Preparing → Ready → Called → Served*.
5. **Reception** → new orders appear instantly with a chime; staff moves them through *Start → Ready → Call → Served* or hits **Call next**. Calling announces the token on the guest's phone.
6. **Bell** → guest can ping reception from their ticket.

## Structure

| Path | Role |
| --- | --- |
| `src/worker.js` | Cloudflare Worker: `/api/*` → Durable Object, static assets otherwise |
| `src/store.js` | `ErayaState` Durable Object: orders, tables, tokens, bells, payments, WebSocket hub |
| `src/menu.js` | Cafe config, categories, menu items, option groups |
| `public/` | Frontend (HTML, CSS, custom SVG icons, app logic) |
| `wrangler.jsonc` | Worker name, static assets, Durable Object binding & SQLite migration |
| `server/` | Local Node/Express reference backend (`npm start`, port 3000, SSE + `data/db.json`) |

To edit the menu, prices, tax or cafe name, update **both** `src/menu.js` (production) and `server/menu.js` (local Node).

## API overview

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/bootstrap` | Config, menu, option groups, tables, payment status |
| GET/POST | `/api/tables` | List or update table codes |
| GET | `/api/tables/:code/qr.svg` | QR code for `/?table=:code` |
| GET | `/api/orders` | All orders + bell alerts (reception) |
| GET | `/api/orders/:id` | Look up by order id or token (`#001` / `1`) |
| POST | `/api/orders` | Validate cart, price server-side, allocate token (pay at counter) |
| PATCH | `/api/orders/:id/status` | `new → preparing → ready → called → served` (or `cancelled`) |
| POST | `/api/orders/:id/bell` | Customer bell alert to reception |
| DELETE | `/api/bells/:id` | Dismiss bell alert |
| POST | `/api/payments/create` | Create Razorpay order for validated cart |
| POST | `/api/payments/verify` | Verify HMAC signature, issue token |
| POST | `/api/payments/webhook` | Razorpay `payment.captured` webhook |
| WS | `/api/events` | Live real-time events (Worker) / SSE (Node) |

## Payments (optional Razorpay)

Guests choose **Pay at counter** or **Pay online (UPI / card)**. Online is off until keys are set:
```
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...   # optional
```
For the Worker, set test-mode secrets (they persist on the deployed Worker across GitHub Actions deploys):
```bash
npx wrangler secret put RAZORPAY_KEY_ID --env test
npx wrangler secret put RAZORPAY_KEY_SECRET --env test
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --env test   # optional
```
For production use `--env production` with live keys. Flow: `POST /api/payments/create` → Razorpay Checkout → `POST /api/payments/verify` (HMAC-SHA256) → token issued. Failed/cancelled payments never create an order or consume a token. Live keys require domain allowlisting in Razorpay.

**To test a payment:** pick *Online* in the cart on `eraya-cafe-test`, then in Razorpay Checkout use test UPI `success@razorpay` or test card `4111 1111 1111 1111` (any future expiry, any CVV). You'll get a green **Paid** chip on the token and on reception.

## Organizer login

`/reception`, `/qrcodes`, order management APIs, table QR images and organizer WebSocket events are protected by a signed HttpOnly session cookie. Customers need no login.

- **Test environment** (`eraya-cafe-test`): `organizer@eraya.cafe` / `eraya123` (set in `wrangler.jsonc` under `env.test.vars`).
- **Production** (`eraya-cafe`): no defaults in code — set secrets with:
  ```bash
  npx wrangler secret put ORGANIZER_EMAIL --env production
  npx wrangler secret put ORGANIZER_PASSWORD --env production
  npx wrangler secret put SESSION_SECRET --env production   # recommended
  ```
  For GitHub Actions deploys, also add these as repository secrets if you want the deployed Worker to inherit them (secrets configured via `wrangler secret put` persist on the Worker across deploys).
