'use client';

import {FormEvent, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useTranslations} from 'next-intl';
import {api, ApiError} from '@/lib/api';
import {setSessionToken} from '@/lib/session';
import {queryKeys} from '@/lib/query-keys';

export function VisitPairing({token}: {token: string}) {
    const cache = useQueryClient();
    const t = useTranslations();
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
            // The server's messages are English; a refused code (wrong, expired,
            // malformed) is the one case the guest can act on.
            const refused = cause instanceof ApiError && cause.status >= 400 && cause.status < 500 && cause.status !== 429;
            setError(t(refused ? 'pairing.wrongCode' : 'common.loadFailed'));
        } finally {
            setPending(false);
        }
    }

    return <form onSubmit={pair} className="mx-4 mt-4 rounded-2xl border border-hairline bg-canvas p-4 dark:border-white/10 dark:bg-surface-dark-elevated sm:p-5 md:mx-6">
        <h2 className="text-lg">{t('pairing.title')}</h2>
        <p id="visit-code-help" className="mt-1 text-sm text-muted">{t('pairing.text')}</p>
        <div className="mt-3 flex max-w-md gap-2">
            <input required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} aria-label={t('pairing.label')} aria-describedby="visit-code-help"
                className="input min-w-0 flex-1 font-mono !text-lg uppercase tracking-[0.08em]" value={code} onChange={e => setCode(e.target.value)}/>
            <button className="btn-brand shrink-0 px-5" disabled={pending || !code.trim()}>{pending ? t('pairing.joining') : t('pairing.join')}</button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-error dark:text-[#ffaba1]">{error}</p>}
    </form>;
}

/** Hook for the staff side: issues a short code that lets a guest's phone join
 * the table's current visit. */
export function usePairingCode(venueId: string, tableId: string) {
    const [code, setCode] = useState<{code: string; expiresAt: string} | null>(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    async function issue() {
        setPending(true);
        setError('');
        try {
            setCode(await api.post<{code: string; expiresAt: string}>(`/venues/${venueId}/tables/${tableId}/pairing-code`));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Could not create a code.');
        } finally {
            setPending(false);
        }
    }
    return {code, error, pending, issue};
}

export function StaffPairingCode({venueId, tableId}: {venueId: string; tableId: string}) {
    const {code, error, pending, issue} = usePairingCode(venueId, tableId);
    return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-soft p-4 dark:bg-white/[0.04]">
        <div className="min-w-[12rem] flex-1">
            <p className="text-sm font-medium text-ink dark:text-white">Guest code</p>
            <p className="mt-0.5 text-sm text-muted" role="status">{error ? <span className="text-error">{error}</span> : code
                ? <>Valid until {new Date(code.expiresAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</>
                : 'Lets a guest’s phone order with this table.'}</p>
        </div>
        {code && <output className="select-all font-mono text-xl font-semibold tracking-[0.08em] text-ink dark:text-white">{code.code}</output>}
        <button type="button" className="btn-secondary !px-4" onClick={issue} disabled={pending}>{pending ? 'Creating…' : code ? 'New code' : 'Create code'}</button>
    </div>;
}
