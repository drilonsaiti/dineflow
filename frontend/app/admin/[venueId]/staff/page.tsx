'use client';

import {use, useState} from 'react';
import Link from 'next/link';
import {useInviteStaff, useRemoveStaff, useStaff} from '@/hooks/useStaff';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {useToast} from '@/components/ui/Toast';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";

const ROLES = ['MANAGER', 'STAFF', 'KITCHEN', 'BAR'];

export default function StaffPage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const {data: members = [], isLoading} = useStaff(venueId);
    const inviteMutation = useInviteStaff(venueId);
    const removeMutation = useRemoveStaff(venueId);
    const showToast = useToast();

    const [email, setEmail] = useState('');
    const [pin, setPin] = useState('');
    const [role, setRole] = useState('STAFF');
    const [error, setError] = useState<string | null>(null);
    const [pendingRemove, setPendingRemove] = useState<{ id: string; label: string } | null>(null);
    async function invite(e: React.FormEvent) {
        e.preventDefault();
        setError(null);
        try {
            await inviteMutation.mutateAsync({email, role, pin});
            setEmail('');
            setPin('');
            showToast('Invite sent', 'success');
        } catch (err: any) {
            setError(err.message);
        }
    }

    function remove(userId: string) {
        removeMutation.mutate(userId, {
            onSuccess: () => showToast('Removed from venue', 'success'),
            onError: (err: any) => showToast(err.message ?? 'Failed to remove', 'error'),
        });
    }

    if (isLoading) return <div className="p-8 text-muted-soft">Loading staff…</div>;

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
                <header><p className="text-sm font-medium text-muted">Your team</p><h1 className="mt-1 text-3xl">Staff</h1><p className="mt-1 text-sm text-muted">Give your team secure access to the service tools they need.</p></header>

                <p className="max-w-2xl text-sm text-muted">
                    Pick a PIN and tell the employee directly (in person, by text) — this is what they'll use to sign in
                    at{' '}
                    <code>/staff-login</code>.
                </p>

                <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,.8fr)_minmax(0,1.2fr)]">
                <form onSubmit={invite} className="card flex h-fit flex-col items-stretch gap-4">
                    <div><h2 className="text-lg">Add a team member</h2><p className="mt-1 text-sm text-muted">Set their sign-in details and service role.</p></div>
                    <div className="w-full">
                        <label className="block text-xs font-medium text-muted">Email</label>
                        <input type="email" required className="input mt-1" value={email}
                               onChange={(e) => setEmail(e.target.value)} placeholder="waiter@venue.com"/>
                    </div>
                    <div className="w-full">
                        <label className="block text-xs font-medium text-muted">PIN (4-6 digits)</label>
                        <input
                            inputMode="numeric"
                            required
                            minLength={4}
                            maxLength={6}
                            pattern="[0-9]{4,6}"
                            className="input mt-1 w-28 text-center tracking-widest"
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                            placeholder="1234"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-muted">Role</label>
                        <Select value={role} onValueChange={setRole}>
                            <SelectTrigger className="mt-1 w-full">
                                <SelectValue/>
                            </SelectTrigger>
                            <SelectContent>
                                {ROLES.map((r) => (
                                    <SelectItem key={r} value={r}>{r.charAt(0) + r.slice(1).toLowerCase()}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <button type="submit" disabled={inviteMutation.isPending} className="btn-primary">
                        {inviteMutation.isPending ? 'Adding…' : 'Add team member'}
                    </button>
                    {error && <p className="w-full text-sm text-error">{error}</p>}
                </form>

                <ul className="divide-y divide-hairline card !p-0 dark:divide-white/10">
                    {members.map((m) => (
                        <li key={m.user.id} className="flex items-center justify-between p-4">
                            <div>
                                <p className="text-sm font-medium text-ink dark:text-white">{m.user.fullName ?? m.user.email}</p>
                                <p className="text-xs text-muted">{m.role}</p>
                            </div>
                            {m.role !== 'OWNER' && (
                                <button
                                    onClick={() => setPendingRemove({
                                        id: m.user.id,
                                        label: m.user.fullName ?? m.user.email
                                    })}
                                    className="btn-ghost-danger"
                                >
                                    Remove
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
                </div>

                <Link href={`/admin/${venueId}/schedule`} className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-surface-card p-5 transition hover:border-primary/40 hover:shadow-sm dark:border-white/10 dark:bg-surface-dark-elevated">
                    <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Team planning</p><h2 className="mt-1 text-lg font-semibold">Open staff schedule</h2><p className="mt-1 text-sm text-muted">Build the rota, review availability, and manage shift offers in the calendar.</p></div>
                    <span className="rounded-xl bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition group-hover:bg-primary group-hover:text-white">Open calendar →</span>
                </Link>

                <ConfirmDialog
                    open={!!pendingRemove}
                    onOpenChange={(open) => !open && setPendingRemove(null)}
                    title="Remove this person?"
                    description={`${pendingRemove?.label ?? 'This person'} will lose access to this venue immediately.`}
                    confirmLabel="Remove"
                    danger
                    onConfirm={() => {
                        if (pendingRemove) remove(pendingRemove.id);
                    }}
                />
            </div>
        </RequireOwnerOrManager>
    );
}
