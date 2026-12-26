'use client';

import {useEffect, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {Bell, BellRing, Volume2, VolumeX} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/Popover';
import {useTranslations} from 'next-intl';
import {useDates} from '@/lib/dates';
import {useServerText} from '@/lib/staff-language';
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

/** Polls for team notifications and plays the chime. Call it once per page: the
 * bell can appear in more than one place, the sound must not. */
export function useStaffNotifications(venueId: string) {
    const queryClient = useQueryClient();
    const serverText = useServerText();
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
            fresh.forEach(item => new Notification(serverText(item.title), {body: serverText(item.message)}));
        }
    }, [notifications, soundEnabled, serverText]);

    function toggleSound() {
        const next = !soundEnabled;
        setSoundEnabled(next);
        localStorage.setItem(soundStorageKey, next ? 'on' : 'off');
        if (next) playChime();
    }

    return {
        notifications,
        soundEnabled,
        toggleSound,
        markRead: (id: string) => readMutation.mutate(id),
        unreadCount: notifications.filter(item => !item.readAt).length,
    };
}

/** The bell and its list, for the sidebar (`dark`) or the top bar. */
export function StaffNotificationBell({feed, variant}: {feed: ReturnType<typeof useStaffNotifications>; variant: 'dark' | 'light'}) {
    const t = useTranslations('nav');
    const router = useRouter();
    const format = useDates();
    const serverText = useServerText();
    const [open, setOpen] = useState(false);
    const {notifications, soundEnabled, toggleSound, markRead, unreadCount} = feed;

    async function enableDesktopAlerts() {
        if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    }

    function openNotification(item: StaffNotification) {
        if (!item.readAt) markRead(item.id);
        setOpen(false);
        if (item.link) router.push(item.link);
    }

    return <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
            aria-label={unreadCount ? t('notificationsUnread', {count: unreadCount}) : t('notifications')}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${variant === 'dark'
                ? 'text-gray-300 hover:bg-white/10 hover:text-white data-[state=open]:bg-white/10'
                : 'text-ink hover:bg-surface-card data-[state=open]:bg-surface-card dark:text-white dark:hover:bg-white/10 dark:data-[state=open]:bg-white/10'}`}
        >
            {unreadCount ? <BellRing className="h-5 w-5" aria-hidden/> : <Bell className="h-5 w-5" aria-hidden/>}
            {unreadCount > 0 && <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error px-1 text-[11px] font-semibold leading-none text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </PopoverTrigger>
        <PopoverContent align={variant === 'dark' ? 'start' : 'end'} aria-label={t('notifications')} className="w-[min(calc(100vw-1.5rem),380px)] overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-hairline py-2 pl-4 pr-2 dark:border-white/10">
                <h2 className="text-base">{t('notifications')}</h2>
                <button onClick={toggleSound} aria-pressed={soundEnabled} aria-label={t('notificationSound')} title={soundEnabled ? t('soundOff') : t('soundOn')} className="icon-btn">
                    {soundEnabled ? <Volume2 className="h-[18px] w-[18px]" aria-hidden/> : <VolumeX className="h-[18px] w-[18px]" aria-hidden/>}
                </button>
            </div>
            <div className="max-h-[min(55vh,26rem)] divide-y divide-hairline-soft overflow-auto overscroll-contain dark:divide-white/10">
                {notifications.length === 0 && <div className="px-5 py-10 text-center"><p className="text-sm font-medium text-ink dark:text-white">{t('nothingNew')}</p><p className="mt-1 text-sm text-muted">{t('nothingNewText')}</p></div>}
                {notifications.map(item => <button key={item.id} onClick={() => openNotification(item)} className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-soft dark:hover:bg-white/[.04]">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? 'bg-transparent' : 'bg-primary dark:bg-lime'}`}><span className="sr-only">{item.readAt ? '' : t('unread')}</span></span>
                    <span className="min-w-0 flex-1">
                        <span className={`block text-sm text-ink dark:text-white ${item.readAt ? '' : 'font-semibold'}`}>{serverText(item.title)}</span>
                        <span className="mt-0.5 block text-sm text-muted">{serverText(item.message)}</span>
                        <span className="mt-1 block text-xs text-muted-soft">{format(item.createdAt, {day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'})}</span>
                    </span>
                </button>)}
            </div>
            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && <button onClick={enableDesktopAlerts} className="min-h-11 w-full border-t border-hairline px-4 text-left text-sm font-medium text-primary-active hover:bg-surface-soft dark:border-white/10 dark:text-lime dark:hover:bg-white/5">{t('desktopAlerts')}</button>}
        </PopoverContent>
    </Popover>;
}
