'use client';

import {FormEvent, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {setSessionToken} from '@/lib/session';
import {queryKeys} from '@/lib/query-keys';

export function VisitPairing({token}: {token: string}) {
    const cache = useQueryClient();
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    async function pair(event: FormEvent) {
        event.preventDefault();
        setPending(true);
        setError('');
        try {
            const visit = await api.post<{sessionToken: string}>(`/public/tables/${token}/pair`, {code: code.trim().toUpperCase()});
            setSessionToken(token, visit.sessionToken);
            cache.removeQueries({queryKey: queryKeys.tableCart(token)});
            cache.removeQueries({queryKey: queryKeys.tableTab(token)});
            cache.removeQueries({queryKey: queryKeys.activeTableRequests(token)});
            await cache.invalidateQueries({queryKey: queryKeys.tableInfo(token)});
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to join the table.');
        } finally {
            setPending(false);
        }
    }

    return <form onSubmit={pair} className="mx-auto my-4 max-w-lg space-y-2 rounded-xl border p-4">
        <label className="block font-semibold" htmlFor="visit-code">Table pairing code</label>
        <p className="text-sm">Ask your server for the code to order with this table.</p>
        <div className="flex gap-2"><input id="visit-code" required autoComplete="off" maxLength={12}
            className="input min-w-0 flex-1 uppercase" value={code} onChange={e => setCode(e.target.value)}/>
            <button className="min-h-11 rounded-md bg-primary px-4 text-white" disabled={pending}>Join table</button></div>
        {error && <p role="alert">{error}</p>}
    </form>;
}

export function StaffPairingCode({venueId, tableId}: {venueId: string; tableId: string}) {
    const [result, setResult] = useState('');
    const [pending, setPending] = useState(false);

    async function issue() {
        setPending(true);
        try {
            const {code, expiresAt} = await api.post<{code: string; expiresAt: string}>(`/venues/${venueId}/tables/${tableId}/pairing-code`);
            setResult(`${code} · valid until ${new Date(expiresAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`);
        } catch (cause) {
            setResult(cause instanceof Error ? cause.message : 'Could not issue a code.');
        } finally {
            setPending(false);
        }
    }
    return <div><button type="button" className="min-h-11 underline" onClick={issue} disabled={pending}>Issue table pairing code</button>
        <p role="status" className="font-mono">{result}</p></div>;
}
