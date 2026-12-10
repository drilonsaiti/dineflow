const {PrinterService} = require('../../src/printer/printer.service');
const {randomUUID} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const {PrismaService} = require('../../src/prisma/prisma.service');
const {TablesService} = require('../../src/tables/tables.service');
const {OrdersService} = require('../../src/orders/orders.service');

exports.withOrders = async function withOrders(run) {
    const url = new URL(process.env.DINEFLOW_TEST_DATABASE_URL);
    assert.equal(url.hostname, '127.0.0.1');
    assert.match(url.pathname, /_test$/);
    const schema = 'order_test_' + randomUUID().replaceAll('-', '');
    url.searchParams.set('schema', schema);
    const db = new PrismaService({datasourceUrl: url.href});
    try {
        execFileSync(process.execPath, [require.resolve('prisma'), 'db', 'push', '--skip-generate'], {
            env: {...process.env, DATABASE_URL: url.href}, stdio: 'pipe'
        });
        const venue = await db.venue.create({data: {slug: 'test', name: 'Fixture'}});
        const table = await db.table.create({data: {label: 'T1', venueId: venue.id}});
        const cook = await db.user.create({data: {id: randomUUID(), email: 'cook@example.invalid'}});
        const category = await db.menuCategory.create({data: {venueId: venue.id, name: 'Kitchen'}});
        const item = await db.menuItem.create({data: {
            venueId: venue.id, categoryId: category.id, name: 'Soup', priceCents: 200, stockCount: 1,
        }});
        const events = [];
        const service = new OrdersService(db, {emitOrderEvent: (...args) => events.push(args)}, new TablesService(db),
            undefined, {invalidatePublicMenuCache: async () => {}}, new PrinterService(db));
        const line = {menuItemId: item.id, quantity: 1, modifiers: []};
        const place = (items = [line]) => service.placeOrderAsStaff(venue.id, {tableId: table.id, items, checkoutKey: randomUUID()}, cook.id);
        await run({db, venue, table, cook, item, events, service, line, place});
    } finally {
        await db.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
        await db.$disconnect();
    }
};
