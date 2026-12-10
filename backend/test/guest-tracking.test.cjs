const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');

test('guest tracking returns receipt fields and feedback ends with the visit', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, table, venue, place, service}) => {
        const order = await place();
        const visit = await service.tablesService.getOrCreateSession(table.id, venue.id);
        const receipt = await service.getForCustomer(order.id, table.token, visit.sessionToken);
        assert.deepEqual(Object.keys(receipt).sort(), ['currency', 'customerName', 'dailyNumber', 'id', 'items', 'status', 'totalCents']);
        assert.deepEqual(Object.keys(receipt.items[0].menuItem), ['name']);
        await db.order.update({where: {id: order.id}, data: {status: 'SERVED'}});
        const feedback = {tableToken: table.token, sessionToken: visit.sessionToken, rating: 5};
        await service.submitFeedback(order.id, feedback);
        await db.tableSession.update({where: {id: visit.id}, data: {status: 'CLOSED'}});
        const next = await service.tablesService.getOrCreateSession(table.id, venue.id);
        await assert.rejects(service.getForCustomer(order.id, table.token, next.sessionToken), e => e.getStatus() === 404);
        await assert.rejects(service.submitFeedback(order.id, {...feedback, sessionToken: next.sessionToken}), e => e.getStatus() === 404);
    }));
