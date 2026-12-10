const {test} = require('node:test');
const assert = require('node:assert/strict');
const {OrdersService} = require('../src/orders/orders.service');

test('staff creation publishes the rich ticket only after the database commits', async () => {
    let committed = false;
    const table = {id: 'table', venueId: 'venue', isActive: true};
    const item = {id: 'dish', name: 'Soup', isAvailable: true, priceCents: 200, modifierGroups: []};
    const tx = {
        table: {findUnique: async () => table}, menuItem: {findMany: async () => [item]},
        venue: {findUniqueOrThrow: async () => ({taxRatePercent: null})},
        $executeRaw: async () => 1, dailyOrderCounter: {findUniqueOrThrow: async () => ({lastValue: 12})},
        order: {findUnique: async () => null, create: async ({include}) => ({id: 'ticket', table, items: include.items.include ?
            [{menuItem: item, modifiers: []}] : [{menuItemId: item.id}]})}
    };
    const prisma = {withVenueScope: async (_, fn) => { const result = await fn(tx); committed = true; return result; }};
    const events = [];
    const gateway = {emitOrderEvent: (_, event, order) => events.push({event, committed, line: order.items[0]})};
    const service = new OrdersService(prisma, gateway, {getOrCreateSession: async () => ({id: "visit"})}, undefined, undefined, {enqueue: async () => {}});
    await service.placeOrderAsStaff('venue', {tableId: 'table', items: [{menuItemId: 'dish', quantity: 1, modifiers: []}]}, 'staff');
    assert.deepEqual(events, [{event: 'order_created', committed: true, line: {menuItem: item, modifiers: []}}]);
});
