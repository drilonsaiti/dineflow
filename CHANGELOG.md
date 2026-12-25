# Changelog

## Unreleased

### Interface refresh (December 2026)

Look
- One font (Onest, self-hosted) for Latin, Albanian and Macedonian text; the pages no longer wait for Google Fonts, and the Content Security Policy no longer allows them.
- Shared page header, buttons, fields and colours on every staff page. The kitchen board uses the brand colours and now has a dark mode.
- Guest buttons use the venue's colour with readable text on it, whatever colour the venue picks (`lib/brand.ts`).

Guests
- Menu: larger photos, categories that follow the page while scrolling, two columns on tablets and computers, dish details as a bottom sheet.
- Cart: total and order button stay visible, notes open on request. Order page: the current status is the headline.
- The table code form and its errors are translated into all six languages. Missing texts no longer show as codes such as `cart.phoneHint`.
- The phone field no longer promises a text message, which the app does not send.
- The cart empties as soon as the order is placed; it used to stay on screen for up to five seconds.

Staff
- "Place order" was hidden behind the bottom menu on phones and tablets, so staff could not tap it.
- Saving Settings failed because the currency field emptied itself.
- Tables are sorted 1, 2, 10 (not 1, 10, 2), grouped by area, and show waiting time and late orders.
- The notification bell sits in the top bar or sidebar instead of covering buttons. The bottom menu has "More" for the management pages.
- Settings has the logo upload again. In dark mode, switches show whether they are on.
- Printed tickets, reports and QR codes leave out the app's menus.

### Review fixes (December 2026)

Security
- Managers can no longer remove owners or other managers, and a venue always keeps at least one owner.
- PIN sign-in refuses owner accounts (owners use the email link). New PINs are 6 digits; existing 4-5 digit PINs still sign in. An account locks after 20 failed PINs in 15 minutes from all sources (was 50).
- Accepting a staff invite no longer replaces an owner's account password with a PIN.
- Rate limits count per caller instead of per IP: staff per sign-in, guests per table and IP, the printer per credential, with an overall per-IP ceiling. Set `TRUST_PROXY_HOPS` (1 on Railway) so the API sees real client IPs.
- The public menu only caches known language codes, so `?lang=` values can't grow memory without limit. Venue languages are validated.
- Guest visit tokens travel in the `X-Table-Session` header instead of URLs. The `?session=` fallback remains for one release.
- The frontend sends a Content Security Policy, frame protection, `nosniff`, a referrer policy and a permissions policy.

Bugs
- Reactivating a table counts against the plan's table limit.
- Added `GET /public/venues/:slug/estimated-wait`, which the order-tracking page already called.
- Photo uploads are checked by decoding the file, resized to 1200px WebP with EXIF removed, and bad files return 415 instead of 500.
- In production the API refuses to start without `PUBLIC_APP_URL` and `FRONTEND_URL` instead of printing localhost into QR codes, invites and Stripe links.
- Albanian, Macedonian, German, French and Spanish were missing 10-16 guest strings each; all six languages now have every key.
- A failed background refresh no longer replaces the guest's page with an error, and guest errors are translated with a retry button.
- The service worker now registers reliably (it waited for a `load` event that had usually already fired) and drops old cached pages after each deploy. It no longer caches error responses.

Performance
- Guest polls no longer lock the table row; only writes do.
- Guest polling is slower (cart 5s, order 5s, requests and tab 10s, table info 30s) and staff order polling drops to 30s while live socket updates arrive.
- Table QR images are only drawn for the Tables & QR and print pages (`?qr=1`).
- The open-ticket list is capped at 200, and the user row is synced at most every 10 minutes per user instead of on every request.
- Guest menu photos lazy-load with fixed sizes.
- The printer agent prints a queue of tickets back to back and backs off after errors.

UI/UX
- The admin menu opens on tablets (640-1023px), where it showed only a dark overlay.
- Guest pages set `<html lang>` to the chosen language.
- Transitions name their properties and respect reduced-motion settings. Schedule dates use the viewer's locale.

- Staff verify their email before selecting a PIN. Staff roles and table claims govern service actions.
- Guest ordering requires a short-lived pairing code. Checkout retries return one ticket, and bills close a specific visit.
- Stock is reserved atomically. Cancellations restore reservations only before preparation starts.
- Tickets retain the dish, modifier, station and course recorded at checkout. Numbers follow venue-local midnight.
- The kitchen board reconciles after a verified room join. Printer agents pull jobs using venue credentials.
- Stripe subscription reconciliation, CSV exports, migration deployment, CI and dependency lockfiles have release checks.
