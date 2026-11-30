# SilopiDijital Veresiye 0.3.0 — Test report

## Implemented

- Customer account refresh reuses the current signed session token and calls the existing login Edge Function, which re-reads the customer balance and purchase data from ProPOS.
- Purchase history can be filtered by month/year; period totals are labelled as purchase totals, not as current debt.
- Account statement opens a clean print layout. The customer can choose Save as PDF in the browser print destination.
- WhatsApp support opens a prefilled message without hard-coding a destination phone number.
- Service-worker cache version bumped from v8 to v9.

## Safety and data behavior

- No database migrations or new tables.
- No writes to ProPOS sales, customer balances, or payment records.
- Existing customer session signing, access checks, and payment-history exclusion remain in place.
- Push notifications are not enabled. A complete implementation needs VAPID credentials, a push-subscription store, a server-side sender, and a trusted ProPOS sale event trigger.
- Existing ProPOS Data API permissions launch blocker remains unresolved and is not changed by this portal-only release.

## Verification

- Existing Node regression scripts passed in the preparation environment.
- The repository security source audit (`scripts/check-security.mjs`) passed.
- A new customer-portal enhancement regression script was added and passed.
- Cloudflare Pages function JavaScript and service-worker JavaScript syntax checks passed.
- Full TypeScript semantic check and Vite production build could not be completed because dependency installation timed out and the partial `node_modules` directory lacks the React/TypeScript type packages. Run `npm ci` and `npm run check` in the deployment environment before publishing.
- No live ProPOS customer accounts or records were accessed or modified by these local tests.
