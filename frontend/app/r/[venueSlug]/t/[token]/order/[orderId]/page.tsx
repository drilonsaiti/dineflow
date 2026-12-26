'use client';

import {use, useEffect, useRef} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ReceiptText, RotateCcw} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {
    useEstimatedWait,
    useOrderTracking,
} from '@/hooks/usePublicOrders';
import {useOrderAgain} from '@/hooks/useTableCart';
import {useTableInfo} from '@/hooks/useTableInfo';
import {RateMeal} from '@/components/RateMeal';
import {TableHelp} from '@/components/TableHelp';
import {useVenueCurrencyPublic} from '../../layout';
import {formatCents} from '@/lib/money';
import {useCart} from '@/components/CartContext';
import {GuestLoadError} from '@/components/GuestLoadError';

const STATUS_STEPS = [
    'RECEIVED',
    'VIEWED',
    'PREPARING',
    'READY',
    'SERVED',
] as const;

export default function OrderTrackingPage({
                                              params,
                                          }: {
    params: Promise<{
        venueSlug: string;
        token: string;
        orderId: string;
    }>;
}) {
    const {venueSlug, token, orderId} = use(params);

    const t = useTranslations('tracking');
    const tCommon = useTranslations('common');

    const currency = useVenueCurrencyPublic();
    const router = useRouter();
    const {count: cartCount, guestName} = useCart(); // the cart bar is already the main action then

    const {data: order, error, refetch: refetchOrder} = useOrderTracking(orderId, token);
    const {data: estimatedWaitData} = useEstimatedWait(venueSlug);
    const {data: table} = useTableInfo(token);
    const again = useOrderAgain(token);

    // The phone may be in a pocket or behind another app while they wait.
    const previousStatus = useRef<string | null>(null);
    useEffect(() => {
        if (!order) return;
        const justReady = previousStatus.current !== null && previousStatus.current !== 'READY' && order.status === 'READY';
        previousStatus.current = order.status;
        if (justReady) navigator.vibrate?.([200, 100, 200]);
        const title = document.title;
        document.title = `#${order.dailyNumber} ${statusLabels[order.status]}`;
        return () => { document.title = title; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [order?.status]);

    const statusLabels: Record<string, string> = {
        RECEIVED: t('statusReceived'),
        VIEWED: t('statusViewed'),
        PREPARING: t('statusPreparing'),
        READY: t('statusReady'),
        SERVED: t('statusServed'),
        CANCELLED: t('statusCancelled'),
    };

    function orderAgain() {
        again.mutate({orderId, addedByLabel: guestName || undefined}, {onSuccess: ({added, skipped}) => {
            // With something missing, stay here so the guest sees what.
            if (added && !skipped.length) router.push(`/r/${venueSlug}/t/${token}/cart`);
        }});
    }

    if (error && !order) {
        return <GuestLoadError error={error} onRetry={() => refetchOrder()}/>;
    }

    if (!order) {
        return <div role="status" aria-label={t('loading')} className="space-y-4 p-4 pt-6"><div className="h-16 w-48 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/><div className="h-40 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/></div>;
    }

    const currentIndex = STATUS_STEPS.indexOf(order.status as any);

    const cancelled = order.status === 'CANCELLED';
    const waiting = ['RECEIVED', 'VIEWED', 'PREPARING'].includes(order.status);

    return (
        <div className="space-y-6 px-4 pt-6">
            <section aria-label={t('orderStatus')}>
                <p className="text-muted">{t('orderLabel')} #{order.dailyNumber}{order.customerName && ` ${t('for', {name: order.customerName})}`}</p>
                <div role="status"><h1 className={`mt-1 text-4xl ${cancelled ? '!text-error dark:!text-[#ffaba1]' : ''}`}>{statusLabels[order.status]}</h1></div>
                {cancelled ? <p className="mt-2 text-body dark:text-gray-300">{t('cancelled')}</p> : <>
                    <div aria-hidden className="mt-4 flex gap-1.5">
                        {STATUS_STEPS.map((status, i) => <span key={status} className={`h-2 flex-1 rounded-sm ${i <= currentIndex ? '' : 'bg-surface-strong dark:bg-white/15'}`} style={i <= currentIndex ? {backgroundColor: 'var(--brand-color)'} : undefined}/>)}
                    </div>
                    {waiting && estimatedWaitData?.avgMinutes != null && <p className="mt-3 text-sm text-muted">{t('typicalWait', {minutes: Math.round(estimatedWaitData.avgMinutes)})}</p>}
                </>}
            </section>

            {order.status === 'SERVED' && <RateMeal token={token} orderId={orderId} reviewUrl={table?.reviewUrl}/>}

            <section className="border-y border-hairline dark:border-white/10">
                <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                    {order.items.map((item: any) => (
                        <li key={item.id} className="flex items-start gap-3 py-3">
                            <span className="w-6 shrink-0 text-muted">{item.quantity}×</span>
                            <span className="min-w-0 flex-1 text-ink dark:text-white">{item.menuItem.name}{item.note && <span className="block text-sm text-muted">{item.note}</span>}</span>
                            <span className="shrink-0 text-ink dark:text-white">{formatCents(item.lineTotalCents, currency)}</span>
                        </li>
                    ))}
                </ul>
                <div className="flex items-baseline justify-between border-t border-hairline py-3.5 text-lg font-semibold text-ink dark:border-white/10 dark:text-white"><span>{t('total')}</span><span>{formatCents(order.totalCents, currency)}</span></div>
            </section>

            <div className="space-y-3">
                <Link href={`/r/${venueSlug}/t/${token}`} className={cartCount > 0 ? 'btn-secondary w-full !rounded-xl' : 'btn-brand w-full'}>{t('addMoreItems')}</Link>
                <button onClick={orderAgain} disabled={again.isPending} className="btn-secondary w-full !rounded-xl"><RotateCcw className="h-4 w-4" aria-hidden/>{t('orderAgain')}</button>
                {again.isError && <p role="alert" className="text-sm font-medium text-error dark:text-[#ffaba1]">{tCommon('loadFailed')}</p>}
                {again.data && again.data.skipped.length > 0 && <p role="status" className="text-sm text-warning-ink dark:text-[#f7cf82]">{t('skipped', {names: again.data.skipped.join(', ')})}</p>}
                <TableHelp token={token} currency={currency}/>

                <Link href={`/r/${venueSlug}/t/${token}/tab`} className="btn-ghost w-full"><ReceiptText className="h-4 w-4" aria-hidden/>{t('itemizedBill')}</Link>
            </div>
        </div>
    );
}
