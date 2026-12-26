'use client';

import {use} from 'react';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {PageHeader} from '@/components/PageHeader';
import {useTables} from '@/hooks/useTables';
import {byLabel} from '@/lib/table-order';

// Printable sheet: browser-native print (Cmd/Ctrl+P) rather than
// server-generated PDF — every browser can already turn this into a PDF via
// "Save as PDF" in the print dialog, so it satisfies the "download/print as
// PDF" requirement (section 6) without a heavier server-side PDF pipeline.
export default function PrintTablesPage({params}: { params: Promise<{ venueId: string }> }) {
    const t = useTranslations('qr');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const {data: allTables = [], isPending} = useTables(venueId, {withQr: true});
    const tables = allTables.filter((t) => t.isActive).sort(byLabel);

    return (
        <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 print:max-w-none print:p-0">
            <div className="mb-6 print:hidden">
                <Link href={`/admin/${venueId}/tables`} className="btn-ghost -ml-3 mb-1"><ArrowLeft className="h-4 w-4" aria-hidden/>{t('title')}</Link>
                <PageHeader title={t('printCodes')} description={t('printText')}
                    actions={<button onClick={() => window.print()} disabled={isPending} className="btn-primary">{tc('print')}</button>}/>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 print:grid-cols-3 print:gap-4">
                {tables.map((table) => (
                    <div key={table.id} className="flex break-inside-avoid flex-col items-center rounded-xl border border-gray-300 bg-white p-4 text-center text-black sm:p-6">
                        <img src={table.qrDataUrl} alt={t('codeFor', {table: table.label})} className="aspect-square w-full max-w-[176px]"/>
                        <p className="mt-3 text-lg font-semibold">{table.label}</p>
                        <p className="mt-0.5 text-sm text-gray-600">{t('scan')}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
