import {createParamDecorator, ExecutionContext} from '@nestjs/common';
import type {Request} from 'express';

/**
 * The guest's visit token. Sent in the `X-Table-Session` header so it never
 * appears in URLs, where proxies, hosting logs and error trackers record it.
 *
 * The `?session=` query parameter is still read as a fallback so guests whose
 * browser has the previous frontend build keep working during a deploy.
 * Remove the fallback once that build is gone.
 */
export const TableSession = createParamDecorator((_data: unknown, ctx: ExecutionContext): string | undefined => {
    const req = ctx.switchToHttp().getRequest<Request>();
    const header = req.headers['x-table-session'];
    if (typeof header === 'string' && header) return header;
    const legacy = req.query?.session;
    return typeof legacy === 'string' && legacy && legacy !== 'null' ? legacy : undefined;
});
