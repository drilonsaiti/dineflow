import {connect} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

const api = new URL(process.env.DINEFLOW_API_URL);
const token = process.env.DINEFLOW_PRINTER_TOKEN;
const host = process.env.PRINTER_HOST;
const port = Number(process.env.PRINTER_PORT || 9100);
if (api.protocol !== 'https:' && !(api.protocol === 'http:' && api.hostname === '127.0.0.1')) throw new Error('Configure HTTPS for the API.');
if (!token || !host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Configure the printer token, host and port.');

async function post(path, body = {}) {
    const response = await fetch(new URL(path, api), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: {'Content-Type': 'application/json', 'X-Printer-Token': token}, body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('API returned HTTP ' + response.status);
    return response.json();
}

function print(job) {
    const clean = input => String(input ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
    const lines = [`KOT #${job.orderNumber}   ${clean(job.table)}`, ''];
    if (job.note) lines.push(clean(job.note));
    for (const item of job.items) {
        lines.push(`${item.quantity}x ${clean(item.name)}`, ...item.modifiers.map(m => '  ' + clean(m)));
        if (item.note) lines.push('  ' + clean(item.note));
    }
    return new Promise((resolve, reject) => {
        const socket = connect({host, port}, () => socket.end(lines.join('\n') + '\n\n\n'));
        socket.setTimeout(5000, () => socket.destroy(new Error('Printer timed out')));
        socket.once('error', reject);
        socket.once('close', hadError => { if (!hadError) resolve(); });
    });
}

for (;;) {
    let printed = false;
    try {
        const {job} = await post('/printer-agent/claim');
        printed = Boolean(job);
        if (job) {
            let status = 'PRINTED';
            try { await print(job); }
            catch { status = 'FAILED'; }
            // Retry the receipt without sending the ticket to the printer a second time.
            for (;;) {
                try { await post(`/printer-agent/jobs/${job.id}/result`, {status}); break; }
                catch (err) { console.error('Print receipt pending:', err.message); await delay(5000); }
            }
        }
    } catch (err) { console.error('Print queue unavailable:', err.message); await delay(10000); continue; }
    // After a ticket, check straight away for the next one so a rush prints
    // without a 2.5s gap per ticket. After an error, wait longer (above).
    if (!printed) await delay(2500);
}
