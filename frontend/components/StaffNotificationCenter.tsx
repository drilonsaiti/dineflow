'use client';

import {useEffect, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Bell, BellRing, Check, Clock3, Volume2, VolumeX} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {api} from '@/lib/api';

type StaffNotification = {id: string; kind: string; title: string; message: string; link?: string | null; createdAt: string; readAt?: string | null};
const soundStorageKey = 'dineflow-staff-notification-sound';

function playChime() {
    const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    void context.resume().catch(() => undefined);
    const now = context.currentTime;
    [660, 880].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + index * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.13, now + index * 0.14 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.14 + 0.22);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now + index * 0.14);
        oscillator.stop(now + index * 0.14 + 0.24);
    });
    window.setTimeout(() => void context.close(), 800);
}

export function StaffNotificationCenter({venueId}: {venueId: string}) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(false);
    const seenIds = useRef<Set<string> | null>(null);
    const {data: notifications = []} = useQuery({
        queryKey: ['staff-notifications', venueId],
        queryFn: () => api.get<StaffNotification[]>(`/venues/${venueId}/staff/notifications`),
        enabled: !!venueId,
        refetchInterval: 10000,
        refetchIntervalInBackground: true,
    });
    const readMutation = useMutation({
        mutationFn: (id: string) => api.patch(`/venues/${venueId}/staff/notifications/${id}/read`),
        onSuccess: () => queryClient.invalidateQueries({queryKey: ['staff-notifications', venueId]}),
    });

    useEffect(() => {
        const saved = localStorage.getItem(soundStorageKey);
        setSoundEnabled(saved !== 'off');
    }, []);

    useEffect(() => {
        if (seenIds.current === null) {
            seenIds.current = new Set(notifications.map(item => item.id));
            return;
        }
        const fresh = notifications.filter(item => !seenIds.current?.has(item.id));
        if (!fresh.length) return;
        fresh.forEach(item => seenIds.current?.add(item.id));
        if (soundEnabled) playChime();
        if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            fresh.forEach(item => new Notification(item.title, {body: item.message}));
        }
    }, [notifications, soundEnabled]);

    function toggleSound() {
        const next = !soundEnabled;
        setSoundEnabled(next);
        localStorage.setItem(soundStorageKey, next ? 'on' : 'off');
        if (next) playChime();
    }

    async function enableDesktopAlerts() {
        if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    }

    function openNotification(item: StaffNotification) {
        if (!item.readAt) readMutation.mutate(item.id);
        setOpen(false);
        if (item.link) router.push(item.link);
    }

    const unreadCount = notifications.filter(item => !item.readAt).length;
    return <div className="fixed right-3 top-[4.25rem] z-50 lg:right-5 lg:top-5">
        <button onClick={() => setOpen(value => !value)} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-hairline bg-canvas/95 text-ink shadow-elevated backdrop-blur transition hover:border-primary/40 dark:border-white/10 dark:bg-surface-dark-elevated dark:text-white">
            {unreadCount ? <BellRing className="h-5 w-5"/> : <Bell className="h-5 w-5"/>}
            {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e6573f] px-1 text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </button>
        {open && <section aria-label="Notifications" className="absolute right-0 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-hairline bg-canvas shadow-2xl dark:border-white/10 dark:bg-surface-dark-elevated">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-3 dark:border-white/10"><div><h2 className="text-sm font-semibold">Notifications</h2><p className="text-[11px] text-muted">Shift assignments and team offers</p></div><button onClick={toggleSound} title={soundEnabled ? 'Turn sound off' : 'Turn sound on'} className={`rounded-lg p-2 ${soundEnabled ? 'text-primary' : 'text-muted hover:text-ink dark:hover:text-white'}`}>{soundEnabled ? <Volume2 className="h-4 w-4"/> : <VolumeX className="h-4 w-4"/>}</button></div>
            <div className="max-h-[55vh] divide-y divide-hairline overflow-auto dark:divide-white/10">
                {notifications.length === 0 && <div className="px-5 py-10 text-center"><Bell className="mx-auto h-7 w-7 text-muted-soft"/><p className="mt-2 text-sm font-medium">You’re all caught up</p><p className="mt-1 text-xs text-muted">New team updates will show here.</p></div>}
                {notifications.map(item => <button key={item.id} onClick={() => openNotification(item)} className={`flex w-full gap-3 px-4 py-3.5 text-left transition hover:bg-surface-soft dark:hover:bg-white/[.04] ${!item.readAt ? 'bg-primary/[.045]' : ''}`}><span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${!item.readAt ? 'bg-primary/15 text-primary' : 'bg-surface-soft text-muted dark:bg-white/[.07]'}`}>{item.readAt ? <Check className="h-4 w-4"/> : <BellRing className="h-4 w-4"/>}</span><span className="min-w-0 flex-1"><span className="flex items-start justify-between gap-2"><span className="text-xs font-semibold">{item.title}</span>{!item.readAt && <i className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"/>}</span><span className="mt-1 block text-xs leading-5 text-muted">{item.message}</span><span className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-soft"><Clock3 className="h-3 w-3"/>{new Date(item.createdAt).toLocaleString()}</span></span></button>)}
            </div>
            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && <button onClick={enableDesktopAlerts} className="w-full border-t border-hairline px-4 py-3 text-left text-xs font-semibold text-primary hover:bg-primary/[.04] dark:border-white/10">Enable desktop alerts</button>}
        </section>}
    </div>;
}
