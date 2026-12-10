export async function checkoutKey(scope: string, intent: unknown) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(intent)));
    const signature = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const key = 'dineflow-checkout:' + scope;
    const prior = sessionStorage.getItem(key)?.split(':');
    if (prior?.[0] === signature && prior[1]) return prior[1];
    const operation = crypto.randomUUID();
    sessionStorage.setItem(key, signature + ':' + operation);
    return operation;
}

export function pendingCheckout(scope: string) {
    return typeof window === 'undefined' ? null : sessionStorage.getItem('dineflow-checkout:' + scope)?.split(':')[1];
}

export function finishCheckout(scope: string, operation: string) {
    if (pendingCheckout(scope) === operation) sessionStorage.removeItem('dineflow-checkout:' + scope);
}
