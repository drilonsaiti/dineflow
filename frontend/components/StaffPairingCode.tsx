'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {useDates} from '@/lib/dates';
import {api} from '@/lib/api';

/** Issues a short code that lets a guest's phone join the table's current visit. */
export function StaffPairingCode({venueId, tableId}: {venueId: string; tableId: string}) {
    const t = useTranslations('tables');
    const format = useDates();
    const [code, setCode] = useState<{code: string; expiresAt: string} | null>(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    async function issue() {
        setPending(true);
        setError('');
        try {
            setCode(await api.post<{code: string; expiresAt: string}>(`/venues/${venueId}/tables/${tableId}/pairing-code`));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : t('codeFailed'));
        } finally {
            setPending(false);
        }
    }
    return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-soft p-4 dark:bg-white/[0.04]">
        <div className="min-w-[12rem] flex-1">
            <p className="text-sm font-medium text-ink dark:text-white">{t('guestCode')}</p>
            <p className="mt-0.5 text-sm text-muted" role="status">{error ? <span className="text-error">{error}</span> : code
                ? t('validUntil', {time: format(code.expiresAt, {hour: '2-digit', minute: '2-digit'})})
                : t('guestCodeText')}</p>
        </div>
        {code && <output className="select-all font-mono text-xl font-semibold tracking-[0.08em] text-ink dark:text-white">{code.code}</output>}
        <button type="button" className="btn-secondary !px-4" onClick={issue} disabled={pending}>{pending ? t('creating') : code ? t('newCode') : t('createCode')}</button>
    </div>;
}
