'use client';

import {FormEvent, use, useState} from 'react';
import {useRouter} from 'next/navigation';
import {api} from '@/lib/api';

export default function AcceptInvitation({params}: {params: Promise<{id: string}>}) {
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
            setError(error instanceof Error ? error.message : 'Unable to accept invitation.');
            setBusy(false);
        }
    }
    return <main className="mx-auto max-w-md p-6">
        <h1 className="text-2xl">Join your team</h1>
        <form onSubmit={accept} className="mt-6 grid gap-4">
            <label>Choose your account PIN (6 digits)
                <input className="input mt-1" type="password" inputMode="numeric" autoComplete="new-password"
                    pattern="[0-9]{6}" minLength={6} maxLength={6} required value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, ''))}/>
            </label>
            <p className="text-sm">This PIN will be your staff sign-in for all your DineFlow venues. If you own a venue, keep signing in with the email link instead.</p>
            {error && <p role="alert">{error}</p>}
            <button className="btn-primary" disabled={busy}>Accept invitation</button>
        </form>
    </main>;
}
