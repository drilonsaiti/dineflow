# DineFlow

DineFlow serves QR menus, shared table carts, visit-scoped bills, staff orders, kitchen tickets, table requests, menu management, sales reports and Stripe subscription billing. The Next.js frontend uses Supabase for identity and the Nest API for venue data. PostgreSQL is the source of truth for orders. Socket.IO notifications trigger a fresh snapshot, with polling for recovery.

## Local setup

Use Node.js 22, PostgreSQL and a Supabase project. Copy each service’s example environment file into its local environment file. Configure the API and socket origins, Supabase URL and keys, database URL, Stripe test credentials, and a dedicated `STAFF_PIN_SECRET`. In production, `PUBLIC_APP_URL` and `FRONTEND_URL` are required, and `TRUST_PROXY_HOPS` should be the number of proxies in front of the API (1 on Railway) so rate limits see real client IPs. Create the menu-photo storage bucket. Allow the frontend staff invitation redirect in Supabase. Include the Supabase email token in the staff recovery email template.

In `backend`, run `npm ci`, `npm run prisma:generate`, `npm run prisma:deploy` and `npm run start:dev`. In `frontend`, run `npm ci` and `npm run dev`. The API defaults to port 4000 and the frontend to port 3000.

## Deploying an existing venue

Deploy in this order: database (`npm run prisma:deploy` in `backend`), API, frontend.

Settle open cash bills and stop taking orders before the visit migration. Run the migration wrapper once against the intended database. Previous orders remain available in staff history. Historical visit membership and dietary classifications cannot be reconstructed from timestamps.

When rotating PIN derivation, configure `STAFF_PIN_PREVIOUS_SECRET` with the old derivation secret for the migration window. Successful derived-PIN logins upgrade automatically. Identify raw-PIN accounts from onboarding records. For each confirmed account run `node --env-file=.env scripts/retire-legacy-pin.cjs <user-id> <work-email>` from the backend during the agreed cutover. The employee then uses **Set or recover PIN by email**. The command changes that account’s global Supabase password. New PINs are 6 digits. Owner accounts cannot use PIN sign-in; owners sign in with the email link.

For LAN printers, provision the venue credential under Settings and run the local agent. A failed print can be retried after checking the physical device. See [printer setup](printer-bridge/README.md).

## Verification

Run these commands in each package directory.

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd audit --omit=dev
```

For the full backend suite, use a disposable PostgreSQL database on 127.0.0.1 with a database name ending in `_test`. Set `DINEFLOW_TEST_DATABASE_URL` to its connection string before running `npm.cmd test`. The tests create and remove isolated schemas. From the repository root, run `node --test tests/*.cjs` after installing both packages. The release workflow runs the same checks on Linux.

The development seed grants ownership to the supplied `SEED_USER_ID` and `SEED_USER_EMAIL`. Set both explicitly before running `npm run seed` against a development database.
