// Unit tests for the security, bug and performance fixes from the December
// 2026 review. They use stubs instead of a database, so they run everywhere;
// the database-backed suites cover the same services end to end.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {StaffService, assertCanRemove} = require('../src/staff/staff.service');
const {StaffAuthController} = require('../src/staff/staff-auth.controller');
const {TablesService} = require('../src/tables/tables.service');
const {StorageService} = require('../src/storage/storage.service');
const {throttleTracker} = require('../src/common/throttle-tracker');
const {menuLanguage} = require('../src/menu/menu-languages');
const {requiredAppUrl} = require('../src/common/app-urls');

const config = {getOrThrow: () => 'https://example.invalid', get: () => undefined};
const status = (code) => (error) => error.getStatus?.() === code;

test('managers cannot remove owners or other managers; owners can remove anyone', () => {
    for (const target of ['OWNER', 'MANAGER']) assert.throws(() => assertCanRemove('MANAGER', target), status(403));
    for (const target of ['STAFF', 'KITCHEN', 'BAR']) assert.doesNotThrow(() => assertCanRemove('MANAGER', target));
    for (const target of ['OWNER', 'MANAGER', 'STAFF']) assert.doesNotThrow(() => assertCanRemove('OWNER', target));
    for (const actor of ['STAFF', 'KITCHEN', 'BAR']) assert.throws(() => assertCanRemove(actor, 'STAFF'), status(403));
});

function staffServiceWith({targetRole, owners = 1}) {
    const calls = [];
    const tx = {
        $queryRaw: async () => [],
        venueMembership: {
            findUnique: async () => (targetRole ? {role: targetRole} : null),
            count: async () => owners,
            delete: async (args) => { calls.push('delete'); return args; },
        },
        staffTableAssignment: {deleteMany: async () => { calls.push('release-tables'); }},
    };
    const prisma = {withVenueScope: (_venueId, work) => work(tx)};
    return {service: new StaffService(prisma, config), calls};
}

test('removing staff checks the target role and keeps the last owner', async () => {
    const venue = '00000000-0000-4000-8000-000000000001';
    const user = '00000000-0000-4000-8000-000000000002';
    const actor = '00000000-0000-4000-8000-000000000003';

    let {service, calls} = staffServiceWith({targetRole: 'OWNER', owners: 2});
    await assert.rejects(service.remove(venue, user, actor, 'MANAGER'), status(403));
    assert.deepEqual(calls, []);

    ({service, calls} = staffServiceWith({targetRole: 'OWNER', owners: 1}));
    await assert.rejects(service.remove(venue, user, actor, 'OWNER'), status(400));
    assert.deepEqual(calls, []);

    ({service, calls} = staffServiceWith({targetRole: null}));
    await assert.rejects(service.remove(venue, user, actor, 'OWNER'), status(404));

    ({service, calls} = staffServiceWith({targetRole: 'STAFF'}));
    await service.remove(venue, user, actor, 'MANAGER');
    assert.deepEqual(calls, ['release-tables', 'delete']);
});

test('PIN sign-in refuses owner accounts with the same message as a wrong PIN', async () => {
    const tx = {
        $queryRaw: async () => [],
        staffLoginAttempt: {count: async () => 0, create: async () => ({id: 'attempt'})},
    };
    const prisma = {...tx, $transaction: (fn) => fn(tx), venueMembership: {count: async ({where}) => (where.role === 'OWNER' ? 1 : 0)}};
    const controller = new StaffAuthController(prisma, {getOrThrow: () => 'secret', get: () => undefined});
    controller.authClient = () => { throw new Error('Supabase must not be called for an owner'); };
    await assert.rejects(controller.login({email: 'owner@example.invalid', pin: '123456'}, {ip: '203.0.113.9'}),
        (error) => error.getStatus() === 400 && error.message === 'Email or PIN not recognized.');
});

test('PIN sign-in locks an account after 20 failures from all sources', async () => {
    const tx = {
        $queryRaw: async () => [],
        staffLoginAttempt: {count: async ({where}) => (where.sourceKey ? 0 : 20), create: async () => ({id: 'attempt'})},
    };
    const controller = new StaffAuthController({...tx, $transaction: (fn) => fn(tx)}, {getOrThrow: () => 'secret', get: () => undefined});
    await assert.rejects(controller.login({email: 'cook@example.invalid', pin: '123456'}, {ip: '203.0.113.9'}), status(429));
});

test('reactivating a table respects the plan limit', async () => {
    const venueId = '00000000-0000-4000-8000-000000000001';
    let updated = false;
    const tx = {
        $queryRaw: async () => [],
        table: {
            findUnique: async () => ({id: 't1', venueId, isActive: false}),
            count: async () => 5,
            update: async () => { updated = true; },
        },
        venue: {findUniqueOrThrow: async () => ({plan: 'FREE', maxTables: 5})},
    };
    const service = new TablesService({withVenueScope: (_id, work) => work(tx)}, {get: () => undefined});
    await assert.rejects(service.reactivateTable(venueId, 't1'), status(400));
    assert.equal(updated, false);

    tx.table.count = async () => 4;
    await service.reactivateTable(venueId, 't1');
    assert.equal(updated, true);
});

test('rate-limit keys separate staff, printers and tables sharing one IP', () => {
    const at = (originalUrl, rest = {}) => ({ip: '198.51.100.7', headers: {}, params: {}, body: {}, query: {}, originalUrl, ...rest});
    const staffA = throttleTracker(at('/venues/v/orders', {headers: {authorization: 'Bearer token-a'}}), false);
    const staffB = throttleTracker(at('/venues/v/orders', {headers: {authorization: 'Bearer token-b'}}), false);
    const printer = throttleTracker(at('/printer-agent/claim', {headers: {'x-printer-token': 'p'}}), true);
    const table1 = throttleTracker(at('/public/tables/table-1', {params: {token: 'table-1'}}), true);
    const table2 = throttleTracker(at('/public/orders', {body: {tableToken: 'table-2'}}), true);
    const anonymous = throttleTracker(at('/auth/staff-login'), true);
    assert.equal(new Set([staffA, staffB, printer, table1, table2, anonymous]).size, 6);
    assert.equal(anonymous, 'ip:198.51.100.7');
    assert.ok(!staffA.includes('token-a'), 'raw tokens must not be stored as keys');
});

test('headers and parameters a public route ignores cannot buy a new rate-limit allowance', () => {
    const spoof = {headers: {authorization: 'Bearer made-up', 'x-printer-token': 'made-up'}, query: {table: 'made-up'}, body: {tableToken: 'made-up'}, params: {}};
    for (const url of ['/auth/staff-login', '/auth/staff-login/enroll?table=made-up', '/billing/webhook']) {
        assert.equal(throttleTracker({ip: '198.51.100.7', originalUrl: url, ...spoof}, true), 'ip:198.51.100.7');
    }
    const pair = {ip: '198.51.100.7', originalUrl: '/public/tables/real/pair', headers: {}, query: {}, body: {}, params: {token: 'real'}};
    assert.equal(throttleTracker({...pair, ...spoof, params: pair.params}, true), throttleTracker(pair, true));
});

test('only known menu languages reach the cache key', () => {
    assert.equal(menuLanguage('MK'), 'mk');
    assert.equal(menuLanguage('al'), 'al');
    for (const value of ['xx', '__proto__', 'a'.repeat(500), undefined, ['mk']]) assert.equal(menuLanguage(value), undefined);
});

test('public URLs are required in production', () => {
    const previous = process.env.NODE_ENV;
    try {
        process.env.NODE_ENV = 'production';
        assert.throws(() => requiredAppUrl('PUBLIC_APP_URL', () => undefined), /PUBLIC_APP_URL must be set/);
        assert.equal(requiredAppUrl('PUBLIC_APP_URL', () => 'https://app.example.com/'), 'https://app.example.com');
        process.env.NODE_ENV = 'development';
        assert.equal(requiredAppUrl('FRONTEND_URL', () => undefined), 'http://localhost:3000');
    } finally {
        process.env.NODE_ENV = previous;
    }
});

test('uploads are decoded, resized to WebP, and non-images are refused with a 415', async () => {
    const storage = new StorageService(config);
    const photo = await sharp({create: {width: 3000, height: 2000, channels: 3, background: '#c5ef7c'}}).jpeg().toBuffer();
    const stored = await storage.normalize(photo);
    const meta = await sharp(stored).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(Math.max(meta.width, meta.height), 1200);

    await assert.rejects(storage.normalize(Buffer.from('<html><script>alert(1)</script></html>')), status(415));
    const gif = await sharp({create: {width: 10, height: 10, channels: 3, background: '#000'}}).gif().toBuffer();
    await assert.rejects(storage.normalize(gif), status(415));
});
