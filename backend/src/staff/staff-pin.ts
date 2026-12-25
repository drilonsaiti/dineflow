import {createHmac} from 'crypto';

/** Format for any PIN being set from now on. Login still accepts 4-6 digits. */
export const NEW_PIN_PATTERN = /^\d{6}$/;

/** Supabase requires passwords to be at least six characters. Derive a strong,
 * stable internal password from a staff PIN so the employee can still use a
 * short numeric PIN at the sign-in screen. The derivation key never leaves the
 * backend. */
export function staffPinPassword(email: string, pin: string, secret: string): string {
    const digest = createHmac('sha256', secret)
        .update(`dineflow-staff-pin:v1:${email.trim().toLowerCase()}:${pin}`)
        .digest('hex');
    return `Df!${digest}aA9`;
}
