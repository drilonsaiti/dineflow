'use client';

import {useTranslations} from 'next-intl';
import {useDates} from '@/lib/dates';
import {use, useMemo, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {ChevronLeft, ChevronRight, CopyPlus, Plus, Trash2} from 'lucide-react';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {PageHeader} from '@/components/PageHeader';
import {api} from '@/lib/api';
import {useCurrentUserId} from '@/hooks/useCurrentUser';
import {useMyMembership} from '@/hooks/useVenues';
import {useToast} from '@/components/ui/Toast';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';

type Shift = {id: string; userId: string; startsAt: string; endsAt: string; note?: string | null; user: {id: string; fullName: string | null; email: string}};

const LONG_DAY = {weekday: 'long', month: 'long', day: 'numeric'} as const;

function dateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function initials(name: string) { return name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase(); }
function startOfMonth(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function endOfMonth(date: Date) { return new Date(date.getFullYear(), date.getMonth() + 1, 0); }
function startOfWeek(date: Date) { const result = new Date(date); result.setDate(result.getDate() - (result.getDay() + 6) % 7); result.setHours(0, 0, 0, 0); return result; }
function endOfWeek(date: Date) { const result = startOfWeek(date); result.setDate(result.getDate() + 6); result.setHours(23, 59, 59, 999); return result; }
function addMonths(date: Date, count: number) { return new Date(date.getFullYear(), date.getMonth() + count, 1); }
function subMonths(date: Date, count: number) { return addMonths(date, -count); }
function isSameDay(a: Date, b: Date) { return dateKey(a) === dateKey(b); }
function isSameMonth(a: Date, b: Date) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth(); }
export default function SchedulePage({params}: {params: Promise<{venueId: string}>}) {
    const t = useTranslations('schedule');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const format = useDates();
    const userId = useCurrentUserId();
    const {data: membership} = useMyMembership(venueId);
    const canManage = membership ? ['OWNER', 'MANAGER'].includes(membership.role) : false;
    const toast = useToast();
    const queryClient = useQueryClient();
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedDay, setSelectedDay] = useState(() => new Date());
    const [showShiftForm, setShowShiftForm] = useState(false);
    const [newShiftUser, setNewShiftUser] = useState('');
    const [newShiftStart, setNewShiftStart] = useState('');
    const [newShiftEnd, setNewShiftEnd] = useState('');

    const rangeStart = startOfWeek(startOfMonth(month));
    const rangeEnd = endOfWeek(endOfMonth(month));
    const {data: shifts = [], isLoading, isError} = useQuery({
        queryKey: ['staff-shifts', venueId, dateKey(rangeStart)],
        queryFn: () => api.get<Shift[]>(`/venues/${venueId}/staff/shifts?from=${encodeURIComponent(rangeStart.toISOString())}&to=${encodeURIComponent(rangeEnd.toISOString())}`),
        refetchInterval: 30000,
    });
    const {data: members = []} = useQuery({
        queryKey: ['staff', venueId],
        queryFn: () => api.get<{user: {id: string; fullName: string | null; email: string}; role: string}[]>(`/venues/${venueId}/staff`),
        enabled: canManage,
    });
    const {data: offers = []} = useQuery({
        queryKey: ['staff-shift-offers', venueId],
        queryFn: () => api.get<any[]>(`/venues/${venueId}/staff/shift-offers`),
        refetchInterval: 15000,
    });
    const shiftMutation = useMutation({
        mutationFn: () => api.post(`/venues/${venueId}/staff/shifts`, {userId: newShiftUser, startsAt: new Date(newShiftStart).toISOString(), endsAt: new Date(newShiftEnd).toISOString()}),
        onSuccess: async () => {
            toast(t('added'), 'success');
            setShowShiftForm(false); setNewShiftStart(''); setNewShiftEnd('');
            await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shifts', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]);
        },
        onError: (error: Error) => toast(error.message || t('addFailed'), 'error'),
    });
    const [deletingShift, setDeletingShift] = useState<Shift | null>(null);
    const [copyingWeek, setCopyingWeek] = useState(false);
    const refreshShifts = () => Promise.all(['staff-shifts', 'staff-shift-offers', 'staff-notifications'].map(key => queryClient.invalidateQueries({queryKey: [key, venueId]})));
    const deleteMutation = useMutation({
        mutationFn: (shiftId: string) => api.delete(`/venues/${venueId}/staff/shifts/${shiftId}`),
        onSuccess: async () => {toast(t('deleted'), 'success'); await refreshShifts();},
        onError: (error: Error) => toast(error.message || t('deleteFailed'), 'error'),
    });
    const copyMutation = useMutation({
        mutationFn: () => api.post<{copied: number; skipped: number}>(`/venues/${venueId}/staff/shifts/copy-week`, {from: startOfWeek(selectedDay).toISOString()}),
        onSuccess: async ({copied, skipped}) => {
            toast(t('copied', {count: copied, skipped}), 'success');
            await refreshShifts();
        },
        onError: (error: Error) => toast(error.message || t('copyFailed'), 'error'),
    });
    const swapMutation = useMutation({
        mutationFn: (shiftId: string) => api.post(`/venues/${venueId}/staff/shifts/${shiftId}/swap`, {}),
        onSuccess: async () => { toast(t('offered'), 'success'); await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shift-offers', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]); },
        onError: (error: Error) => toast(error.message || t('offerFailed'), 'error'),
    });
    const acceptOfferMutation = useMutation({
        mutationFn: (requestId: string) => api.post(`/venues/${venueId}/staff/shift-swaps/${requestId}/accept`, {}),
        onSuccess: async () => { toast(t('accepted'), 'success'); await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shift-offers', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-shifts', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]); },
        onError: (error: Error) => toast(error.message || t('acceptFailed'), 'error'),
    });

    const days = useMemo(() => {
        const result: Date[] = [];
        for (let cursor = new Date(rangeStart); cursor <= rangeEnd; cursor.setDate(cursor.getDate() + 1)) result.push(new Date(cursor));
        return result;
    }, [rangeStart.getTime(), rangeEnd.getTime()]);
    const byDay = useMemo(() => {
        const map = new Map<string, Shift[]>();
        for (const shift of shifts) {
            const key = dateKey(new Date(shift.startsAt));
            map.set(key, [...(map.get(key) ?? []), shift]);
        }
        return map;
    }, [shifts]);
    const selectedShifts = byDay.get(dateKey(selectedDay)) ?? [];
    const nextShift = shifts.filter(shift => shift.userId === userId && new Date(shift.endsAt) >= new Date()).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))[0];

    function changeMonth(next: Date) {
        setMonth(startOfMonth(next));
        setSelectedDay(new Date(next.getFullYear(), next.getMonth(), 1));
    }

    const time = (value: string) => format(new Date(value), {hour: 'numeric', minute: '2-digit'});
    const nameOf = (shift: Shift) => shift.user?.fullName ?? shift.user?.email ?? t('teamMember');

    return <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8">
        <PageHeader title={t('title')} actions={<>
            <button onClick={() => {setMonth(startOfMonth(new Date())); setSelectedDay(new Date());}} className="btn-secondary !px-4">{t('today')}</button>
            {canManage && <button onClick={() => setCopyingWeek(true)} disabled={copyMutation.isPending} className="btn-secondary !px-4"><CopyPlus className="h-4 w-4" aria-hidden/>{copyMutation.isPending ? t('copying') : t('copyWeek')}</button>}
            {canManage && <button onClick={() => setShowShiftForm(value => !value)} aria-expanded={showShiftForm} className="btn-primary"><Plus className="h-4 w-4" aria-hidden/>{t('addShift')}</button>}
        </>}/>

        {canManage && showShiftForm && <form onSubmit={event => {event.preventDefault(); shiftMutation.mutate();}} className="card grid gap-4 !p-4 sm:grid-cols-2 sm:!p-5 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
            <div><label htmlFor="shift-member" className="field-label">{t('teamMember')}</label><Select value={newShiftUser} onValueChange={setNewShiftUser}><SelectTrigger id="shift-member"><SelectValue placeholder={t('choosePerson')}/></SelectTrigger><SelectContent>{members.filter(member => member.role !== 'OWNER').map(member => <SelectItem key={member.user.id} value={member.user.id}>{member.user.fullName ?? member.user.email}</SelectItem>)}</SelectContent></Select></div>
            <div><label htmlFor="shift-start" className="field-label">{t('starts')}</label><input id="shift-start" required type="datetime-local" className="input" value={newShiftStart} onChange={event => setNewShiftStart(event.target.value)}/></div>
            <div><label htmlFor="shift-end" className="field-label">{t('ends')}</label><input id="shift-end" required type="datetime-local" className="input" value={newShiftEnd} onChange={event => setNewShiftEnd(event.target.value)}/></div>
            <button disabled={!newShiftUser || shiftMutation.isPending} className="btn-primary self-end">{shiftMutation.isPending ? tc('saving') : t('saveShift')}</button>
            <p className="text-sm text-muted sm:col-span-2 lg:col-span-4">{t('theyHear')}</p>
        </form>}

        {nextShift && <section className="flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-xl bg-ink px-5 py-4 text-white dark:border dark:border-white/10">
            <h2 className="text-sm font-medium text-lime">{t('nextShift')}</h2>
            <p className="text-lg font-semibold">{format(new Date(nextShift.startsAt), LONG_DAY)}</p>
            <p className="text-gray-300">{time(nextShift.startsAt)} – {time(nextShift.endsAt)}{nextShift.note ? `, ${nextShift.note}` : ''}</p>
        </section>}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
            <section aria-label={t('calendar')} className="card overflow-hidden !p-0">
                <div className="flex items-center justify-between py-2 pl-4 pr-2 sm:pl-5">
                    <h2 className="text-lg" aria-live="polite">{format(month, {month: 'long', year: 'numeric'})}</h2>
                    <div className="flex">
                        <button aria-label={t('previousMonth')} onClick={() => changeMonth(subMonths(month, 1))} className="icon-btn"><ChevronLeft className="h-5 w-5" aria-hidden/></button>
                        <button aria-label={t('nextMonth')} onClick={() => changeMonth(addMonths(month, 1))} className="icon-btn"><ChevronRight className="h-5 w-5" aria-hidden/></button>
                    </div>
                </div>
                <div className="grid grid-cols-7 border-y border-hairline dark:border-white/10">{days.slice(0, 7).map(day => <div key={dateKey(day)} className="py-2 text-center text-xs font-medium text-muted sm:pl-3 sm:text-left sm:text-sm">{format(day, {weekday: 'short'})}</div>)}</div>
                <div className="-mb-px -mr-px grid grid-cols-7">
                    {days.map(day => {
                        const dayShifts = byDay.get(dateKey(day)) ?? [];
                        const mine = dayShifts.some(shift => shift.userId === userId);
                        const active = isSameDay(day, selectedDay);
                        const today = isSameDay(day, new Date());
                        return <button key={dateKey(day)} onClick={() => setSelectedDay(day)} aria-pressed={active}
                            aria-label={t('dayShifts', {day: format(day, LONG_DAY), count: dayShifts.length})}
                            className={`flex min-h-[60px] flex-col items-center gap-1 border-b border-r border-hairline-soft p-1 text-left transition-colors sm:min-h-[104px] sm:items-stretch sm:p-2 dark:border-white/[.07] ${active ? 'bg-surface-card dark:bg-white/[0.08]' : 'hover:bg-surface-soft dark:hover:bg-white/[.03]'}`}>
                            <span className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium ${today ? 'bg-ink text-white dark:bg-lime dark:text-ink' : isSameMonth(day, month) ? 'text-ink dark:text-white' : 'font-normal text-muted-soft'}`}>{day.getDate()}</span>
                            {dayShifts.length > 0 && <span className={`rounded px-1.5 text-xs font-medium leading-5 sm:hidden ${mine ? 'bg-lime text-ink' : 'bg-surface-strong text-ink dark:bg-white/15 dark:text-white'}`}>{dayShifts.length}</span>}
                            <span className="hidden space-y-1 sm:block">
                                {dayShifts.slice(0, 2).map(shift => <span key={shift.id} className={`block truncate rounded px-1.5 text-xs leading-5 ${shift.userId === userId ? 'bg-lime font-medium text-ink' : 'bg-surface-strong/70 text-ink dark:bg-white/10 dark:text-gray-100'}`}>{shift.userId === userId ? tc('you') : nameOf(shift).split(/[\s@]/)[0]}</span>)}
                                {dayShifts.length > 2 && <span className="block pl-1.5 text-xs text-muted">{t('moreShifts', {count: dayShifts.length - 2})}</span>}
                            </span>
                        </button>;
                    })}
                </div>
            </section>

            <aside className="space-y-5">
                <section className="card !p-4 sm:!p-5">
                    <h2 className="text-lg">{format(selectedDay, {weekday: 'long', month: 'short', day: 'numeric'})}</h2>
                    <div className="mt-2 divide-y divide-hairline-soft dark:divide-white/[0.07]">
                        {isLoading && <p role="status" className="py-4 text-sm text-muted">{t('loadingShifts')}</p>}
                        {isError && <p role="alert" className="py-4 text-sm text-error">{t('loadFailed')}</p>}
                        {!isLoading && !isError && selectedShifts.length === 0 && <p className="py-4 text-sm text-muted">{t('nobody')}</p>}
                        {selectedShifts.map(shift => {
                            const isMine = shift.userId === userId;
                            return <article key={shift.id} className="flex items-start gap-3 py-3">
                                <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${isMine ? 'bg-lime text-ink' : 'bg-surface-card text-ink dark:bg-white/10 dark:text-white'}`}>{initials(nameOf(shift))}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium text-ink dark:text-white">{isMine ? tc('you') : nameOf(shift)}</p>
                                    <p className="text-sm text-muted">{time(shift.startsAt)} – {time(shift.endsAt)}</p>
                                    {shift.note && <p className="mt-0.5 text-sm text-muted">{shift.note}</p>}
                                    {isMine && new Date(shift.startsAt) > new Date() && <button onClick={() => swapMutation.mutate(shift.id)} disabled={swapMutation.isPending} className="btn-secondary mt-2 !px-3.5">{swapMutation.isPending ? t('offering') : t('offer')}</button>}
                                </div>
                                {canManage && <button onClick={() => setDeletingShift(shift)} className="icon-btn -mr-2" aria-label={t('deleteOf', {name: nameOf(shift)})}><Trash2 className="h-4 w-4" aria-hidden/></button>}
                            </article>;
                        })}
                    </div>
                </section>

                <section className="card !p-4 sm:!p-5">
                    <h2 className="text-lg">{t('onOffer')}</h2>
                    {offers.length === 0 && <p className="mt-1 text-sm text-muted">{t('onOfferText')}</p>}
                    <div className="mt-1 divide-y divide-hairline-soft dark:divide-white/[0.07]">{offers.slice(0, 4).map((offer: any) => <div key={offer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0"><p className="font-medium text-ink dark:text-white">{format(new Date(offer.shift.startsAt), {weekday: 'long', month: 'short', day: 'numeric'})}</p><p className="text-sm text-muted">{t('offerFrom', {from: time(offer.shift.startsAt), to: time(offer.shift.endsAt), name: offer.requester.fullName ?? offer.requester.email})}</p></div>
                        <button onClick={() => acceptOfferMutation.mutate(offer.id)} disabled={acceptOfferMutation.isPending} className="btn-secondary !px-3.5">{acceptOfferMutation.isPending ? t('taking') : t('takeShift')}</button>
                    </div>)}</div>
                </section>
            </aside>
        </div>

        <ConfirmDialog open={!!deletingShift} onOpenChange={open => !open && setDeletingShift(null)} title={t('deleteAsk')} confirmLabel={t('deleteShift')} danger
            description={deletingShift ? t('deleteText', {name: nameOf(deletingShift), day: format(new Date(deletingShift.startsAt), LONG_DAY), from: time(deletingShift.startsAt), to: time(deletingShift.endsAt)}) : ''}
            onConfirm={() => {if (deletingShift) deleteMutation.mutate(deletingShift.id);}}/>
        <ConfirmDialog open={copyingWeek} onOpenChange={setCopyingWeek} title={t('copyAsk')} confirmLabel={t('copyWeek')}
            description={t('copyText', {from: format(startOfWeek(selectedDay), LONG_DAY), to: format(endOfWeek(selectedDay), LONG_DAY)})}
            onConfirm={() => copyMutation.mutate()}/>
    </main>;
}
