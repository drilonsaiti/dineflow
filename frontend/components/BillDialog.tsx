'use client';

import {useState} from 'react';
import {Banknote, CreditCard, Printer, Split, Ticket, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';
import {useToast} from '@/components/ui/Toast';
import {useServerText} from '@/lib/staff-language';
import {useResolveTableRequest} from '@/hooks/useTableRequests';
import {useBill, useCheckoutTable, useRemoveOrderItem, type Bill, type BillItem} from '@/hooks/useVisits';
import {buildPayments, parseAmount, type PayChoice} from '@/lib/payment';
import {formatCents} from '@/lib/money';

const METHODS = [
    {value: 'CASH', text: 'cash', icon: Banknote},
    {value: 'CARD', text: 'card', icon: CreditCard},
    {value: 'SPLIT', text: 'split', icon: Split},
    {value: 'OTHER', text: 'other', icon: Ticket},
] as const;
// Saved in English, shown to everyone in their own language.
const REASONS = ['Ordered by mistake', 'Sent back', 'We ran out', 'On the house'];

/** The bill of the party at one table: check it, take a dish off, take the
 * payment and free the table. */
export function BillDialog({venueId, tableId, label, request, canRemove, onClose, onClosed}: {
    venueId: string; tableId: string; label: string; canRemove: boolean; onClose: () => void; onClosed?: () => void;
    /** Set when opened from a guest's request to pay. */
    request?: {id: string; sessionId: string | null};
}) {
    const t = useTranslations('bill');
    const tc = useTranslations('common');
    const {data: bill, isError, refetch} = useBill(venueId, tableId);
    const resolve = useResolveTableRequest(venueId);
    const outdated = request && bill && request.sessionId !== bill.visitId;

    return <Dialog open onOpenChange={open => !open && onClose()}>
        <DialogContent aria-describedby={undefined} className="flex max-h-[92dvh] max-w-md flex-col overflow-hidden !p-0">
            <div className="flex items-center justify-between border-b border-hairline py-2.5 pl-5 pr-2 dark:border-white/10">
                <DialogTitle className="text-xl">{t('billFor', {table: label})}</DialogTitle>
                <button onClick={onClose} className="icon-btn" aria-label={tc('close')}><X className="h-5 w-5" aria-hidden/></button>
            </div>
            {isError && !bill && <div className="p-5"><p role="alert" className="text-sm text-error">{t('loadFailed')}</p><button onClick={() => refetch()} className="btn-secondary mt-3">{tc('tryAgain')}</button></div>}
            {!bill && !isError && <div role="status" aria-label={t('loadingBill')} className="m-5 h-48 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>}
            {outdated && <div className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-3 dark:border-white/10"><p className="text-sm text-muted">{t('oldRequest')}</p><button onClick={() => resolve.mutate(request.id, {onSuccess: onClose})} disabled={resolve.isPending} className="btn-secondary shrink-0 !px-3.5">{t('removeIt')}</button></div>}
            {bill && !bill.visitId && <p className="p-5 text-sm text-muted">{t('nobodyThere')}</p>}
            {bill?.visitId && <OpenBill key={bill.visitId} {...{venueId, bill, canRemove, onClose, onClosed}}/>}
        </DialogContent>
    </Dialog>;
}

function OpenBill({venueId, bill, canRemove, onClose, onClosed}: {venueId: string; bill: Bill; canRemove: boolean; onClose: () => void; onClosed?: () => void}) {
    const t = useTranslations('bill');
    const tc = useTranslations('common');
    const {currency, totalCents, request} = bill;
    const money = (cents: number) => formatCents(cents, currency);
    const toast = useToast();
    const checkout = useCheckoutTable(venueId, bill.table.id);
    const [choice, setChoice] = useState<PayChoice>(request?.paymentMethod === 'CARD' ? 'CARD' : 'CASH');
    const [cashPart, setCashPart] = useState('');
    const [received, setReceived] = useState('');
    // What the guests chose on their phone, until staff type something else. It follows the total.
    const asked = request?.tipPercentAtRequest ? (Math.round(totalCents * request.tipPercentAtRequest / 100) / 100).toFixed(2) : '';
    const [typedTip, setTip] = useState<string | null>(null);
    const tip = typedTip ?? asked;
    const [error, setError] = useState('');

    const tipCents = tip.trim() ? parseAmount(tip) : 0;
    const payments = tipCents === null ? null : buildPayments(choice, totalCents, parseAmount(cashPart), tipCents);
    const due = totalCents + (tipCents ?? 0);
    const receivedCents = parseAmount(received);

    async function close() {
        if (totalCents > 0 && !payments) return;
        setError('');
        try {
            await checkout.mutateAsync({expectedTotalCents: totalCents, payments: totalCents > 0 ? payments! : []});
            toast(t('freeAgain', {table: bill.table.label}), 'success');
            (onClosed ?? onClose)();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : t('closeFailed'));
        }
    }

    return <>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            {bill.unservedCount > 0 && <p className="rounded-lg bg-[#fdf6e3] px-3.5 py-2.5 text-sm text-warning-ink dark:bg-[#2f2a1a] dark:text-[#f7cf82]">{t('unserved', {count: bill.unservedCount})}</p>}

            <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                {bill.orders.flatMap(order => order.items.map(item => <BillLine key={item.id} {...{venueId, item, money, canRemove}} orderId={order.id} version={order.version}/>))}
                {bill.orders.length === 0 && <li className="py-3 text-sm text-muted">{t('nothingOrdered')}</li>}
            </ul>

            <div className="space-y-1 border-t border-hairline pt-3 dark:border-white/10">
                {bill.taxCents > 0 && <p className="flex justify-between text-sm text-muted"><span>{t('includingTax')}</span><span>{money(bill.taxCents)}</span></p>}
                <p className="flex justify-between text-xl font-semibold text-ink dark:text-white"><span>{t('total')}</span><span>{money(totalCents)}</span></p>
                {request?.guestCount && request.guestCount > 1 && <p className="text-sm text-muted">{t('splitBetween', {count: request.guestCount})}</p>}
            </div>

            {totalCents > 0 && <div className="space-y-4">
                <div role="radiogroup" aria-label={t('paidWith')} className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
                    {METHODS.map(({value, text, icon: Icon}) => <button key={value} type="button" role="radio" aria-checked={choice === value} onClick={() => setChoice(value)}
                        className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-lg border text-sm font-medium transition-colors ${choice === value ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-hairline text-ink hover:bg-surface-soft dark:border-white/15 dark:text-white dark:hover:bg-white/5'}`}><Icon className="h-5 w-5" aria-hidden/>{t(text)}</button>)}
                </div>
                <div className="grid gap-3 min-[380px]:grid-cols-2">
                    {choice === 'SPLIT' && <div><label htmlFor="bill-cash" className="field-label">{t('cashPart')}</label><input id="bill-cash" inputMode="decimal" className="input" value={cashPart} onChange={event => setCashPart(event.target.value)}/><p className="field-hint">{payments ? t('byCard', {amount: money(payments[1].amountCents)}) : t('restCard')}</p></div>}
                    <div><label htmlFor="bill-tip" className="field-label">{t('tip')} <span className="font-normal text-muted">{tc('optional')}</span></label><input id="bill-tip" inputMode="decimal" className="input" value={tip} onChange={event => setTip(event.target.value)} aria-invalid={tipCents === null}/>{tipCents === null && <p className="field-hint !text-error">{t('tipWrong')}</p>}</div>
                    {choice === 'CASH' && <div><label htmlFor="bill-received" className="field-label">{t('cashReceived')}</label><input id="bill-received" inputMode="decimal" className="input" value={received} onChange={event => setReceived(event.target.value)}/>{receivedCents !== null && <p role="status" className="field-hint">{receivedCents >= due ? t.rich('giveBack', {amount: money(receivedCents - due), b: (text) => <strong className="text-ink dark:text-white">{text}</strong>}) : t('missing', {amount: money(due - receivedCents)})}</p>}</div>}
                </div>
            </div>}
        </div>
        <div className="border-t border-hairline px-5 py-3 dark:border-white/10">
            {error && <p role="alert" className="pb-2.5 text-sm text-error dark:text-[#ffaba1]">{error}</p>}
            <div className="flex gap-2">
                {totalCents > 0 && <a href={`/admin/${venueId}/print-bill/${bill.table.id}`} target="_blank" rel="noreferrer" className="btn-secondary !px-3.5" aria-label={t('printBill')} title={t('printBill')}><Printer className="h-[18px] w-[18px]" aria-hidden/></a>}
                <button onClick={close} disabled={checkout.isPending || (totalCents > 0 && !payments)} className="btn-primary flex-1 !px-3">{checkout.isPending ? t('closing') : totalCents > 0 ? t('paidClose', {amount: money(due)}) : t('closeTable')}</button>
            </div>
        </div>
    </>;
}

function BillLine({venueId, orderId, version, item, money, canRemove}: {venueId: string; orderId: string; version: number; item: BillItem; money: (cents: number) => string; canRemove: boolean}) {
    const t = useTranslations('bill');
    const serverText = useServerText();
    const [asking, setAsking] = useState(false);
    const [reason, setReason] = useState('');
    const remove = useRemoveOrderItem(venueId);
    const gone = Boolean(item.voidedAt);

    return <li className="py-2.5">
        <div className="flex items-start gap-3">
            <span className="w-6 shrink-0 text-muted">{item.quantity}×</span>
            <span className="min-w-0 flex-1">
                <span className={gone ? 'text-muted line-through' : 'text-ink dark:text-white'}>{item.name}</span>
                {item.modifiers.length > 0 && <span className="block text-sm text-muted">{item.modifiers.join(', ')}</span>}
                {gone && <span className="block text-sm text-muted">{t('takenOff', {reason: serverText(item.voidReason ?? '')})}</span>}
                {canRemove && !gone && !asking && <button onClick={() => setAsking(true)} aria-label={t('takeOffName', {name: item.name})} className="-ml-2 block min-h-9 rounded-lg px-2 text-sm font-medium text-muted hover:text-error">{t('takeOff')}</button>}
            </span>
            <span className={`shrink-0 ${gone ? 'text-muted line-through' : 'text-ink dark:text-white'}`}>{money(gone ? item.voidedCents ?? 0 : item.lineTotalCents)}</span>
        </div>
        {asking && !gone && <form className="mt-2 space-y-2.5 rounded-xl bg-surface-soft p-3 dark:bg-white/[0.04]" onSubmit={event => {event.preventDefault(); if (reason.trim()) remove.mutate({orderId, itemId: item.id, reason: reason.trim(), expectedVersion: version});}}>
            <label htmlFor={`why-${item.id}`} className="block text-sm font-medium text-ink dark:text-white">{t('whyTakeOff', {name: item.name})}</label>
            <div className="flex flex-wrap gap-2">{REASONS.map(text => <button key={text} type="button" aria-pressed={reason === text} onClick={() => setReason(text)} className={`min-h-10 rounded-lg border px-3 text-sm ${reason === text ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-hairline bg-canvas text-ink dark:border-white/15 dark:bg-transparent dark:text-white'}`}>{serverText(text)}</button>)}</div>
            <input id={`why-${item.id}`} className="input" maxLength={200} placeholder={t('anotherReason')} value={REASONS.includes(reason) ? '' : reason} onChange={event => setReason(event.target.value)}/>
            {remove.isError && <p role="alert" className="text-sm text-error dark:text-[#ffaba1]">{remove.error.message}</p>}
            <div className="flex gap-2"><button disabled={!reason.trim() || remove.isPending} className="btn-danger !px-4">{remove.isPending ? t('takingOff') : t('takeOffBill')}</button><button type="button" onClick={() => setAsking(false)} className="btn-ghost">{t('keepIt')}</button></div>
        </form>}
    </li>;
}
