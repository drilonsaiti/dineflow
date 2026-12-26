import {useTranslations} from 'next-intl';

export function elapsedMinutes(createdAt: string, now = Date.now()): number {
    return Math.floor((now - new Date(createdAt).getTime()) / 60000);
}

/** "5m" or "1h 20m", in the staff member's language. */
export function useElapsed() {
    const tc = useTranslations('common');
    return (createdAt: string) => {
        const minutes = elapsedMinutes(createdAt);
        if (minutes < 1) return tc('justNow');
        return minutes < 60 ? tc('minutesShort', {minutes}) : tc('hoursShort', {hours: Math.floor(minutes / 60), minutes: minutes % 60});
    };
}
