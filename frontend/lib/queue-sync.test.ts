import {EventEmitter} from 'node:events';
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {subscribeQueue} from './queue-sync';

test('the board waits for room acknowledgement and reconciles events received during a snapshot', async () => {
    const socket = Object.assign(new EventEmitter(), {connected: true});
    const status: boolean[] = [];
    let complete!: () => void;
    let reads = 0;
    let alerts = 0;
    const stop = subscribeQueue(socket, {venueId: 'v', station: 'Bar'}, async () => {}, async () => {
        if (++reads === 1) await new Promise<void>(resolve => {complete = resolve;});
        return {isSuccess: true};
    }, state => status.push(state), () => {alerts++;});
    socket.emit('joined_venue', {venueId: 'v', station: 'Kitchen'});
    assert.equal(reads, 0);
    socket.emit('joined_venue', {venueId: 'v', station: 'Bar'});
    socket.emit('order_updated', {venueId:'v',id:'ticket',version:0});
    socket.emit('order_updated', {venueId:'v',id:'ticket',version:-1,status:'READY',tableId:'table'});
    assert.equal(alerts, 0, 'invalid notices must not sound an alert');
    const event = {venueId: 'v', id: 'ticket', version: 2, status: 'READY', tableId: 'table'};
    socket.emit('order_updated', event);
    socket.emit('order_updated', event);
    assert.ok(!status.includes(true));
    complete();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(reads, 2);
    assert.equal(alerts, 1);
    assert.equal(status.at(-1), true);
    socket.emit('disconnect');
    assert.equal(status.at(-1), false);
    stop();
});
