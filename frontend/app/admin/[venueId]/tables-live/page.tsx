'use client';

import {StaffPairingCode} from '@/components/VisitPairing';

import {use, useState} from 'react';
import {ArrowUpRight, Check, Users, X} from 'lucide-react';
import {useTables} from '@/hooks/useTables';
import {useOrders, useOrdersForTable} from '@/hooks/useOrders';
import {useClaimTable, useReleaseTable, useTableAssignments} from '@/hooks/useTableAssignments';
import {useCurrentUserId} from '@/hooks/useCurrentUser';
import {useVenueCurrency} from '@/hooks/useVenueCurrency';
import {formatCents} from '@/lib/money';
import {formatElapsed} from '@/lib/elapsed';
import {Checkbox} from '@/components/ui/Checkbox';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';

export default function TablesLivePage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const currency = useVenueCurrency(venueId);
    const currentUserId = useCurrentUserId();

    const {data: allTables = []} = useTables(venueId);
    const tables = allTables.filter((t) => t.isActive);
    const {data: activeOrders = []} = useOrders(venueId); // React Query polls/refetches automatically per its default staleTime — no manual setInterval needed
    const {data: assignments = []} = useTableAssignments(venueId);
    const claimMutation = useClaimTable(venueId);
    const releaseMutation = useReleaseTable(venueId);

    const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
    const [myTablesOnly, setMyTablesOnly] = useState(false);
    const {data: tableOrders = []} = useOrdersForTable(venueId, selectedTableId);

    const activeCountByTable = activeOrders.reduce<Record<string, number>>((acc, o: any) => {
        acc[o.tableId] = (acc[o.tableId] ?? 0) + 1;
        return acc;
    }, {});

    const selectedTable = tables.find((t) => t.id === selectedTableId);

    const visibleTables = tables.filter((table) => {
        if (!myTablesOnly) return true;
        const assignment = assignments.find((a) => a.tableId === table.id);
        return assignment?.userId === currentUserId;
    });

    return (
        <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div><p className="text-sm font-medium text-muted">Floor overview</p><h1 className="mt-1 text-3xl">Tables</h1><p className="mt-1 text-sm text-muted">Check table activity and jump into an order.</p></div>
                <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-ink dark:text-white">
                    <Checkbox
                        checked={myTablesOnly}
                        onCheckedChange={(checked) => setMyTablesOnly(checked === true)}
                    />
                    My tables only
                </label>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <span className="rounded-xl border border-hairline bg-canvas px-4 py-3 text-muted shadow-sm dark:border-white/[0.08] dark:bg-surface-dark-elevated"><strong className="mr-1 text-lg text-ink dark:text-white">{tables.length}</strong> active tables</span>
                <span className="rounded-xl border border-hairline bg-canvas px-4 py-3 text-muted shadow-sm dark:border-white/[0.08] dark:bg-surface-dark-elevated"><strong className="mr-1 text-lg text-ink dark:text-white">{Object.keys(activeCountByTable).length}</strong> with orders</span>
                <span className="rounded-xl border border-hairline bg-canvas px-4 py-3 text-muted shadow-sm dark:border-white/[0.08] dark:bg-surface-dark-elevated"><strong className="mr-1 text-lg text-ink dark:text-white">{activeOrders.length}</strong> open orders</span>
            </div>
            {visibleTables.length === 0 ? <div className="rounded-xl border border-dashed border-hairline bg-canvas p-10 text-center dark:border-gray-800 dark:bg-surface-dark-elevated"><Users className="mx-auto h-8 w-8 text-muted-soft"/><p className="mt-3 font-medium text-ink dark:text-white">No tables to show</p><p className="mt-1 text-sm text-muted">{myTablesOnly ? 'You have not claimed any tables yet.' : 'Add tables in Tables & QR to set up your floor.'}</p></div> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visibleTables.map((table) => {
                    const count = activeCountByTable[table.id] ?? 0;
                    const assignment = assignments.find((a) => a.tableId === table.id);
                    return (
                        <div
                            key={table.id}
                            className={`rounded-xl border bg-canvas p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:bg-surface-dark-elevated ${count > 0 ? 'border-primary/50 dark:border-[#c5ef7c]/40' : 'border-hairline dark:border-white/[0.09]'}`}
                        >
                            <button onClick={() => setSelectedTableId(table.id)} className="flex w-full items-start justify-between gap-3 text-left">
                                <div><p className="text-lg font-semibold text-ink dark:text-white">{table.label}</p><p className="mt-0.5 text-sm text-muted">{table.area?.name ?? 'Main floor'}</p></div>
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${count > 0 ? 'bg-[#eff2e9] text-[#526b32] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]' : 'bg-surface-card text-muted dark:bg-white/5 dark:text-gray-400'}`}><span className={`h-1.5 w-1.5 rounded-full ${count > 0 ? 'bg-primary dark:bg-[#c5ef7c]' : 'bg-gray-500'}`}/>{count > 0 ? 'In service' : 'Available'}</span>
                            </button>
                            <div className="mt-5 flex items-center justify-between border-t border-hairline pt-4 dark:border-gray-700">
                                <div><p className="text-sm font-medium text-ink dark:text-white">{count} open order{count === 1 ? '' : 's'}</p><p className="mt-1 text-xs text-muted">{assignment ? assignment.user.fullName ?? assignment.user.email : 'No server assigned'}</p></div>
                                {assignment?.userId === currentUserId ? (
                                    <button onClick={() => releaseMutation.mutate(table.id)} className="rounded-lg p-2 text-muted hover:bg-error/10 hover:text-error" aria-label={`Release ${table.label}`} title="Release table"><Check className="h-4 w-4"/></button>
                                ) : (
                                    <button onClick={() => claimMutation.mutate(table.id)} className="rounded-lg border border-hairline px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-card dark:border-gray-700 dark:text-white dark:hover:bg-gray-800">Claim</button>
                                )}
                            </div>
                            <StaffPairingCode venueId={venueId} tableId={table.id}/>
                            <a href={`/admin/${venueId}/take-order/${table.id}`} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-white transition-colors hover:bg-primary-active dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">Take order <ArrowUpRight className="h-4 w-4"/></a>
                        </div>
                    );
                })}
            </div>}

            <Dialog open={!!selectedTableId} onOpenChange={(open) => !open && setSelectedTableId(null)}>
                <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
                    <div className="flex items-center justify-between">
                        <DialogTitle>{selectedTable?.label}</DialogTitle>
                        <button
                            onClick={() => setSelectedTableId(null)}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface-card dark:hover:bg-surface-dark"
                            aria-label="Close"
                        >
                            <X className="h-4 w-4" aria-hidden/>
                        </button>
                    </div>

                    <div className="mt-4 space-y-4">
                        {tableOrders.length === 0 &&
                            <p className="text-sm text-muted-soft">No orders yet for this table.</p>}
                        {tableOrders.map((order: any) => (
                            <div key={order.id} className="card !p-3">
                                <div className="flex items-center justify-between">
                                    <span
                                        className="font-semibold text-ink dark:text-white">#{order.dailyNumber} · {order.status}</span>
                                    <span className="text-xs text-muted-soft">{formatElapsed(order.createdAt)}</span>
                                </div>
                                {order.customerName && <p className="text-sm text-muted">{order.customerName}</p>}
                                <ul className="mt-2 space-y-1 text-sm text-ink dark:text-gray-100">
                                    {order.items.map((item: any) => (
                                        <li key={item.id}>
                                            {item.quantity}× {item.itemName ?? item.menuItem.name}
                                            {item.modifiers.length > 0 && (
                                                <span
                                                    className="text-muted"> ({item.modifiers.map((m: any) => m.optionName ?? m.modifierOption?.name).filter(Boolean).join(', ')})</span>
                                            )}
                                            {item.note && <div className="text-xs text-warning">Note: {item.note}</div>}
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-2 text-right text-sm font-semibold text-ink dark:text-white">{formatCents(order.totalCents, currency)}</p>
                            </div>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
