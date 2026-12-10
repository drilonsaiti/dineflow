const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {withOrders} = require('./helpers/orders-db.cjs');
const {TableCartService} = require('../src/table-cart/table-cart.service');

test('a lost staff response can be replayed without a second ticket', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, table, venue, item, service, cook, events, line}) => {
        await db.menuItem.update({where: {id: item.id}, data: {stockCount: null}});
        const dto = {tableId: table.id, items: [line], checkoutKey: randomUUID()};
        const send = payload => service.placeOrderAsStaff(venue.id, payload, cook.id);
        const [first, second] = await Promise.all([send(dto), send(dto)]);
        assert.equal(first.id, second.id);
        await assert.rejects(send({...dto, note: 'Different instructions'}), e => e.getStatus() === 409);
        assert.equal(events.length, 1);
    }));

test('competing guest checkouts consume one snapshot and preserve a later round', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, table, venue, item, service, events}) => {
        await db.menuItem.update({where: {id: item.id}, data: {stockCount: null}});
        const tables = service.tablesService;
        const visit = await tables.getOrCreateSession(table.id, venue.id);
        const cart = new TableCartService(db, tables);
        const common = {tableToken: table.token, sessionToken: visit.sessionToken};
        const add = () => cart.add({...common, menuItemId: item.id, quantity: 1, modifierOptionIds: []});
        await add();
        const [line] = await cart.list(table.token, visit.sessionToken);
        const submit = {...common, checkoutKey: randomUUID(), cartVersion: line.cartVersion};
        service.printer = {printOrderTicket: async () => {}};
        const first = await service.placeOrder(submit);
        await add();
        assert.equal((await service.placeOrder(submit)).id, first.id);
        await assert.rejects(service.placeOrder({...submit, checkoutKey: randomUUID()}), e => e.getStatus() === 409);
        assert.equal((await cart.list(table.token, visit.sessionToken)).length, 1);
        assert.equal(events.length, 1);
    }));
