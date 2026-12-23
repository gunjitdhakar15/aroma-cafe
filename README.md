# Aroma — Cafe QR Table Ordering & Token System

A full-stack web app where guests scan a QR code on their table, browse the menu, place an order, and receive a token number. The reception/counter dashboard updates in real time, calls tokens (with chime + optional voice announcement), and marks orders served. Guests can either pick up at the counter with their token or be served at their table.

## Quick start

Requires Node.js 18+.

```bash
npm install
npm start
```

Open **http://localhost:3000**

| Page | URL | Purpose |
| --- | --- | --- |
| Guest menu | `http://localhost:3000/?table=T01` | Scan-landing page with table pre-selected |
| Guest token ticket | `http://localhost:3000/track/<order-id>` | Live order status & token |
| Reception dashboard | `http://localhost:3000/reception` | Live queue, call tokens, bell alerts |
| Printable table QR codes | `http://localhost:3000/qrcodes` | Generate, download, print table QR cards |

Set a different port with `PORT=4000 npm start`. For development with auto-restart: `npm run dev`.

## How the flow works

1. **Print table QR codes** — open `/qrcodes`, generate/add tables, click **Print all cards** (or download individual PNGs) and place them on tables. Each QR points to `/?table=T04`.
2. **Guest scans** — table is pre-selected on the menu. They can search, filter by category/diet, pick size/milk/extras and add items to the cart.
3. **Guest places order** — chooses **Serve at table** or **Counter pickup**, optionally adds their name, and submits.
4. **Token generated** — server assigns a daily sequential token (`#001`, `#002`, …) and opens a live status ticket: *Placed → Preparing → Ready → Called → Served*.
5. **Reception acts** — new orders pop up instantly on `/reception` with a chime. Staff moves each order through *Start preparing → Mark ready → Call token → Mark served*, or hits **Call next token**. Calling triggers a chime/voice announcement at reception and a live "Now calling your token!" banner on the guest's phone.
6. **Pickup or service** — counter guests show their token; table-service guests get called and served at their table. Guests can also press **Call reception** (🔔) to send a bell alert to the dashboard.

Orders, tables and daily token counters persist in `data/db.json` (auto-created). Real-time updates use Server-Sent Events (`/api/events`), with polling fallback.

## Customising the cafe

- **Menu, prices, categories, taxes, café name, tags, icons & option groups:** `server/menu.js`
- **Custom SVG icon set & brand mark:** `public/icons.js`
- **Colours, typography & styling:** `public/styles.css` (CSS variables at the top; Plus Jakarta Sans throughout)
- **Frontend views & interactions:** `public/app.js`

## API overview

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/bootstrap` | Config, categories, menu items, option groups, tables |
| GET/POST | `/api/tables` | List or update table codes |
| GET | `/api/tables/:code/qr.svg` / `.qr.png` | QR code for `/?table=:code` |
| GET | `/api/orders` | All orders + bell alerts (reception) |
| GET | `/api/orders/:id` | Look up by order id or token (`#001` / `1`) |
| POST | `/api/orders` | Validate cart, price server-side, allocate token |
| PATCH | `/api/orders/:id/status` | `new → preparing → ready → called → served` (or `cancelled`) |
| POST | `/api/orders/:id/bell` | Customer bell alert to reception |
| DELETE | `/api/bells/:id` | Dismiss bell alert |
| GET | `/api/events` | SSE stream of live updates |

## Payments (optional Razorpay)

Guests can choose **Pay at counter** or **Pay online (UPI / card)** in the cart. Online payments are off until you add keys:

1. Copy `.env.example` to `.env` and paste your Test Mode keys from `https://dashboard.razorpay.com/app/keys`:
   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```
2. Restart the server. `/api/bootstrap` then reports `payments.enabled: true` and the Online option unlocks.
3. Flow: cart → `POST /api/payments/create` (server prices items and creates a Razorpay order for `total × 100` paise) → Razorpay Checkout → `POST /api/payments/verify` (HMAC-SHA256 signature check) → token generated and order sent to the kitchen. Failed or cancelled payments never create an order or consume a token.
4. Optional webhook: set `RAZORPAY_WEBHOOK_SECRET` in `.env` and point a Razorpay webhook (`payment.captured`) to `https://<your-domain>/api/payments/webhook` to cover dropped confirmation responses.

Paid orders show a green **Paid** chip on the reception board and token ticket; counter orders show **Due** / **Pay at counter**. Test keys work on any HTTPS domain; Live keys require domain allowlisting in Razorpay.

## Public access on mobile (Cloudflare Tunnel)

`tools/cloudflared.exe` is included for quick HTTPS access without an account or domain.

1. Start the app: `npm start` (keep running)
2. Start the tunnel: `tools\cloudflared.exe tunnel --url http://localhost:3000 --no-autoupdate`
3. Use the printed `https://<name>.trycloudflare.com` link on your phone, and generate/print QR codes from `https://<name>.trycloudflare.com/qrcodes` so the codes point to the public URL.

The quick-tunnel URL changes every time `cloudflared` restarts, and both processes must stay running on this machine. For a fixed URL, use a named tunnel with your Cloudflare domain.

> Demo app: no payments or authentication are included. Add auth to `/reception`, `/api/orders` and `/api/tables` before deploying publicly.
