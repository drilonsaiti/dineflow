import {createHash} from 'node:crypto';
import type {ExecutionContext} from '@nestjs/common';
import type {Request} from 'express';
import {IS_PUBLIC_KEY} from '../auth/public.decorator';

const short = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32);

function header(req: Request, name: string): string | undefined {
    const value = req.headers[name];
    return typeof value === 'string' && value ? value : undefined;
}

/** The address the request came from. Correct only when `trust proxy` is set
 * to the real number of proxy hops (see TRUST_PROXY_HOPS in main.ts). */
export function clientIp(req: Request): string {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
}

/**
 * Who a request counts against for rate limiting.
 *
 * A restaurant's guests, staff and printer usually share one public IP (the
 * venue Wi-Fi), so limiting by IP alone makes a busy dining room throttle
 * itself. The caller is therefore identified by what the ROUTE checks, never
 * by whichever header happens to be present. A header the route ignores is
 * free to invent, and trusting it would give an attacker a fresh allowance on
 * every request:
 * - routes that need sign-in: per sign-in token,
 * - public guest routes (/public/...): per (IP, table token),
 * - the printer agent (/printer-agent/...): per printer credential,
 * - every other public route (PIN sign-in, PIN set-up, webhooks): per IP.
 * The separate "ip" throttler in AppModule caps each IP overall, which bounds
 * callers who invent table tokens or sign-in tokens.
 */
export function throttleTracker(req: Request, isPublicRoute: boolean): string {
    const ip = clientIp(req);
    if (!isPublicRoute) {
        const auth = header(req, 'authorization');
        return auth?.startsWith('Bearer ') ? 'user:' + short(auth.slice(7)) : 'ip:' + ip;
    }

    const path = (req.originalUrl ?? req.url ?? '').split('?')[0].toLowerCase();
    if (path.startsWith('/public/')) {
        const params = (req.params ?? {}) as Record<string, unknown>;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const query = (req.query ?? {}) as Record<string, unknown>;
        const table = [params.token, body.tableToken, query.table].find((v): v is string => typeof v === 'string' && v.length > 0);
        if (table) return `table:${ip}:${short(table)}`;
    } else if (path.startsWith('/printer-agent/')) {
        const printer = header(req, 'x-printer-token');
        if (printer) return 'printer:' + short(printer);
    }
    return 'ip:' + ip;
}

/** True when the route (or its controller) carries @Public(). */
export function isPublicRoute(context: ExecutionContext): boolean {
    return Boolean(Reflect.getMetadata(IS_PUBLIC_KEY, context.getHandler()) ?? Reflect.getMetadata(IS_PUBLIC_KEY, context.getClass()));
}
