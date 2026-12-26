'use client';

import {useState} from 'react';
import {Banknote, CreditCard, Hand, Info, Minus, Plus, Wallet} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useActiveTableRequests, useCreateTableRequest} from '@/hooks/useTableRequestsPublic';
import {formatCents} from '@/lib/money';

type Method = 'CASH' | 'CARD';
const METHODS = [{value: 'CASH', label: 'cash', icon: Banknote}, {value: 'CARD', label: 'card', icon: CreditCard}] as const;
const step = 'flex h-11 w-11 items-center justify-center text-ink disabled:text-muted-soft/50 dark:text-white';

/** The two things guests need staff for: a hand at the table, and paying. */
export function TableHelp({token, currency}: {token: string; currency: string}) {
    const t = useTranslations('tracking');
    const tCart = useTranslations('cart');
    const tCommon = useTranslations('common');
    const {data: activeRequests = []} = useActiveTableRequests(token);
    const create = useCreateTableRequest(token);
    const bill = activeRequests.find((request: any) => request.type === 'REQUEST_BILL_CASH');

    const [paying, setPaying] = useState(false);
    const [method, setMethod] = useState<Method>('CARD');
    const [guestCount, setGuestCount] = useState(1);
    const [tipPercent, setTipPercent] = useState(0);
    const sent = create.data;

    function pay() {
        create.mutate({type: 'REQUEST_BILL_CASH', paymentMethod: method, guestCount: guestCount > 1 ? guestCount : undefined, tipPercent: tipPercent || undefined}, {onSuccess: () => setPaying(false)});
    }

    const choice = (active: boolean) => ({
        className: `min-h-11 rounded-lg border px-1 text-sm font-medium leading-4 ${active ? '' : 'border-hairline text-ink dark:border-white/15 dark:text-white'}`,
        style: active ? {backgroundColor: 'var(--brand-color)', borderColor: 'var(--brand-color)', color: 'var(--brand-ink)'} : undefined,
    });

    return <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
            <button onClick={() => create.mutate({type: 'CALL_WAITER'})} disabled={create.isPending} className="btn-secondary !min-h-[52px] !rounded-xl !px-3 leading-5"><Hand className="h-5 w-5 shrink-0" aria-hidden/>{t('callWaiter')}</button>
            <button onClick={() => {setPaying(!paying); create.reset();}} aria-expanded={paying} className="btn-secondary !min-h-[52px] !rounded-xl !px-3 leading-5"><Wallet className="h-5 w-5 shrink-0" aria-hidden/>{t('pay')}</button>
        </div>

        {create.isError && <p role="alert" className="text-sm font-medium text-error dark:text-[#ffaba1]">{tCommon('loadFailed')}</p>}
        {sent && <div role="status" className="rounded-xl bg-success/10 p-4 text-sm font-medium text-success dark:bg-success/25 dark:text-[#a8e0bd]">
            {sent.type === 'CALL_WAITER' ? t('waiterOnWay') : <>{t(sent.paymentMethod === 'CARD' ? 'billBroughtCard' : 'billBroughtCash')}{sent.shareCents?.length > 1 && <span className="block">{sent.shareCents.map((cents: number) => formatCents(cents, currency)).join(' + ')}</span>}</>}
        </div>}
        {bill && !sent && <p className="flex items-start gap-2.5 rounded-xl bg-surface-card p-4 text-sm text-ink dark:bg-white/[0.07] dark:text-white">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden/>
            <span>{t('alreadyRequestedBill')}{bill.guestCount > 1 && ` ${t('splittingWays', {n: bill.guestCount})}`}{t('tapToAdjust')}</span>
        </p>}

        {paying && <div className="space-y-5 rounded-2xl border border-hairline p-4 dark:border-white/15">
            <fieldset>
                <legend className="font-medium text-ink dark:text-white">{t('payHow')}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                    {METHODS.map(({value, label, icon: Icon}) => <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)} {...choice(method === value)}><span className="flex items-center justify-center gap-2"><Icon className="h-5 w-5" aria-hidden/>{t(label)}</span></button>)}
                </div>
            </fieldset>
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
                <div className="mt-2 grid grid-cols-[1.6fr_1fr_1fr_1fr] gap-2">{[0, 10, 15, 20].map(percent => <button key={percent} type="button" aria-pressed={tipPercent === percent} onClick={() => setTipPercent(percent)} {...choice(tipPercent === percent)}>{percent === 0 ? t('noTip') : `${percent}%`}</button>)}</div>
            </fieldset>
            <button onClick={pay} disabled={create.isPending} className="btn-brand w-full">{t('requestBill')}</button>
        </div>}
    </div>;
}
