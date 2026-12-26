'use client';

import {useState} from 'react';
import {Copy, CopyCheck, Wifi} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/Popover';
import {RateMeal, ReviewLink} from '@/components/RateMeal';

/** Shown while the venue takes no orders by phone. The menu stays readable. */
export function PausedBanner({until}: {until: string}) {
    const t = useTranslations('paused');
    const end = new Date(until);
    const today = end.toDateString() === new Date().toDateString();
    return <p role="status" className="bg-[#fdf1d6] px-4 py-2.5 text-center text-sm text-warning-ink">
        {today ? t('until', {time: end.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}) : t('today')}
    </p>;
}

/** Staff closed the table: say goodbye and let the guest rate the meal. */
export function VisitEnded({token, orderId, reviewUrl}: {token: string; orderId: string | null; reviewUrl: string | null}) {
    const t = useTranslations('ended');
    return <div className="space-y-4 px-4 pt-6 md:px-6">
        <div><h1 className="text-2xl">{t('title')}</h1><p className="mt-1 text-muted">{t('text')} {t('stay')}</p></div>
        {orderId ? <RateMeal token={token} orderId={orderId} reviewUrl={reviewUrl}/> : <ReviewLink url={reviewUrl}/>}
    </div>;
}

export function GuestWifi({name, password}: {name: string; password: string | null}) {
    const t = useTranslations('wifi');
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(password!);
            setCopied(true);
        } catch {
            // Not allowed here; the password is on screen and can be selected.
        }
    }

    return <Popover onOpenChange={() => setCopied(false)}>
        <PopoverTrigger className="btn-ghost text-muted"><Wifi className="h-4 w-4" aria-hidden/>{t('title')}</PopoverTrigger>
        <PopoverContent className="w-72 space-y-3 p-4">
            <div><p className="text-sm text-muted">{t('network')}</p><p className="select-all break-words font-medium text-ink dark:text-white">{name}</p></div>
            {password && <><div><p className="text-sm text-muted">{t('password')}</p><p className="select-all break-words font-mono font-medium text-ink dark:text-white">{password}</p></div>
                <button onClick={copy} className="btn-secondary w-full">{copied ? <CopyCheck className="h-4 w-4" aria-hidden/> : <Copy className="h-4 w-4" aria-hidden/>}<span aria-live="polite">{copied ? t('copied') : t('copy')}</span></button></>}
        </PopoverContent>
    </Popover>;
}
