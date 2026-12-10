const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
test('only managers cancel and station staff prepare their own tickets', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({place, service, venue, cook}) => {
        const order = await place();
        const change = (role, status) => service.advanceStatus(venue.id, order.id, status, cook.id, role, 0);
        for (const [role, status] of [['STAFF','CANCELLED'], ['BAR','VIEWED'], ['STAFF','VIEWED']]) {
            await assert.rejects(change(role, status), e => e.getStatus() === 403);
        }
        await assert.rejects(service.fireCourse(venue.id, order.id, 1, cook.id, 'STAFF'), e => e.getStatus() === 403);
        await change('KITCHEN', 'VIEWED');
    }));
