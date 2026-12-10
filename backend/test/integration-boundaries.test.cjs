const {test} = require('node:test');
const assert = require('node:assert/strict');
const {HttpWebhookProvider} = require('../src/notifications/providers/http-webhook.provider');
const {withOrders} = require('./helpers/orders-db.cjs');
const {PrinterService} = require('../src/printer/printer.service');

test('unconfigured webhook destinations are refused before any transport call', async () => {
    let calls = 0;
    const original = global.fetch;
    global.fetch = async () => {calls++; return {ok: true};};
    try {
        const outcome = await new HttpWebhookProvider().post('https://unconfigured.example.invalid/notifications', {});
        assert.equal(calls, 0);
        assert.equal(outcome.ok, false);
    } finally {global.fetch = original;}
});

test('approved HTTPS is pinned at connection and a redirect is returned as a failure', async () => {
    const https = require('node:https');
    const {EventEmitter} = require('node:events');
    const original = https.request;
    const previous = process.env.WEBHOOK_DESTINATIONS_JSON;
    process.env.WEBHOOK_DESTINATIONS_JSON = JSON.stringify({'hooks.example.invalid': '8.8.8.8'});
    let code = 204;
    let calls = 0;
    https.request = (options, callback) => {
        assert.equal(options.hostname, '8.8.8.8');
        assert.equal(options.servername, 'hooks.example.invalid');
        assert.ok(options.signal);
        calls++;
        const req = new EventEmitter();
        req.end = () => callback({statusCode: code, destroy() {}});
        return req;
    };
    try {
        const provider = new HttpWebhookProvider();
        assert.equal((await provider.post('https://hooks.example.invalid/event', {})).ok, true);
        code = 302;
        assert.equal((await provider.post('https://hooks.example.invalid/event', {})).ok, false);
        assert.equal(calls, 2);
    } finally {
        https.request = original;
        if (previous === undefined) delete process.env.WEBHOOK_DESTINATIONS_JSON;
        else process.env.WEBHOOK_DESTINATIONS_JSON = previous;
    }
});

test('only the venue agent can claim a committed print job and each job is claimed once', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, venue, place, service}) => {
        const printer = new PrinterService(db);
        service.printer = printer;
        const {token} = await printer.rotate(venue.id);
        await place();
        await assert.rejects(printer.claim('unauthorized'), err => err.getStatus() === 401);
        const results = await Promise.all([printer.claim(token), printer.claim(token)]);
        const jobs = results.filter(Boolean);
        assert.equal(jobs.length, 1);
        assert.equal(jobs[0].items[0].name, 'Soup');
        await printer.complete(token, jobs[0].id, 'PRINTED');
        assert.equal(await printer.claim(token), null);
        await printer.rotate(venue.id);
        await assert.rejects(printer.claim(token), err => err.getStatus() === 401);
    }));
