const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const {createServer} = require('node:http');
const {once} = require('node:events');
const {resolve} = require('node:path');
const backend = createRequire(resolve(__dirname, '../backend/package.json'));
const frontend = createRequire(resolve(__dirname, '../frontend/package.json'));

test('release dependencies handle a multipart upload, ZIP output and a websocket acknowledgement', {timeout: 15000}, async () => {
    const app = backend('express')();
    const upload = backend('multer')({limits: {fileSize: 1024}});
    app.post('/upload', upload.single('file'), (req, res) => res.send(String(req.file.size)));
    const server = createServer(app);
    const io = new (backend('socket.io').Server)(server);
    io.on('connection', socket => socket.on('ticket', (id, ack) => ack(id)));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const client = frontend('socket.io-client').io(origin, {transports: ['websocket'], reconnection: false, autoConnect: false});
    try {
        const connected = once(client, 'connect');
        client.connect();
        await connected;
        assert.equal(await client.timeout(2000).emitWithAck('ticket', 'sample'), 'sample');
        const form = new FormData();
        form.append('file', new Blob(['menu']), 'menu.txt');
        const response = await fetch(origin + '/upload', {method: 'POST', body: form});
        assert.equal(response.status, 200);
        assert.equal(await response.text(), '4');

        const archive = backend('archiver')('zip');
        const chunks = [];
        archive.on('data', chunk => chunks.push(chunk));
        const finished = once(archive, 'end');
        archive.append('sample ticket', {name: 'ticket.txt'});
        await archive.finalize();
        await finished;
        assert.equal(Buffer.concat(chunks).readUInt32LE(0), 0x04034b50);
    } finally {
        client.close();
        await io.close();
    }
});
