const DEV_URL = 'http://localhost:3000';

/** Reads a URL setting. Outside production it falls back to the local
 * frontend; in production a missing value stops the app at start-up instead
 * of quietly printing localhost into QR codes, invite emails and Stripe
 * return links. */
export function requiredAppUrl(name: 'PUBLIC_APP_URL' | 'FRONTEND_URL', read: (key: string) => string | undefined = (key) => process.env[key]): string {
    const value = read(name)?.trim();
    if (value) return value.replace(/\/+$/, '');
    if (process.env.NODE_ENV === 'production') {
        throw new Error(`${name} must be set in production.`);
    }
    return DEV_URL;
}
