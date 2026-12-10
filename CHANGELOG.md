# Changelog

## Unreleased

- Staff verify their email before selecting a PIN. Staff roles and table claims govern service actions.
- Guest ordering requires a short-lived pairing code. Checkout retries return one ticket, and bills close a specific visit.
- Stock is reserved atomically. Cancellations restore reservations only before preparation starts.
- Tickets retain the dish, modifier, station and course recorded at checkout. Numbers follow venue-local midnight.
- The kitchen board reconciles after a verified room join. Printer agents pull jobs using venue credentials.
- Stripe subscription reconciliation, CSV exports, migration deployment, CI and dependency lockfiles have release checks.
