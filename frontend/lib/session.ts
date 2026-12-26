function key(tableToken: string) {
    return `qr-saas:session:${tableToken}`;
}

export function guestNameKey(tableToken: string) {
    return `qr-saas:guest-name:${tableToken}`;
}

export function getSessionToken(tableToken: string): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(key(tableToken));
}

export function setSessionToken(tableToken: string, sessionToken: string) {
    localStorage.setItem(key(tableToken), sessionToken);
}

/** Staff moved the party to another table: the visit, and with it this phone's
 * proof of being there, continues under the other table's link. */
export function moveSession(fromTable: string, toTable: string) {
    const session = getSessionToken(fromTable);
    if (!session) return;
    setSessionToken(toTable, session);
    localStorage.removeItem(key(fromTable));
    const name = localStorage.getItem(guestNameKey(fromTable));
    if (name) localStorage.setItem(guestNameKey(toTable), name);
}

/** Request headers that carry the guest's visit token. Kept out of URLs so
 * the token doesn't end up in proxy logs or error reports. */
export function sessionHeaders(tableToken: string): Record<string, string> {
    const token = getSessionToken(tableToken);
    return token ? {'X-Table-Session': token} : {};
}
