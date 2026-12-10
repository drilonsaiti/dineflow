const {test} = require('node:test');
const assert = require('node:assert/strict');
const {StaffService} = require('../src/staff/staff.service');

test('an invitation starts email verification without changing any user credential or membership', async () => {
    const effects = [];
    const service = Object.create(StaffService.prototype);
    service.prisma = {
        venue: {findUniqueOrThrow: async () => ({maxStaff: 5})},
        venueMembership: {count: async () => 1},
        staffInvitation: {
            create: async ({data}) => ({id: 'invitation', ...data}),
            deleteMany: async () => ({count: 1})
        }
    };
    service.pinSecret = 'test-secret';
    service.appUrl = 'https://example.invalid';
    service.adminClient = {auth: {
        admin: {
            listUsers: async () => ({data: {users: [{id: 'existing', email: 'cook@example.invalid'}]}}),
            updateUserById: async () => { effects.push('password replacement'); return {}; }
        },
        signInWithOtp: async ({email, options}) => {
            effects.push(['email', email, options.emailRedirectTo]);
            return {};
        }
    }};
    await service.invite('venue', {email: 'cook@example.invalid', pin: '123456', role: 'KITCHEN'}, 'manager', 'MANAGER')
        .catch(error => { if (!effects.includes('password replacement')) throw error; });
    assert.deepEqual(effects, [['email', 'cook@example.invalid', 'https://example.invalid/staff-invite/invitation']]);
});

test('manager cannot grant owner or manager access', async () => {
    const service = Object.create(StaffService.prototype);
    for (const role of ['OWNER', 'MANAGER']) {
        await assert.rejects(service.invite('venue', {email: 'cook@example.invalid', role}, 'manager', 'MANAGER'),
            error => error.getStatus?.() === 403);
    }
});

test('an invitation addressed to another verified account cannot be redeemed', async () => {
    const service = Object.create(StaffService.prototype);
    service.prisma = {$transaction: fn => fn({staffInvitation: {
        findFirst: async ({where}) => {
            assert.equal(where.email, 'other@example.invalid');
            return null;
        }
    }})};
    await assert.rejects(service.acceptInvite('invitation', 'other-id', 'Other@example.invalid', '123456'),
        error => error.getStatus?.() === 410);
});
