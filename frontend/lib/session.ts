function key(tableToken: string) {
    return `qr-saas:session:${tableToken}`;
}

export function getSessionToken(tableToken: string): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(key(tableToken));
}

export function setSessionToken(tableToken: string, sessionToken: string) {
    localStorage.setItem(key(tableToken), sessionToken);
}
/** Request headers that carry the guest's visit token. Kept out of URLs so
 * the token doesn't end up in proxy logs or error reports. */
export function sessionHeaders(tableToken: string): Record<string, string> {
    const token = getSessionToken(tableToken);
    return token ? {'X-Table-Session': token} : {};
}
