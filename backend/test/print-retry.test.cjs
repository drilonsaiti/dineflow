const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
test('a failed print job is visible and can be explicitly retried once', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({venue, place, service}) => {
        const agent=service.printer;
        const {token}=await agent.rotate(venue.id);
        await place();
        const job=await agent.claim(token);
        await agent.complete(token,job.id,'FAILED');
        assert.equal((await agent.attention(venue.id))[0].id,job.id);
        await agent.retry(venue.id,job.id);
        assert.equal((await agent.claim(token)).id,job.id);
        await agent.complete(token,job.id,'PRINTED');
        await assert.rejects(agent.retry(venue.id,job.id));
    }));
