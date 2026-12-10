import {BlockList, isIPv4} from 'node:net';
import {BadRequestException} from '@nestjs/common';

const reserved = new BlockList();
for (const [network, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
    ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) reserved.addSubnet(network, bits, 'ipv4');

export function webhookDestination(input: string) {
    try {
        const url = new URL(input);
        const pins = JSON.parse(process.env.WEBHOOK_DESTINATIONS_JSON || '{}');
        const address = pins[url.hostname];
        if (url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
            Object.prototype.hasOwnProperty.call(pins, url.hostname) && typeof address === 'string' && isIPv4(address) &&
            !isIPv4(url.hostname) && !reserved.check(address, 'ipv4')) return {url, address};
    } catch { /* Report one destination error without exposing the secret URL. */ }
    throw new BadRequestException('This webhook host needs an approved public HTTPS destination.');
}
