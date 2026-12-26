'use client';
import {useTranslations} from 'next-intl';
import {useMutation, useQuery} from '@tanstack/react-query';
import {api} from '@/lib/api';

export function PrinterAttention({venueId}: {venueId: string}) {
    const t = useTranslations('orders');
    const jobs = useQuery({queryKey:['printer-attention',venueId], queryFn:()=>api.get<{id:string;status:string;order:{dailyNumber:number}}[]>(`/venues/${venueId}/print-jobs/attention`),refetchInterval:15000});
    const retry = useMutation({mutationFn:(id:string)=>api.post(`/venues/${venueId}/print-jobs/${id}/retry`),onSuccess:()=>jobs.refetch()});
    if (!jobs.data?.length) return null;
    return <aside aria-label={t('printerStatus')} className="mb-4 divide-y divide-error/15 rounded-xl border border-error/30 bg-canvas text-ink dark:border-error/50 dark:bg-surface-dark-elevated dark:text-white">{jobs.data.map(job=>
        <div key={job.id} className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 py-1 pl-4 pr-2 text-sm">
            <span>{t(job.status === 'FAILED' ? 'notPrinted' : 'printPending', {number: job.order.dailyNumber})}</span>
            {job.status === 'FAILED' && <button className="btn-secondary !px-4" disabled={retry.isPending} onClick={()=>retry.mutate(job.id)}>{t('printAgain')}</button>}</div>)}
        {retry.isError && <p role="alert" className="px-4 py-2 text-sm text-error">{t('printFailed')}</p>}</aside>;
}
