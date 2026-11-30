# SilopiDijital Veresiye 0.3.0

- Added customer account refresh through the existing signed customer session.
- Added month/year filtering and totals for the fetched ProPOS purchase history.
- Added a period-aware printable account statement; the browser print dialog can save it as PDF.
- Added a WhatsApp support link with a prefilled help message; no unconfirmed phone number is hard-coded.
- Added refresh timestamp/error feedback and mobile layout styles.
- Bumped PWA service-worker cache from v8 to v9.
- No new database schema, payment writes, sale edits, or customer balance edits.
- Push notifications remain a follow-up requiring server-side push configuration and a ProPOS event trigger.
