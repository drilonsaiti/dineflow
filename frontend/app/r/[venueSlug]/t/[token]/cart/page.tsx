'use client';

import {use, useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {ChevronDown, MessageSquareText, Minus, Plus, Trash2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {ApiError, usePlaceOrder} from '@/hooks/usePublicOrders';
import {useBulkRemoveCartItems} from '@/hooks/useTableCart';
import {useVenueCurrencyPublic, useVenueTaxPublic} from '../layout';
import {pendingCheckout, finishCheckout} from '@/lib/checkout-key';
import {getSessionToken, sessionHeaders} from '@/lib/session';
import {api} from '@/lib/api';
import {formatCents} from '@/lib/money';
import {useCart} from '@/components/CartContext';
import {useTableInfo} from '@/hooks/useTableInfo';

export default function CartPage({
                                     params,
                                 }: {
    params: Promise<{ venueSlug: string; token: string }>;
}) {
    const {token, venueSlug} = use(params);

    const t = useTranslations('cart');

    const currency = useVenueCurrencyPublic();

    const {
        lines,
        loading,
        guestName,
        setGuestName,
        updateQuantity,
        updateNote,
        removeLine,
        subtotalCents,
    } = useCart();

    const {data: table, refetch: refetchTable} = useTableInfo(token);
    const paused = Boolean(table?.ordersPausedUntil); // the banner above says until when
    const placeOrderMutation = usePlaceOrder(token);
    const bulkRemoveMutation =
        useBulkRemoveCartItems(token);

    const {taxRatePercent, taxInclusive} =
        useVenueTaxPublic();

    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [orderNote, setOrderNote] = useState('');
    const [showDetails, setShowDetails] = useState(false);
    const [openNotes, setOpenNotes] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const router = useRouter();

    async function placeOrder() {
        setError(null);
        setSubmitting(true);

        let coords: {
            lat?: number;
            lng?: number;
        } = {};

        try {
            const position =
                await new Promise<GeolocationPosition>(
                    (resolve, reject) =>
                        navigator.geolocation.getCurrentPosition(
                            resolve,
                            reject,
                            {
                                timeout: 2000,
                            },
                        ),
                );

            coords = {
                lat: position.coords.latitude,
                lng: position.coords.longitude,
            };
        } catch {
            // Denied, unsupported, or timed out —
            // order still proceeds without location.
        }

        try {
            const order =
                await placeOrderMutation.mutateAsync({
                    cartVersion: lines[0].cartVersion,
                    customerName:
                        customerName || undefined,
                    customerPhone:
                        customerPhone || undefined,
                    note: orderNote || undefined,
                    customerLatitude: coords.lat,
                    customerLongitude: coords.lng,
                });

            router.push(
                `/r/${venueSlug}/t/${token}/order/${order.id}`,
            );
        } catch (err: unknown) {
            if (
                err instanceof ApiError &&
                err.body?.unavailableMenuItemIds
            ) {
                await bulkRemoveMutation.mutateAsync(
                    err.body.unavailableMenuItemIds,
                );

                setError(t('itemsRemoved'));
            } else if (err instanceof ApiError && err.body?.code === 'ORDERS_PAUSED') {
                await refetchTable();
            } else {
                setError(
                    err instanceof Error
                        ? err.message
                        : t('genericError'),
                );
            }
        } finally {
            setSubmitting(false);
        }
    }

    if (loading) {
        return <div role="status" aria-label={t('loading')} className="space-y-3 p-4">{[0, 1, 2].map(i => <div key={i} className="h-24 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>)}</div>;
    }

    // Ordered: the cart is empty now and the order page is opening.
    if (placeOrderMutation.isSuccess) {
        return <p role="status" className="px-4 py-16 text-center text-lg font-medium text-ink dark:text-white">{t('placingOrder')}</p>;
    }

    if (lines.length === 0) {
        const scope = `guest:${token}:${getSessionToken(token)}`;
        const pending = pendingCheckout(scope);
        async function recover() {
            if (!pending) return;
            try {
                const receipt = await api.get<{id: string}>(`/public/tables/${token}/checkouts/${pending}`, sessionHeaders(token));
                finishCheckout(scope, pending);
                router.push(`/r/${venueSlug}/t/${token}/order/${receipt.id}`);
            } catch (cause) {
                setError(cause instanceof Error ? cause.message : t('genericError'));
            }
        }
        return (
            <div className="flex flex-col items-center px-4 py-16 text-center">
                <h1 className="text-xl">{t('emptyCart')}</h1>
                {error && <p role="alert" className="mt-3 text-sm text-error dark:text-[#ffaba1]">{error}</p>}
                <Link href={`/r/${venueSlug}/t/${token}`} className="btn-brand mt-6">{t('backToMenu')}</Link>
                {pending && <button type="button" className="btn-ghost mt-2" onClick={recover}>{t('checkLast')}</button>}
            </div>
        );
    }

    const taxCents =
        taxRatePercent != null && !taxInclusive
            ? Math.round(
                subtotalCents *
                (taxRatePercent / 100),
            )
            : 0;

    const grandTotalCents =
        subtotalCents + taxCents;

    const step = 'flex h-11 w-11 items-center justify-center text-ink dark:text-white';

    return (
        <div className="px-4 pt-6">
            <h1 className="text-2xl">{t('title')}</h1>
            <p className="mt-1 text-sm text-muted">{t('sharedNote')}</p>

            <ul className="mt-4 divide-y divide-hairline-soft border-y border-hairline-soft dark:divide-white/10 dark:border-white/10">
                {lines.map((line) => {
                    const noteOpen = Boolean(line.note) || openNotes.includes(line.id);
                    return <li key={line.id} className="py-4">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <p className="font-medium text-ink dark:text-white">{line.name}</p>
                                {line.modifiers.length > 0 && <p className="text-sm text-muted">{line.modifiers.map((m) => m.name).join(', ')}</p>}
                                {line.addedByLabel && <p className="text-sm text-muted">{t('addedBy', {name: line.addedByLabel})}</p>}
                                {!line.isAvailable && <p className="text-sm font-medium text-error dark:text-[#ffaba1]">{t('noLongerAvailable')}</p>}
                            </div>
                            <p className="shrink-0 font-medium text-ink dark:text-white">{formatCents(line.lineTotalCents, currency)}</p>
                        </div>
                        {noteOpen && <input className="input mt-3" aria-label={t('notePlaceholder')} placeholder={t('notePlaceholder')} autoFocus={!line.note} defaultValue={line.note ?? ''}
                            onBlur={(e) => e.target.value !== (line.note ?? '') && updateNote(line.id, e.target.value)}/>}
                        <div className="mt-2 flex items-center justify-between gap-3">
                            {noteOpen ? <span/> : <button type="button" onClick={() => setOpenNotes((ids) => [...ids, line.id])} className="btn-ghost -ml-3 text-muted"><MessageSquareText className="h-4 w-4" aria-hidden/>{t('addNote')}</button>}
                            <div className="flex items-center rounded-xl border border-hairline dark:border-white/15">
                                {line.quantity === 1
                                    ? <button onClick={() => removeLine(line.id)} className={step} aria-label={`${t('remove')}: ${line.name}`}><Trash2 className="h-4 w-4" aria-hidden/></button>
                                    : <button onClick={() => updateQuantity(line.id, line.quantity - 1)} className={step} aria-label={t('decreaseQuantity')}><Minus className="h-4 w-4" aria-hidden/></button>}
                                <span aria-live="polite" className="w-6 text-center font-semibold text-ink dark:text-white">{line.quantity}</span>
                                <button onClick={() => updateQuantity(line.id, line.quantity + 1)} className={step} aria-label={t('increaseQuantity')}><Plus className="h-4 w-4" aria-hidden/></button>
                            </div>
                        </div>
                    </li>;
                })}
            </ul>

            <div className="mt-5">
                <label htmlFor="guest-name" className="field-label">{t('yourNameLabel')}</label>
                <input id="guest-name" className="input" autoComplete="given-name" placeholder={t('yourNamePlaceholder')} value={guestName} onChange={(e) => setGuestName(e.target.value)}/>
            </div>

            <button type="button" aria-expanded={showDetails} onClick={() => setShowDetails((s) => !s)} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 text-left text-sm font-medium text-ink dark:text-white">
                {t('detailsToggle')}
                <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform ${showDetails ? 'rotate-180' : ''}`} aria-hidden/>
            </button>

            {showDetails && (
                <div className="space-y-5 pb-2 pt-1">
                    <div>
                        <label htmlFor="order-name" className="field-label">{t('customerNameLabel')}</label>
                        <input id="order-name" className="input" autoComplete="name" placeholder={t('customerNamePlaceholder')} value={customerName} onChange={(e) => setCustomerName(e.target.value)}/>
                    </div>
                    <div>
                        <label htmlFor="order-phone" className="field-label">{t('phoneLabel')}</label>
                        <input id="order-phone" type="tel" autoComplete="tel" className="input" aria-describedby="order-phone-hint" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)}/>
                        <p id="order-phone-hint" className="field-hint">{t('phoneHint')}</p>
                    </div>
                    <div>
                        <label htmlFor="order-note" className="field-label">{t('orderNoteLabel')}</label>
                        <textarea id="order-note" className="input" rows={2} value={orderNote} onChange={(e) => setOrderNote(e.target.value)}/>
                    </div>
                </div>
            )}

            <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-hairline bg-canvas px-4 pt-3 dark:border-white/10 dark:bg-surface-dark" style={{paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))'}}>
                {error && <p role="alert" className="pb-3 text-sm font-medium text-error dark:text-[#ffaba1]">{error}</p>}
                {taxCents > 0 && <>
                    <Amount label={t('subtotal')} value={formatCents(subtotalCents, currency)}/>
                    {taxRatePercent != null && <Amount label={t('tax', {rate: taxRatePercent})} value={formatCents(taxCents, currency)}/>}
                </>}
                <div className="flex items-baseline justify-between text-lg font-semibold text-ink dark:text-white"><span>{t('total')}</span><span>{formatCents(grandTotalCents, currency)}</span></div>
                <button onClick={placeOrder} disabled={submitting || paused} className="btn-brand mt-3 w-full leading-5">{submitting ? t('placingOrder') : t('placeOrder')}</button>
            </div>
        </div>
    );
}

function Amount({label, value}: {label: string; value: string}) {
    return <div className="flex justify-between text-sm text-muted"><span>{label}</span><span>{value}</span></div>;
}
