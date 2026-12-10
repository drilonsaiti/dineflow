const {test} = require('node:test');
const assert = require('node:assert/strict');
const {AnalyticsService} = require('../src/analytics/analytics.service');

test('sales export quotes every text field, preserves newlines and marks spreadsheet literals', async () => {
    const row = {dailyNumber: 12, createdAt: new Date('2026-03-01T12:00:00Z'), table: {label: 'Patio, "North"'},
        status: 'SERVED', items: [{quantity: 2, menuItem: {name: 'Soup, small'}}], totalCents: 1234, currency: 'EUR', customerName: ' =sample\nGuest'};
    const service = new AnalyticsService({
        venue: {findUniqueOrThrow: async () => ({analyticsHistoryDays: 100})},
        withVenueScope: (_, fn) => fn({order: {findMany: async () => [row]}}),
    });
    const csv = await service.exportOrdersCsv('fixture');
    assert.ok(csv.includes('"Total (EUR)"'));
    assert.ok(csv.endsWith('12,"2026-03-01T12:00:00.000Z","Patio, ""North""","SERVED","2x Soup, small",12.34,"\' =sample\nGuest"'));
});
