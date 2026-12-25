import {Injectable} from '@nestjs/common';
import {PassportStrategy} from '@nestjs/passport';
import {ExtractJwt, Strategy} from 'passport-jwt';
import {ConfigService} from '@nestjs/config';
import {passportJwtSecret} from 'jwks-rsa';
import {PrismaService} from '../prisma/prisma.service';

const SYNC_TTL_MS = 10 * 60_000;
const SYNC_CACHE_LIMIT = 10_000;
const recentlySynced = new Map<string, {email: string; until: number}>();

export interface SupabaseJwtPayload {
    sub: string;
    email: string;

    [key: string]: unknown;
}

export interface AuthenticatedUser {
    id: string;
    email: string;
}

/**
 * Verifies the Supabase-issued JWT against Supabase's published JWKS
 * (asymmetric ES256/RS256 — the current default signing scheme for new
 * Supabase projects, superseding the old shared-secret HS256 approach).
 * Keys are fetched by `kid` from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`
 * and cached, so there's no static secret to rotate or leak on our side.
 */
@Injectable()
export class SupabaseJwtStrategy extends PassportStrategy(Strategy, 'supabase-jwt') {
    constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        const supabaseUrl = config.getOrThrow<string>('SUPABASE_URL');

        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            issuer: supabaseUrl + '/auth/v1',
            audience: 'authenticated',
            algorithms: ['ES256', 'RS256'],
            secretOrKeyProvider: passportJwtSecret({
                cache: true,
                rateLimit: true,
                jwksRequestsPerMinute: 5,
                jwksUri: `${supabaseUrl}/auth/v1/.well-known/jwks.json`,
            }),
        });
    }

    async validate(payload: SupabaseJwtPayload): Promise<AuthenticatedUser> {
        // Keep our User row in step with Supabase, but write only when this
        // process hasn't recently confirmed the same id and email, instead of
        // on every request.
        if (recentlySynced.get(payload.sub)?.email !== payload.email || Date.now() > (recentlySynced.get(payload.sub)?.until ?? 0)) {
            await this.prisma.user.upsert({
                where: {id: payload.sub},
                update: {email: payload.email},
                create: {id: payload.sub, email: payload.email},
            });
            if (recentlySynced.size >= SYNC_CACHE_LIMIT) recentlySynced.delete(recentlySynced.keys().next().value!);
            recentlySynced.set(payload.sub, {email: payload.email, until: Date.now() + SYNC_TTL_MS});
        }
        return {id: payload.sub, email: payload.email};
    }
}