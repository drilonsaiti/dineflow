const {test} = require('node:test');
const assert = require('node:assert/strict');
const {OrdersService} = require('../src/orders/orders.service');

test('the active board receives ticket 125 and only the selected station lines', async () => {
    const source = Array.from({length: 125}, (_, id) => ({id, items: [{station: 'Bar'}, {station: 'Kitchen'}]}));
    const service = new OrdersService({withVenueScope: async (_, fn) => fn({order: {findMany: async options => {
        const station = options.include.items.where?.menuItem?.category?.station;
        return source.slice(0, options.take ?? source.length).map(o => ({id: o.id, items: o.items.filter(i => !station || i.station === station)}));
    }}})});
    const tickets = await service.listForVenue('venue', 'Bar');
    assert.equal(tickets.length, 125);
    assert.ok(tickets.every(order => order.items.every(line => line.station === 'Bar')));
});
