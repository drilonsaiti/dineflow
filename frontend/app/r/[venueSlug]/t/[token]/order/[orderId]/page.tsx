'use client';

import {use, useState} from 'react';
import Link from 'next/link';
import {Banknote, CheckCircle2, Hand, Info, Minus, Plus, ReceiptText, Star} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {
    useEstimatedWait,
    useOrderTracking,
    useSubmitFeedback,
} from '@/hooks/usePublicOrders';
import {
    useActiveTableRequests,
    useCreateTableRequest,
} from '@/hooks/useTableRequestsPublic';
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
    const tCart = useTranslations('cart');
    const tCommon = useTranslations('common');

    const currency = useVenueCurrencyPublic();
    const {count: cartCount} = useCart(); // the cart bar is already the main action then

    const {data: order, error, refetch: refetchOrder} = useOrderTracking(orderId, token);
    const {data: estimatedWaitData} = useEstimatedWait(venueSlug);
    const {data: activeRequests = []} = useActiveTableRequests(token);

    const createRequestMutation = useCreateTableRequest(token);
    const feedbackMutation = useSubmitFeedback(orderId);

    const [showGuestCount, setShowGuestCount] = useState(false);
    const [guestCount, setGuestCount] = useState(2);
    const [tipPercent, setTipPercent] = useState(0);
    const [requestResult, setRequestResult] = useState<any>(null);
    const [requestFailed, setRequestFailed] = useState(false);

    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    const [feedbackSent, setFeedbackSent] = useState(false);

    const statusLabels: Record<string, string> = {
        RECEIVED: t('statusReceived'),
        VIEWED: t('statusViewed'),
        PREPARING: t('statusPreparing'),
        READY: t('statusReady'),
        SERVED: t('statusServed'),
        CANCELLED: t('statusCancelled'),
    };

    async function sendTableRequest(
        type: 'CALL_WAITER' | 'REQUEST_BILL_CASH',
        count?: number,
        tip?: number,
    ) {
        setRequestFailed(false);
        try {
            setRequestResult(await createRequestMutation.mutateAsync({type, guestCount: count, tipPercent: tip}));
            setShowGuestCount(false);
        } catch {
            setRequestFailed(true);
        }
    }

    async function submitFeedback() {
        if (rating === 0) return;

        await feedbackMutation.mutateAsync({
            tableToken: token,
            rating,
            comment: comment || undefined,
        });

        setFeedbackSent(true);
    }

    if (error && !order) {
        return <GuestLoadError error={error} onRetry={() => refetchOrder()}/>;
    }

    if (!order) {
        return <div role="status" aria-label={t('loading')} className="space-y-4 p-4 pt-6"><div className="h-16 w-48 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/><div className="h-40 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/></div>;
    }

    const currentIndex = STATUS_STEPS.indexOf(order.status as any);

    const activeBillRequest = activeRequests.find(
        (r: any) => r.type === 'REQUEST_BILL_CASH',
    );

    const cancelled = order.status === 'CANCELLED';
    const waiting = ['RECEIVED', 'VIEWED', 'PREPARING'].includes(order.status);
    const step = 'flex h-11 w-11 items-center justify-center text-ink disabled:text-muted-soft/50 dark:text-white';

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

            {order.status === 'SERVED' && !feedbackSent && (
                <section className="rounded-2xl p-5 text-center" style={{backgroundColor: 'color-mix(in srgb, var(--brand-color) 10%, transparent)'}}>
                    <h2 className="text-lg">{t('howWasEverything')}</h2>
                    <div className="mt-2 flex justify-center">
                        {[1, 2, 3, 4, 5].map((n) => (
                            <button key={n} onClick={() => setRating(n)} aria-label={t('starLabel', {n})} aria-pressed={n === rating} className="flex h-12 w-12 items-center justify-center">
                                <Star className={`h-8 w-8 ${n <= rating ? 'fill-current text-warning' : 'text-muted-soft'}`} aria-hidden/>
                            </button>
                        ))}
                    </div>
                    {rating > 0 && <div className="mt-3 space-y-3">
                        <textarea className="input" rows={2} aria-label={t('feedbackPlaceholder')} placeholder={t('feedbackPlaceholder')} value={comment} onChange={(e) => setComment(e.target.value)}/>
                        <button onClick={submitFeedback} disabled={feedbackMutation.isPending} className="btn-brand w-full">{feedbackMutation.isPending ? t('submitting') : t('submit')}</button>
                    </div>}
                </section>
            )}
            {feedbackSent && <p role="status" className="flex items-center gap-2 text-ink dark:text-white"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden/>{t('thanksForFeedback')}</p>}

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
                <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => sendTableRequest('CALL_WAITER')} disabled={createRequestMutation.isPending} className="btn-secondary !min-h-[52px] !rounded-xl !px-3 leading-5"><Hand className="h-5 w-5 shrink-0" aria-hidden/>{t('callWaiter')}</button>
                    <button onClick={() => setShowGuestCount(!showGuestCount)} aria-expanded={showGuestCount} className="btn-secondary !min-h-[52px] !rounded-xl !px-3 leading-5"><Banknote className="h-5 w-5 shrink-0" aria-hidden/>{t('payCash')}</button>
                </div>

                {requestFailed && <p role="alert" className="text-sm font-medium text-error dark:text-[#ffaba1]">{tCommon('loadFailed')}</p>}
                {requestResult && !requestFailed && (
                    <div role="status" className="rounded-xl bg-success/10 p-4 text-sm font-medium text-success dark:bg-success/25 dark:text-[#a8e0bd]">
                        {requestResult.type === 'CALL_WAITER' && t('waiterOnWay')}
                        {requestResult.type === 'REQUEST_BILL_CASH' && <>{t('billBroughtCash')}{requestResult.shareCents?.length > 0 && <span className="block">{requestResult.shareCents.map((cents: number) => formatCents(cents, currency)).join(' + ')}</span>}</>}
                    </div>
                )}

                {activeBillRequest && !requestResult && (
                    <p className="flex items-start gap-2.5 rounded-xl bg-surface-card p-4 text-sm text-ink dark:bg-white/[0.07] dark:text-white">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden/>
                        <span>{t('alreadyRequestedBill')}{activeBillRequest.guestCount && ` ${t('splittingWays', {n: activeBillRequest.guestCount})}`}{t('tapToAdjust')}</span>
                    </p>
                )}

                {showGuestCount && (
                    <div className="space-y-5 rounded-2xl border border-hairline p-4 dark:border-white/15">
                        <div className="flex items-center justify-between gap-4">
                            <p className="font-medium text-ink dark:text-white">{t('splitBillPrompt')}</p>
                            <div className="flex shrink-0 items-center rounded-xl border border-hairline dark:border-white/15">
                                <button onClick={() => setGuestCount(Math.max(1, guestCount - 1))} disabled={guestCount <= 1} className={step} aria-label={tCart('decreaseQuantity')}><Minus className="h-4 w-4" aria-hidden/></button>
                                <span aria-live="polite" className="min-w-6 text-center font-semibold text-ink dark:text-white">{guestCount}</span>
                                <button onClick={() => setGuestCount(Math.min(200, guestCount + 1))} disabled={guestCount >= 200} className={step} aria-label={tCart('increaseQuantity')}><Plus className="h-4 w-4" aria-hidden/></button>
                            </div>
                        </div>
                        <fieldset>
                            <legend className="font-medium text-ink dark:text-white">{t('addTip')}</legend>
                            <div className="mt-2 grid grid-cols-4 gap-2">
                                {[0, 10, 15, 20].map((p) => {
                                    const active = tipPercent === p;
                                    return <button key={p} aria-pressed={active} onClick={() => setTipPercent(p)} className={`min-h-11 rounded-lg border px-1 text-sm font-medium leading-4 ${active ? '' : 'border-hairline text-ink dark:border-white/15 dark:text-white'}`}
                                        style={active ? {backgroundColor: 'var(--brand-color)', borderColor: 'var(--brand-color)', color: 'var(--brand-ink)'} : undefined}>{p === 0 ? t('noTip') : `${p}%`}</button>;
                                })}
                            </div>
                        </fieldset>
                        <div className="space-y-1">
                            <button onClick={() => sendTableRequest('REQUEST_BILL_CASH', guestCount, tipPercent)} disabled={createRequestMutation.isPending} className="btn-brand w-full">{t('requestBill')}</button>
                            <button onClick={() => sendTableRequest('REQUEST_BILL_CASH')} disabled={createRequestMutation.isPending} className="btn-ghost w-full">{t('justBringBill')}</button>
                        </div>
                    </div>
                )}

                <Link href={`/r/${venueSlug}/t/${token}/tab`} className="btn-ghost w-full"><ReceiptText className="h-4 w-4" aria-hidden/>{t('itemizedBill')}</Link>
            </div>
        </div>
    );
}
