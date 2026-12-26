import { getAccessToken } from './supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL!;

/** Carries the full parsed error body, not just its message — callers that
 * need extra fields (e.g. unavailableMenuItemIds from a rejected order)
 * read them off `.body` instead of falling back to raw fetch. */
export class ApiError extends Error {
    status: number;
    body: any;
    constructor(message: string, status: number, body: any) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.body = body;
    }
}

// Set while a staff page is open, so its error messages appear in the language
// the staff member uses. Guest pages have their own texts.
let serverText: ((message: string) => string) | null = null;

export function setServerText(translate: typeof serverText) {
    serverText = translate;
}

export function errorText(body: {message?: string | string[]}, status: number) {
    const message = body.message ?? `Request failed: ${status}`;
    const show = serverText ?? ((text: string) => text);
    // A list means that several fields were refused.
    return Array.isArray(message) ? [...new Set(message.map(show))].join(' ') : show(message);
}

/** No answer at all, for example without a connection. */
function noAnswer(error: unknown): never {
    throw new ApiError(serverText?.('Failed to fetch') ?? (error instanceof Error ? error.message : 'Failed to fetch'), 0, {});
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = await getAccessToken();
    const res = await fetch(`${API_URL}${path}`, {
        cache: 'no-cache', // always ask the server; an unchanged answer still comes back as a small 304
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}), // omitted entirely for anonymous customer-facing calls — harmless, backend routes marked @Public() don't require it
            ...options.headers,
        },
    }).catch(noAnswer);

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(errorText(body, res.status), res.status, body);
    }
    return res.status === 204 ? (undefined as T) : res.json();
}

async function requestBlob(path: string): Promise<Blob> {
    const token = await getAccessToken();
    const res = await fetch(`${API_URL}${path}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    }).catch(noAnswer);
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(errorText(body, res.status), res.status, body);
    }
    return res.blob();
}

export const api = {
    get: <T>(path: string, headers?: HeadersInit) => request<T>(path, {headers}),
    post: <T>(path: string, body?: unknown, headers?: HeadersInit) =>
        request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined, headers }),
    patch: <T>(path: string, body?: unknown, headers?: HeadersInit) =>
        request<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined, headers }),
    delete: <T>(path: string, headers?: HeadersInit) => request<T>(path, { method: 'DELETE', headers }),
    getBlob: (path: string) => requestBlob(path),
};
