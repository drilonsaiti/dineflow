// @vitest-environment jsdom
import {afterEach, test, vi} from 'vitest';
import assert from 'node:assert/strict';
import {sessionHeaders, setSessionToken} from './session';

vi.mock('./supabase', () => ({getAccessToken: async () => null}));

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

test('guest visit tokens travel in a header, never in the URL', async () => {
    assert.deepEqual(sessionHeaders('table-1'), {});
    setSessionToken('table-1', 'visit-secret');
    assert.deepEqual(sessionHeaders('table-1'), {'X-Table-Session': 'visit-secret'});

    const calls: {url: string; headers: Record<string, string>}[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        calls.push({url, headers: init.headers as Record<string, string>});
        return new Response('[]', {status: 200});
    });
    const {api} = await import('./api');
    await api.get('/public/table-cart/table-1', sessionHeaders('table-1'));
    await api.patch('/public/table-cart/table-1/items/i1', {quantity: 2}, sessionHeaders('table-1'));
    await api.delete('/public/table-cart/table-1/items/i1', sessionHeaders('table-1'));
    for (const call of calls) {
        assert.ok(!call.url.includes('visit-secret'), call.url);
        assert.equal(call.headers['X-Table-Session'], 'visit-secret');
    }
});
