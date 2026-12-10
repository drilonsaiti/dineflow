const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');

test('checkout enforces group cardinality, discounts, quantity limits and service windows', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, place, item, line}) => {
        await db.menuItem.update({where: {id: item.id}, data: {stockCount: null}});
        const group = await db.modifierGroup.create({data: {menuItemId: item.id, name: 'Size', isRequired: true, maxSelect: 1,
            options: {create: [{name: 'Small', priceDeltaCents: -20}, {name: 'Large', priceDeltaCents: 40}]}}, include: {options: true}});
        const modifiers = group.options.map(option => ({modifierOptionId: option.id}));
        await assert.rejects(place(), /Size/);
        await assert.rejects(place([{...line, modifiers}]), /Size/);
        await assert.rejects(place([{...line, modifiers: [modifiers[0], modifiers[0]]}]), /duplicate/i);
        const chosen = {...line, modifiers: [modifiers[0]]};
        await assert.rejects(place([{...chosen, quantity: 2000000000}]), /quantity/i);
        const allowed = await place([chosen]);
        assert.equal(allowed.totalCents, 200 + group.options[0].priceDeltaCents);
        await db.modifierOption.update({where: {id: modifiers[0].modifierOptionId}, data: {priceDeltaCents: -201}});
        await assert.rejects(place([chosen]), /price/i);
        await db.menuItem.update({where: {id: item.id}, data: {takeawayOnly: true}});
        await assert.rejects(place([chosen]), /no longer available/i);
    }));

test('venue-local hours handle overnight service and daylight saving', () => {
    const {availableAt} = require('../src/menu/order-selection');
    const windowAt = date => availableAt('22:00', '02:00', 'Europe/Skopje', new Date(date));
    assert.equal(windowAt('2026-06-01T20:30:00Z'), true);
    assert.equal(windowAt('2026-06-01T01:00:00Z'), false);
    assert.equal(windowAt('2026-12-01T01:00:00Z'), true);
});
