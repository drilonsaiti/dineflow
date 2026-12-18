# DineFlow release review

Reviewed December 10, 2026 against `def55f61ffa594b01c7f146a4ec6e2a963da3ef6` on `main`.

## 1. Executive summary

**Overall risk is critical. Hold production rollout and live-venue pilots.** Three failures affect account control, kitchen uptime, and what diners are charged.

1. **A venue manager or owner can replace another user's global Supabase credential** through the staff invitation flow, including a user who owns another venue. F01.
2. **A new order event can crash an open kitchen board.** It inserts order items without the modifier relation the card reads unconditionally. F02.
3. **A returning table can be billed for an earlier party.** The cash request and tab use table and calendar day as the billing boundary. The itemized tab also drops exclusive tax. F03.

Cross-venue table writes, concurrent checkout and stock updates, and fresh database provisioning are additional release blockers. Locations below are repository-relative. **Confirmed** means directly supported by source or a completed check. **Likely** identifies an impact that depends on runtime configuration or behavior. **UNVERIFIED** identifies evidence that was unavailable.

## 2. Architecture map

| Area | Implementation and boundary |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind, Radix, React Query and Socket.IO client. Guest routes live under `frontend/app/r/[venueSlug]/t/[token]`. Staff use `dashboard`, `tables-live`, `take-order` and `print-ticket` under `frontend/app/admin/[venueId]`. Browser auth calls Supabase directly. Order, catalog and floor data use the Nest API. See `frontend/package.json:5–36`, `frontend/lib/supabase.ts:3–14`, `frontend/lib/api.ts:19–34`. |
| Backend and data | NestJS/Express, Prisma 5 and PostgreSQL, with a Socket.IO gateway. Venues and memberships partition menus, tables and orders. Orders hold item and modifier prices, status history, and staff attribution. Shared carts are persisted in Postgres by table. Table sessions govern some guest actions and lack an order relationship. Postgres is the order source of truth. See `backend/src/app.module.ts:21–44`, `backend/prisma/schema.prisma:38–60, 198–267, 286–305, 321–403, 449–531`. |
| Lifecycle | The server allows `RECEIVED → VIEWED → PREPARING → READY → SERVED` and a one-step reversal before service. Cancellation is available from `RECEIVED` or `VIEWED`. Both `SERVED` and `CANCELLED` are terminal in sequential status handling. Cash-bill requests have their own acknowledge/resolve states. The reference's “Dispatch Order” maps most closely to `Mark served`. See `backend/src/orders/order-status.machine.ts:8–24`, `backend/src/orders/orders.service.ts:142–185`, `backend/src/table-requests/table-requests.service.ts:118–143`. |
| Identity and permissions | Anonymous guests use a table QR and, for writes, typically a table session. Supabase bearer JWTs protect HTTP by default, and `VenueScopeGuard` checks the requested venue membership and optional role metadata. The roles are `OWNER`, `MANAGER`, `STAFF` (floor), `KITCHEN` and `BAR`. Owners manage billing. Owners/managers manage menu prices and tables. Any member may toggle availability. Front-of-house roles can enter orders. Status, course and table-request actions have weaker role checks. See `backend/src/auth/auth.module.ts:9–13`, `backend/src/common/venue-scope.guard.ts:32–68`, `backend/src/orders/orders.controller.ts:53–61, 95–109`. |
| Sync and storage | Staff screens can work across separate devices over the network. The API broadcasts to venue rooms after a JWT and membership check at join time. Guest tracking polls every four seconds until terminal, cart every three seconds, and tab/request status every five seconds. React Query holds client caches. The guest session token and order-round IDs persist in browser storage. The PWA worker caches the shell and public menu. See `backend/src/orders/orders.gateway.ts:55–99`, `frontend/hooks/usePublicOrders.ts:18–26`, `frontend/hooks/useTableCart.ts:22–27`, `frontend/hooks/useTableRequestsPublic.ts:8–43`, `frontend/lib/session.ts:1–12`, `frontend/lib/cart.ts:47–58`, `frontend/public/sw.js:7–44`. |
| Build, deploy and integrations | Backend Docker uses Node 20 and runs Prisma migrations before Nest starts. Railway selects the Dockerfile. Vercel installs/builds the frontend. Supabase client credentials and Stripe keys are configured through env. Stripe handles venue subscriptions with hosted Checkout and Portal. Diner payments here are cash-bill requests. A browser print route and documented optional thermal bridge support tickets. See `backend/Dockerfile:1–12`, `backend/railway.json:3–9`, `frontend/vercel.json:1–5`, `backend/src/billing/biling.service.ts:24–59`, `printer-bridge/README.md:1–19`. |

There is no separate system-wide admin role in the schema. Guest card collection, refunds, raw card handling, BroadcastChannel and custom cross-window messages have no implementation in the reviewed paths. The socket's inbound `join_venue` handler authorizes subscriptions and does not accept order mutations. Nest uses bearer headers, so cookie-carried order mutations and their CSRF behavior do not apply to these API paths. Supabase client-side credential persistence and URL-carried guest session secrets remain relevant. Live Supabase Auth settings, proxy forwarding, data grants, deployed CORS/CSP, and production card/receipt hardware are **UNVERIFIED**.

## 3. Findings table

| ID | Severity | Category | Location (file:line) | One-line summary |
| --- | --- | --- | --- | --- |
| F01 | Critical | Identity | `backend/src/staff/staff.service.ts:127–170` | A venue invite can reset an existing user's global credential. |
| F02 | High | KDS availability | `backend/src/orders/orders.service.ts:439–457`, `frontend/components/OrderCard.tsx:133–152` | New-order events can crash ticket rendering. |
| F03 | High | Billing | `backend/src/orders/orders.service.ts:226–269`, `backend/src/table-requests/table-requests.service.ts:30–78` | Bills mix parties and can disagree on tax and split totals. |
| F04 | High | Tenant isolation | `backend/src/table-requests/table-requests.service.ts:118–143`, `backend/src/table-assignments/table-assignments.service.ts:18–37` | Membership in one venue can authorize writes against another venue's IDs. |
| F05 | High | Checkout | `backend/src/orders/orders.service.ts:43–91, 338–353` | Parallel checkout and retries can duplicate tickets or drop a cart edit. |
| F06 | High | Inventory | `backend/src/orders/orders.service.ts:373–388, 459–466` | Checkout can oversell inventory and overwrite stock deductions. |
| F07 | High | Order lifecycle | `backend/src/orders/orders.service.ts:149–185` | Concurrent staff updates can undo service or duplicate status events. |
| F08 | High | Guest access | `backend/src/tables/tables.controller.ts:117–136`, `backend/src/tables/tables.service.ts:241–277` | A saved table QR grants access to future sittings. |
| F09 | High | Deployment | `backend/prisma/migrations/20260812000200_enable_rls/migration.sql:7–19`, `backend/Dockerfile:12` | The first migration alters tables that a later migration creates. |
| F10 | High | Real-time reliability | `frontend/hooks/useOrders.ts:8–12, 46–59`, `frontend/app/admin/[venueId]/dashboard/page.tsx:128–190` | The board can show Live while missing orders or displaying the wrong station. |
| F11 | High | Network boundary | `backend/src/printer/printer.service.ts:22–46`, `backend/src/notifications/providers/http-webhook.provider.ts:16–26` | Venue-configured integrations can send cloud-server requests to arbitrary destinations. |
| F23 | High | Supply chain | `backend/package-lock.json:3402–3405`, `frontend/package-lock.json:5514–5517` | The audited runtime dependency graph includes serious current advisories. |
| F12 | Medium | Validation and pricing | `backend/src/orders/orders.service.ts:373–426` | Checkout omits modifier-group, schedule and order-size checks. |
| F13 | Medium | Guest privacy | `backend/src/orders/orders.service.ts:96–112, 208–218` | Guest tracking returns staff and order data beyond what the screen needs. |
| F14 | Medium | Authorization and sessions | `backend/src/orders/orders.controller.ts:53–61, 95–98`, `backend/src/orders/orders.gateway.ts:55–91` | Staff role boundaries are incomplete and room access can outlive membership. |
| F15 | Medium | Kitchen instructions | `backend/src/orders/orders.service.ts:310–326, 405–413`, `backend/src/menu/menu.service.ts:230–248` | Courses save as course 1 and menu edits can change or block historical tickets. |
| F16 | Medium | Printing and alerts | `backend/src/printer/printer.service.ts:32–50`, `frontend/app/admin/[venueId]/dashboard/page.tsx:141–154` | Print failures can disappear and multiple screens can print the same ticket. |
| F17 | Medium | Time and SLA | `backend/src/orders/orders.service.ts:429–437`, `frontend/app/admin/[venueId]/dashboard/page.tsx:82–83, 505–507` | Ticket numbering uses server midnight and the board uses a fixed late threshold. |
| F18 | Medium | Subscription billing | `backend/src/billing/biling.service.ts:76–126` | Reordered Stripe events can leave venue limits wrong after purchase. |
| F19 | Medium | Export integrity | `backend/src/analytics/analytics.service.ts:283–304` | CSV export can corrupt rows and expose spreadsheet formula parsing. |
| F20 | Medium | Credential availability | `backend/src/staff/staff-auth.controller.ts:39–74` | Failed PIN requests can lock out staff, and legacy PINs bypass the app's lockout. |
| F21 | Medium | Verification and packaging | `backend/package.json:5–13`, `frontend/package.json:5–10`, `backend/Dockerfile:4–9` | Release checks are missing or broken and the image copy is too broad. |
| F22 | Low | KDS ergonomics and render cost | `frontend/components/OrderCard.tsx:28–37, 77–106`, `frontend/app/admin/[venueId]/dashboard/page.tsx:403–477` | Dense cards and work per ticket need validation on actual kitchen displays. |

## 4. Detailed findings

### F01 · Critical · Staff invitations reset global credentials

`backend/src/staff/staff.service.ts:139–148`

```ts
const {data: existing} = await this.adminClient.auth.admin.listUsers();
const found = existing.users.find((u) => u.email?.trim().toLowerCase() === email);

let userId: string;
if (found) {
    // Reset the internal Supabase password so the owner's freshly-set
    // PIN is always the one that works, even for an existing account.
    const {error} = await this.adminClient.auth.admin.updateUserById(found.id, {password: staffPinPassword(email, dto.pin, this.pinSecret)});
    if (error) throw new BadRequestException(error.message);
    userId = found.id;
```

**Scenario.** 1. Two venues have separate owners in the same Supabase project. 2. A manager at the first venue invites the other owner's existing email, provided that account appears on the returned user-list page and the first venue has capacity. 3. The Supabase credential is replaced before the local membership write. Authentication then yields the existing user's identity and all the venues that identity already belongs to. Order records, venue settings, staffing and subscription management are in scope for an owner identity.

**Trigger.** Owner or manager in any venue, including a self-created venue when project sign-up is enabled. Invite also accepts the entire role enum, including `OWNER`, and upserts an existing role. See `backend/src/staff/staff.controller.ts:22–26`, `backend/src/staff/dto/invite-staff.dto.ts:4–17`, `backend/src/staff/staff.service.ts:165–170`, `backend/src/venues/venues.service.ts:25–53`.

**Minimal fix.** Replace the existing-user branch with `return createPendingVenueInvite({ venueId, email, role: allowedInviteRole })`. Resolve the matching identity only after it accepts with a verified Supabase session. Remove password writes from invitations and use a separate authenticated reset flow. Restrict manager-assignable roles and audit prior administrative credential changes.

**Regression.** Two seeded venues and an existing owner. Inviting that owner leaves their credentials and other memberships intact, and the new membership remains pending until verified acceptance. Verify a manager cannot grant owner or demote a protected owner through re-invite. **Confidence — Confirmed.**

### F02 · High · Live creation can crash an already-open KDS

`backend/src/orders/orders.service.ts:452–457` and `frontend/components/OrderCard.tsx:136–144`

```ts
        status: OrderStatus.RECEIVED,
        items: { create: itemsData },
        statusEvents: { create: { status: OrderStatus.RECEIVED, changedByUserId: extras.placedByUserId } },
    },
    include: { items: true, table: true },
});
```

```tsx
<span className="font-medium text-ink dark:text-white">
    {item.quantity}×{' '}
    {item.menuItem?.name ?? ''}
</span>

{item.modifiers.length > 0 && (
    <span className="text-muted">
        {' '}
        (
```

**Scenario.** 1. A kitchen screen has joined the venue room. 2. A diner or waiter places an order. Both paths broadcast the order returned by the bare `items: true` query (`orders.service.ts:88, 350`). 3. The hook appends that payload verbatim (`frontend/hooks/useOrders.ts:49–53`). Every line lacks the `modifiers` relation, so the first card that renders throws on `.length`, including a ticket with zero modifiers. The REST list includes the relations, so an initial load can look healthy.

**Trigger.** Ordinary guest or staff checkout with a listening KDS.

**Minimal fix.** Route both paths through the same KDS presenter and projection, including menu item and modifier names. Alternatively, publish `{ venueId, orderId, revision }` and invalidate the active-order query. Give the board a recoverable route-level error state. A defensive empty-array fallback is insufficient to recover missing kitchen instructions.

**Regression.** Start with a board loaded by REST. Deliver a real create event for one plain item and one modified item, and assert that both names and all modifiers render once with no route error. **Confidence — Confirmed.**

### F03 · High · A table's bills cross visits and disagree on amount

`backend/src/orders/orders.service.ts:235–242, 253–261`

```ts
where: {
    venueId: table.venueId,
    tableId: table.id,
    createdAt: {gte: startOfDay},
    status: {not: 'CANCELLED'}
},
include: {items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}}},
orderBy: {createdAt: 'asc'},
```

```ts
bucket.items.push({
    name: item.menuItem.name,
    quantity: item.quantity,
    note: item.note,
    lineTotalCents: item.lineTotalCents,
    modifiers: item.modifiers.map((m) => m.modifierOption.name),
});
bucket.totalCents += item.lineTotalCents;
grandTotalCents += item.lineTotalCents;
```

**Scenario.** 1. A lunch party settles and the session closes. 2. Dinner sits at the same table and requests cash settlement. Both the new-request and merge branches aggregate all non-cancelled orders at the table since server midnight, including lunch. A single visit across midnight has the inverse problem. 3. The guest tab exposes the earlier items, notes and guest labels and sums pretax lines for exclusive-tax orders. The cash request sums order totals with tax. 4. Identical rounded per-person shares can add up to more or less than the billed amount. Staff-entered orders use the same table-level accounting. See `table-requests.service.ts:30–78, 130–142`, `orders.service.ts:338–348, 416–426`, `backend/prisma/schema.prisma:321–349, 470–485, 518–531`.

The staff entry screen previews the line sum before exclusive tax. Staff cards and the browser receipt use the venue's current currency for historical amounts. The settings DTO accepts a generic string and the formatter assumes a valid currency code with two minor digits. Validate supported codes, snapshot the order currency, and show the same quote before both checkout paths. See `frontend/app/admin/[venueId]/take-order/[tableId]/page.tsx:96–110, 210–215`, `frontend/app/admin/[venueId]/print-ticket/[orderId]/page.tsx:10–11, 35–36`, `backend/src/venues/dto/update-venue-settings.dto.ts:28–34`, and `frontend/lib/money.ts:14–17`.

**Trigger.** Ordinary guests and floor staff through routine table turnover. Currency changes require a manager or owner.

**Minimal fix.** Add a visit/session foreign key to guest and staff orders, carts, and cash requests. Scope all active bill queries to it. Resolve the bill and close that exact visit in one transaction, clearing or retiring its cart. Derive tab amounts from stored order totals and allocate tax and split remainders deterministically so share cents sum to the payable total. Review historical orders before any backfill, since timestamps alone do not identify a visit.

**Regression.** Two consecutive parties at the same table, a visit crossing midnight, an unfinished cart left by the first party, a staff-entered round, exclusive tax, cancelled lines, and a split with a one-cent remainder. Assert that the guest tab, staff cash total and sum of shares reconcile. **Confidence — Confirmed.**

### F04 · High · Table-request and assignment writes lack object-level venue checks

`backend/src/table-requests/table-requests.service.ts:130–140` and `backend/src/table-assignments/table-assignments.service.ts:18–25`

```ts
async resolve(venueId: string, requestId: string) {
    return this.prisma.withVenueScope(venueId, async (tx) => {
        const updated = await tx.tableRequest.update({
            where: {id: requestId},
            data: {status: 'RESOLVED', resolvedAt: new Date()},
            include: {table: true},
        });
        if (updated.type === 'REQUEST_BILL_CASH') {
            // The visit is over — end the session so any link/screenshot from
            // this sitting stops working, and the next diners get a fresh one.
            await this.tablesService.closeActiveSession(updated.tableId);
```

```ts
claim(venueId: string, tableId: string, userId: string) {
    return this.prisma.withVenueScope(venueId, (tx) =>
        tx.staffTableAssignment.upsert({
            where: {tableId},
            update: {userId},
            create: {venueId, tableId, userId},
            include: {table: true, user: {select: {id: true, email: true, fullName: true}}},
        }),
```

**Scenario.** 1. A staff identity belongs to venue A. 2. A mutation refers to a table request or table from B, with the required object ID. 3. The URL guard proves membership in A, then the service writes by object ID alone. A cash request can be resolved and the related table session closed. A claim can transfer an assignment or create one bearing A's venue ID and B's table ID. The acknowledgement path and manager release have the same scope gap. Independent foreign keys permit the assignment mismatch, and the checked-in RLS migration does not cover these tables. Scope checks are also missing when attaching menu tags by ID, a manager-only path that can show another venue's dietary label. See `table-requests.service.ts:118–128`, `table-assignments.service.ts:29–37`, `backend/prisma/migrations/20260813183113_add_shared_cart_split_bill_feedback_stock_assignments/migration.sql:97–107`, `backend/src/menu/menu.service.ts:124, 165–169`.

**Trigger.** Any authenticated member for table requests and claims, with a foreign object ID. Manager for arbitrary releases and tag edits. Guest table resolution includes the table ID, and public active-request lookup returns request rows to a holder of the table QR (`backend/src/tables/tables.controller.ts:119–126`, `backend/src/table-requests/table-requests.service.ts:101–105`).

**Minimal fix.** Use `where: { id: requestId, venueId, status: { in: allowedStates } }`. Verify the table and every tag belong to the resolved venue before relation writes. Use composite venue/table foreign keys and close the exact visit with the request transaction. Add and test database policies for table requests, assignments, sessions and related tenant models under the actual application role.

**Regression.** In an isolated database with two venues, every mismatched object returns 404 or 403, produces zero row changes and emits no event. A legitimate acknowledgement, resolution and claim still work. **Confidence — Confirmed in source. Actual deployed DB grants and policies are UNVERIFIED.**

### F05 · High · Concurrent checkout can duplicate a round or erase new lines

`backend/src/orders/orders.service.ts:65–74, 77–86`

```ts
const result = await this.prisma.withVenueScope(table.venueId, async (tx) => {
    const cartItems = await tx.tableCartItem.findMany({ where: { tableId: table.id } });
    if (cartItems.length === 0) throw new BadRequestException('Your cart is empty.');

    const itemsInput = cartItems.map((c) => ({
        menuItemId: c.menuItemId,
        quantity: c.quantity,
        note: c.note ?? undefined,
        modifiers: c.modifierOptionIds.map((id) => ({ modifierOptionId: id })),
        addedByLabel: c.addedByLabel ?? undefined,
```

```ts
const built = await this.buildAndCreateOrder(tx, table.venueId, table.id, itemsInput, {
    customerName: dto.customerName,
    customerPhone: dto.customerPhone,
    note: dto.note,
    locationFlagged,
});

await tx.tableCartItem.deleteMany({ where: { tableId: table.id } });
return built;
```

**Scenario.** 1. Two phones checkout from the same shared cart. 2. Both can read the same cart before either clears it. The daily counter can serialize ticket number assignment after the reads, so both orders get distinct numbers for the same round. 3. A line added by a third phone between the read and delete can be cleared without appearing on either ticket. A lost response makes the guest retry ambiguous. The direct staff route has no cart to clear and can create a second order on a repeat submission (`orders.service.ts:338–353`). The per-table rate count is outside the transaction (`:48–55`).

**Trigger.** Routine simultaneous guest actions or staff retry after a lost response.

**Minimal fix.** Enforce `@@unique([venueId, checkoutKey])` for client-generated operation IDs. Reuse the committed result on retry. Lock the visit/cart before reading or claim an expected cart revision, then consume only the accepted snapshot. Keep request limits and session validity consistent with that transaction.

**Regression.** Use two checkout clients and a controlled pause after the cart read. Expect one order for one cart revision, the same result for retry, and persistence of any line added after the accepted revision. **Confidence — Confirmed by transaction ordering and missing preconditions.**

### F06 · High · Stock checks lose counts on repeated lines and concurrent orders

`backend/src/orders/orders.service.ts:459–466`

```ts
let stockChanged = false;
for (const input of itemsInput) {
    const menuItem: any = menuItemsById.get(input.menuItemId);
    if (menuItem.stockCount != null) {
        const newStock = menuItem.stockCount - input.quantity;
        await tx.menuItem.update({ where: { id: menuItem.id }, data: { stockCount: newStock, isAvailable: newStock > 0 ? menuItem.isAvailable : false } });
        stockChanged = true;
    }
```

**Scenario.** 1. One portion remains and two lines request it with distinct modifiers, or two tables each order it. 2. Each line or transaction checks the same initial stock. 3. Each write sets an absolute count based on its snapshot. Both portions can be accepted and deductions can be lost. Early cancellation changes status without reversing stock or recording a disposition (`:170–184`), so an unmade item may remain unavailable.

**Trigger.** Guest or staff checkout and staff cancellation.

**Minimal fix.** Sum quantities by menu item before validation. In a consistent item-ID order, use `updateMany({ where: { id, venueId, isAvailable: true, stockCount: { gte: quantity } }, data: { stockCount: { decrement: quantity } } })` for tracked stock and require one changed row. Set the sold-out flag in the same transaction. Define when a cancellation returns stock, and record the adjustment once.

**Regression.** One unit left, repeated lines, two concurrent checkouts, rollback of a multi-item failure, and an early cancellation replay. Assert exact stock and order counts. **Confidence — Confirmed.**

### F07 · High · Concurrent transitions can move a served ticket back into prep

`backend/src/orders/orders.service.ts:149–157, 170–175`

```ts
return this.prisma.withVenueScope(venueId, async (tx) => {
    const order = await tx.order.findUnique({where: {id: orderId}});
    if (!order || order.venueId !== venueId) throw new NotFoundException('Order not found.');

    try {
        assertValidTransition(order.status, toStatus);
    } catch (e) {
        throw new BadRequestException((e as Error).message);
    }
```

```ts
const updated = await tx.order.update({
    where: {id: orderId},
    data: {status: toStatus, statusEvents: {create: {status: toStatus, changedByUserId: staffUserId}}},
    include: {
        items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}},
        table: true,
```

**Scenario.** 1. Two screens see READY. One marks it served while the other returns it to preparing. 2. Each validates against READY. 3. An update that commits last can overwrite SERVED and insert another status event. Two simultaneous service taps can record two serving events. Both cases can send staff back out with food or corrupt time-to-ready data. Sequential attempts to skip or leave a terminal status are rejected by the state machine.

**Trigger.** Two staff members authorized for the respective transitions, or a repeated staff action.

**Minimal fix.** Use an expected status and version in the write, for example `where: { id: orderId, venueId, version: expectedVersion }`, incrementing the version with the status change. Save history in the same transaction and return 409 to stale clients with a refetch. Publish after commit.

**Regression.** Race `READY → SERVED` against `READY → PREPARING` and race two identical service commands. Assert one accepted write, one history entry, and no event on rejection. **Confidence — Confirmed.**

### F08 · High · A static table QR admits previous guests to the next visit

`backend/src/tables/tables.controller.ts:117–123` and `backend/src/tables/tables.service.ts:241–248`

```ts
@Public()
@Get(':token')
async resolve(@Param('token') token: string) {
    const table = await this.tablesService.resolveByToken(token);
    const session = await this.tablesService.getOrCreateSession(table.id, table.venueId);
    return {
        table: {id: table.id, label: table.label},
```

```ts
async getOrCreateSession(tableId: string, venueId: string) {
    const existing = await this.prisma.tableSession.findFirst({
        where: {tableId, status: 'ACTIVE'},
    });

    if (existing) {
        if (!existing.expiresAt || existing.expiresAt > new Date()) return existing;
        // Expired but never explicitly closed (e.g. nobody requested the
```

**Scenario.** 1. A diner keeps the QR link after paying. 2. A new party is seated. Resolving the saved URL grants the currently active shared session or creates a new one. 3. That session can add or modify cart lines and submit orders or service requests. Public cart reads need only the static QR (`table-cart.controller.ts:12–16`). Geolocation only flags orders when both coordinates are supplied (`orders.service.ts:58–63`). Concurrent scans can create multiple active sessions, since the DB only indexes `[tableId, status]` (`schema.prisma:518–531`).

**Trigger.** Unauthenticated holder of a copied or previously used table QR. The per-IP and per-table limits reduce throughput while leaving remote admission intact. `AppModule:24–27` documents a global default, and effective tracker behavior behind the proxy is unverified.

**Minimal fix.** Let the static QR expose venue/menu information. Require a short-lived active-visit pairing token or staff activation to issue an ordering credential, and enforce one active visit per table in Postgres. Require visit scope for cart reads and apply per-table/venue order budget enforcement in a shared store.

**Regression.** After closing a visit, a previous phone with the static link cannot view or modify the new cart, order or summon staff. Two valid scans during the same sitting get access to one visit. **Confidence — Confirmed.**

### F09 · High · Fresh migration order blocks deployment

First migration, `backend/prisma/migrations/20260812000200_enable_rls/migration.sql:7–12`.

```sql
-- Run this after `prisma migrate deploy` has created the base tables
-- (Prisma's own migration diffing doesn't manage RLS policies well, so it's
-- kept as a standalone, idempotent migration rather than in schema.prisma).

alter table "Venue" enable row level security;
alter table "MenuCategory" enable row level security;
```

**Scenario.** 1. A new tenant environment starts with an empty PostgreSQL database. 2. Prisma processes `20260812000200_enable_rls` before `20260812084956_init`, which creates `Venue` at line 37. 3. The initial ALTER therefore has no table to alter. The Docker entry command uses `&&`, so a failed migration prevents Nest from accepting orders (`backend/Dockerfile:12`). The migration also creates policies without conditional existence checks despite the comment. The current production migration ledger and role grants are **UNVERIFIED**.

**Trigger.** Operator provisioning a clean environment or restoring from an empty database.

**Minimal fix.** For fresh installs, place baseline table creation before RLS in the migration sequence. For existing installations, reconcile `_prisma_migrations` before changing the baseline and preserve already-applied migration checksums. Run migrations as a deployment step, with runtime credentials separated from the migration owner.

**Regression.** In disposable Postgres, deploy against a blank DB and upgrade a fixture with the existing migration history. Verify protected reads and writes with the runtime role, plus tenant lookup with no pre-existing scope. **Confidence — Confirmed ordering defect. Live migration execution UNVERIFIED.**

### F10 · High · A board can say Live and show an incomplete or wrong station queue

`frontend/app/admin/[venueId]/dashboard/page.tsx:128–138` and `frontend/hooks/useOrders.ts:49–58`.

```ts
useEffect(() => {
    const {socket, release} = acquireSocket();

    function handleConnect() {
        setConnected(true);
        joinVenueRoom(venueId, station || undefined);
        refetch();
    }

    function handleDisconnect() {
        setConnected(false);
```

```ts
onOrderCreated: (order: StaffOrder) => {
    queryClient.setQueryData<StaffOrder[]>(queryKeys.orders(venueId, station), (old) =>
        old ? [...old, order] : [order],
    );
},
onOrderUpdated: (order: StaffOrder) => {
    queryClient.setQueryData<StaffOrder[]>(queryKeys.orders(venueId, station), (old) =>
        old?.map((o) => (o.id === order.id ? order : o)),
    );
},
```

**Scenario.** 1. A bar or kitchen screen loads a station-filtered snapshot. Venue-wide events are appended to that filtered cache, so orders from other stations can enter it. The REST station query matches an order with at least one station item and returns all of its lines. 2. During reconnect, a ticket can be committed after the REST snapshot and before asynchronous room join completes. The UI sets Live at transport connect and ignores the join acknowledgement. An update for a missed order cannot insert it. Events have no ordering/version check. An initial fetch error becomes identical to an empty queue. 3. At rush volume a clean load fetches the oldest 100 active orders, and the UI never requests the next page. The 101st active ticket can disappear on refresh. The floor view uses the same capped query and has no socket subscription or explicit poll. Also, status, staff creation, courses, and table requests can publish before the transaction commits, allowing phantom state if it fails.

Evidence includes `backend/src/orders/orders.controller.ts:42–50`, `orders.service.ts:117–138, 170–186, 310–353`, `orders.gateway.ts:72–99`, `frontend/app/admin/[venueId]/dashboard/page.tsx:97–100, 298–316, 558–562`, `frontend/app/admin/[venueId]/tables-live/page.tsx:20–34`, and `frontend/lib/query-client.ts:3–9`. The gateway has no shared adapter in checked-in bootstrap. Under multiple API instances, delivery across instances depends on infrastructure that is **UNVERIFIED**. Socket reconnect and focus refetch help in the single-process case. The PWA caches public menu navigation assets and cannot replay kitchen events or place offline orders.

**Trigger.** Ordinary guests and staff during a rush, a reconnect, or rapid station switching.

**Minimal fix.** Subscribe and confirm the venue before reconciling a revisioned snapshot and buffered events. Use idempotent upserts/tombstones keyed by order ID and revision, consistent station membership for snapshots and events, stable pagination and an explicit overflow indicator. Publish committed events using an outbox or begin with post-commit invalidation and a bounded periodic snapshot. Share invalidation with the floor and table-request views. Show stale/error/last sync separately from empty.

**Regression.** Connect two devices, generate a ticket during reconnect, replay duplicate and out-of-order events, switch stations, fail a transaction, and reload with 125 tickets. Verify both staff views converge, the bar sees its intended lines, and all ticket IDs remain reachable. **Confidence — Confirmed for the local data paths. Multi-instance impact is deployment-dependent.**

### F11 · High · Tenant settings can direct cloud-server traffic to untrusted destinations

`backend/src/venues/dto/update-venue-settings.dto.ts:36–43, 55–61` and `backend/src/notifications/providers/http-webhook.provider.ts:16–25`.

```ts
@IsOptional()
@IsUrl()
staffAlertWebhookUrl?: string;

@IsOptional()
@IsInt()
@Min(1)
lateOrderThresholdMinutes?: number;
```

```ts
async post(url: string, payload: unknown) {
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload),
        });
        if (!res.ok) {
            return {ok: false, detail: `Webhook returned ${res.status}`};
        }
```

**Scenario.** 1. A venue owner/manager configures a valid-looking integration URL. 2. A QR checkout triggers the printer call or a late unattended order triggers the webhook cron. 3. The shared API server makes an outbound POST with venue/order context. The printer explicitly permits private-network-style addresses. Both paths permit redirects, lack an enforced egress boundary and set no explicit deadline. Internal reachability and privileges depend on deployment. A slow webhook can also hold up sequential alert processing for other venues. Full webhook URLs, potentially including embedded credentials, are stored in `NotificationLog.recipient` (`notifications.service.ts:60–85, 97–109`).

**Trigger.** Manager or owner who controls integration settings, including an owner of a self-created venue. See `backend/src/venues/venues.controller.ts:46–53`, `backend/src/printer/printer.service.ts:22–46`, and `backend/src/notifications/late-order-checker.service.ts:28–38`.

**Minimal fix.** Use an outbound integration client with an HTTPS destination allowlist, private-address and redirect controls enforced at connection time, network egress restrictions and a deadline. Use a venue-authenticated bridge that pulls jobs outbound for LAN printers. Store a destination identifier or redacted host in delivery logs.

**Regression.** In a mock transport, assert that allowed HTTPS destinations succeed and disallowed destinations and redirects never connect. Verify a timed-out venue webhook cannot stall processing for another venue. **Confidence — Confirmed for unrestricted destination handling. Deployed network reach is UNVERIFIED.**


### F23 · High · Audited runtime dependency ranges include availability and isolation risks

`backend/package-lock.json:3402–3405` and `frontend/package-lock.json:5514–5517`.

```json
"node_modules/engine.io": {
  "version": "6.6.9",
  "resolved": "https://registry.npmjs.org/engine.io/-/engine.io-6.6.9.tgz",
```

```json
"node_modules/next": {
  "version": "16.3.0",
  "resolved": "https://registry.npmjs.org/next/-/next-16.3.0.tgz",
```

**Scenario.** 1. A deploy installs the checked-in dependency graph. 2. Engine.IO serves the staff connection before room authorization. Its locked version is within a range affected by a process-crash advisory, so losing the API process could halt live ordering for multiple venues. Next 16.3.0 also matches multiple reported advisories. The Windows server advisory applies to affected Windows-hosted installs. The documented Vercel target and local Windows checkout establish different deployment cases. [Engine.IO advisory](https://github.com/advisories/GHSA-2gc4-cqfq-p2gv) · [Next.js Windows advisory](https://github.com/advisories/GHSA-p293-qw3h-jr36)

**Trigger.** For the Engine.IO advisory, a network client if the affected server transport is exposed. Other advisory paths depend on platform, feature flags and package usage.

**Triage.** The other critical frontend package is `@sentry/nextjs` 10.70.0 (`frontend/package-lock.json:3210–3212`). No Sentry tunnel setting appears in `frontend/next.config.js:1–11`, so the documented prerequisites for this advisory are absent from the checked-in config. The critical backend entries include `cross-spawn` 7.0.6 (`backend/package-lock.json:3218–3220`) with Windows-specific reports and `proxy-addr` 2.0.7 (`:5345–5347`) with a trust-subnet prerequisite. Nest's checked-in bootstrap has no proxy trust setting. Prioritize the reachable socket server, HTTP parser, response compression and upload stack. [Sentry tunnel advisory](https://github.com/advisories/GHSA-mchm-gjx6-7h55) · [Proxy trust advisory](https://github.com/advisories/GHSA-jqcg-44mw-7w3h)

**Minimal fix.** Update the supported Nest/Express/Socket.IO and Next/Sentry package sets to releases outside all reported affected ranges. Verify the resolved versions with a clean `npm ci` and rerun `npm audit`. Review proposed major changes and overrides individually, including npm's suggested Socket.IO client downgrade.

**Regression.** Check that the updated API accepts normal order, upload and socket workloads, staff reconnect works after a network interruption, and the release manifest matches the audited lockfiles. **Confidence — Confirmed lockfile matches. Exploitability of specific production configurations is UNVERIFIED.**

### F12 · Medium · Server pricing is authoritative but checkout accepts invalid configurations

`backend/src/orders/orders.service.ts:392–401`.

```ts
const itemsData = itemsInput.map((input) => {
    const menuItem: any = menuItemsById.get(input.menuItemId);
    const allOptions = menuItem.modifierGroups.flatMap((g: any) => g.options);
    const chosen = input.modifiers.map((m) => {
        const option = allOptions.find((o: any) => o.id === m.modifierOptionId);
        if (!option) throw new BadRequestException('Invalid modifier selection.');
        return option;
    });
    const modifierDelta = chosen.reduce((sum: number, o: any) => sum + o.priceDeltaCents, 0);
    const unitPriceCents = menuItem.priceCents + modifierDelta;
```

**Scenario.** 1. A menu item requires a size or choice and the cart bypasses or predates the UI picker. 2. Checkout flattens the groups and accepts omissions, excessive selections and repeated option IDs. Repeated configured negative deltas can reduce the stored amount below the intended price. 3. A scheduled item already in a cart can be accepted after its service window because only the public menu applies the time check. The write DTOs reject negative or fractional order quantities and the service rejects a foreign/unavailable item. Upper limits on quantity, lines, options and note length are missing in the DTOs, creating oversized tickets and possible database integer overflow. There is no persisted order-type field to apply dine-in/takeaway rules. See `backend/src/table-cart/dto/table-cart.dto.ts:3–38`, `backend/src/orders/dto/staff-place-order.dto.ts:9–46`, `backend/src/orders/dto/place-order.dto.ts:3–28`, `backend/src/menu/menu.service.ts:305–312, 342–355`, `backend/prisma/schema.prisma:198–218, 321–337`.

**Trigger.** Guest or floor staff through stale state, manual entry or invalid submitted selections.

**Minimal fix.** Validate unique option IDs and each group's required/min/max rules during cart add and in the shared checkout builder. Apply the same venue-local availability calculation at menu and checkout, and require a supported order type before enforcing channel-specific restrictions. Add DTO bounds and guard persisted money against negative values and integer overflow. Keep prices server-calculated.

**Regression.** Cover required size, out-of-group and duplicate options, allowed and excessive discounts via modifiers, schedule rollover from a stale cart, negative and huge quantities, long notes, and equality of guest and staff server totals. **Confidence — Confirmed.**

### F13 · Medium · Public order tracking exposes excess PII and stays usable across visits

`backend/src/orders/orders.service.ts:97–106`.

```ts
const order = await this.prisma.order.findUnique({
    where: {id: orderId},
    include: {
        items: {include: {menuItem: true, modifiers: {include: {modifierOption: true}}}},
        table: true,
        statusEvents: {
            orderBy: {changedAt: 'desc'},
            take: 1,
            include: {changedBy: {select: {id: true, email: true, fullName: true}}},
        },
```

**Scenario.** 1. A guest opens their tracking link after an employee changes status. 2. The public response includes the changer's email and full order scalars, including any customer phone. The check compares order/table tokens only, so anyone holding the order ID and current table token keeps access across session closure. That same pair can update feedback after the order is served. Cart mutations and tab lookups also carry session tokens in query strings, increasing exposure to proxy or monitoring logs if those log URLs. See `orders.service.ts:109–112, 208–218`, `frontend/hooks/useTableCart.ts:50–52, 76–89`, `frontend/hooks/useTableRequestsPublic.ts:29–41`.

**Trigger.** A guest with a valid tracking link, or a recipient of a shared link. Leaked order IDs and production URL logging are prerequisites for wider exposure and are **UNVERIFIED**.

**Minimal fix.** Return a dedicated public order structure with guest-facing fields only, for example `{ id, dailyNumber, status, totalCents, items: guestItemViews }`. Issue an order-specific read credential sized to the intended tracking lifetime, scope feedback to that credential, and carry visit secrets outside query strings. Add a retention and redaction policy for name, phone and notes.

**Regression.** Inspect public response keys after a staff transition. Confirm no private fields, closed-visit access follows the chosen policy, and a different visit cannot alter feedback. **Confidence — Confirmed.**

### F14 · Medium · Queue actions and room subscriptions lack complete staff boundaries

`backend/src/orders/orders.service.ts:159–168` and `backend/src/orders/orders.gateway.ts:75–83`.

```ts
// Marking SERVED is the one action that's claim-gated: a waiter can
// only serve a table they've claimed, so accountability for "who
// actually walked the food out" stays meaningful. Owners/managers
// bypass this — they're allowed to cover any table.
if (toStatus === OrderStatus.SERVED && !['OWNER', 'MANAGER'].includes(staffRole)) {
    const assignment = await tx.staffTableAssignment.findUnique({where: {tableId: order.tableId}});
    if (!assignment || assignment.userId !== staffUserId) {
        throw new BadRequestException('You can only mark orders served at a table you\'ve claimed.');
    }
}
```

```ts
for (const room of client.rooms) {
    if (room.startsWith('venue:') || room.startsWith('station:')) client.leave(room);
}

client.join(`venue:${payload.venueId}`);
if (payload.station) {
    client.join(`station:${payload.venueId}:${payload.station}`);
}
client.emit('joined_venue', {venueId: payload.venueId});
```

**Scenario.** 1. A kitchen, bar or floor member uses the venue-wide board. Any member can perform the early cancel and prep transitions across stations, resolve a table request or claim a table. Claim overwrites another employee's assignment. The claim is the only non-manager serve restriction. 2. During a shift handover, a removed member with an already-joined socket keeps receiving venue events until disconnect or a successful switch. The gateway checks membership at join and never revalidates room access on JWT expiry or revocation. 3. The dashboard enables serving for roles other than STAFF, while the backend requires a claim for KITCHEN and BAR. Failed optimistic mutations silently revert. See `orders.controller.ts:53–61, 95–98`, `table-requests.controller.ts:28–41`, `table-assignments.controller.ts:8–25`, `table-assignments.service.ts:18–25`, `staff.service.ts:174–180`, `dashboard/page.tsx:522–534`, and `useOrders.ts:33–40`.

**Trigger.** Authenticated floor, kitchen or bar member. Product-owner confirmation is needed for which roles should be able to cancel, release courses, or cover other stations.

**Minimal fix.** Enforce `assertOrderPermission(role, action, order, assignment)` at the service boundary, use explicit handoff for claims, and align controls with the same policy. Reauthorize sockets on expiry and disconnect revoked memberships. Validate join payload types and require the intended token issuer/audience on both auth paths. See `backend/src/auth/supabase-jwt.strategy.ts:33–45` and `backend/src/auth/verify-supabase-jwt.ts:20–31` for the current signature checks.

**Regression.** Exercise the role/action matrix with two stations and rotate a staff member off shift mid-connection. Assert REST denial and no further events for the revoked membership. **Confidence — Confirmed for current checks and remaining room access. Intended split of responsibilities is UNVERIFIED.**

### F15 · Medium · Courses and menu history lose kitchen instructions

`backend/src/orders/orders.service.ts:405–413` and `backend/src/menu/menu.service.ts:230–235`.

```ts
return {
    menuItemId: menuItem.id,
    quantity: input.quantity,
    note: input.note,
    addedByLabel: input.addedByLabel,
    unitPriceCents,
    lineTotalCents,
    modifiers: { create: chosen.map((o: any) => ({ modifierOptionId: o.id, priceDeltaCents: o.priceDeltaCents })) },
};
```

```ts
private async replaceModifierGroups(tx: any, itemId: string, groups: any[]) {
    await tx.modifierGroup.deleteMany({where: {menuItemId: itemId}});
    for (const [index, group] of groups.entries()) {
        await tx.modifierGroup.create({
            data: {
                menuItemId: itemId,
```

**Scenario.** 1. A manager assigns dessert to a later course and diners order it with mains. The create payload omits `courseNumber`, so every line gets the schema default of 1 and the board suppresses pacing controls. Different course releases can overwrite the same array, and the endpoint accepts a course value without checking the order actually contains it or is active. 2. A manager renames a dish after checkout. The KDS and receipt read live menu names, so cooks can see a different dish label from what the guest ordered. Editing an item with previously ordered modifiers attempts to delete those options and is blocked by the historical order FK. See `schema.prisma:352–377`, `orders.service.ts:310–326`, `frontend/components/OrderCard.tsx:42–50, 109–169`, `frontend/app/admin/[venueId]/print-ticket/[orderId]/page.tsx:26–33`, and `backend/prisma/migrations/20260812084956_init/migration.sql:342–348`.

**Trigger.** Normal guest order, staff pacing action or manager menu update.

**Minimal fix.** Save `courseNumber: menuItem.courseNumber` and immutable item, modifier and station labels on the ticket at checkout. Retire or version catalog options that have been ordered. Validate a release against the order's actual courses and use an atomic unique release record per order/course. Render order-level notes on the KDS and print ticket alongside preserved line-level notes (`orders.service.ts:443–449`, `OrderCard.tsx:156–159`).

**Regression.** Place a two-course ticket with required modifiers and a kitchen note. Release courses concurrently and then rename the item and edit its options. Confirm the existing ticket keeps the correct names, notes, course and modifier choices. **Confidence — Confirmed.**

### F16 · Medium · Kitchen print and audio can fail without operator feedback

`backend/src/printer/printer.service.ts:39–50` and `frontend/app/admin/[venueId]/dashboard/page.tsx:144–154`.

```ts
            items: order.items.map((i) => ({
                quantity: i.quantity,
                name: i.menuItem.name,
                note: i.note,
                modifiers: i.modifiers.map((m) => m.modifierOption.name),
            })),
        }),
    });
} catch (err) {
    this.logger.warn(`Printer bridge unreachable for venue ${venueId}: ${(err as Error).message}`);
    // Non-fatal by design — a printer being offline should never block
    // an order from being placed or shown on the dashboard.
```

```ts
if (soundOn) {
    playNotificationSound('order');
}

if (autoPrint) {
    window.open(
        `/admin/${venueId}/print-ticket/${order.id}`,
        '_blank',
        'width=320,height=600',
    );
}
```

**Scenario.** 1. The bridge returns 500. Fetch resolves and the service does not inspect `res.ok`, so there is no failed job to retry. QR orders call the bridge while staff-entered orders emit only the browser event. 2. Several browsers receive the event with auto-print enabled. Each opens a print window, subject to popup rules. If the bridge is also configured, a QR order can print twice through different paths. 3. A freshly opened kiosk can block Web Audio until interaction. Every sound allocates a context with no close call. The dashboard has no wake-lock path, and the table-request beep ignores its sound toggle. The documented bridge accepts unauthenticated JSON with a shared printer instance. Hardware behavior, including control-character handling of raw notes, is **UNVERIFIED**. See `orders.service.ts:88–91, 338–353`, `frontend/lib/notification-sound.ts:5–53`, `frontend/components/TableRequestsPanel.tsx:26–35`, `printer-bridge/README.md:25–57`.

**Trigger.** Routine checkout, a degraded printer, or kiosk browser policy.

**Minimal fix.** Create one print job per `{ orderId, printerId, purpose }` after commit. Use a designated authenticated client, check `response.ok`, show failed jobs with manual retry, and escape/control-filter printer text. Provide an explicit audio-enable and test action with one managed AudioContext, as well as an optional wake lock for the kiosk.

**Regression.** Simulate HTTP 500, timeout, a blocked popup, multiple dashboards, a refresh, and replay of the same print job. Confirm the order remains visible and one healthy printer gets one ticket. Test a physical kiosk and printer before deployment. **Confidence — Confirmed source behavior. Browser/hardware outcomes are Likely and need device tests.**

### F17 · Medium · Ticket numbering and late flags use inconsistent clocks

`backend/src/orders/orders.service.ts:429–437` and `frontend/components/OrderCard.tsx:28–37`.

```ts
const startOfDay = new Date();
startOfDay.setHours(0, 0, 0, 0);
await tx.$executeRaw`
  INSERT INTO "DailyOrderCounter" ("venueId", "day", "lastValue")
  VALUES (${venueId}, ${startOfDay}, 1)
  ON CONFLICT ("venueId", "day")
  DO UPDATE SET "lastValue" = "DailyOrderCounter"."lastValue" + 1
`;
const counterRow = await tx.dailyOrderCounter.findUniqueOrThrow({ where: { venueId_day: { venueId, day: startOfDay } } });
```

```ts
const [, forceTick] = useState(0);

useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(id);
}, []);

const isLate = elapsedMinutes(order.createdAt) >= lateThresholdMinutes;
```

**Scenario.** 1. A venue's evening service crosses the API process's midnight. Ticket number resets by server day and an old active ticket can share the same visible number. The atomic counter works within its venue/day key. The existing order uniqueness includes exact creation timestamp and does not enforce a venue business-date/number pair. 2. A manager sets a late threshold below 10 minutes. The server checks the configured threshold for RECEIVED/VIEWED/PREPARING, while the board highlights all active states after a fixed 10 minutes, including READY. 3. Display age uses browser `Date.now()` against the server-issued creation timestamp, so a mis-set device clock can hide a late meal. Refresh does not reset the age. See `schema.prisma:86, 346, 398–404`, `frontend/lib/elapsed.ts:1–9`, `dashboard/page.tsx:82–83, 505–507`, `backend/src/notifications/late-order-checker.service.ts:28–48`, `backend/src/menu/menu.service.ts:342–355`.

**Trigger.** Normal service across time zones, clock changes or different venue SLA settings.

**Minimal fix.** Use a venue IANA zone and configured business-day rule to derive `businessDate`. Store `@@unique([venueId, businessDate, dailyNumber])`, use the same date in scheduling/reporting, and show the date if yesterday's tickets remain open. Provide server-defined SLA fields and one browser clock display anchored to a server timestamp.

**Regression.** Exercise two venues on opposite sides of server midnight, DST boundaries, a skewed kiosk clock, and a changed threshold while tickets are active. **Confidence — Confirmed.**

### F18 · Medium · Stripe event ordering can leave a paid venue on free limits

`backend/src/billing/biling.service.ts:88–102, 120–126`.

```ts
    }
    break;
}
case 'customer.subscription.created':
case 'customer.subscription.updated': {
    await this.syncSubscription(event.data.object as Stripe.Subscription);
    break;
}
case 'customer.subscription.deleted': {
    const sub = event.data.object as Stripe.Subscription;
```

```ts
const subscriptionStatus =
    sub.status === 'active' ? 'ACTIVE' : sub.status === 'past_due' ? 'PAST_DUE' : 'TRIALING';

await this.prisma.venue.updateMany({
    where: {stripeSubscriptionId: sub.id},
    data: {plan, subscriptionStatus, ...PLAN_LIMITS[plan]},
});
```

**Scenario.** 1. A paying owner upgrades. 2. A subscription event arrives before the checkout completion handler persists the subscription ID. `updateMany` changes zero venues and the handler still returns received. The subscription's own metadata contains the venue ID, but synchronization ignores it. 3. A later stale update can overwrite newer plan state. Checkout requests have no idempotency key and the webhook stores no processed event ID. Staff/table limits and history access may remain wrong after payment. The line item uses server-side Stripe price IDs and the handler verifies the raw signature. See `biling.service.ts:29–44, 62–88, 108–126`.

**Trigger.** Normal asynchronous Stripe delivery or owner checkout retry.

**Minimal fix.** Create an idempotent checkout operation. Verify the subscription-to-venue mapping against the Stripe customer and server metadata, reconcile from the authoritative subscription state, and atomically persist the applied event ID or equivalent version. Handle inactive states explicitly.

**Regression.** Fixtures for subscription-created before checkout-completed, duplicate events, delayed stale update after deletion, an invalid signature, and a mismatched venue/customer binding. Assert the expected limits and one checkout operation. **Confidence — Confirmed for code paths. Production event history is UNVERIFIED.**

### F19 · Medium · Sales exports can shift columns or interpret guest text as formulas

`backend/src/analytics/analytics.service.ts:291–301`.

```ts
rows.push(
    [
        order.dailyNumber,
        order.createdAt.toISOString(),
        order.table.label,
        order.status,
        `"${itemsSummary}"`,
        (order.totalCents / 100).toFixed(2),
        order.customerName ?? '',
    ].join(','),
);
```

**Scenario.** 1. A guest checks out with a comma or newline in their name, or stores text that a spreadsheet recognizes as a formula. 2. A manager opens the sales export. The item summary receives CSV escaping, while the guest name and table label are joined directly. Columns can shift, rows can split, and a spreadsheet may evaluate a formula-like cell according to its import settings.

**Trigger.** Guest input followed by manager/owner export. A manager can also enter a table label with delimiters.

**Minimal fix.** Serialize every field with a CSV library, normalize formula-like text to spreadsheet-safe literals for human-facing exports, and preserve proper decimal/currency metadata for reconciliation.

**Regression.** Export an order whose guest/table labels contain quotes, commas, a newline and a harmless formula-like string. Parse the CSV back and confirm seven cells per row and literal text in the spreadsheet fixture. **Confidence — Confirmed for raw serialization. Spreadsheet behavior depends on the client.**

### F20 · Medium · PIN controls can lock staff out and leave legacy authentication weaker

`backend/src/staff/staff-auth.controller.ts:40–50, 59–68`.

```ts
const email = dto.email.trim().toLowerCase();
const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60_000);
const recentFailures = await this.prisma.staffLoginAttempt.count({
    where: { email, success: false, createdAt: { gte: windowStart } },
});

if (recentFailures >= MAX_ATTEMPTS) {
    throw new HttpException(
        `Too many failed attempts. Try again in ${LOCKOUT_WINDOW_MINUTES} minutes, or ask an owner to reset your PIN.`,
        HttpStatus.TOO_MANY_REQUESTS,
    );
```

```ts
let { data, error } = await supabase.auth.signInWithPassword({ email, password: internalPassword });

// Existing team accounts used the PIN directly as their Supabase
// password. Keep those 6-digit credentials working while new and reset
// PINs use the derived password that permits 4-digit PINs.
if (error && dto.pin.length >= 6) {
    ({data, error} = await supabase.auth.signInWithPassword({email, password: dto.pin}));
}

await this.prisma.staffLoginAttempt.create({ data: { email, success: !error } });
```

**Scenario.** 1. Invalid attempts against a known staff email accumulate before dinner service. 2. The valid worker is blocked for the remaining window, regardless of device, and a PIN change does not clear these attempt rows. The count-before-insert check also admits parallel requests before failures are recorded. 3. If any old account still has a numeric Supabase password, direct Supabase authentication is controlled by Supabase's limits and bypasses Nest's login-attempt table. Those legacy account counts and provider settings are **UNVERIFIED**.

**Trigger.** Unauthenticated caller for account lockout. Legacy credential risk requires an unmigrated account.

**Minimal fix.** Retire the raw PIN fallback after migrating existing accounts. Use an atomic limiter with both account-level and source-aware controls and a verified staff recovery method that restores access. Separate the PIN verifier's secret from the Supabase service-role key so key rotation has an explicit credential migration path.

**Regression.** Race login attempts against a fixture account, verify recovery, and confirm a legacy credential fails after migration while authorized shifts can sign in. **Confidence — Confirmed for lockout and fallback branches. Existing legacy occupancy is UNVERIFIED.**

### F21 · Medium · Release verification is incomplete and the Docker context copies broadly

`frontend/package.json:5–10` and `backend/Dockerfile:2–9`.

```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint"
},
```

```dockerfile
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .
RUN npx prisma generate
RUN npm run build
```

**Scenario.** 1. A layout/status change passes TypeScript without a lifecycle or authorization test. The frontend lint script treats `lint` as a project path in the installed Next CLI. There is no backend lint script and neither service has a test script. 2. A local Docker build using the backend directory as its context copies ignored files as well as source, because neither the root nor the backend has a tracked Docker ignore file. Local `.env` files and host-built `node_modules` exist and can enter the image or overwrite Linux dependencies in that build path. Git-hosted build contexts can differ. The Docker and Vercel installs use `npm install` with version ranges despite checked-in lockfiles. See `backend/package.json:5–13`, `backend/.gitignore:1–11`, `frontend/vercel.json:1–5`.

**Trigger.** Developer or deploy operator. No tracked CI workflow means the repo cannot establish CI token permissions, branch gates or deployment protections. No tracked license file was found. Four `.idea` files are tracked and no build outputs are tracked. The seed contains a real-looking fixed user ID/email and gives that fixture ownership (`backend/prisma/seed.ts:5–28`). Keep seed identifiers development-only. `OrdersService` inserts DB rows, handles stock, pushes events and kicks off printing in one service, and `OrderCard.tsx:6–9` imports its model from a route and carries an unused hook import. The customer-ready SMS method has no order call site and binds a no-op provider (`backend/src/notifications/notifications.service.ts:15–42`, `notifications.module.ts:10–17`).

**Minimal fix.** Use `npm ci`, run `eslint .` and `tsc --noEmit` as CI scripts, and run the lifecycle and permission tests below. Copy only required source/build artifacts into a multi-stage image with an explicit Docker ignore file. Verify the image contains no `.env` or host dependencies using harmless fixtures.

**Regression.** Build from a clean clone and from a local context with dummy env files. Compare the runtime package versions to the lockfile and verify the image can run on Linux. Confirm a deliberately failing test blocks the pipeline. **Confidence — Confirmed for the checked-in build inputs and commands. Existing deployed image contents are UNVERIFIED.**

### F22 · Low · The queue is dense on a kitchen wall and repeats avoidable render work

`frontend/components/OrderCard.tsx:28–37` and `frontend/app/admin/[venueId]/dashboard/page.tsx:409–418`.

```ts
// Re-render every 30s so elapsed time and the "late" flag stay accurate
// without needing a new order event.
const [, forceTick] = useState(0);

useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(id);
}, []);

const isLate = elapsedMinutes(order.createdAt) >= lateThresholdMinutes;
```

```tsx
{visibleColumns.map((col) => {
    const columnOrders =
        visibleOrders
            .filter(
                (o) =>
                    o.status ===
                    col.status,
            )
            .sort(
```

**Scenario.** 1. At peak a board renders 100 cards with several courses each. Every mounted card schedules its own tick, rebuilding courses and line grouping on that tick. Board-level updates re-filter and sort the queue per visible column and mount every draggable. 2. On a wall display the timer, attribution and special notes are 11–14px in several places. The cancel control is 32px, some request and course actions are 32–36px, and the desktop switches to a four-column grid as early as `sm`. Late relies on tint/color without an explicit “Delayed” label. The dashboard has keyboard drag instructions and a labeled cancel button, but no pressed state for Sound and no announced change when sync or a mutation fails. The cancel affordance shows even when cancellation is illegal. See `OrderCard.tsx:54–106, 126–199`, `dashboard/page.tsx:298–350, 390–425, 486–521` and `TableRequestsPanel.tsx:65–78`.

The light-theme kitchen note uses `#f59e0b` on `#ffffff` in an on-time card, which calculates to **2.15:1**. The last-updated text uses `#92948b` on the same surface, which calculates to **3.07:1**. Both are below the 4.5:1 AA threshold for these text sizes. The note is operationally important when cooks scan for substitutions or allergy instructions. See `frontend/tailwind.config.ts:8–26` and `frontend/components/OrderCard.tsx:54–57, 101–106, 156–159`. [WCAG 2.2 contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

**Trigger.** Normal rush queue on a wall display or a small touch device.

**Minimal fix.** Group/sort tickets once per data change, move ticks into the elapsed/SLA badges, and measure before introducing virtualization. Give the kiosk a legible ticket-number/note scale, larger controls, textual late and error states, semantic toggles, and confirmation for allowed cancellations. Preserve keyboard and focus order when reducing animations or virtualizing.

**Regression and measurement.** Seed 50, 100 and 200 open tickets with realistic item counts. Compare React Profiler commit durations and rerender counts on mount, one socket update, and a scheduled tick. Use Chrome Performance and Network on the target tablet to record long tasks, image bytes, REST payload size and reconnect latency. Run Lighthouse accessibility and do a keyboard, gloved-hand, reduced-motion, and 2–3 m readability pass in both themes. Record actual p95 from the hardware. **Confidence — Confirmed implementation and calculated token contrast. Practical latency, rendered contrast and readability are UNVERIFIED.**

### Checks and coverage

#### Tests

`npm.cmd run test` exited 1 in both workspaces because the script is missing. No tracked app tests were found. A separate in-memory check ran all 36 permitted and forbidden transition pairs against the actual functions via `ts-node/register`. All passed. Database concurrency and role authorization were outside that check.

#### Lint

`npm.cmd run lint` exited 1 in both workspaces. The backend lacks a lint script. The frontend invokes `next lint`, which returned `Invalid project directory provided` for `frontend\lint`.

#### TypeScript

`node .\node_modules\typescript\bin\tsc --noEmit --incremental false --pretty false` exited 0 in both workspaces. The check used installed dependencies, including the existing Prisma client and generated Next types.

#### npm audit

The full lockfile audit completed for both workspaces and returned exit 1 for dependency findings. Backend reported **20 package findings** (2 critical, 10 high, 8 moderate). Frontend reported **13 package findings** (2 critical, 7 high, 4 moderate). F23 covers representative runtime exposures.

The original audit calls hit sandbox DNS failure. Automatic review initially denied sending dependency metadata. After explicit authorization, the registry connection first failed CA validation, then succeeded using the Windows trust store with TLS verification enabled. Audit counts are package findings and can aggregate multiple advisories. No package installation or remediation was run.

Both project configs enable TypeScript strict mode. Tooling was Node 24.15.0 and npm 11.12.1. Clean image builds and migrations, authenticated end-to-end tests, live Stripe/Supabase checks, cross-device network measurements and hardware printing are **UNVERIFIED**. No disposable Postgres was available through the local Docker endpoint, and existing environment files were left unread. No live endpoints were exercised.

**Source coverage.** I inventoried all tracked paths, traced the HTTP controllers and relevant services, the Prisma schema and migrations involved in the findings, browser order/checkout/dashboard/print paths and data hooks, and the build/auth/sync configuration. This was a targeted source review. Files skipped for full line-by-line inspection include Nest module registration and DTOs outside the reviewed request paths, migrations unrelated to the cited schema and RLS, non-order admin pages (schedule and staff screens, reporting UI, and most settings/menu editor rendering), marketing pages and components, generic UI primitives beyond the KDS path, locale catalogs, static assets, IDE files and lockfile entries unrelated to the advisories. Generated `.next`, `dist` and `node_modules` trees were excluded from source review aside from installed tool/runtime checks.

**Security hygiene checked.** A filename-only pattern scan across 24 reachable Git revisions found only the placeholder DB URL in `backend/.env.example:10` among the searched credential types. The check covered common private-key, Stripe, GitHub-token, DB URL and JWT shapes, with lockfiles excluded. It cannot certify secrets absent from history, deployment logs or external systems. No static application login password or demo auth bypass was found. React renders ticket fields and the print page via JSX text, and the sole raw HTML use identified is the static theme initializer (`frontend/app/layout.tsx:20–46`). No CDN script tag was found. Backend uses Helmet and explicit CORS origin with a localhost default. Next config defines remote image hosts and no application CSP; deployment headers were not measured. The bearer and table token storage paths are covered in F08, F13 and F14.

**Performance checks beyond the queue.** The initial KDS REST list and broadcast payloads embed full relation rows; use a narrow projection and inspect compressed response/event bytes with 100+ tickets (`orders.service.ts:117–138, 170–180`). `TablesService.listTables` generates every table QR data URL inside the transaction, including responses consumed by the floor view (`tables.service.ts:64–79`, `tables-live/page.tsx:20–23`). Profile API duration and pool waits at 10, 30 and 100 tables, and move QR content behind the already-existing download routes where callers need only table labels. Public menu and item detail use raw image URLs (`frontend/app/r/[venueSlug]/t/[token]/page.tsx:179, 359–374`, `frontend/components/ItemDetailModal.tsx:184–197`), so measure image bytes and layout stability on the guest device. No bundle sizes, SQL plans or absolute render timings were measured.

## 5. README claims audit

| README claim | Status | Code evidence |
| --- | --- | --- |
| Multi-tenant venue management, QR ordering without guest login, and a live staff pipeline (lines 3–6) | **Partially confirmed** | Venue creation and memberships, QR flow, persisted orders and live dashboard exist. Participant/session and row isolation have gaps. See `venues.service.ts:25–62`, `tables.controller.ts:112–136`, `order-status.machine.ts:8–24`, F02, F04 and F08. |
| NestJS, Prisma, Postgres and a persistent Socket.IO backend, separate from Next.js on Vercel (10–13) | **Confirmed in source** | `backend/package.json:5–42`, `backend/prisma/schema.prisma:1–13`, `backend/Dockerfile:1–12`, `backend/railway.json:3–9`, and `frontend/vercel.json:1–5`. Railway/Vercel configuration exists. Actual deployments, Supabase hosting and Render/Fly.io compatibility are **UNVERIFIED**. |
| Frontend communicates only with backend via REST and Socket.IO and never touches Postgres directly (12–13) | **Partially confirmed** | Business data uses Nest REST/Socket.IO, and no direct table-query path was identified in the frontend. Browser auth directly uses the Supabase client (`frontend/lib/supabase.ts:3–14`, `frontend/app/admin/login/page.tsx:16–21`, `frontend/lib/api.ts:19–34`, `frontend/lib/socket.ts:7–22`). |
| Enable email/magic links and create Storage bucket (17–18) | **Confirmed as setup requirements** | The login calls Supabase OTP and backend Storage uses a configured bucket. Actual project settings and bucket permissions are **UNVERIFIED**. See `frontend/app/admin/login/page.tsx:16–21`, `backend/src/storage/storage.service.ts:10–19, 44–51`. |
| Backend setup needs a connection string, JWT secret and service-role key, then `npm install` (19–20) | **Partially confirmed** | `backend/.env.example:10–38` shows Postgres, Supabase URL/anon/service role and Stripe env. The current strategy verifies asymmetric JWKS by project URL. Stripe secret is required when constructing BillingService. `npm install` is configured in Docker but a fresh install was not run. See `supabase-jwt.strategy.ts:33–45`, `billing/biling.service.ts:17–26`, `backend/Dockerfile:4–5`. |
| Prisma deploy applies schema then RLS at `00000000000000_enable_rls` (21–22) | **False** | The named migration does not exist. The tracked RLS migration sorts before base initialization, and `migrate deploy` applies the checked-in SQL migration history. F09. |
| Backend dev on 4000 and Next dev on 3000 using copied env examples (23–25) | **Confirmed in configuration** | `backend/package.json:8`, `backend/src/main.ts:31–34`, `frontend/package.json:5–9`, `frontend/.env.example:1–4`. The Next frontend also needs the Nest API and socket URLs. Both dev servers were outside runtime verification. |
| Foundation ships in full with a gateway skeleton (29–31) | **False as a description of the checkout** | Real feature modules and frontend screens exist beyond the foundation. Fresh migration and core order reliability still block release. `backend/src/app.module.ts:29–42`, F02–F10. |
| Every named multi-tenant model and relation from the brief exists (33–34) | **Partially confirmed** | Named entities exist (`backend/prisma/schema.prisma:38–117, 198–267, 286–305, 321–409)). The originating brief is unavailable, so exhaustive coverage against it is **UNVERIFIED**. Orders lack a visit relationship. F03. |
| Global Supabase JWT guard with explicit public customer exceptions (35–36) | **Confirmed** | `backend/src/auth/auth.module.ts:9–13`, `backend/src/auth/jwt-auth.guard.ts:6–20`, `backend/src/orders/orders.controller.ts:25–38`. Public exceptions also include staff PIN auth and signed Stripe webhooks. |
| Central tenant isolation via guard and scoped Prisma helper (37–38) | **Partially confirmed** | Both exist (`venue-scope.guard.ts:32–68`, `prisma.service.ts:33–50`). The helper sets a transaction-scoped variable and does not add Prisma predicates. Several paths fail to check target ownership. F04. |
| Independent RLS backstop (39 and Architecture section 2) | **Partially confirmed** | SQL defines policies for a subset of models (`20260812000200_enable_rls/migration.sql:11–19, 27–68`). Later table-related models are uncovered and the same Prisma service runs both scoped and unscoped queries, including guard lookups. The migration documents using an RLS-bypassing role for unscoped operations, and the actual runtime role is **UNVERIFIED**. F04, F09. |
| Venue onboarding exists (40) | **Confirmed** | `backend/src/venues/venues.controller.ts:17–21`, `backend/src/venues/venues.service.ts:25–54`, `frontend/app/admin/onboarding/page.tsx`. Venue row and owner membership are created together. |
| Full order lifecycle, sold-out/deactivated handling, guest polling and status pushes (41–43) | **Partially confirmed** | Explicit transitions, active-table checks, unavailable item IDs, guest polling and events exist. Race, availability validation and delivery gaps documented in F02, F05–F07, F10 and F12. See `tables.service.ts:224–233`, `orders.service.ts:380–388`, `frontend/hooks/usePublicOrders.ts:18–26`. |
| Phase 2 unbuilt, menu/categories/modifiers/availability/reorder (47–48) | **False** | `backend/src/menu/menu.controller.ts:22–113` and `frontend/app/admin/[venueId]/menu/page.tsx` implement management. Historical modifier edits and validation remain incomplete. |
| Phase 3 unbuilt, QR creation, regeneration and bulk printing (49–50) | **False** | `backend/src/tables/tables.controller.ts:39–105` and `frontend/app/admin/[venueId]/tables/print/page.tsx`. |
| Phase 4 unbuilt, venue/menu/cart/tracking (51–52) | **False** | `frontend/app/r/[venueSlug]/page.tsx`, `frontend/components/ItemDetailModal.tsx:151–165`, and the `cart` and `order/[orderId]` routes under the table page. |
| Phase 5 unbuilt, staff Kanban, station filters, tablet layout, sound/visual alerts and reconnect logic (53–54) | **False as a blanket claim** | `dashboard/page.tsx:72–83, 128–190, 298–350, 403–477` implements the board and partial reconnect. Station filtering and resync are incomplete. F02, F10, F16. |
| Phase 6 unbuilt, owner analytics (55–56) | **False** | `backend/src/analytics/analytics.controller.ts:9–85` serves owner/manager analytics, and `frontend/app/admin/[venueId]/analytics/page.tsx` implements the dashboard. `schema.prisma:385–395` has status timestamps. |
| Phase 7 unbuilt, accessibility, loading/error states, dark mode, Storage, deploy configs (57–58) | **Partially confirmed** | Dark mode, Storage, the deploy configs and some accessibility/error handling exist (`frontend/app/layout.tsx:20–55`, `frontend/app/r/[venueSlug]/t/[token]/tab/page.tsx:29–43`, `dashboard/page.tsx:390–398`, `backend/src/storage/storage.service.ts:15–19, 35–51`). KDS failure, contrast and device behavior need validation. F02, F10, F22. |

## 6. UI gap analysis vs reference screenshot

**The image comparison is UNVERIFIED.** `docs/reference/kds-reference.jpg` was absent from the working tree and tracked history checked here. The comparison uses the supplied description and the actual KDS source. Pixel layout, rendered contrast and comparison at 2–3 m need the asset and rendered screens.

| Reference feature | Current KDS | Concrete gap |
| --- | --- | --- |
| Filter tabs | Station dropdown, four status columns and an optional floor “All columns” checkbox. `dashboard/page.tsx:72–80, 251–258, 268–339`. | Missing glanceable filter tabs with counts. No verified station-only live feed. |
| Order type and table in ticket header | Ticket number, price, elapsed time and optional location warning in the header. Table/customer on the next line. `OrderCard.tsx:60–99`. | No dine-in/takeaway/delivery label in a ticket header or corresponding order field. Table is present but secondary. |
| KOT number, staff name, elapsed timer | Prominent daily number and elapsed age. Optional last status changer using name or email. `OrderCard.tsx:60–84, 101–106`. | Number lacks day context across shifts. Last updater and placing/assigned staff are different roles. The card provides no consistent assigned server or order-taker field. |
| Line quantity, item and veg indicator | List shows quantity, item, modifiers and line note. `OrderCard.tsx:133–161`. | No visible veg/non-veg labels or dietary indicators. Whole-ticket completion and course release exist, but there is no per-line done toggle or persisted line completion. Order-level note is also absent from the card. |
| Full-width Preparing / Dispatch Order | Board column names plus `Mark seen`, `Start preparing`, `Mark ready`, `Mark served` and optional Back. `OrderCard.tsx:175–201`. | Dedicated full-width status action is missing when Back is visible. “Mark served” is the existing handoff action. There is no separate dispatch stage. |
| Kiosk and touch operation | Mobile snap columns, labeled cancel, keyboard drag instructions, 44px forward action. `dashboard/page.tsx:390–407, 486–489`, `OrderCard.tsx:86–92, 185–200`. | Small notes and controls, early four-column breakpoint, late color without explicit text, and no visible KDS recovery state or reduced-motion rule in the reviewed queue. A readable large-display mode and tests on actual screens are missing. |

## 7. What is done well

- The server owns the sequential state machine and persists the status event alongside the order update. Early cancellation preserves history and direct attempts to skip steps are rejected. `backend/src/orders/order-status.machine.ts:8–24`, `backend/src/orders/orders.service.ts:149–172`.
- Guest and floor-assisted checkout use the same pricing builder, with integer cents, current venue menu lookup and a single tax calculation. Empty cart, unknown/unavailable item and inactive table errors are explicit. The public cart preview includes exclusive tax. `orders.service.ts:65–85, 338–348, 373–426`, `frontend/app/r/[venueSlug]/t/[token]/cart/page.tsx:145–154`.
- Table QR tokens are opaque and can be regenerated. Venue-scoped HTTP rejects a caller without membership, and station/venue socket joins also verify membership. Several order methods enforce explicit object-level venue checks. `tables.service.ts:139–155`, `venue-scope.guard.ts:45–68`, `orders.gateway.ts:55–70`, `orders.service.ts:150–151, 273–283, 338–342`.
- The DB increments the venue/day order counter atomically. The KDS and cash request components unsubscribe listeners, socket ownership is reference-counted, and cards clean up intervals. `orders.service.ts:429–437`, `dashboard/page.tsx:175–190`, `TableRequestsPanel.tsx:38–44`, `frontend/lib/socket.ts:34–49`, `OrderCard.tsx:28–35`.
- Stripe uses hosted collection, verified webhook signatures and server-selected plan prices. The order card and browser print template render customer input as React text. `biling.service.ts:24–44, 62–74`, `OrderCard.tsx:96–106, 133–159`, `frontend/app/admin/[venueId]/print-ticket/[orderId]/page.tsx:19–36`.

## 8. Roadmap

### Quick wins

1. Disable existing-user password resets in invitations and restrict role grants. Review existing accounts for unexpected credential changes. F01, F20.
2. Fix the new-order event schema and remove terminal/illegal actions from the card. Add visible sync and mutation failures for operators. F02, F07, F10.
3. Scope table and request mutations to the venue, remove sensitive fields from tracking, and align tab and staff preview totals with the server amounts. F03, F04, F13.
4. Patch the audited runtime dependency set. Repair lint, use lockfile installs, and narrow the Docker build context. F21, F23.

### Before release

- Prove clean migrations and scoped queries with the actual runtime DB credentials. Require visit-scoped billing and pairing, transactional stock and checkout, and versioned order transitions. F03–F09.
- Confirm two-device convergence across reconnect, stage boundaries, multiple API instances if deployed, and a 125+ ticket rush. Publish only committed data. Validate the printer workflow, kitchen notes and course release on intended devices. F02, F10, F15, F16.
- Restrict outgoing integration traffic and verify billing under reordered/replayed events. Document legitimate access for each staff role, and make operational alerts and recovery paths visible. F11, F14, F16, F18.
- Require test, lint, TypeScript, dependency audit and disposable-DB migration checks in CI. F09, F21, F23.

### Next iteration

- Move order payloads and permissions into shared schemas with role-specific projections. Separate catalog display data from immutable kitchen records. F02, F13–F15.
- Add a large-display queue and validated touch/keyboard behavior using the supplied reference when available. Tune timers, list rendering, QR generation and images from hardware measurements. F17, F22.
- Give managers reconciliation views for tender/tax, historical corrections, notification delivery and print jobs. Make supported currency and service-day rules explicit and snapshot currency on the order. F03, F16–F19.

### Ten highest-value tests to add

| Priority | Test and pass condition |
| --- | --- |
| 1 | **Invite isolation.** A manager invites fixture users already attached to other venues. Their Supabase credentials and original memberships never change. Unaccepted invitations grant no new role, and managers cannot grant owner. |
| 2 | **Cross-venue and role matrix.** Exercise orders, claims, releases, request actions, course fire, menu tags/prices, and billing with guest, floor, kitchen, bar, manager and owner fixtures in two venues. Denied operations cause no write or event. A revoked socket receives no subsequent tenant event. |
| 3 | **Normal ticket end to end.** QR and staff entry both show a complete live card and persist the sequence through service. Verify legal reversal, early cancellation, terminal rules, actor history, food notes and modifier labels. |
| 4 | **Concurrent checkout.** Submit one cart revision from two phones, add a line during submission and retry after simulated response loss. One ticket posts and the new line survives. Repeat the retry for staff entry. |
| 5 | **Stock reservation.** Compete for one unit across tables, repeat the same SKU across different lines, fail a multi-item transaction and cancel an unmade ticket. Inventory stays conserved and unavailable errors identify the relevant line. |
| 6 | **Status and course races.** Synchronize competing READY actions and two different course releases. Exactly one status mutation succeeds per version, terminal status stays terminal, and both valid independent releases survive. |
| 7 | **Turnover and bill arithmetic.** Two sittings, an after-midnight round, a staff-entered round, exclusive tax, a tip, cancellations and a three-way split. No historical items leak and the cent totals reconcile. An old QR holder cannot join the new active visit by itself. |
| 8 | **KDS and floor reconnect.** With two stations and 125 active tickets, disconnect between snapshot and join and deliver duplicate, out-of-order and aborted events. Both views converge, show a meaningful stale state and can reach every ticket. |
| 9 | **Menu changes and invalid inputs.** Exercise required groups, duplicate options, stale schedule, negative and excessive quantities, inactive tables and historic menu renames. The server rejects invalid orders and already accepted tickets keep their original details. |
| 10 | **Fresh provisioning and dependencies.** Deploy the reviewed SQL into disposable Postgres and upgrade an existing fixture with a least-privileged app role. Boot both services from clean lockfile installs and exercise kitchen readiness, webhook fixture reconciliation and one print failure/retry on staging. |

**Final check.** Findings are source-cited and every reported finding has an operational scenario, affected role, fix and regression check. Open verification items are the unavailable reference image, production roles/infrastructure, clean database deployment, measured KDS performance, and hardware/browser behavior. The repository deliverable is this review.




