'use client';

import {useEffect} from 'react';
import {Banknote, Hand} from 'lucide-react';
import {formatElapsed} from '@/lib/elapsed';
import {playNotificationSound} from '@/lib/notification-sound';
import {acquireSocket} from '@/lib/socket';
import {
    useAcknowledgeTableRequest,
    useResolveTableRequest,
    useTableRequests,
    useTableRequestSocketSync,
} from '@/hooks/useTableRequests';

const LABELS: Record<string, { text: string; icon: typeof Hand }> = {
    CALL_WAITER: {text: 'is calling a waiter', icon: Hand},
    REQUEST_BILL_CASH: {text: 'wants to pay in cash', icon: Banknote},
};

export function TableRequestsPanel({venueId, soundOn = false}: {venueId: string; soundOn?: boolean}) {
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

    if (requests.length === 0) return null;

    return (
        <section aria-label="Table requests" className="mb-4 divide-y divide-warning/25 overflow-hidden rounded-xl border border-warning/50 bg-[#fdf6e3] dark:divide-warning/15 dark:border-warning/30 dark:bg-[#2f2a1a]">
            {requests.map((req) => {
                const {text, icon: Icon} = LABELS[req.type];
                return (
                    <div key={req.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 pl-4 pr-2 text-ink dark:text-white">
                        <Icon className="h-5 w-5 shrink-0 text-warning-ink dark:text-warning" aria-hidden/>
                        <p className="min-w-[11rem] flex-1 text-base">
                            <span className="font-semibold">{req.table.label}</span> {text}
                            <span className="ml-2 text-sm text-warning-ink dark:text-[#f7cf82]">{formatElapsed(req.createdAt)}</span>
                        </p>
                        <div className="flex gap-2">
                            {req.status === 'PENDING' && (
                                <button onClick={() => acknowledgeMutation.mutate(req.id)} className="btn-secondary !px-4">
                                    On my way
                                </button>
                            )}
                            <button onClick={() => resolveMutation.mutate(req.id)} className="btn-primary !px-4">
                                Done
                            </button>
                        </div>
                    </div>
                );
            })}
        </section>
    );
}
