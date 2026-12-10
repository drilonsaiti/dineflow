const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');

test('competing kitchen actions on one revision write exactly one history entry', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, place, venue, cook, service, events}) => {
        const order = await place();
        await db.order.update({where: {id: order.id}, data: {status: 'READY'}});
        await db.orderItem.updateMany({where:{orderId:order.id},data:{completedAt:new Date()}});
        const change = status => service.advanceStatus(venue.id, order.id, status, cook.id, 'MANAGER', 0);
        const result = await Promise.allSettled([change('SERVED'), change('PREPARING')]);
        assert.equal(result.filter(response => response.status === 'fulfilled').length, 1);
        assert.equal(result.find(response => response.status === 'rejected').reason.getStatus(), 409);
        const stored = await db.order.findUniqueOrThrow({where: {id: order.id}});
        assert.equal(stored.version, 1);
        await change(stored.status);
        assert.equal(await db.orderStatusEvent.count({where: {orderId: order.id}}), 2);
        assert.equal(events.filter(event => event[1] === 'order_updated').length, 1);
    }));
