'use client';

import {use, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {useServerText} from '@/lib/staff-language';
import {useVenueBasics} from '@/hooks/useVenueBasics';
import {useZReport} from '@/hooks/useZReport';
import {formatCents} from '@/lib/money';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";
import {PageHeader} from '@/components/PageHeader';

export default function ZReportPage({params}: { params: Promise<{ venueId: string }> }) {
    const t = useTranslations('report');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const linked = useSearchParams().get('date'); // the daily report links to its own day
    const serverText = useServerText();
    const {data: venue} = useVenueBasics(venueId);
    // Today where the venue is, not in UTC: just after midnight those differ.
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone: venue?.timezone}).format(new Date());
    const [chosen, setDate] = useState(linked && /^\d{4}-\d{2}-\d{2}$/.test(linked) ? linked : '');
    const date = chosen || today;
    const {data: report, isError} = useZReport(venueId, date);

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-xl space-y-6 p-4 sm:p-6 lg:p-8 print:p-0">
                <div className="print:hidden">
                    <PageHeader title={t('title')} description={t('description')}
                        actions={<>
                            <input type="date" aria-label={t('date')} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input !w-auto flex-1 sm:flex-none"/>
                            <button onClick={() => window.print()} disabled={!report} className="btn-primary">{tc('print')}</button>
                        </>}/>
                </div>

                {isError && <p role="alert" className="text-sm text-error">{t('loadFailed')}</p>}
                {!report && !isError && <div role="status" aria-label={t('loadingReport')} className="h-96 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>}
                {report && <div className="rounded-xl border border-hairline bg-white p-6 font-mono text-sm text-black dark:border-transparent sm:p-8 print:border-0 print:p-0">
                    <p className="text-center text-base font-semibold">{t('daily')}</p>
                    <p className="text-center text-gray-600">{report.date}</p>
                    <hr className="my-4 border-dashed border-gray-400"/>
                    <Row label={t('orders')} value={report.ordersCount.toString()}/>
                    <Row label={t('cancelled')} value={report.cancelledCount.toString()}/>
                    {report.taxCents != null && <>
                        <Row label={t('netSales')} value={formatCents(report.netSalesCents, report.currency)}/>
                        <Row label={report.taxRatePercent == null ? t('tax') : t('taxRate', {rate: report.taxRatePercent})} value={formatCents(report.taxCents, report.currency)}/>
                    </>}
                    <div className="my-3 border-y border-dashed border-gray-400 py-2 text-base"><Row label={t('grossSales')} value={formatCents(report.grossSalesCents, report.currency)}/></div>
                    {report.payments.length > 0 && <>
                        {report.payments.map((payment) => <Row key={payment.method} label={t(PAID_WITH[payment.method])} value={formatCents(payment.amountCents, report.currency)}/>)}
                        <Row label={t('tips')} value={formatCents(report.tipsCents, report.currency)}/>
                        <hr className="my-3 border-dashed border-gray-400"/>
                    </>}
                    {report.removedItems.count > 0 && <Row label={t('takenOff', {count: report.removedItems.count})} value={formatCents(report.removedItems.amountCents, report.currency)}/>}
                    <Row label={t('averageOrder')} value={formatCents(report.averageOrderValueCents, report.currency)}/>
                    <Row label={t('bestSeller')} value={report.bestSellerName ?? t('none')}/>
                    <Row label={t('busiestHour')} value={report.busiestHour != null ? `${report.busiestHour}:00` : t('none')}/>
                    <hr className="my-4 border-dashed border-gray-400"/>
                    <p className="text-xs leading-5 text-gray-600">{serverText(report.note)}</p>
                </div>}
            </div>
        </RequireOwnerOrManager>
    );
}

const PAID_WITH = {CASH: 'paidCash', CARD: 'paidCard', OTHER: 'paidOther'};

function Row({label, value}: { label: string; value: string }) {
    return (
        <div className="flex justify-between gap-6 py-1">
            <span>{label}</span>
            <span className="text-right font-semibold">{value}</span>
        </div>
    );
}