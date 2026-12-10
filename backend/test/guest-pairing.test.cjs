const {test} = require('node:test');
const assert = require('node:assert/strict');
const {PublicTablesController} = require('../src/tables/tables.controller');
const {TablesService} = require('../src/tables/tables.service');
const {withOrders} = require('./helpers/orders-db.cjs');

test('scanning the permanent QR returns menu information without opening or disclosing a visit', async () => {
    let opens = 0;
    const controller = new PublicTablesController({
        resolveByToken: async () => ({id: 'table', venue: {name: 'Dining Room'}}),
        getOrCreateSession: async () => {opens++; return {sessionToken: 'visit-token'};},
    });
    const menu = await controller.resolve('table-qr');
    assert.equal(menu.venue.name, 'Dining Room');
    assert.equal(opens, 0);
    assert.equal(menu.sessionToken, undefined);
});

test('two guests pair with one sitting and an old code expires on turnover', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, table, venue}) => {
        const service = new TablesService(db);
        const {code} = await service.issuePairingCode(table.id, venue.id);
        const guests = await Promise.all([service.pair(table.token, code), service.pair(table.token, code)]);
        assert.equal(guests[0].sessionToken, guests[1].sessionToken);
        await db.tableSession.updateMany({where: {tableId: table.id}, data: {status: 'CLOSED'}});
        const next = await service.issuePairingCode(table.id, venue.id);
        await assert.rejects(service.pair(table.token, code), err => err.getStatus() === 410);
        assert.notEqual((await service.pair(table.token, next.code)).sessionToken, guests[0].sessionToken);
        await db.tableSession.updateMany({data: {pairingExpiresAt: new Date(0)}});
        await assert.rejects(service.pair(table.token, next.code), err => err.getStatus() === 410);
    }));
