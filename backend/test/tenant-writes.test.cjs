const {test} = require('node:test');
const assert = require('node:assert/strict');
const {TableAssignmentsService} = require('../src/table-assignments/table-assignments.service');
const {TableRequestsService} = require('../src/table-requests/table-requests.service');

test('a claim for a table outside the venue never writes an assignment', async () => {
    const tx = {table: {findFirst: async () => null}, staffTableAssignment: {upsert: async () => 'unexpected claim'}};
    const service = new TableAssignmentsService({withVenueScope: (_, fn) => fn(tx)});
    await assert.rejects(service.claim('A', 'B-table', 'worker'), e => e.getStatus?.() === 404);
});

for (const action of ['acknowledge', 'resolve']) {
    test(action + ' scopes the write to the venue before changing any rows', async () => {
        const tx = {$queryRaw: async () => [], tableRequest: {update: async ({where}) => {
            assert.equal(where.venueId, 'A');
            assert.equal(where.id, 'request');
            return {id: 'request', type: 'CALL_WAITER'};
        }}};
        const service = new TableRequestsService({withVenueScope: (_, fn) => fn(tx)}, {}, {emitTableRequestEvent() {}});
        await service[action]('A', 'request', 'worker');
    });
}
