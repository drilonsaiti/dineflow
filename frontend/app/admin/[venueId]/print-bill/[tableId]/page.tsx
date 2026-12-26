'use client';

import {use, useEffect, useRef} from 'react';
import {useTranslations} from 'next-intl';
import {useBill} from '@/hooks/useVisits';
import {useDates} from '@/lib/dates';
import {formatCents} from '@/lib/money';

/** The bill to put on the table, sized for an 80 mm receipt printer. */
export default function PrintBillPage({params}: {params: Promise<{venueId: string; tableId: string}>}) {
    const t = useTranslations('bill');
    const format = useDates();
    const {venueId, tableId} = use(params);
    const {data: bill} = useBill(venueId, tableId);
    const printed = useRef(false);

    useEffect(() => {
        if (!bill || printed.current) return;
        printed.current = true; // the bill refreshes in the background; print once
        const timer = setTimeout(() => window.print(), 300);
        return () => clearTimeout(timer);
    }, [bill]);

    if (!bill) return null;
    const money = (cents: number) => formatCents(cents, bill.currency);

    return (
        <div className="mx-auto w-[300px] bg-white p-2 font-mono text-xs text-black">
            <p className="text-center text-sm font-bold">{bill.venue.name}</p>
            <p className="text-center">{bill.table.label}</p>
            <p className="text-center">{format(new Date(), {timeZone: bill.venue.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'})}</p>
            <hr className="my-2 border-dashed border-black"/>
            {bill.orders.flatMap(order => order.items).filter(item => !item.voidedAt).map(item => (
                <div key={item.id} className="mb-1 flex justify-between gap-2">
                    <span>{item.quantity}x {item.name}{item.modifiers.length > 0 && <span className="block pl-4">{item.modifiers.join(', ')}</span>}</span>
                    <span className="shrink-0">{money(item.lineTotalCents)}</span>
                </div>
            ))}
            <hr className="my-2 border-dashed border-black"/>
            {bill.taxCents > 0 && <p className="flex justify-between"><span>{t('includingTax')}</span><span>{money(bill.taxCents)}</span></p>}
            <p className="flex justify-between text-sm font-bold"><span>{t('total')}</span><span>{money(bill.totalCents)}</span></p>
            <p className="mt-3 text-center">{t('notFiscal')}</p>
        </div>
    );
}
