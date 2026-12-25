'use client';

import {OrderCard,TicketClock} from '@/components/OrderCard';
import {useTicketActions} from '@/hooks/useTicketActions';
import {useServiceClock} from '@/hooks/useServiceClock';
import {StaffPairingCode} from '@/components/VisitPairing';

import {use, useState, useEffect} from 'react';
import Link from 'next/link';
import {Plus, X} from 'lucide-react';
import {subscribeQueue} from '@/lib/queue-sync';
import {acquireSocket,joinVenueRoom} from '@/lib/socket';
import {useTables} from '@/hooks/useTables';
import {useOrders, useOrdersForTable} from '@/hooks/useOrders';
import {useClaimTable, useReleaseTable, useTableAssignments} from '@/hooks/useTableAssignments';
import {useCurrentUserId} from '@/hooks/useCurrentUser';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {ticketAge, type StaffOrder} from '@/lib/tickets';
import {groupByArea} from '@/lib/table-order';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';

export default function TablesLivePage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const clock = useServiceClock(venueId);
    const actions = useTicketActions(venueId);
    const currentUserId = useCurrentUserId();

    const {data: allTables = [], isPending: loadingTables} = useTables(venueId);
    const tables = allTables.filter((t) => t.isActive);
    const {data: activeOrders = [], refetch: readActive} = useOrders(venueId); // React Query polls/refetches automatically per its default staleTime — no manual setInterval needed
    const {data: assignments = []} = useTableAssignments(venueId);
    const claimMutation = useClaimTable(venueId);
    const releaseMutation = useReleaseTable(venueId);

    const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
    const [live,setLive]=useState(false);
    const [myTablesOnly, setMyTablesOnly] = useState(false);
    const {data: tableOrders = [], refetch: readTable, isPending: loadingTable, isError: failedTable} = useOrdersForTable(venueId, selectedTableId);

    useEffect(() => {
        const {socket,release}=acquireSocket();
        const stop=subscribeQueue(socket,{venueId},()=>joinVenueRoom(venueId),async()=>{
            const reads=await Promise.all(selectedTableId ? [readActive(),readTable()] : [readActive()]);
            return {isSuccess:reads.every(result=>result.isSuccess)};
        },setLive,()=>{});
        return ()=>{stop();release();};
    },[venueId,selectedTableId,readActive,readTable]);

    const ordersByTable = new Map<string, StaffOrder[]>();
    for (const order of activeOrders as StaffOrder[]) {
        ordersByTable.set(order.tableId, [...(ordersByTable.get(order.tableId) ?? []), order]);
    }

    const selectedTable = tables.find((t) => t.id === selectedTableId);

    const selectedAssignment = assignments.find((a) => a.tableId === selectedTableId);
    const mine = (tableId: string) => assignments.find((a) => a.tableId === tableId)?.userId === currentUserId;
    const areas = groupByArea(tables.filter((table) => !myTablesOnly || mine(table.id)));
    const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

    if (loadingTables) return <PageLoading label="Loading tables"/>;

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <PageHeader
                title="Tables"
                description={`${plural(ordersByTable.size, 'table')} of ${tables.length} with open orders, ${plural(activeOrders.length, 'order')} in total.`}
                actions={
                    <div role="group" aria-label="Which tables to show" className="grid w-full grid-cols-2 rounded-lg border border-hairline bg-canvas p-1 dark:border-white/10 dark:bg-surface-dark-elevated sm:w-auto">
                        {[{on: false, text: 'All tables'}, {on: true, text: 'My tables'}].map(({on, text}) =>
                            <button key={text} aria-pressed={myTablesOnly === on} onClick={() => setMyTablesOnly(on)}
                                className={`min-h-10 rounded-md px-4 text-sm font-medium transition-colors ${myTablesOnly === on ? 'bg-ink text-white dark:bg-lime dark:text-ink' : 'text-muted hover:text-ink dark:hover:text-white'}`}>{text}</button>)}
                    </div>}
            />

            {areas.length === 0 && <div className="rounded-xl border border-dashed border-hairline px-6 py-14 text-center dark:border-white/15">
                <p className="font-medium text-ink dark:text-white">{myTablesOnly ? 'You haven’t taken any tables yet' : 'No tables yet'}</p>
                <p className="mt-1 text-sm text-muted">{myTablesOnly ? 'Open a table and choose “Take this table” to see it here.' : 'Add your tables under Tables & QR.'}</p>
            </div>}

            {areas.map((area) => <section key={area.id} aria-label={area.name ?? 'Tables without an area'}>
                {(areas.length > 1 || area.name) && <h2 className="mb-3 text-base">{area.name ?? 'No area'}</h2>}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {area.tables.map((table) => {
                        const orders = ordersByTable.get(table.id) ?? [];
                        const oldest = orders.reduce<StaffOrder | null>((first, order) => !first || Date.parse(order.createdAt) < Date.parse(first.createdAt) ? order : first, null);
                        const late = orders.some((order) => ticketAge(order, clock.now, clock.threshold).level === 'delayed');
                        const ready = orders.some((order) => order.status === 'READY');
                        const assignment = assignments.find((a) => a.tableId === table.id);
                        const minutes = oldest ? Math.max(0, Math.floor((clock.now - Date.parse(oldest.createdAt)) / 60000)) : 0;
                        const busy = orders.length > 0;
                        return (
                            <li key={table.id} className={`flex min-h-[136px] flex-col rounded-xl border transition-colors ${busy
                                ? late ? 'border-error/40 bg-canvas dark:border-error/60 dark:bg-surface-dark-elevated' : 'border-primary/50 bg-canvas dark:border-lime/40 dark:bg-surface-dark-elevated'
                                : 'border-hairline bg-canvas/60 dark:border-white/10 dark:bg-white/[0.02]'}`}>
                                <button onClick={() => setSelectedTableId(table.id)} className="flex flex-1 flex-col items-start rounded-t-xl p-3.5 pb-2 text-left hover:bg-surface-soft/70 dark:hover:bg-white/[0.04] sm:p-4 sm:pb-2">
                                    <span className="text-lg font-semibold leading-6 text-ink dark:text-white">{table.label}</span>
                                    <span className={`mt-1 text-sm ${late ? 'font-medium text-error dark:text-[#ffaba1]' : busy ? 'font-medium text-primary-active dark:text-lime' : 'text-muted'}`}>
                                        {busy ? <>{plural(orders.length, 'order')}{late ? `, late (${minutes} min)` : ready ? ', ready' : `, ${minutes} min`}</> : 'Free'}
                                    </span>
                                    <span className="mt-auto block max-w-full truncate pt-2 text-sm text-muted">{assignment ? (assignment.userId === currentUserId ? 'You' : assignment.user.fullName ?? assignment.user.email) : ''}</span>
                                </button>
                                <Link href={`/admin/${venueId}/take-order/${table.id}`} aria-label={`Take order for ${table.label}`} className="flex min-h-11 items-center justify-center gap-1.5 rounded-b-xl border-t border-hairline-soft text-sm font-medium text-ink transition-colors hover:bg-surface-card dark:border-white/[0.07] dark:text-white dark:hover:bg-white/[0.07]"><Plus className="h-4 w-4" aria-hidden/>Take order</Link>
                            </li>
                        );
                    })}
                </ul>
            </section>)}

            <Dialog open={!!selectedTableId} onOpenChange={(open) => !open && setSelectedTableId(null)}>
                <DialogContent aria-describedby={undefined} className="max-h-[88dvh] max-w-lg overflow-y-auto overscroll-contain p-4 sm:p-6">
                    <div className="flex items-center justify-between">
                        <DialogTitle className="text-xl">{selectedTable?.label}</DialogTitle>
                        <button onClick={() => setSelectedTableId(null)} className="icon-btn -mr-2" aria-label="Close"><X className="h-5 w-5" aria-hidden/></button>
                    </div>

                    {selectedTable && <>
                        <p className="text-sm text-muted">{selectedAssignment
                            ? selectedAssignment.userId === currentUserId ? 'You are serving this table.' : `Served by ${selectedAssignment.user.fullName ?? selectedAssignment.user.email}.`
                            : 'Nobody is serving this table yet.'}</p>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            {selectedAssignment?.userId === currentUserId
                                ? <button onClick={() => releaseMutation.mutate(selectedTable.id)} disabled={releaseMutation.isPending} className="btn-secondary !px-3">Release table</button>
                                : <button onClick={() => claimMutation.mutate(selectedTable.id)} disabled={claimMutation.isPending} className="btn-secondary !px-3">Take this table</button>}
                            <Link href={`/admin/${venueId}/take-order/${selectedTable.id}`} className="btn-primary !px-3">Take order</Link>
                        </div>
                        <div className="mt-3"><StaffPairingCode key={selectedTable.id} venueId={venueId} tableId={selectedTable.id}/></div>
                    </>}

                    <div className="mt-5 space-y-3">
                        {!live && !loadingTable && <p role="status" className="text-sm text-warning-ink dark:text-[#f7cf82]">Live connection unavailable. Checking for updates.</p>}
                        {loadingTable && <p role="status" className="text-sm text-muted">Loading orders…</p>}
                        {failedTable && <p role="alert" className="text-sm text-error">Could not refresh the orders.</p>}
                        {!loadingTable && !failedTable && tableOrders.length === 0 &&
                            <p className="rounded-xl border border-dashed border-hairline py-8 text-center text-sm text-muted dark:border-white/15">No orders for this table yet.</p>}
                        {actions.error && <p role="alert" className="text-sm text-error">{actions.error}</p>}
                        <TicketClock.Provider value={clock}>{tableOrders.map(order => <OrderCard key={order.id} venueId={venueId} actions={actions} order={order}/>)}</TicketClock.Provider>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
