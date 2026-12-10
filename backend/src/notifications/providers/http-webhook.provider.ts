import {Injectable} from '@nestjs/common';
import {request} from 'node:https';
import {WebhookProvider} from '../notification-provider.interface';
import {webhookDestination} from './webhook-destination';

@Injectable()
export class HttpWebhookProvider implements WebhookProvider {
    async post(input: string, payload: unknown): Promise<{ok: boolean; detail?: string}> {
        try {
            const {url, address} = webhookDestination(input);
            const body = JSON.stringify(payload);
            return await new Promise((resolve, reject) => {
                const req = request({
                    hostname: address, port: 443, servername: url.hostname, path: url.pathname + url.search,
                    method: 'POST', agent: false, signal: AbortSignal.timeout(3000),
                    headers: {Host: url.hostname, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body)},
                }, res => {
                    const code = res.statusCode ?? 0;
                    res.destroy();
                    resolve(code >= 200 && code < 300 ? {ok: true} : {ok: false, detail: `Webhook returned ${code}`});
                });
                req.once('error', reject);
                req.end(body);
            });
        } catch {
            return {ok: false, detail: 'Webhook destination unavailable or unapproved'};
        }
    }
}
