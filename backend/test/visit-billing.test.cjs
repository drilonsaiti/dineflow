const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
const {TableCartService} = require('../src/table-cart/table-cart.service');
const {TablesService} = require('../src/tables/tables.service');
const {TableRequestsService} = require('../src/table-requests/table-requests.service');

test('consecutive parties and a midnight crossing use only the current visit and split every cent', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, service, place, venue, table, item}) => {
        const tables = new TablesService(db);
        service.tablesService = tables;
        const requests = new TableRequestsService(db, tables, {emitTableRequestEvent() {}});
        await db.menuItem.update({where: {id: item.id}, data: {stockCount: null}});
        const lunch = await tables.getOrCreateSession(table.id, venue.id);
        await place();
        const cart = new TableCartService(db, tables);
        await cart.add({tableToken: table.token, sessionToken: lunch.sessionToken, menuItemId: item.id, quantity: 1, modifierOptionIds: []});
        const lunchBill = await requests.create(table.token, 'REQUEST_BILL_CASH', lunch.sessionToken);
        await requests.resolve(venue.id, lunchBill.id);
        const dinner = await tables.getOrCreateSession(table.id, venue.id);
        await db.venue.update({where: {id: venue.id}, data: {taxRatePercent: 10, taxInclusive: false}});
        assert.deepEqual(await cart.list(table.token, dinner.sessionToken), []);
        await assert.rejects(cart.list(table.token, lunch.sessionToken), err => err.getStatus() === 410);
        const cancelled = await place();
        await db.order.update({where: {id: cancelled.id}, data: {status: 'CANCELLED'}});
        const meal = await place();
        await db.order.update({where: {id: meal.id}, data: {createdAt: new Date('2024-04-01T23:55:00Z')}});
        const tab = await service.getTableTab(table.token, dinner.sessionToken);
        assert.equal(tab.orderCount, 1);
        assert.equal(tab.grandTotalCents, 220);
        assert.equal(tab.byPerson[0].totalCents, 220);
        const bill = await requests.create(table.token, 'REQUEST_BILL_CASH', dinner.sessionToken, 3);
        assert.equal(bill.totalCentsAtRequest, tab.grandTotalCents);
        assert.deepEqual(bill.shareCents, [74, 73, 73]);
        assert.notEqual(lunchBill.id, bill.id);
    }));
