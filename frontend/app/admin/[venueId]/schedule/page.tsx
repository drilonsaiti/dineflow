'use client';

import {use, useMemo, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {ArrowLeft, ArrowRight, CalendarDays, Clock3, Handshake, MapPin, Plus, Sparkles} from 'lucide-react';
import {api} from '@/lib/api';
import {useCurrentUserId} from '@/hooks/useCurrentUser';
import {useMyMembership} from '@/hooks/useVenues';
import {useToast} from '@/components/ui/Toast';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';

type Shift = {id: string; userId: string; startsAt: string; endsAt: string; note?: string | null; user: {id: string; fullName: string | null; email: string}};

function dateKey(date: Date) { return format(date, 'yyyy-MM-dd'); }
function initials(name: string) { return name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase(); }
function startOfMonth(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function endOfMonth(date: Date) { return new Date(date.getFullYear(), date.getMonth() + 1, 0); }
function startOfWeek(date: Date) { const result = new Date(date); result.setDate(result.getDate() - (result.getDay() + 6) % 7); result.setHours(0, 0, 0, 0); return result; }
function endOfWeek(date: Date) { const result = startOfWeek(date); result.setDate(result.getDate() + 6); result.setHours(23, 59, 59, 999); return result; }
function addMonths(date: Date, count: number) { return new Date(date.getFullYear(), date.getMonth() + count, 1); }
function subMonths(date: Date, count: number) { return addMonths(date, -count); }
function isSameDay(a: Date, b: Date) { return dateKey(a) === dateKey(b); }
function isSameMonth(a: Date, b: Date) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth(); }
function format(date: Date, pattern: string) {
    const opts: Intl.DateTimeFormatOptions = pattern === 'MMMM yyyy' ? {month: 'long', year: 'numeric'}
        : pattern === 'EEEE, MMMM d' ? {weekday: 'long', month: 'long', day: 'numeric'}
        : pattern === 'EEEE, MMM d' ? {weekday: 'long', month: 'short', day: 'numeric'}
        : pattern === 'h:mm a' ? {hour: 'numeric', minute: '2-digit'}
        : pattern === 'h:mm' ? {hour: 'numeric', minute: '2-digit'}
        : pattern === 'd' ? {day: 'numeric'} : {};
    if (pattern === 'yyyy-MM-dd') return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return new Intl.DateTimeFormat(undefined, opts).format(date); // the viewer's own locale and date order
}

export default function SchedulePage({params}: {params: Promise<{venueId: string}>}) {
    const {venueId} = use(params);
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
            toast('Shift added and staff member notified', 'success');
            setShowShiftForm(false); setNewShiftStart(''); setNewShiftEnd('');
            await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shifts', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]);
        },
        onError: (error: Error) => toast(error.message || 'Could not add shift', 'error'),
    });
    const swapMutation = useMutation({
        mutationFn: (shiftId: string) => api.post(`/venues/${venueId}/staff/shifts/${shiftId}/swap`, {}),
        onSuccess: async () => { toast('Shift offer shared with your team', 'success'); await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shift-offers', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]); },
        onError: (error: Error) => toast(error.message || 'Could not request a shift swap', 'error'),
    });
    const acceptOfferMutation = useMutation({
        mutationFn: (requestId: string) => api.post(`/venues/${venueId}/staff/shift-swaps/${requestId}/accept`, {}),
        onSuccess: async () => { toast('Shift accepted and added to your calendar', 'success'); await Promise.all([queryClient.invalidateQueries({queryKey: ['staff-shift-offers', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-shifts', venueId]}), queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]})]); },
        onError: (error: Error) => toast(error.message || 'Could not accept this shift', 'error'),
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

    return <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
            <div><p className="flex items-center gap-2 text-sm font-semibold text-primary"><CalendarDays className="h-4 w-4"/>YOUR TEAM, IN SYNC</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Staff schedule</h1><p className="mt-1 text-sm text-muted">See who’s working and plan your days with confidence.</p></div>
            <div className="flex flex-wrap items-center gap-2"><div className="flex items-center gap-2 rounded-xl border border-hairline bg-surface-card p-1 dark:border-white/10 dark:bg-white/[0.04]"><button aria-label="Previous month" onClick={() => changeMonth(subMonths(month, 1))} className="rounded-lg p-2 hover:bg-surface-soft dark:hover:bg-white/10"><ArrowLeft className="h-4 w-4"/></button><span className="min-w-36 text-center text-sm font-semibold">{format(month, 'MMMM yyyy')}</span><button aria-label="Next month" onClick={() => changeMonth(addMonths(month, 1))} className="rounded-lg p-2 hover:bg-surface-soft dark:hover:bg-white/10"><ArrowRight className="h-4 w-4"/></button></div>{canManage && <button onClick={() => setShowShiftForm(value => !value)} className="btn-primary inline-flex items-center gap-2"><Plus className="h-4 w-4"/>Add shift</button>}</div>
        </header>

        {canManage && showShiftForm && <form onSubmit={event => {event.preventDefault(); shiftMutation.mutate();}} className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4"><h2 className="text-lg font-semibold">Schedule a shift</h2><p className="mt-1 text-sm text-muted">The assigned staff member gets an in-app notification.</p></div>
            <label className="text-xs font-medium text-muted">Team member<Select value={newShiftUser} onValueChange={setNewShiftUser}><SelectTrigger className="mt-1"><SelectValue placeholder="Choose a team member"/></SelectTrigger><SelectContent>{members.filter(member => member.role !== 'OWNER').map(member => <SelectItem key={member.user.id} value={member.user.id}>{member.user.fullName ?? member.user.email}</SelectItem>)}</SelectContent></Select></label>
            <label className="text-xs font-medium text-muted">Starts<input required type="datetime-local" className="input mt-1" value={newShiftStart} onChange={event => setNewShiftStart(event.target.value)}/></label>
            <label className="text-xs font-medium text-muted">Ends<input required type="datetime-local" className="input mt-1" value={newShiftEnd} onChange={event => setNewShiftEnd(event.target.value)}/></label>
            <div className="flex items-end"><button disabled={!newShiftUser || shiftMutation.isPending} className="btn-primary w-full">{shiftMutation.isPending ? 'Saving…' : 'Save shift'}</button></div>
        </form>}

        {nextShift && <section className="relative overflow-hidden rounded-2xl bg-[#20291c] p-5 text-white shadow-sm sm:p-6"><div className="absolute -right-6 -top-10 h-44 w-44 rounded-full bg-[#c5ef7c]/10 blur-2xl"/><div className="relative flex flex-wrap items-center justify-between gap-4"><div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-[#c5ef7c]"><Sparkles className="h-4 w-4"/>Your next shift</p><h2 className="mt-2 text-2xl font-semibold">{format(new Date(nextShift.startsAt), 'EEEE, MMMM d')}</h2><p className="mt-1 text-sm text-white/70">{format(new Date(nextShift.startsAt), 'h:mm a')} – {format(new Date(nextShift.endsAt), 'h:mm a')}{nextShift.note ? ` · ${nextShift.note}` : ''}</p></div><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c5ef7c] text-lg font-bold text-[#20291c]"><Clock3 className="h-6 w-6"/></div></div></section>}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,.75fr)]">
            <section className="overflow-hidden rounded-2xl border border-hairline bg-surface-card shadow-sm dark:border-white/10 dark:bg-surface-dark-elevated">
                <div className="flex items-center justify-between border-b border-hairline px-5 py-4 dark:border-white/10"><div><h2 className="font-semibold">Monthly calendar</h2><p className="mt-0.5 text-xs text-muted">Select a day to see the full shift details.</p></div><button onClick={() => {setMonth(startOfMonth(new Date())); setSelectedDay(new Date());}} className="rounded-lg px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10">Today</button></div>
                <div className="grid grid-cols-7 border-b border-hairline bg-surface-soft/60 dark:border-white/10 dark:bg-white/[.025]">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <div key={day} className="py-3 text-center text-[10px] font-bold uppercase tracking-wider text-muted sm:text-xs">{day}</div>)}</div>
                <div className="grid grid-cols-7">
                    {days.map(day => {
                        const dayShifts = byDay.get(dateKey(day)) ?? [];
                        const mine = dayShifts.filter(shift => shift.userId === userId).length;
                        const active = isSameDay(day, selectedDay);
                        return <button key={dateKey(day)} onClick={() => setSelectedDay(day)} aria-pressed={active} className={`min-h-[76px] border-b border-r border-hairline p-1.5 text-left transition-colors sm:min-h-[112px] sm:p-2.5 dark:border-white/[.07] ${!isSameMonth(day, month) ? 'bg-surface-soft/40 text-muted-soft dark:bg-black/10' : 'bg-transparent'} ${active ? 'relative z-[1] ring-2 ring-inset ring-primary' : 'hover:bg-primary/[.045]'}`}>
                            <span className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold sm:mx-0 sm:h-8 sm:w-8 ${isSameDay(day, new Date()) ? 'bg-[#20291c] text-[#c5ef7c]' : ''}`}>{format(day, 'd')}</span>
                            <div className="mt-1 space-y-1">{dayShifts.slice(0, 2).map(shift => <div key={shift.id} className={`truncate rounded-md px-1.5 py-1 text-[9px] font-medium sm:text-[11px] ${shift.userId === userId ? 'bg-[#c5ef7c]/35 text-[#34451e] dark:text-[#d9f4ad]' : 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200'}`}><span className="hidden sm:inline">{format(new Date(shift.startsAt), 'h:mm')} </span>{shift.userId === userId ? 'You' : (shift.user?.fullName ?? shift.user?.email?.split('@')[0])}</div>)}{dayShifts.length > 2 && <p className="pl-1 text-[9px] text-muted">+{dayShifts.length - 2} more</p>}</div>
                        </button>;
                    })}
                </div>
                <div className="flex flex-wrap gap-4 px-5 py-3 text-xs text-muted"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#c5ef7c]"/>Your shift</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-sky-400"/>Team shift</span></div>
            </section>

            <aside className="rounded-2xl border border-hairline bg-surface-card p-5 shadow-sm dark:border-white/10 dark:bg-surface-dark-elevated sm:p-6">
                <section className="mb-6 rounded-xl border border-primary/20 bg-primary/[.045] p-4">
                    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Available to claim</p><p className="mt-1 text-xs text-muted">Help a teammate by taking their offered shift.</p></div><span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{offers.length}</span></div>
                    <div className="mt-3 space-y-2">{offers.slice(0, 4).map((offer: any) => <div key={offer.id} className="rounded-lg border border-hairline bg-canvas p-3 dark:border-white/10 dark:bg-white/[.03]"><p className="text-sm font-semibold">{format(new Date(offer.shift.startsAt), 'EEEE, MMM d')}</p><p className="mt-0.5 text-xs text-muted">{offer.requester.fullName ?? offer.requester.email} · {format(new Date(offer.shift.startsAt), 'h:mm a')}–{format(new Date(offer.shift.endsAt), 'h:mm a')}</p><button onClick={() => acceptOfferMutation.mutate(offer.id)} disabled={acceptOfferMutation.isPending} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#20291c] px-3 py-2 text-xs font-semibold text-[#c5ef7c] disabled:opacity-50"><Handshake className="h-3.5 w-3.5"/>{acceptOfferMutation.isPending ? 'Accepting…' : 'Take this shift'}</button></div>)}{offers.length === 0 && <p className="pt-2 text-xs text-muted">No open shift offers right now.</p>}</div>
                </section>
                <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-muted">Daily lineup</p><h2 className="mt-1 text-xl font-semibold">{format(selectedDay, 'EEEE, MMM d')}</h2></div><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{selectedShifts.length} {selectedShifts.length === 1 ? 'shift' : 'shifts'}</span></div>
                <div className="mt-5 space-y-3">
                    {isLoading && <p className="py-8 text-center text-sm text-muted">Loading your team’s schedule…</p>}
                    {isError && <p className="rounded-xl bg-error/5 p-4 text-sm text-error">Couldn’t load the schedule. Please refresh and try again.</p>}
                    {!isLoading && !isError && selectedShifts.length === 0 && <div className="rounded-xl border border-dashed border-hairline px-4 py-9 text-center dark:border-white/10"><CalendarDays className="mx-auto h-8 w-8 text-muted-soft"/><p className="mt-3 text-sm font-medium">A clear day</p><p className="mt-1 text-xs text-muted">No shifts scheduled for this date.</p></div>}
                    {selectedShifts.map(shift => {
                        const isMine = shift.userId === userId;
                        const name = isMine ? 'Your shift' : (shift.user?.fullName ?? shift.user?.email ?? 'Team member');
                        return <article key={shift.id} className={`rounded-xl border p-4 ${isMine ? 'border-[#c5ef7c]/70 bg-[#c5ef7c]/10 dark:bg-[#c5ef7c]/[.06]' : 'border-hairline dark:border-white/10'}`}>
                            <div className="flex items-start gap-3"><div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${isMine ? 'bg-[#c5ef7c] text-[#25321a]' : 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-100'}`}>{isMine ? 'YOU' : initials(name)}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{name}</p>{isMine && <span className="rounded-full bg-[#c5ef7c]/40 px-2 py-0.5 text-[10px] font-bold text-[#34451e] dark:text-[#e4f8c7]">MY SHIFT</span>}</div><p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Clock3 className="h-3.5 w-3.5"/>{format(new Date(shift.startsAt), 'h:mm a')} – {format(new Date(shift.endsAt), 'h:mm a')}</p>{shift.note && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><MapPin className="h-3.5 w-3.5"/>{shift.note}</p>}
                                {isMine && new Date(shift.startsAt) > new Date() && <button onClick={() => swapMutation.mutate(shift.id)} disabled={swapMutation.isPending} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-xs font-semibold transition-colors hover:border-primary hover:text-primary disabled:opacity-50 dark:border-white/10"><Handshake className="h-3.5 w-3.5"/>{swapMutation.isPending ? 'Sharing offer…' : 'Offer shift to team'}</button>}
                            </div></div>
                        </article>;
                    })}
                </div>
            </aside>
        </div>
    </main>;
}
