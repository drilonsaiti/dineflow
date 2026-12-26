'use client';

import {OrderCard,TicketClock} from '@/components/OrderCard';
import {useTicketActions} from '@/hooks/useTicketActions';
import {useServiceClock} from '@/hooks/useServiceClock';
import {StaffPairingCode} from '@/components/StaffPairingCode';

import {use, useState, useEffect} from 'react';
import Link from 'next/link';
import {Plus, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {BillDialog} from '@/components/BillDialog';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useBill, useMoveVisit, useOpenVisits} from '@/hooks/useVisits';
import {useToast} from '@/components/ui/Toast';
import {formatCents} from '@/lib/money';
import {useVenueCurrency} from '@/hooks/useVenueCurrency';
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
    const t = useTranslations('tables');
    const tc = useTranslations('common');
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
    const [billFor, setBillFor] = useState<{id: string; label: string} | null>(null);
    const [moving, setMoving] = useState(false);
    const [target, setTarget] = useState('');
    const [showEarlier, setShowEarlier] = useState(false);
    const currency = useVenueCurrency(venueId);
    const toast = useToast();
    const serves = ['OWNER', 'MANAGER', 'STAFF'].includes(actions.role);
    const {data: visits = [], refetch: readVisits} = useOpenVisits(venueId, serves);
    const {data: bill} = useBill(venueId, serves ? selectedTableId : null);
    const move = useMoveVisit(venueId);
    const [live,setLive]=useState(false);
    const [myTablesOnly, setMyTablesOnly] = useState(false);
    const {data: tableOrders = [], refetch: readTable, isPending: loadingTable, isError: failedTable} = useOrdersForTable(venueId, selectedTableId);

    useEffect(() => {
        const {socket,release}=acquireSocket();
        const stop=subscribeQueue(socket,{venueId},()=>joinVenueRoom(venueId),async()=>{
            const reads=await Promise.all([readActive(),...(selectedTableId ? [readTable()] : []),...(serves ? [readVisits()] : [])]);
            return {isSuccess:reads.every(result=>result.isSuccess)};
        },setLive,()=>{});
        return ()=>{stop();release();};
    },[venueId,selectedTableId,serves,readActive,readTable,readVisits]);

    const ordersByTable = new Map<string, StaffOrder[]>();
    for (const order of activeOrders as StaffOrder[]) {
        ordersByTable.set(order.tableId, [...(ordersByTable.get(order.tableId) ?? []), order]);
    }

    const selectedTable = tables.find((table) => table.id === selectedTableId);
    const selectedVisit = visits.find((visit) => visit.tableId === selectedTableId);
    const toPay = visits.filter((visit) => visit.unservedCount === 0);
    // Orders of the party sitting there now; everything older is history.
    const current = (tableOrders as StaffOrder[]).filter((order) => bill?.visitId ? order.sessionId === bill.visitId : !['SERVED', 'CANCELLED'].includes(order.status));
    const earlier = (tableOrders as StaffOrder[]).filter((order) => !current.includes(order));

    function select(tableId: string | null) {
        setSelectedTableId(tableId);
        setMoving(false);
        setTarget('');
        setShowEarlier(false);
    }

    async function moveGuests() {
        if (!selectedTable || !target) return;
        try {
            await move.mutateAsync({from: selectedTable.id, to: target});
            toast(t('moved', {from: selectedTable.label, to: tables.find((table) => table.id === target)?.label ?? ''}), 'success');
            select(target);
        } catch (error) {
            toast(error instanceof Error ? error.message : t('moveFailed'), 'error');
        }
    }

    const selectedAssignment = assignments.find((a) => a.tableId === selectedTableId);
    const mine = (tableId: string) => assignments.find((a) => a.tableId === tableId)?.userId === currentUserId;
    const areas = groupByArea(tables.filter((table) => !myTablesOnly || mine(table.id)));

    if (loadingTables) return <PageLoading label={t('loadingTables')}/>;

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <PageHeader
                title={t('title')}
                description={t('summary', {busy: ordersByTable.size, count: tables.length, paying: toPay.length})}
                actions={
                    <div role="group" aria-label={t('whichTables')} className="grid w-full grid-cols-2 rounded-lg border border-hairline bg-canvas p-1 dark:border-white/10 dark:bg-surface-dark-elevated sm:w-auto">
                        {[{on: false, text: t('allTables')}, {on: true, text: t('myTables')}].map(({on, text}) =>
                            <button key={text} aria-pressed={myTablesOnly === on} onClick={() => setMyTablesOnly(on)}
                                className={`min-h-10 rounded-md px-4 text-sm font-medium transition-colors ${myTablesOnly === on ? 'bg-ink text-white dark:bg-lime dark:text-ink' : 'text-muted hover:text-ink dark:hover:text-white'}`}>{text}</button>)}
                    </div>}
            />

            {areas.length === 0 && <div className="rounded-xl border border-dashed border-hairline px-6 py-14 text-center dark:border-white/15">
                <p className="font-medium text-ink dark:text-white">{myTablesOnly ? t('noneTaken') : t('noTables')}</p>
                <p className="mt-1 text-sm text-muted">{myTablesOnly ? t('noneTakenText') : t('noTablesText')}</p>
            </div>}

            {areas.map((area) => <section key={area.id} aria-label={area.name ?? t('withoutArea')}>
                {(areas.length > 1 || area.name) && <h2 className="mb-3 text-base">{area.name ?? t('noArea')}</h2>}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {area.tables.map((table) => {
                        const orders = ordersByTable.get(table.id) ?? [];
                        const oldest = orders.reduce<StaffOrder | null>((first, order) => !first || Date.parse(order.createdAt) < Date.parse(first.createdAt) ? order : first, null);
                        const late = orders.some((order) => ticketAge(order, clock.now, clock.threshold).level === 'delayed');
                        const ready = orders.some((order) => order.status === 'READY');
                        const assignment = assignments.find((a) => a.tableId === table.id);
                        const minutes = oldest ? Math.max(0, Math.floor((clock.now - Date.parse(oldest.createdAt)) / 60000)) : 0;
                        const visit = visits.find((entry) => entry.tableId === table.id);
                        const waitingToPay = orders.length === 0 && Boolean(visit);
                        const busy = orders.length > 0 || waitingToPay;
                        const waiter = assignment ? (assignment.userId === currentUserId ? tc('you') : assignment.user.fullName ?? assignment.user.email) : '';
                        return (
                            <li key={table.id} className={`flex min-h-[136px] flex-col rounded-xl border transition-colors ${busy
                                ? late ? 'border-error/40 bg-canvas dark:border-error/60 dark:bg-surface-dark-elevated' : 'border-primary/50 bg-canvas dark:border-lime/40 dark:bg-surface-dark-elevated'
                                : 'border-hairline bg-canvas/60 dark:border-white/10 dark:bg-white/[0.02]'}`}>
                                <button onClick={() => select(table.id)} className="flex flex-1 flex-col items-start rounded-t-xl p-3.5 pb-2 text-left hover:bg-surface-soft/70 dark:hover:bg-white/[0.04] sm:p-4 sm:pb-2">
                                    <span className="text-lg font-semibold leading-6 text-ink dark:text-white">{table.label}</span>
                                    <span className={`mt-1 text-sm ${late ? 'font-medium text-error dark:text-[#ffaba1]' : busy ? 'font-medium text-primary-active dark:text-lime' : 'text-muted'}`}>
                                        {waitingToPay ? t('readyToPay') : busy ? t(late ? 'tileLate' : ready ? 'tileReady' : 'tileWaiting', {orders: t('orderCount', {count: orders.length}), minutes}) : t('free')}
                                    </span>
                                    <span className="mt-auto block max-w-full truncate pt-2 text-sm text-muted">{visit && visit.totalCents > 0 && <span className="font-medium text-ink dark:text-white">{formatCents(visit.totalCents, currency)}</span>}{visit && visit.totalCents > 0 && waiter ? ', ' : ''}{waiter}</span>
                                </button>
                                <Link href={`/admin/${venueId}/take-order/${table.id}`} aria-label={t('takeOrderFor', {table: table.label})} className="flex min-h-11 items-center justify-center gap-1.5 rounded-b-xl border-t border-hairline-soft text-sm font-medium text-ink transition-colors hover:bg-surface-card dark:border-white/[0.07] dark:text-white dark:hover:bg-white/[0.07]"><Plus className="h-4 w-4" aria-hidden/>{t('takeOrder')}</Link>
                            </li>
                        );
                    })}
                </ul>
            </section>)}

            <Dialog open={!!selectedTableId} onOpenChange={(open) => !open && select(null)}>
                <DialogContent aria-describedby={undefined} className="max-h-[88dvh] max-w-lg overflow-y-auto overscroll-contain p-4 sm:p-6">
                    <div className="flex items-center justify-between">
                        <DialogTitle className="text-xl">{selectedTable?.label}</DialogTitle>
                        <button onClick={() => select(null)} className="icon-btn -mr-2" aria-label={tc('close')}><X className="h-5 w-5" aria-hidden/></button>
                    </div>

                    {selectedTable && <>
                        <p className="text-sm text-muted">{selectedAssignment
                            ? selectedAssignment.userId === currentUserId ? t('youServe') : t('servedBy', {name: selectedAssignment.user.fullName ?? selectedAssignment.user.email})
                            : t('nobodyServes')}</p>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            {selectedAssignment?.userId === currentUserId
                                ? <button onClick={() => releaseMutation.mutate(selectedTable.id)} disabled={releaseMutation.isPending} className="btn-secondary !px-3">{t('release')}</button>
                                : <button onClick={() => claimMutation.mutate(selectedTable.id)} disabled={claimMutation.isPending} className="btn-secondary !px-3">{t('take')}</button>}
                            <Link href={`/admin/${venueId}/take-order/${selectedTable.id}`} className="btn-primary !px-3">{t('takeOrder')}</Link>
                        </div>
                        {serves && bill?.visitId && <div className="mt-3 rounded-xl border border-hairline p-4 dark:border-white/10">
                            <div className="flex items-baseline justify-between gap-3"><p className="text-sm font-medium text-ink dark:text-white">{t('bill')}</p><p className="text-xl font-semibold text-ink dark:text-white">{formatCents(bill.totalCents, bill.currency)}</p></div>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <button onClick={() => {setMoving(!moving); setTarget('');}} aria-expanded={moving} className="btn-secondary !px-2">{t('moveGuests')}</button>
                                <button onClick={() => setBillFor({id: selectedTable.id, label: selectedTable.label})} className={`${selectedVisit?.unservedCount === 0 ? 'btn-primary' : 'btn-secondary'} !px-2`}>{t('takePayment')}</button>
                            </div>
                            {moving && <div className="mt-3 flex gap-2 border-t border-hairline-soft pt-3 dark:border-white/10">
                                <Select value={target} onValueChange={setTarget}>
                                    <SelectTrigger aria-label={t('moveTo')} className="min-w-0 flex-1"><SelectValue placeholder={t('chooseFree')}/></SelectTrigger>
                                    <SelectContent>{areasOf(tables.filter((table) => table.id !== selectedTable.id && !visits.some((visit) => visit.tableId === table.id) && !ordersByTable.has(table.id))).map((table) => <SelectItem key={table.id} value={table.id}>{table.label}{table.area ? `, ${table.area.name}` : ''}</SelectItem>)}</SelectContent>
                                </Select>
                                <button onClick={moveGuests} disabled={!target || move.isPending} className="btn-primary shrink-0 !px-4">{move.isPending ? t('moving') : t('move')}</button>
                            </div>}
                        </div>}
                        <div className="mt-3"><StaffPairingCode key={selectedTable.id} venueId={venueId} tableId={selectedTable.id}/></div>
                    </>}

                    <div className="mt-5 space-y-3">
                        {!live && !loadingTable && <p role="status" className="text-sm text-warning-ink dark:text-[#f7cf82]">{t('noLive')}</p>}
                        {loadingTable && <p role="status" className="text-sm text-muted">{t('loadingOrders')}</p>}
                        {failedTable && <p role="alert" className="text-sm text-error">{t('ordersFailed')}</p>}
                        {!loadingTable && !failedTable && current.length === 0 &&
                            <p className="rounded-xl border border-dashed border-hairline py-8 text-center text-sm text-muted dark:border-white/15">{t('noOpen')}</p>}
                        {actions.error && <p role="alert" className="text-sm text-error">{actions.error}</p>}
                        <TicketClock.Provider value={clock}>
                            {current.map(order => <OrderCard key={order.id} venueId={venueId} actions={actions} order={order}/>)}
                            {earlier.length > 0 && <button onClick={() => setShowEarlier(!showEarlier)} aria-expanded={showEarlier} className="btn-ghost w-full">{showEarlier ? t('hideEarlier') : t('earlier', {count: earlier.length})}</button>}
                            {showEarlier && earlier.map(order => <OrderCard key={order.id} venueId={venueId} actions={actions} order={order}/>)}
                        </TicketClock.Provider>
                    </div>
                </DialogContent>
            </Dialog>
            {billFor && <BillDialog venueId={venueId} tableId={billFor.id} label={billFor.label} canRemove={actions.role !== 'STAFF'} onClose={() => setBillFor(null)} onClosed={() => {setBillFor(null); select(null);}}/>}
        </div>
    );
}

const areasOf = <T extends {label: string; area: {id: string; name: string} | null}>(tables: T[]) => groupByArea(tables).flatMap((group) => group.tables);
