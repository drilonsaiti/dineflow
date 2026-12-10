# DineFlow review verification

The four phase branches build on one another. Use `codex/phase-d-kds` for the complete change set. The original review is the user's untracked `REVIEW.md`.

## Findings

“Fixed” describes the repository change. The verification column identifies the environment actually exercised.

| Finding | Status | Commit | Tests | Verification |
| --- | --- | --- | --- | --- |
| F01 Staff invitations | Fixed | `63a4e32` | Invite, matching identity and manager role ceiling | Service tests. A real Supabase invitation and email acceptance remain staging checks. |
| F02 Order publication | Fixed | `e09bb56` | Committed creation event and renderable ticket data | Service fixture and board snapshot path |
| F03 Visit billing | Fixed | `774afe9` | Consecutive parties, midnight, split remainders | Disposable PostgreSQL |
| F04 Tenant isolation | Fixed | `4eb0d6f` | Table claims and request writes constrained by venue | Scoped service tests. Verify deployed database grants. |
| F05 Duplicate checkout | Fixed | `2a6defc` | Concurrent guests, preserved cart edit, lost staff response | Disposable PostgreSQL |
| F06 Stock | Fixed | `e307300` | Last portion, repeated SKU, rollback, early cancellation | Disposable PostgreSQL |
| F07 Order lifecycle | Fixed | `f0e586b` | Competing actions, stale revision, replay and single history event | Disposable PostgreSQL |
| F08 Future visits | Fixed | `3ae9a6f` | Static QR and active visit pairing | Controller and database tests |
| F09 Fresh deployment | Fixed | `8affeb4` | Empty-schema deployment, repeat deployment and RLS flag | Disposable PostgreSQL. Rehearse the upgrade on a production-like copy. |
| F10 Queue sync | Fixed | `688e1ce` | Room acknowledgement, replay, snapshot race and station feed with 125 tickets | Simulated socket events and service fixtures. Polling provides recovery. |
| F11 Integration destinations | Fixed | `f867ccd` | HTTPS allowlist, connection pinning, redirects and per-venue print claims | Controlled transport and database tests |
| F12 Pricing and availability | Fixed | `d59d44a` | Group cardinality, order bounds, discounts, service windows and DST | Service and database tests |
| F13 Guest tracking | Fixed | `b6385f1` | Guest response fields and visit-scoped access | Automated guest tracking tests |
| F14 Roles and subscriptions to updates | Fixed | `e8c1dab` | Station policy, manager cancellation, claims and revoked room membership | Database and gateway tests |
| F15 Kitchen instructions | Fixed | `61b4ff1` | Historical names, courses and simultaneous course releases | Disposable PostgreSQL |
| F16 Print and audio feedback | Fixed | `dde5081` | Failed-job retry, printer claim and acknowledgement | Service and database tests. Physical output and audible alerts need venue hardware. |
| F17 Numbering and SLA | Fixed | `6b287be` | Venue-local date, DST boundaries, timer and delayed selector | Database and frontend tests. Verify a misclocked second device in staging. |
| F18 Stripe entitlements | Fixed | `385ea6f` | Subscription before checkout, duplicate event, past-due and unpaid states | Stripe fixture. Live test-mode delivery remains a staging check. |
| F19 CSV exports | Fixed | `29ea15e` | Escaping, embedded newlines and spreadsheet literals | Automated export test |
| F20 PIN recovery | Fixed | `974dd6e` | Failed attempts from different sources | Service tests. Identified legacy accounts require an operator cutover and real email verification. |
| F21 Release verification | Fixed | `5bd9f7a` | Package gates, lockfile installs, packaging configuration and runtime smoke | Local Windows checks. Hosted Linux workflow execution remains unverified. |
| F22 Kitchen display | Fixed | `3bf167e` | Controls, memoized item rows, delayed/count agreement and 50/100/200-ticket selectors | Chrome desktop and mobile viewport fixtures, plus PostgreSQL completion/dispatch tests |
| F23 Dependency advisories | Fixed | `29153f3` | Production lockfile audits and upload, ZIP and WebSocket smoke | npm reported zero known vulnerabilities in both production graphs on December 10, 2026. |

Phase C documentation, additional regression coverage and IDE hygiene are in `1e3c9d2`.

## Kitchen display

The dashboard and the floor's table detail share a ticket component. A cook can mark individual lines at their station. The server advances the ticket to Ready when every station has finished. A manager or the floor worker who holds the table claim can dispatch it. Concurrent actions use the ticket revision. The approved nullable completion timestamp persists each checkmark and backfills existing Ready and Served tickets.

The board uses a single server-anchored clock. Settings include station and sort order. The toolbar also switches between grid and list views and groups tickets by table. Age chips display “Due soon” and “Late” in text. Long item names wrap. The static QR identifies the order source separately from its service channel. Current production orders are dine-in. Additional channel tabs can stay at zero. Missing dietary tags display as unknown.

The captures below use the production board component and synthetic data. The 24-ticket fixture includes a long item label and sample channel values to exercise the filters. Both viewports fit horizontally. The desktop grid had four columns, the phone had one, and item switches measured 44 pixels wide.

[Desktop capture, 1920 × 1080](reference/kds-desktop.png) · [Phone capture, 390 × 844](reference/kds-phone.png)

## Local results

Both packages passed lint, TypeScript and production builds. All 34 backend tests passed with the disposable database enabled, all eight frontend tests passed, and both repository smoke tests passed. The final clean frontend install used its lockfile. Next.js reports a React 18 deprecation warning for its next major version.

## Reproduce the checks

From the repository root in PowerShell, use Node.js 22 and Docker. Configure the frontend public API, socket and Supabase variables as in its environment example. These commands start a disposable local PostgreSQL database. The test suite creates isolated schemas and verifies the migration wrapper twice.

```powershell
docker run --rm -d --name dineflow-verification -p 127.0.0.1:57590:5432 -e POSTGRES_PASSWORD=verification -e POSTGRES_DB=dineflow_test postgres:17
while ((docker exec dineflow-verification pg_isready -U postgres) -notmatch 'accepting connections') { Start-Sleep -Seconds 1 }
$env:DINEFLOW_TEST_DATABASE_URL = 'postgresql://postgres:verification@127.0.0.1:57590/dineflow_test'
$env:NODE_USE_SYSTEM_CA = '1'

foreach ($package in 'backend', 'frontend') {
    Push-Location $package
    try {
        npm.cmd ci
        if ($LASTEXITCODE) { throw "Install failed in $package" }
        if ($package -eq 'backend') {
            npm.cmd run prisma:generate
            if ($LASTEXITCODE) { throw 'Prisma generation failed' }
        }
        foreach ($check in 'lint', 'typecheck', 'test', 'build') {
            npm.cmd run $check
            if ($LASTEXITCODE) { throw "$check failed in $package" }
        }
        npm.cmd audit --omit=dev
        if ($LASTEXITCODE) { throw "Audit failed in $package" }
    } finally { Pop-Location }
}

node --test tests/*.cjs
node tests/visual/render-kds-fixture.cjs "$env:TEMP/dineflow-kds.html"
docker stop dineflow-verification
```

Open the generated HTML in Chrome at 1920 × 1080 and 390 × 844 to compare layout with the captures. The HTML is a static layout fixture. Run the application with the two development commands in the README for the interactive checklist.

## Venue acceptance checklist

- Use a staging copy with production-like grants. Settle open bills and run the visit migration between services. Check old receipts, newly paired visits, local-midnight numbering and staff history.
- Exercise a real invitation and email PIN recovery with the venue's configured Supabase email template. Retire only staff credentials identified in onboarding records. Follow the cutover commands in the README.
- Put a kitchen device and a claimed floor device on the same venue. Mark lines, disconnect one device, dispatch, then reconnect. Check that the offline indicator clears only after a snapshot, that the ticket disappears from active views, and that history contains one dispatch.
- At the actual display distance, check long notes, keyboard focus, 44-pixel switches, reduced motion, and a 200-ticket rush on the intended tablet. Measure update latency there. Browser viewport emulation does not measure hardware performance.
- Pair the authenticated local printer agent, print one ticket, and check physical output before retrying an uncertain job. Enable sound through the dashboard and verify audibility and screen-awake behavior on the kiosk.
- Exercise reordered Stripe test webhooks and a failed renewal followed by recovery. Run hosted CI and check the runtime image and deployed network policy before release.
