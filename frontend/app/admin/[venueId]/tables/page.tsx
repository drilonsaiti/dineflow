'use client';

import {use, useState} from 'react';
import {Dialog, DialogClose, DialogContent, DialogTitle} from '@/components/ui/Dialog';
import type {TableRow} from '@/types/table';
import Link from 'next/link';
import {Ellipsis, Plus, Trash2} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {
    useAreas,
    useCreateArea,
    useCreateTable,
    useDeactivateTable,
    useDeleteArea,
    useReactivateTable,
    useRegenerateTableToken,
    useTables,
    useUpdateTable,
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
    const t = useTranslations('qr');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const {data: tables = [], isLoading} = useTables(venueId, {withQr: true});
    const {data: areas = []} = useAreas(venueId);

    const createAreaMutation = useCreateArea(venueId);
    const createTableMutation = useCreateTable(venueId);
    const deactivateMutation = useDeactivateTable(venueId);
    const reactivateMutation = useReactivateTable(venueId);
    const regenerateMutation = useRegenerateTableToken(venueId);
    const updateMutation = useUpdateTable(venueId);
    const deleteAreaMutation = useDeleteArea(venueId);
    const showToast = useToast();

    const [editing, setEditing] = useState<Pick<TableRow, 'id' | 'label' | 'areaId'> | null>(null);
    const [confirmDeleteArea, setConfirmDeleteArea] = useState<{id: string; name: string} | null>(null);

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
            showToast(error.message ?? t('downloadFailed'), 'error');
        }
    }

    async function createTable(e: React.FormEvent) {
        e.preventDefault();
        if (!newLabel.trim()) return;
        setCreateError(null);
        try {
            await createTableMutation.mutateAsync({label: newLabel, areaId: newAreaId === NO_AREA ? undefined : newAreaId});
            setNewLabel('');
            showToast(t('tableAdded'), 'success');
        } catch (err: any) {
            setCreateError(err.message);
        }
    }

    async function createArea(e: React.FormEvent) {
        e.preventDefault();
        if (!newAreaName.trim()) return;
        try {
            await createAreaMutation.mutateAsync(newAreaName);
        } catch (error: any) {
            showToast(error.message ?? t('areaAddFailed'), 'error');
            return;
        }
        setNewAreaName('');
        setAddingArea(false);
        showToast(t('areaAdded'), 'success');
    }

    async function saveTable(e: React.FormEvent) {
        e.preventDefault();
        if (!editing?.label.trim()) return;
        try {
            await updateMutation.mutateAsync({...editing, label: editing.label.trim()});
            setEditing(null);
        } catch {
            // The dialog stays open and shows the message.
        }
    }

    if (isLoading) return <PageLoading label={t('loadingTables')}/>;

    const groups = groupByArea(tables);

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <PageHeader
                title={t('title')}
                description={t('description')}
                actions={tables.length > 0 && <>
                    <button onClick={() => download(`/venues/${venueId}/tables/qr-bulk.zip`, 'qr-codes.zip')} className="btn-secondary">{t('downloadAll')}</button>
                    <Link href={`/admin/${venueId}/tables/print`} className="btn-primary">{t('printCodes')}</Link>
                </>}
            />

            <section className="card !p-4 sm:!p-5">
                <form onSubmit={createTable} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] sm:items-end">
                    <div>
                        <label htmlFor="table-label" className="field-label">{t('newTable')}</label>
                        <input id="table-label" className="input" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder={t('tableExample')}/>
                    </div>
                    <div>
                        <label htmlFor="table-area" className="field-label">{t('area')}</label>
                        <Select value={newAreaId} onValueChange={setNewAreaId}>
                            <SelectTrigger id="table-area"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NO_AREA}>{t('noArea')}</SelectItem>
                                {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <button type="submit" disabled={createTableMutation.isPending || !newLabel.trim()} className="btn-primary">
                        {createTableMutation.isPending ? tc('adding') : t('addTable')}
                    </button>
                    {createError && <p role="alert" className="text-sm text-error sm:col-span-3">{createError}</p>}
                </form>
                {addingArea
                    ? <form onSubmit={createArea} className="mt-4 flex flex-wrap items-end gap-3 border-t border-hairline-soft pt-4 dark:border-white/10">
                        <div className="min-w-[12rem] flex-1 sm:max-w-xs">
                            <label htmlFor="area-name" className="field-label">{t('newArea')}</label>
                            <input id="area-name" autoFocus className="input" value={newAreaName} onChange={(e) => setNewAreaName(e.target.value)} placeholder={t('areaExample')}/>
                        </div>
                        <button type="submit" disabled={createAreaMutation.isPending || !newAreaName.trim()} className="btn-secondary">{createAreaMutation.isPending ? tc('adding') : t('addArea')}</button>
                        <button type="button" onClick={() => setAddingArea(false)} className="btn-ghost">{tc('cancel')}</button>
                    </form>
                    : <button onClick={() => setAddingArea(true)} className="btn-ghost -mb-2 -ml-3 mt-1 text-primary-active dark:text-lime"><Plus className="h-4 w-4" aria-hidden/>{t('addAnArea')}</button>}
            </section>

            {tables.length === 0 && <div className="rounded-xl border border-dashed border-hairline px-6 py-14 text-center dark:border-white/15"><p className="font-medium text-ink dark:text-white">{t('noTables')}</p><p className="mt-1 text-sm text-muted">{t('noTablesText')}</p></div>}

            {groups.map((group) => <section key={group.id} aria-label={group.name ?? t('withoutArea')}>
                {(groups.length > 1 || group.name) && <div className="mb-2 flex min-h-11 items-center justify-between"><h2 className="text-base">{group.name ?? t('noArea')} <span className="font-normal text-muted">{group.tables.length}</span></h2>
                    {group.name && <button onClick={() => setConfirmDeleteArea({id: group.id, name: group.name!})} className="icon-btn" aria-label={t('deleteAreaName', {name: group.name})} title={t('deleteArea')}><Trash2 className="h-4 w-4" aria-hidden/></button>}</div>}
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {group.tables.map((table) => (
                        <li key={table.id} className="card flex items-center gap-4 !p-3">
                            <img src={table.qrDataUrl} alt={t('codeFor', {table: table.label})} width={88} height={88} className={`h-[72px] w-[72px] shrink-0 rounded-lg bg-white p-1 min-[360px]:h-[88px] min-[360px]:w-[88px] ${table.isActive ? '' : 'opacity-30'}`}/>
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-ink dark:text-white">{table.label}</p>
                                {table.isActive
                                    ? <button onClick={() => download(`/venues/${venueId}/tables/${table.id}/qr.png`, `${table.label}.png`)} className="btn-ghost -ml-3 text-primary-active dark:text-lime">{t('download')}</button>
                                    : <><p className="text-sm text-muted">{t('turnedOff')}</p><button onClick={() => reactivateMutation.mutate(table.id)} className="btn-ghost -ml-3 text-primary-active dark:text-lime">{t('turnOn')}</button></>}
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger className="icon-btn self-start" aria-label={t('moreFor', {name: table.label})}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => {updateMutation.reset(); setEditing({id: table.id, label: table.label, areaId: table.areaId});}}>{t('editTable')}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => download(`/venues/${venueId}/tables/${table.id}/qr.png`, `${table.label}.png`)}>{t('asPng')}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => download(`/venues/${venueId}/tables/${table.id}/qr.svg`, `${table.label}.svg`)}>{t('asSvg')}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setConfirmRegenerate(table.id)}>{t('makeNewCode')}</DropdownMenuItem>
                                    {table.isActive && <DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeactivate(table.id)}>{t('turnOffTable')}</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </li>
                    ))}
                </ul>
            </section>)}

            <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent aria-describedby={undefined}>
                    <DialogTitle>{t('editTable')}</DialogTitle>
                    {editing && <form onSubmit={saveTable} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="edit-table-label" className="field-label">{t('name')}</label>
                            <input id="edit-table-label" className="input" maxLength={40} value={editing.label} onChange={(e) => setEditing({...editing, label: e.target.value})}/>
                            <p className="field-hint">{t('codeKeeps')}</p>
                        </div>
                        <div>
                            <label htmlFor="edit-table-area" className="field-label">{t('area')}</label>
                            <Select value={editing.areaId ?? NO_AREA} onValueChange={(value) => setEditing({...editing, areaId: value === NO_AREA ? null : value})}>
                                <SelectTrigger id="edit-table-area"><SelectValue/></SelectTrigger>
                                <SelectContent><SelectItem value={NO_AREA}>{t('noArea')}</SelectItem>{areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        {updateMutation.isError && <p role="alert" className="text-sm text-error dark:text-[#ffaba1]">{updateMutation.error.message}</p>}
                        <div className="flex justify-end gap-2 pt-1"><DialogClose asChild><button type="button" className="btn-secondary">{tc('cancel')}</button></DialogClose><button disabled={updateMutation.isPending || !editing.label.trim()} className="btn-primary">{updateMutation.isPending ? tc('saving') : tc('save')}</button></div>
                    </form>}
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDeleteArea}
                onOpenChange={(open) => !open && setConfirmDeleteArea(null)}
                title={t('deleteAreaAsk', {name: confirmDeleteArea?.name ?? ''})}
                description={t('deleteAreaText')}
                confirmLabel={t('deleteArea')}
                danger
                onConfirm={async () => {
                    if (!confirmDeleteArea) return;
                    try {
                        await deleteAreaMutation.mutateAsync(confirmDeleteArea.id);
                        if (newAreaId === confirmDeleteArea.id) setNewAreaId(NO_AREA);
                    } catch (error: any) {
                        showToast(error.message ?? t('deleteAreaFailed'), 'error');
                    }
                }}
            />

            <ConfirmDialog
                open={!!confirmDeactivate}
                onOpenChange={(open) => !open && setConfirmDeactivate(null)}
                title={t('turnOffAsk')}
                description={t('turnOffText')}
                confirmLabel={t('turnOff')}
                danger
                onConfirm={() => {
                    if (confirmDeactivate) deactivateMutation.mutate(confirmDeactivate);
                }}
            />

            <ConfirmDialog
                open={!!confirmRegenerate}
                onOpenChange={(open) => !open && setConfirmRegenerate(null)}
                title={t('newCodeAsk')}
                description={t('newCodeText')}
                confirmLabel={t('newCodeConfirm')}
                danger
                onConfirm={() => {
                    if (confirmRegenerate) regenerateMutation.mutate(confirmRegenerate);
                }}
            />
        </div>
    );
}
