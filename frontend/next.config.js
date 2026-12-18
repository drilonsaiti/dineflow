const createNextIntlPlugin = require('next-intl/plugin');
const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const isDev = process.env.NODE_ENV !== 'production';

/** Origin of a configured URL, plus its WebSocket form (Socket.IO and
 * Supabase realtime upgrade from https: to wss:). */
function originsOf(value) {
    if (!value) return [];
    try {
        const url = new URL(value);
        const socket = url.protocol === 'https:' ? 'wss:' : 'ws:';
        return [url.origin, `${socket}//${url.host}`];
    } catch {
        return [];
    }
}

const connectSources = [
    "'self'",
    ...originsOf(process.env.NEXT_PUBLIC_API_URL),
    ...originsOf(process.env.NEXT_PUBLIC_SOCKET_URL),
    ...originsOf(process.env.NEXT_PUBLIC_SUPABASE_URL),
    'https://*.ingest.sentry.io',
    'https://*.ingest.us.sentry.io',
    'https://*.ingest.de.sentry.io',
];

/**
 * Content Security Policy. Its main jobs here:
 * - frame-ancestors: no other site can frame the admin pages (clickjacking),
 * - connect-src: if a script were ever injected, it could only talk to our
 *   API, Supabase and Sentry, not send sign-in tokens elsewhere,
 * - object-src/base-uri: close common injection tricks.
 * Inline scripts stay allowed because Next.js and the theme script in
 * app/layout.tsx use them; moving to nonces would tighten script-src further.
 */
const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.supabase.co",
    `connect-src ${[...new Set(connectSources)].join(' ')}${isDev ? ' ws: http://localhost:*' : ''}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
    {key: 'Content-Security-Policy', value: contentSecurityPolicy},
    {key: 'X-Frame-Options', value: 'DENY'},
    {key: 'X-Content-Type-Options', value: 'nosniff'},
    {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
    // Guests may share their location to flag remote orders; nothing needs the
    // camera or microphone.
    {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()'},
];

/** Changes on every build, so the service worker can drop old cached pages
 * after a deploy (see public/sw.js and lib/registerSW.ts). */
const buildId = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || String(Date.now());

/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        remotePatterns: [{ protocol: 'https', hostname: '**.supabase.co' }],
    },
    env: {
        NEXT_PUBLIC_BUILD_ID: buildId,
    },
    async headers() {
        return [
            {source: '/:path*', headers: securityHeaders},
            // The service worker must never be served from a stale HTTP cache,
            // or browsers keep running the old one after a deploy.
            {source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-cache'}]},
        ];
    },
};

module.exports = withNextIntl(nextConfig);
