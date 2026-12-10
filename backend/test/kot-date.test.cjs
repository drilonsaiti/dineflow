const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
test('KOT number belongs to the venue-local calendar date', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, venue, place}) => {
        await db.venue.update({where:{id:venue.id},data:{timezone:'Pacific/Kiritimati'}});
        const ticket=await place();
        const civil=new Intl.DateTimeFormat('sv-SE',{timeZone:'Pacific/Kiritimati',year:'numeric',month:'2-digit',day:'2-digit'}).format(ticket.createdAt);
        assert.equal(ticket.businessDate?.toISOString().slice(0,10),civil);
    }));

test('local midnight spans 23 and 25 hours at the venue DST boundaries', () => {
    const {localMidnight} = require('../src/common/venue-day');
    const duration = date => {
        const start = new Date(date);
        return (+localMidnight(new Date(+start + 86400000), 'Europe/Skopje') - +localMidnight(start, 'Europe/Skopje')) / 3600000;
    };
    assert.equal(duration('2026-03-29'), 23);
    assert.equal(duration('2026-10-25'), 25);
});
