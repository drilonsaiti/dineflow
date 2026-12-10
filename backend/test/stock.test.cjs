const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');

test('repeated lines and competing checkouts conserve the last portion', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, line, place, item}) => {
        await assert.rejects(place([line, {...line, note: 'No salt'}]), /no longer available/);
        assert.equal(await db.order.count(), 0);
        const results = await Promise.allSettled([place(), place()]);
        assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
        const stored = await db.menuItem.findUniqueOrThrow({where: {id: item.id}});
        assert.equal(stored.stockCount, 0);
        assert.equal(stored.isAvailable, false);
        assert.equal(await db.order.count(), 1);
    }));

test('return only recorded reservations on a cancellation before first preparation', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, place, venue, cook, service, item}) => {
        const change = (id, status, revision) => service.advanceStatus(venue.id, id, status, cook.id, 'MANAGER', revision);
        const early = await place();
        await change(early.id, 'CANCELLED', 0);
        await Promise.allSettled([change(early.id, 'CANCELLED', 0)]);
        const stock = () => db.menuItem.findUniqueOrThrow({where: {id: item.id}});
        assert.equal((await stock()).stockCount, 1);
        assert.equal((await stock()).isAvailable, true);
        const late = await place();
        for (const [revision, state] of ['VIEWED', 'PREPARING', 'VIEWED', 'CANCELLED'].entries()) {
            await change(late.id, state, revision);
        }
        assert.equal((await stock()).stockCount, 0);
    }));
