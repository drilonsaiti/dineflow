# Changelog

## Unreleased

### Staff pages in six languages, billing, analytics and sign-in (December 2026)

No database change.

Languages
- Everything staff see is available in English, Albanian, Macedonian, German, French and Spanish: pages, messages from the server, notifications, dates and the printed bill, ticket and Z-report. The guest pages keep their own language menu.
- The language follows the browser and can be changed on the sign-in page, in the sidebar or under "More" on a phone. It is kept per device, so the kitchen tablet can differ from the owner's phone.
- The texts are in `frontend/i18n/admin`. Tests fail if a language misses a text, or if the server gets a new message without a translation (`lib/server-text.test.ts`). Slack messages stay in English.

Sign-in
- Requests with made-up tokens could use up the lookups for signing keys after a restart, and then nobody could sign in. All keys are now loaded together, and an unknown key causes at most one lookup in 30 seconds.
- If Supabase cannot be reached, the API says that sign-in is not available right now (503) instead of calling a valid sign-in invalid.

Billing
- A venue can no longer end up with two subscriptions: it has one Stripe customer and one open payment page, and a venue that already pays goes to the Stripe portal to change its plan. If two are found anyway, the owner gets a notification. Nothing is cancelled or refunded automatically.
- Settings shows the current plan, its limits and unpaid invoices, waits for the payment to be confirmed, and tells managers that only the owner can change the plan.
- Orders are no longer held up while Stripe or Supabase answer.

Analytics
- Average times, best sellers, staff and feedback are counted in the database. With 876,000 orders the page takes 0.9 instead of 5.5 seconds for a year.
- The CSV export has no 20,000 row limit any more and opens with correct letters in Excel. The chosen dates are whole days on the venue's clock, the last one included. A failed export says so.

Fixed
- Settings that are being edited are no longer reset when the page refreshes its data in the background.
- Without a connection, staff read "No connection" instead of "Failed to fetch".

### Closing tables, payments and automation (December 2026)

Needs the migration `20261225000100_service_features`, before the new API starts. It only adds columns and one table.

Guests
- Pay by cash or card, call a waiter from the menu, order the same again, search the menu, see the venue's Wi-Fi after joining a table.
- The phone follows when staff move the party to another table, buzzes when the order is ready, and shows a goodbye page with a rating after the table is closed.
- Everyone who rates can also leave a public review, if the venue sets a review page.

Staff
- Bill per table: take the payment (cash, card, split, other), tip, change to give back, print, close. Before, a table could not be closed and the next guests saw the previous bill.
- Move guests to another table with their orders, cart and waiter. Tables that finished eating show "Ready to pay" instead of "Free".
- Managers can take a dish off a bill with a reason. The total, the tax and the stock follow, and the Z-report lists it.
- Pause guest orders for 15, 30 or 60 minutes or until the morning. Kitchen, bar and floor can mark dishes sold out for today.

Owners and managers
- Menu: edit categories, change the order, duplicate dishes, move a dish to another category. Deleting a dish that was ordered works and keeps past orders.
- Tables: rename, change or delete areas. Schedule: delete shifts, copy a week. Staff: change a role without a new invitation.
- Z-report: cash, card, tips and removed dishes. Tax is the sum of what each order was charged; it was wrong where tax comes on top of the menu price.

Automatic
- Alerts for a guest waiting over 3 minutes, dishes running low or sold out, and ratings of 1 or 2 stars.
- Dishes marked "sold out today" return the next morning. Shift reminders two hours before the start.
- Daily sales report every morning in the notifications, and in Slack if connected. Off until turned on in Settings.

Fixed
- Opening hours of a dish were never saved. Tax rates with decimals (8.1%) were refused. Tax, location and Slack address could not be cleared.
- A venue name without Latin letters got an empty web address, so its menu could not be opened and no second such venue could be created.
- Browsers kept the answer "this visit has ended" for good, so a phone that joined the table again did not see its cart. The API now sends `Cache-Control: private, no-cache`.
- Tapping "Call waiter" twice sent two calls. A shift could be offered twice, and offers stayed open after someone took the shift.
- Analytics hours used UTC instead of the venue's clock. Broken ids and duplicates return a clear 4xx answer instead of a 500.
- Scheduled jobs ran twice, and a Slack address that no longer works was tried forever (now three times).
- The public menu no longer shows how often each dish was ordered. Kitchen and bar no longer receive guests' phone numbers.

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
