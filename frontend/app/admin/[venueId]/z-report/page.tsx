'use client';

import {use, useState} from 'react';
import {useZReport} from '@/hooks/useZReport';
import {formatCents} from '@/lib/money';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";
import {PageHeader} from '@/components/PageHeader';

export default function ZReportPage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const {data: report, isError} = useZReport(venueId, date);

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-xl space-y-6 p-4 sm:p-6 lg:p-8 print:p-0">
                <div className="print:hidden">
                    <PageHeader title="Z-report" description="The day’s sales on one page, ready to print or file."
                        actions={<>
                            <input type="date" aria-label="Report date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input !w-auto flex-1 sm:flex-none"/>
                            <button onClick={() => window.print()} disabled={!report} className="btn-primary">Print</button>
                        </>}/>
                </div>

                {isError && <p role="alert" className="text-sm text-error">Could not load this report. Choose another date or try again.</p>}
                {!report && !isError && <div role="status" aria-label="Loading report" className="h-96 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>}
                {report && <div className="rounded-xl border border-hairline bg-white p-6 font-mono text-sm text-black dark:border-transparent sm:p-8 print:border-0 print:p-0">
                    <p className="text-center text-base font-semibold">Daily sales report</p>
                    <p className="text-center text-gray-600">{report.date}</p>
                    <hr className="my-4 border-dashed border-gray-400"/>
                    <Row label="Orders" value={report.ordersCount.toString()}/>
                    <Row label="Cancelled" value={report.cancelledCount.toString()}/>
                    {report.taxCents != null && <>
                        <Row label="Net sales" value={formatCents(report.netSalesCents, report.currency)}/>
                        <Row label={`Tax (${report.taxRatePercent}%)`} value={formatCents(report.taxCents, report.currency)}/>
                    </>}
                    <div className="my-3 border-y border-dashed border-gray-400 py-2 text-base"><Row label="Gross sales" value={formatCents(report.grossSalesCents, report.currency)}/></div>
                    <Row label="Average order" value={formatCents(report.averageOrderValueCents, report.currency)}/>
                    <Row label="Best seller" value={report.bestSellerName ?? '—'}/>
                    <Row label="Busiest hour" value={report.busiestHour != null ? `${report.busiestHour}:00` : '—'}/>
                    <hr className="my-4 border-dashed border-gray-400"/>
                    <p className="text-xs leading-5 text-gray-600">{report.note}</p>
                </div>}
            </div>
        </RequireOwnerOrManager>
    );
}

function Row({label, value}: { label: string; value: string }) {
    return (
        <div className="flex justify-between gap-6 py-1">
            <span>{label}</span>
            <span className="text-right font-semibold">{value}</span>
        </div>
    );
}