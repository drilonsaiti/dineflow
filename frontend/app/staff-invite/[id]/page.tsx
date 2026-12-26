'use client';

import {FormEvent, use, useState} from 'react';
import {useRouter} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {api} from '@/lib/api';

export default function AcceptInvitation({params}: {params: Promise<{id: string}>}) {
    const t = useTranslations('signin');
    const {id} = use(params);
    const router = useRouter();
    const [pin, setPin] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function accept(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const {venueId} = await api.post<{venueId: string}>(`/staff-invitations/${id}/accept`, {pin});
            router.replace(`/admin/${venueId}/dashboard`);
        } catch (error) {
            setError(error instanceof Error ? error.message : t('acceptFailed'));
            setBusy(false);
        }
    }
    return <main className="mx-auto max-w-md p-6">
        <h1 className="text-2xl">{t('joinTeam')}</h1>
        <form onSubmit={accept} className="mt-6 grid gap-4">
            <label>{t('choosePin')}
                <input className="input mt-1" type="password" inputMode="numeric" autoComplete="new-password"
                    pattern="[0-9]{6}" minLength={6} maxLength={6} required value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, ''))}/>
            </label>
            <p className="text-sm">{t('pinScope')}</p>
            {error && <p role="alert">{error}</p>}
            <button className="btn-primary" disabled={busy}>{t('acceptInvitation')}</button>
        </form>
    </main>;
}
