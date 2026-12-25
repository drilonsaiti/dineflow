'use client';

import {use, useState} from 'react';
import {Plus} from 'lucide-react';
import {useInviteStaff, useRemoveStaff, useStaff} from '@/hooks/useStaff';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {useToast} from '@/components/ui/Toast';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";

const ROLES: Record<string, {name: string; can: string}> = {
    MANAGER: {name: 'Manager', can: 'Everything, including menu and settings'},
    STAFF: {name: 'Service staff', can: 'Tables, orders and requests'},
    KITCHEN: {name: 'Kitchen', can: 'Kitchen tickets'},
    BAR: {name: 'Bar', can: 'Bar tickets'},
};

function initials(label: string) {
    return label.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export default function StaffPage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const {data: members = [], isLoading} = useStaff(venueId);
    const inviteMutation = useInviteStaff(venueId);
    const removeMutation = useRemoveStaff(venueId);
    const showToast = useToast();

    const [email, setEmail] = useState('');
    const [role, setRole] = useState('STAFF');
    const [adding, setAdding] = useState(false); // below lg the form opens from the header button
    const [error, setError] = useState<string | null>(null);
    const [pendingRemove, setPendingRemove] = useState<{ id: string; label: string } | null>(null);
    async function invite(e: React.FormEvent) {
        e.preventDefault();
        setError(null);
        try {
            await inviteMutation.mutateAsync({email, role});
            setEmail('');
            setAdding(false);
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

    if (isLoading) return <PageLoading label="Loading staff"/>;

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader title="Staff" description="Everyone who can sign in to this venue."
                    actions={<button onClick={() => setAdding(!adding)} aria-expanded={adding} className="btn-primary lg:hidden"><Plus className="h-4 w-4" aria-hidden/>Add team member</button>}/>

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <ul className="card divide-y divide-hairline-soft !p-0 dark:divide-white/[0.07]">
                        {members.map((m) => {
                            const label = m.user.fullName ?? m.user.email;
                            return <li key={m.user.id} className="flex items-center gap-3 py-3 pl-4 pr-2 sm:pl-5">
                                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-card text-sm font-semibold text-ink dark:bg-white/10 dark:text-white">{initials(label)}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium text-ink dark:text-white">{label}</p>
                                    <p className="truncate text-sm text-muted">{m.role === 'OWNER' ? 'Owner' : ROLES[m.role]?.name ?? m.role}{m.user.fullName ? <span className="hidden sm:inline">, {m.user.email}</span> : null}</p>
                                </div>
                                {m.role !== 'OWNER' && <button onClick={() => setPendingRemove({id: m.user.id, label})} aria-label={`Remove ${label}`} className="btn-ghost-danger">Remove</button>}
                            </li>;
                        })}
                    </ul>

                    <form onSubmit={invite} className={`card order-first gap-4 !p-4 sm:!p-5 lg:order-none lg:grid ${adding ? 'grid' : 'hidden'}`}>
                        <div>
                            <h2 className="text-lg">Add a team member</h2>
                            <p className="mt-1 text-sm text-muted">They get an email with a link and choose their own PIN.</p>
                        </div>
                        <div>
                            <label htmlFor="staff-email" className="field-label">Email</label>
                            <input id="staff-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ana@example.com"/>
                        </div>
                        <div>
                            <label htmlFor="staff-role" className="field-label">Role</label>
                            <Select value={role} onValueChange={setRole}>
                                <SelectTrigger id="staff-role"><SelectValue/></SelectTrigger>
                                <SelectContent>{Object.entries(ROLES).map(([value, {name}]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}</SelectContent>
                            </Select>
                            <p className="field-hint">{ROLES[role]?.can}</p>
                        </div>
                        {error && <p role="alert" className="text-sm text-error">{error}</p>}
                        <button type="submit" disabled={inviteMutation.isPending} className="btn-primary">{inviteMutation.isPending ? 'Sending…' : 'Send invite'}</button>
                    </form>
                </div>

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
