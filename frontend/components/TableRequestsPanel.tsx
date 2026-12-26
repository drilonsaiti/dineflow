'use client';

import {useEffect, useState} from 'react';
import {Banknote, CreditCard, Hand} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {BillDialog} from '@/components/BillDialog';
import {useElapsed} from '@/lib/elapsed';
import {playNotificationSound} from '@/lib/notification-sound';
import {acquireSocket} from '@/lib/socket';
import {
    useAcknowledgeTableRequest,
    useResolveTableRequest,
    useTableRequests,
    useTableRequestSocketSync,
} from '@/hooks/useTableRequests';

function describe(request: {type: string; paymentMethod?: string | null}) {
    if (request.type === 'CALL_WAITER') return {text: 'callsWaiter', icon: Hand};
    return request.paymentMethod === 'CARD' ? {text: 'wantsCard', icon: CreditCard} : {text: 'wantsCash', icon: Banknote};
}

export function TableRequestsPanel({venueId, soundOn = false, role = ''}: {venueId: string; soundOn?: boolean; role?: string}) {
    const t = useTranslations('orders');
    const elapsed = useElapsed();
    const canServe = ['OWNER', 'MANAGER', 'STAFF'].includes(role); // kitchen and bar see calls but can't answer them
    const [paying, setPaying] = useState<{id: string; label: string; request: {id: string; sessionId: string | null}} | null>(null);
    const {data: requests = []} = useTableRequests(venueId);
    const acknowledgeMutation = useAcknowledgeTableRequest(venueId);
    const resolveMutation = useResolveTableRequest(venueId);
    const {onCreated, onUpdated} = useTableRequestSocketSync(venueId);

    useEffect(() => {
        const {socket, release} = acquireSocket();

        function handleCreated() {
            onCreated();
            if (soundOn) playNotificationSound('table-request');
        }

        function handleUpdated() {
            onUpdated();
        }

        socket.on('table_request_created', handleCreated);
        socket.on('table_request_updated', handleUpdated);
        return () => {
            socket.off('table_request_created', handleCreated);
            socket.off('table_request_updated', handleUpdated);
            release();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [venueId, soundOn]);

    if (requests.length === 0 && !paying) return null;

    return <>
        {paying && <BillDialog venueId={venueId} tableId={paying.id} label={paying.label} request={paying.request} canRemove={role !== 'STAFF'} onClose={() => setPaying(null)}/>}
        {requests.length > 0 && <section aria-label={t('requests')} className="mb-4 divide-y divide-warning/25 overflow-hidden rounded-xl border border-warning/50 bg-[#fdf6e3] dark:divide-warning/15 dark:border-warning/30 dark:bg-[#2f2a1a]">
            {requests.map((req) => {
                const {text, icon: Icon} = describe(req);
                return (
                    <div key={req.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 pl-4 pr-2 text-ink dark:text-white">
                        <Icon className="h-5 w-5 shrink-0 text-warning-ink dark:text-warning" aria-hidden/>
                        <p className="min-w-[11rem] flex-1 text-base">
                            {t.rich(text, {table: req.table.label, b: (chunk) => <span className="font-semibold">{chunk}</span>})}
                            <span className="ml-2 text-sm text-warning-ink dark:text-[#f7cf82]">{elapsed(req.createdAt)}</span>
                        </p>
                        {canServe && <div className="flex gap-2">
                            {req.status === 'PENDING' && (
                                <button onClick={() => acknowledgeMutation.mutate(req.id)} className="btn-secondary !px-4">
                                    {t('onMyWay')}
                                </button>
                            )}
                            {req.type === 'CALL_WAITER'
                                ? <button onClick={() => resolveMutation.mutate(req.id)} className="btn-primary !px-4">{t('done')}</button>
                                : <button onClick={() => setPaying({id: req.tableId, label: req.table.label, request: {id: req.id, sessionId: req.sessionId}})} className="btn-primary !px-4">{t('takePayment')}</button>}
                        </div>}
                    </div>
                );
            })}
        </section>}
    </>;
}
