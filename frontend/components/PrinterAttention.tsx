'use client';
import {useMutation, useQuery} from '@tanstack/react-query';
import {api} from '@/lib/api';

export function PrinterAttention({venueId}: {venueId: string}) {
    const jobs = useQuery({queryKey:['printer-attention',venueId], queryFn:()=>api.get<{id:string;status:string;order:{dailyNumber:number}}[]>(`/venues/${venueId}/print-jobs/attention`),refetchInterval:15000});
    const retry = useMutation({mutationFn:(id:string)=>api.post(`/venues/${venueId}/print-jobs/${id}/retry`),onSuccess:()=>jobs.refetch()});
    if (!jobs.data?.length) return null;
    return <aside aria-label="Printer status" className="bg-amber-50 px-4 py-2 text-sm text-amber-950">{jobs.data.map(job=>
        <div key={job.id}>KOT #{job.order.dailyNumber} · {job.status === 'FAILED' ? 'Print failed' : 'Awaiting printer acknowledgement'}
            {job.status === 'FAILED' && <button className="ml-3 min-h-11 underline" disabled={retry.isPending} onClick={()=>retry.mutate(job.id)}>Retry print</button>}</div>)}
        {retry.isError && <span role="alert">Could not queue the retry.</span>}</aside>;
}
