'use client';

import {use, useState} from 'react';
import {Plus} from 'lucide-react';
import {useCurrentUserId} from '@/hooks/useCurrentUser';
import {useMyMembership} from '@/hooks/useVenues';
import {useChangeRole, useInviteStaff, useRemoveStaff, useStaff} from '@/hooks/useStaff';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {useLocale, useTranslations} from 'next-intl';
import {useToast} from '@/components/ui/Toast';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";

function initials(label: string) {
    return label.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export default function StaffPage({params}: { params: Promise<{ venueId: string }> }) {
    const t = useTranslations('staff');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const ROLES: Record<string, {name: string; can: string}> = {
        MANAGER: {name: tc('manager'), can: t('everything')},
        STAFF: {name: tc('serviceStaff'), can: t('serviceText')},
        KITCHEN: {name: tc('kitchen'), can: t('kitchenText')},
        BAR: {name: tc('bar'), can: t('barText')},
    };
    const {data: members = [], isLoading} = useStaff(venueId);
    const inviteMutation = useInviteStaff(venueId);
    const removeMutation = useRemoveStaff(venueId);
    const roleMutation = useChangeRole(venueId);
    const me = useCurrentUserId();
    const {data: membership} = useMyMembership(venueId);
    const isOwner = membership?.role === 'OWNER';
    const locale = useLocale();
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
            showToast(t('inviteSent'), 'success');
        } catch (err: any) {
            setError(err.message);
        }
    }

    function remove(userId: string) {
        removeMutation.mutate(userId, {
            onSuccess: () => showToast(t('removed'), 'success'),
            onError: (err: any) => showToast(err.message ?? t('removeFailed'), 'error'),
        });
    }

    function changeRole(userId: string, label: string, next: string) {
        roleMutation.mutate({userId, role: next}, {
            onSuccess: () => showToast(t('nowIs', {name: label, role: locale === 'de' ? ROLES[next].name : ROLES[next].name.toLowerCase()}), 'success'),
            onError: (err: any) => showToast(err.message ?? t('roleFailed'), 'error'),
        });
    }

    if (isLoading) return <PageLoading label={t('loadingStaff')}/>;

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader title={t('title')} description={t('description')}
                    actions={<button onClick={() => setAdding(!adding)} aria-expanded={adding} className="btn-primary lg:hidden"><Plus className="h-4 w-4" aria-hidden/>{t('addMember')}</button>}/>

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <ul className="card divide-y divide-hairline-soft !p-0 dark:divide-white/[0.07]">
                        {members.map((m) => {
                            const label = m.user.fullName ?? m.user.email;
                            const editable = m.role !== 'OWNER' && m.user.id !== me && (isOwner || m.role !== 'MANAGER');
                            return <li key={m.user.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 pl-4 pr-2 sm:pl-5">
                                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-card text-sm font-semibold text-ink dark:bg-white/10 dark:text-white">{initials(label)}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium text-ink dark:text-white">{label}</p>
                                    {editable
                                        ? m.user.fullName && <p className="truncate text-sm text-muted">{m.user.email}</p>
                                        : <p className="truncate text-sm text-muted">{m.role === 'OWNER' ? tc('owner') : ROLES[m.role]?.name ?? m.role}{m.user.fullName ? <span className="hidden sm:inline">, {m.user.email}</span> : null}</p>}
                                </div>
                                {editable && <div className="order-last ml-[52px] w-full sm:order-none sm:ml-0 sm:w-44"><Select value={m.role} onValueChange={(next) => changeRole(m.user.id, label, next)}>
                                    <SelectTrigger aria-label={t('roleOf', {name: label})}><SelectValue/></SelectTrigger>
                                    <SelectContent>{Object.entries(ROLES).filter(([value]) => isOwner || value !== 'MANAGER').map(([value, {name}]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}</SelectContent>
                                </Select></div>}
                                {editable && <button onClick={() => setPendingRemove({id: m.user.id, label})} aria-label={t('removeName', {name: label})} className="btn-ghost-danger">{tc('remove')}</button>}
                            </li>;
                        })}
                    </ul>

                    <form onSubmit={invite} className={`card order-first gap-4 !p-4 sm:!p-5 lg:order-none lg:grid ${adding ? 'grid' : 'hidden'}`}>
                        <div>
                            <h2 className="text-lg">{t('addAMember')}</h2>
                            <p className="mt-1 text-sm text-muted">{t('inviteText')}</p>
                        </div>
                        <div>
                            <label htmlFor="staff-email" className="field-label">{t('email')}</label>
                            <input id="staff-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ana@example.com"/>
                        </div>
                        <div>
                            <label htmlFor="staff-role" className="field-label">{t('role')}</label>
                            <Select value={role} onValueChange={setRole}>
                                <SelectTrigger id="staff-role"><SelectValue/></SelectTrigger>
                                <SelectContent>{Object.entries(ROLES).map(([value, {name}]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}</SelectContent>
                            </Select>
                            <p className="field-hint">{ROLES[role]?.can}</p>
                        </div>
                        {error && <p role="alert" className="text-sm text-error">{error}</p>}
                        <button type="submit" disabled={inviteMutation.isPending} className="btn-primary">{inviteMutation.isPending ? t('sending') : t('sendInvite')}</button>
                    </form>
                </div>

                <ConfirmDialog
                    open={!!pendingRemove}
                    onOpenChange={(open) => !open && setPendingRemove(null)}
                    title={t('removeAsk')}
                    description={t('removeText', {name: pendingRemove?.label ?? ''})}
                    confirmLabel={tc('remove')}
                    danger
                    onConfirm={() => {
                        if (pendingRemove) remove(pendingRemove.id);
                    }}
                />
            </div>
        </RequireOwnerOrManager>
    );
}
