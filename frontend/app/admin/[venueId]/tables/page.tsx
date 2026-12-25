'use client';

import {use, useState} from 'react';
import Link from 'next/link';
import {Ellipsis, Plus} from 'lucide-react';
import {
    useAreas,
    useCreateArea,
    useCreateTable,
    useDeactivateTable,
    useReactivateTable,
    useRegenerateTableToken,
    useTables,
} from '@/hooks/useTables';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/DropdownMenu';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {groupByArea} from '@/lib/table-order';
import {useToast} from '@/components/ui/Toast';
import {api} from '@/lib/api';

const NO_AREA = 'none';

export default function TablesAdminPage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const {data: tables = [], isLoading} = useTables(venueId, {withQr: true});
    const {data: areas = []} = useAreas(venueId);

    const createAreaMutation = useCreateArea(venueId);
    const createTableMutation = useCreateTable(venueId);
    const deactivateMutation = useDeactivateTable(venueId);
    const reactivateMutation = useReactivateTable(venueId);
    const regenerateMutation = useRegenerateTableToken(venueId);
    const showToast = useToast();

    const [newLabel, setNewLabel] = useState('');
    const [newAreaId, setNewAreaId] = useState(NO_AREA);
    const [newAreaName, setNewAreaName] = useState('');
    const [addingArea, setAddingArea] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);
    const [confirmDeactivate, setConfirmDeactivate] = useState<string | null>(null);
    const [confirmRegenerate, setConfirmRegenerate] = useState<string | null>(null);

    async function download(path: string, filename: string) {
        try {
            const blob = await api.getBlob(path);
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = filename;
            anchor.click();
            URL.revokeObjectURL(url);
        } catch (error: any) {
            showToast(error.message ?? 'Download failed', 'error');
        }
    }

    async function createTable(e: React.FormEvent) {
        e.preventDefault();
        if (!newLabel.trim()) return;
        setCreateError(null);
        try {
            await createTableMutation.mutateAsync({label: newLabel, areaId: newAreaId === NO_AREA ? undefined : newAreaId});
            setNewLabel('');
            showToast('Table added', 'success');
        } catch (err: any) {
            setCreateError(err.message);
        }
    }

    async function createArea(e: React.FormEvent) {
        e.preventDefault();
        if (!newAreaName.trim()) return;
        await createAreaMutation.mutateAsync(newAreaName);
        setNewAreaName('');
        setAddingArea(false);
        showToast('Area added', 'success');
    }

    if (isLoading) return <PageLoading label="Loading tables"/>;

    const groups = groupByArea(tables);

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <PageHeader
                title="Tables & QR codes"
                description="Each table has its own QR code. Guests scan it to open the menu and order."
                actions={tables.length > 0 && <>
                    <button onClick={() => download(`/venues/${venueId}/tables/qr-bulk.zip`, 'qr-codes.zip')} className="btn-secondary">Download all</button>
                    <Link href={`/admin/${venueId}/tables/print`} className="btn-primary">Print QR codes</Link>
                </>}
            />

            <section className="card !p-4 sm:!p-5">
                <form onSubmit={createTable} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] sm:items-end">
                    <div>
                        <label htmlFor="table-label" className="field-label">New table</label>
                        <input id="table-label" className="input" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Table 4"/>
                    </div>
                    <div>
                        <label htmlFor="table-area" className="field-label">Area</label>
                        <Select value={newAreaId} onValueChange={setNewAreaId}>
                            <SelectTrigger id="table-area"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NO_AREA}>No area</SelectItem>
                                {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <button type="submit" disabled={createTableMutation.isPending || !newLabel.trim()} className="btn-primary">
                        {createTableMutation.isPending ? 'Adding…' : 'Add table'}
                    </button>
                    {createError && <p role="alert" className="text-sm text-error sm:col-span-3">{createError}</p>}
                </form>
                {addingArea
                    ? <form onSubmit={createArea} className="mt-4 flex flex-wrap items-end gap-3 border-t border-hairline-soft pt-4 dark:border-white/10">
                        <div className="min-w-[12rem] flex-1 sm:max-w-xs">
                            <label htmlFor="area-name" className="field-label">New area</label>
                            <input id="area-name" autoFocus className="input" value={newAreaName} onChange={(e) => setNewAreaName(e.target.value)} placeholder="Terrace, bar, garden…"/>
                        </div>
                        <button type="submit" disabled={createAreaMutation.isPending || !newAreaName.trim()} className="btn-secondary">{createAreaMutation.isPending ? 'Adding…' : 'Add area'}</button>
                        <button type="button" onClick={() => setAddingArea(false)} className="btn-ghost">Cancel</button>
                    </form>
                    : <button onClick={() => setAddingArea(true)} className="btn-ghost -mb-2 -ml-3 mt-1 text-primary-active dark:text-lime"><Plus className="h-4 w-4" aria-hidden/>Add an area</button>}
            </section>

            {tables.length === 0 && <div className="rounded-xl border border-dashed border-hairline px-6 py-14 text-center dark:border-white/15"><p className="font-medium text-ink dark:text-white">No tables yet</p><p className="mt-1 text-sm text-muted">Add your first table above to get its QR code.</p></div>}

            {groups.map((group) => <section key={group.id} aria-label={group.name ?? 'Tables without an area'}>
                {(groups.length > 1 || group.name) && <h2 className="mb-3 text-base">{group.name ?? 'No area'} <span className="font-normal text-muted">{group.tables.length}</span></h2>}
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {group.tables.map((table) => (
                        <li key={table.id} className="card flex items-center gap-4 !p-3">
                            <img src={table.qrDataUrl} alt={`QR code for ${table.label}`} width={88} height={88} className={`h-[88px] w-[88px] shrink-0 rounded-lg bg-white p-1 ${table.isActive ? '' : 'opacity-30'}`}/>
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-ink dark:text-white">{table.label}</p>
                                {table.isActive
                                    ? <button onClick={() => download(`/venues/${venueId}/tables/${table.id}/qr.png`, `${table.label}.png`)} className="btn-ghost -ml-3 text-primary-active dark:text-lime">Download</button>
                                    : <><p className="text-sm text-muted">Turned off</p><button onClick={() => reactivateMutation.mutate(table.id)} className="btn-ghost -ml-3 text-primary-active dark:text-lime">Turn on</button></>}
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger className="icon-btn self-start" aria-label={`More for ${table.label}`}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => download(`/venues/${venueId}/tables/${table.id}/qr.png`, `${table.label}.png`)}>Download as PNG</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => download(`/venues/${venueId}/tables/${table.id}/qr.svg`, `${table.label}.svg`)}>Download as SVG</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setConfirmRegenerate(table.id)}>Make a new QR code</DropdownMenuItem>
                                    {table.isActive && <DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeactivate(table.id)}>Turn off table</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </li>
                    ))}
                </ul>
            </section>)}

            <ConfirmDialog
                open={!!confirmDeactivate}
                onOpenChange={(open) => !open && setConfirmDeactivate(null)}
                title="Turn off this table?"
                description="Guests can no longer order with its QR code. You can turn it on again at any time, and past orders are kept."
                confirmLabel="Turn off"
                danger
                onConfirm={() => {
                    if (confirmDeactivate) deactivateMutation.mutate(confirmDeactivate);
                }}
            />

            <ConfirmDialog
                open={!!confirmRegenerate}
                onOpenChange={(open) => !open && setConfirmRegenerate(null)}
                title="Make a new QR code?"
                description="The printed code on this table stops working straight away. You will need to print the new one."
                confirmLabel="Make new code"
                danger
                onConfirm={() => {
                    if (confirmRegenerate) regenerateMutation.mutate(confirmRegenerate);
                }}
            />
        </div>
    );
}
