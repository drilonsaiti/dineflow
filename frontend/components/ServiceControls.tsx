'use client';

import {useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {CirclePause, Search, UtensilsCrossed, X} from 'lucide-react';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';
import {Popover, PopoverClose, PopoverContent, PopoverTrigger} from '@/components/ui/Popover';
import {useToast} from '@/components/ui/Toast';
import {useVenueBasics} from '@/hooks/useVenueBasics';
import {useTranslations} from 'next-intl';
import {useDates} from '@/lib/dates';
import {api} from '@/lib/api';
import {queryKeys} from '@/lib/query-keys';

type PauseLength = 0 | 15 | 30 | 60 | 'day';
const LENGTHS: {minutes: PauseLength; text: string}[] = [
    {minutes: 15, text: 'minutes15'}, {minutes: 30, text: 'minutes30'}, {minutes: 60, text: 'hour1'}, {minutes: 'day', text: 'untilMorning'},
];

function usePauseOrders(venueId: string) {
    const tc = useTranslations('common');
    const cache = useQueryClient();
    const toast = useToast();
    return useMutation({
        mutationFn: (minutes: PauseLength) => api.post(`/venues/${venueId}/pause-orders`, {minutes}),
        onSuccess: () => cache.invalidateQueries({queryKey: queryKeys.venueBasics(venueId)}),
        onError: (error: Error) => toast(error.message || tc('failed'), 'error'),
    });
}

const until = (value: string, format: ReturnType<typeof useDates>) => {
    const end = new Date(value);
    const sameDay = end.toDateString() === new Date().toDateString();
    return format(end, {...(sameDay ? {} : {weekday: 'long'}), hour: '2-digit', minute: '2-digit'});
};

/** Sits above the tickets while guests can't order, so nobody wonders why it
 * is quiet. */
export function PausedNotice({venueId, now, canPause}: {venueId: string; now: number; canPause: boolean}) {
    const t = useTranslations('orders');
    const format = useDates();
    const {data} = useVenueBasics(venueId);
    const pause = usePauseOrders(venueId);
    if (!data?.ordersPausedUntil || Date.parse(data.ordersPausedUntil) <= now) return null;
    return <p className="df-alert" role="status">{t('pausedUntil', {time: until(data.ordersPausedUntil, format)})} {canPause && <button disabled={pause.isPending} onClick={() => pause.mutate(0)}>{t('resume')}</button>}</p>;
}

export function ServiceControls({venueId, now, canPause}: {venueId: string; now: number; canPause: boolean}) {
    const t = useTranslations('orders');
    const [soldOut, setSoldOut] = useState(false);
    const {data} = useVenueBasics(venueId);
    const pause = usePauseOrders(venueId);
    const paused = Boolean(data?.ordersPausedUntil && Date.parse(data.ordersPausedUntil) > now);

    return <div className="df-service">
        <button onClick={() => setSoldOut(true)} aria-label={t('soldOutDishes')}><UtensilsCrossed aria-hidden/><span>{t('soldOut')}</span></button>
        {canPause && !paused && <Popover>
            <PopoverTrigger aria-label={t('pauseGuests')}><CirclePause aria-hidden/><span>{t('pause')}</span></PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-2">
                <p className="px-3 pb-1 pt-2 text-sm text-muted">{t('stopFor')}</p>
                {LENGTHS.map(({minutes, text}) => <PopoverClose key={text} onClick={() => pause.mutate(minutes)} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-ink hover:bg-surface-soft dark:text-white dark:hover:bg-white/5">{t(text)}</PopoverClose>)}
                <p className="px-3 pb-2 pt-1 text-xs text-muted">{t('pauseHint')}</p>
            </PopoverContent>
        </Popover>}
        {soldOut && <SoldOutDialog venueId={venueId} onClose={() => setSoldOut(false)}/>}
    </div>;
}

interface AvailabilityCategory {id: string; name: string; items: {id: string; name: string; isAvailable: boolean; backAt: string | null; stockCount: number | null}[]}

function SoldOutDialog({venueId, onClose}: {venueId: string; onClose: () => void}) {
    const t = useTranslations('orders');
    const tc = useTranslations('common');
    const cache = useQueryClient();
    const [search, setSearch] = useState('');
    const {data: categories, isError} = useQuery({queryKey: queryKeys.availability(venueId), queryFn: () => api.get<AvailabilityCategory[]>(`/venues/${venueId}/menu/availability`)});
    const change = useMutation({
        mutationFn: ({id, isAvailable}: {id: string; isAvailable: boolean}) => api.patch(`/venues/${venueId}/menu/items/${id}/availability`, {isAvailable, untilTomorrow: !isAvailable}),
        onSettled: () => Promise.all([queryKeys.availability(venueId), queryKeys.menuCategories(venueId), ['public-menu']].map(queryKey => cache.invalidateQueries({queryKey}))),
    });
    const term = search.trim().toLowerCase();
    // What is off comes first: that is the list the kitchen checks.
    const shown = (categories ?? []).map(category => ({...category, items: category.items.filter(item => item.name.toLowerCase().includes(term)).sort((a, b) => Number(a.isAvailable) - Number(b.isAvailable))})).filter(category => category.items.length);

    return <Dialog open onOpenChange={open => !open && onClose()}>
        <DialogContent aria-describedby={undefined} className="flex h-[min(88dvh,44rem)] max-w-md flex-col overflow-hidden !p-0">
            <div className="flex items-center justify-between py-2.5 pl-5 pr-2"><DialogTitle className="text-xl">{t('soldOutDishes')}</DialogTitle><button onClick={onClose} className="icon-btn" aria-label={tc('close')}><X className="h-5 w-5" aria-hidden/></button></div>
            <div className="border-b border-hairline px-5 pb-3 dark:border-white/10">
                <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden/><input type="search" aria-label={t('find')} placeholder={t('find')} className="input pl-10" value={search} onChange={event => setSearch(event.target.value)}/></div>
                <p className="field-hint">{t('soldOutHint')}</p>
                {(change.isError || isError) && <p role="alert" className="mt-2 text-sm text-error dark:text-[#ffaba1]">{tc('failed')}</p>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
                {!categories && !isError && <p role="status" className="py-6 text-sm text-muted">{t('loadingMenu')}</p>}
                {categories && shown.length === 0 && <p className="py-6 text-sm text-muted">{t('noMatch')}</p>}
                {shown.map(category => <section key={category.id} aria-label={category.name}>
                    <h3 className="pb-1 pt-4 text-sm text-muted">{category.name}</h3>
                    <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">{category.items.map(item => <li key={item.id} className="flex items-center gap-3 py-1.5">
                        <span className="min-w-0 flex-1"><span className={`block font-medium ${item.isAvailable ? 'text-ink dark:text-white' : 'text-muted'}`}>{item.name}</span>
                            {!item.isAvailable && <span className="block text-sm text-error dark:text-[#ffaba1]">{item.stockCount === 0 ? t('noStock') : item.backAt ? t('offUntilTomorrow') : t('offUntilOn')}</span>}
                            {item.isAvailable && item.stockCount !== null && <span className="block text-sm text-muted">{t('left', {count: item.stockCount})}</span>}</span>
                        <button disabled={change.isPending || item.stockCount === 0} onClick={() => change.mutate({id: item.id, isAvailable: !item.isAvailable})} aria-label={t(item.isAvailable ? 'markSoldOut' : 'bringBackName', {name: item.name})} className="btn-secondary !min-h-[42px] !px-3.5">{item.isAvailable ? t('soldOut') : t('bringBack')}</button>
                    </li>)}</ul>
                </section>)}
            </div>
        </DialogContent>
    </Dialog>;
}
