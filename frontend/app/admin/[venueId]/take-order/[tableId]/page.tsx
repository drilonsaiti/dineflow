'use client';

import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ChevronUp, MessageSquareText, Minus, Plus, Search } from 'lucide-react';
import {useTranslations} from 'next-intl';
import { PageLoading } from '@/components/PageHeader';
import { usePublicMenu } from '@/hooks/usePublicMenu';
import { useVenueBasics } from '@/hooks/useVenueBasics';
import { useTables } from '@/hooks/useTables';
import { useStaffPlaceOrder } from '@/hooks/useStaffPlaceOrder';
import { formatCents } from '@/lib/money';
import { useToast } from '@/components/ui/Toast';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog';

interface DraftLine {
    menuItemId: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    modifierOptionIds: string[];
    modifierNames: string[];
    note?: string;
}

// Groups a line by item + exact modifier combo, so "Margherita, no mods" and
// "Margherita, extra cheese" stay separate lines but tapping the same combo
// twice still increments quantity instead of duplicating the row.
function lineKey(menuItemId: string, modifierOptionIds: string[]) {
    return `${menuItemId}:${[...modifierOptionIds].sort().join(',')}`;
}

export default function TakeOrderPage({ params }: { params: Promise<{ venueId: string; tableId: string }> }) {
    const t = useTranslations('order');
    const tc = useTranslations('common');
    const { venueId, tableId } = use(params);
    const router = useRouter();
    const showToast = useToast();

    const { data: venueBasics } = useVenueBasics(venueId);
    const { data: tables = [] } = useTables(venueId);
    const table = tables.find((t) => t.id === tableId);

    const { data: menu } = usePublicMenu(venueBasics?.slug ?? '');
    const placeOrderMutation = useStaffPlaceOrder(venueId);

    const [lines, setLines] = useState<DraftLine[]>([]);
    const [customerName, setCustomerName] = useState('');
    const [modifierItem, setModifierItem] = useState<any | null>(null);
    const [noteLineIndex, setNoteLineIndex] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [showLines, setShowLines] = useState(false); // phones only: the order folds up above the button

    function addLine(item: any, modifierOptionIds: string[], modifierNames: string[]) {
        const key = lineKey(item.id, modifierOptionIds);
        setLines((prev) => {
            const existing = prev.find((l) => lineKey(l.menuItemId, l.modifierOptionIds) === key && !l.note);
            if (existing) {
                return prev.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
            }
            return [
                ...prev,
                {
                    menuItemId: item.id,
                    name: item.name,
                    quantity: 1,
                    unitPriceCents: item.priceCents + (item.modifierGroups ?? [])
                        .flatMap((group: {options: {id: string; priceDeltaCents: number}[]}) => group.options)
                        .reduce((sum: number, option: {id: string; priceDeltaCents: number}) =>
                            sum + (modifierOptionIds.includes(option.id) ? option.priceDeltaCents : 0), 0),
                    modifierOptionIds,
                    modifierNames,
                },
            ];
        });
    }

    function addItem(item: any) {
        // Simple version: no modifier picker here, quantity 1 per tap, tap
        // again to increment — matches how a waiter actually works fastest
        // (rapid taps down a known menu), unlike the customer flow's more
        // deliberate per-item modal. Items WITH modifier groups open the
        // picker instead, since "large, extra cheese" can't be guessed from
        // a single tap.
        if (item.modifierGroups && item.modifierGroups.length > 0) {
            setModifierItem(item);
            return;
        }
        addLine(item, [], []);
    }

    function updateQuantity(index: number, delta: number) {
        setLines((prev) =>
            prev
                .map((l, i) => (i === index ? { ...l, quantity: l.quantity + delta } : l))
                .filter((l) => l.quantity > 0),
        );
    }

    function updateNote(index: number, note: string) {
        setLines((prev) => prev.map((l, i) => (i === index ? { ...l, note: note || undefined } : l)));
    }

    const subtotalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
    const totalCents = subtotalCents + (venueBasics?.taxInclusive ? 0 : Math.round(subtotalCents * (venueBasics?.taxRatePercent ?? 0) / 100));
    const currency = venueBasics?.currency ?? 'USD';

    async function submit() {
        if (lines.length === 0) return;
        try {
            await placeOrderMutation.mutateAsync({
                tableId,
                customerName: customerName || undefined,
                items: lines.map((l) => ({
                    menuItemId: l.menuItemId,
                    quantity: l.quantity,
                    note: l.note,
                    modifiers: l.modifierOptionIds.map((id) => ({ modifierOptionId: id })),
                })),
            });
            showToast(t('placed'), 'success');
            router.push(`/admin/${venueId}/dashboard`);
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : t('placeFailed'), 'error');
        }
    }

    if (!menu) return <PageLoading label={t('loadingMenu')}/>;

    const itemsInOrder = lines.reduce((sum, line) => sum + line.quantity, 0);
    const term = search.trim().toLowerCase();
    const categories = menu.categories
        .map((category: any) => ({ ...category, items: category.items.filter((i: any) => i.isAvailable && i.name.toLowerCase().includes(term)) }))
        .filter((category: any) => category.items.length > 0);

    return (
        <div className="mx-auto max-w-7xl p-4 pb-32 sm:p-6 sm:pb-32 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-6 lg:p-8">
            <div className="min-w-0">
                <Link href={`/admin/${venueId}/tables-live`} className="btn-ghost -ml-3"><ArrowLeft className="h-4 w-4" aria-hidden/>{t('tables')}</Link>
                <h1 className="text-2xl sm:text-[1.75rem] sm:leading-9">{table?.label ?? t('takeOrder')}</h1>

                <div className="sticky top-14 z-10 -mx-4 bg-surface-soft px-4 py-3 dark:bg-surface-dark sm:-mx-6 sm:px-6 lg:top-0 lg:mx-0 lg:px-0">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden/>
                        <input type="search" aria-label={t('find')} className="input pl-10" placeholder={t('find')} value={search} onChange={(e) => setSearch(e.target.value)}/>
                    </div>
                </div>

                <div className="mt-3 space-y-6">
                    {categories.map((category: any) => (
                        <section key={category.id} aria-label={category.name}>
                            <h2 className="mb-2.5 text-base">{category.name}</h2>
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                                {category.items.map((item: any) => {
                                    const itemCount = lines.filter((line) => line.menuItemId === item.id).reduce((sum, line) => sum + line.quantity, 0);
                                    return (
                                        <button
                                            key={item.id}
                                            onClick={() => addItem(item)}
                                            className={`relative flex min-h-[76px] flex-col justify-between gap-1 rounded-xl border bg-canvas p-3 text-left text-sm transition-colors active:bg-surface-card dark:bg-surface-dark-elevated dark:active:bg-white/10 ${itemCount > 0 ? 'border-primary dark:border-lime/60' : 'border-hairline hover:border-muted-soft/60 dark:border-white/10 dark:hover:border-white/25'}`}
                                        >
                                            <span className={`font-medium leading-5 text-ink dark:text-white ${itemCount > 0 ? 'pr-7' : ''}`}>{item.name}</span>
                                            <span className="text-muted"><span>{formatCents(item.priceCents, currency)}</span>{item.modifierGroups?.length > 0 && t('choices')}</span>
                                            {itemCount > 0 && <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-primary px-1.5 text-sm font-semibold text-white dark:bg-lime dark:text-ink">{itemCount}<span className="sr-only">{t('inThisOrder')}</span></span>}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                    {categories.length === 0 && <p className="rounded-xl border border-dashed border-hairline py-10 text-center text-sm text-muted dark:border-white/15">{term ? t('noMatch', {search: search.trim()}) : t('noDishes')}</p>}
                </div>
            </div>

            <aside aria-label={t('order')} className={`fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-canvas px-4 pt-2 dark:border-white/10 dark:bg-surface-dark-elevated sm:px-6 lg:sticky lg:top-8 lg:z-0 lg:flex lg:max-h-[calc(100dvh-4rem)] lg:flex-col lg:rounded-xl lg:border lg:p-5 ${lines.length === 0 ? 'hidden lg:flex' : ''}`} style={{paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))'}}>
                <h2 className="hidden text-lg lg:block">{t('order')}</h2>
                {lines.length === 0 && <p className="mt-1 text-sm text-muted">{t('tapDish')}</p>}
                {lines.length > 0 && <>
                    <button onClick={() => setShowLines(!showLines)} aria-expanded={showLines} className="flex min-h-11 w-full items-center justify-between text-sm font-medium text-ink dark:text-white lg:hidden">
                        <span>{t('items', {count: itemsInOrder})}</span>
                        <span className="flex items-center gap-1.5 text-muted">{showLines ? t('hideOrder') : t('editOrder')}<ChevronUp className={`h-4 w-4 transition-transform ${showLines ? 'rotate-180' : ''}`} aria-hidden/></span>
                    </button>
                    <div className={`${showLines ? 'block' : 'hidden'} max-h-[45dvh] overflow-y-auto overscroll-contain lg:mt-3 lg:block lg:max-h-none lg:flex-1`}>
                        <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                            {lines.map((line, i) => (
                                <li key={i} className="py-2.5">
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="min-w-0 text-sm font-medium text-ink dark:text-white">{line.name}{line.modifierNames.length > 0 && <span className="block font-normal text-muted">{line.modifierNames.join(', ')}</span>}</p>
                                        <p className="shrink-0 text-sm text-ink dark:text-white">{formatCents(line.unitPriceCents * line.quantity, currency)}</p>
                                    </div>
                                    {line.note && <p className="mt-1 text-sm text-warning-ink dark:text-[#f7cf82]">{line.note}</p>}
                                    <div className="mt-1.5 flex items-center justify-between">
                                        <button onClick={() => setNoteLineIndex(i)} className="btn-ghost -ml-3 text-muted" aria-label={t(line.note ? 'editNoteFor' : 'addNoteFor', {name: line.name})}><MessageSquareText className="h-4 w-4" aria-hidden/>{line.note ? t('editNote') : t('addNote')}</button>
                                        <div className="flex items-center rounded-lg border border-hairline text-ink dark:border-white/15 dark:text-white">
                                            <button onClick={() => updateQuantity(i, -1)} className="flex h-11 w-11 items-center justify-center" aria-label={t('oneLess', {name: line.name})}><Minus className="h-4 w-4" aria-hidden/></button>
                                            <span className="w-6 text-center text-sm font-semibold">{line.quantity}</span>
                                            <button onClick={() => updateQuantity(i, 1)} className="flex h-11 w-11 items-center justify-center" aria-label={t('oneMore', {name: line.name})}><Plus className="h-4 w-4" aria-hidden/></button>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <label className="mt-2 block pb-2 text-sm font-medium text-ink dark:text-white">{t('guestName')} <span className="font-normal text-muted">{tc('optional')}</span>
                            <input className="input mt-1.5 font-normal" value={customerName} onChange={(e) => setCustomerName(e.target.value)}/>
                        </label>
                    </div>
                    <button onClick={submit} disabled={placeOrderMutation.isPending} className="btn-primary mt-1 w-full justify-between lg:mt-3">
                        {placeOrderMutation.isPending ? <span className="mx-auto">{t('placing')}</span> : <><span>{t('place')}</span><span>{formatCents(totalCents, currency)}</span></>}
                    </button>
                </>}
            </aside>

            {modifierItem && (
                <ModifierPickerDialog
                    item={modifierItem}
                    currency={currency}
                    onClose={() => setModifierItem(null)}
                    onConfirm={(modifierOptionIds, modifierNames) => {
                        addLine(modifierItem, modifierOptionIds, modifierNames);
                        setModifierItem(null);
                    }}
                />
            )}

            {noteLineIndex !== null && (
                <NoteDialog
                    initialNote={lines[noteLineIndex]?.note ?? ''}
                    onClose={() => setNoteLineIndex(null)}
                    onSave={(note) => {
                        updateNote(noteLineIndex, note);
                        setNoteLineIndex(null);
                    }}
                />
            )}
        </div>
    );
}

// Fast modifier picker for the staff quick-order screen — no min/max
// validation, no photo, no description. A waiter already knows what the
// customer wants; this just needs to be quick to tap through.
function ModifierPickerDialog({
                                  item,
                                  currency,
                                  onClose,
                                  onConfirm,
                              }: {
    item: any;
    currency: string;
    onClose: () => void;
    onConfirm: (modifierOptionIds: string[], modifierNames: string[]) => void;
}) {
    const t = useTranslations('order');
    const tc = useTranslations('common');
    const [selected, setSelected] = useState<Record<string, string[]>>({});

    function toggle(groupId: string, optionId: string, maxSelect: number) {
        setSelected((prev) => {
            const current = prev[groupId] ?? [];
            if (maxSelect === 1) {
                return { ...prev, [groupId]: current.includes(optionId) ? [] : [optionId] };
            }
            const next = current.includes(optionId)
                ? current.filter((id) => id !== optionId)
                : current.length < maxSelect
                    ? [...current, optionId]
                    : current;
            return { ...prev, [groupId]: next };
        });
    }

    function confirm() {
        const ids: string[] = [];
        const names: string[] = [];
        for (const group of item.modifierGroups) {
            for (const optionId of selected[group.id] ?? []) {
                const option = group.options.find((o: any) => o.id === optionId);
                if (option) {
                    ids.push(option.id);
                    names.push(option.name);
                }
            }
        }
        onConfirm(ids, names);
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[80vh] overflow-y-auto">
                <DialogTitle>{item.name}</DialogTitle>
                <p className="mt-1 text-sm text-muted">{formatCents(item.priceCents, currency)}</p>

                <div className="mt-4 space-y-4">
                    {item.modifierGroups.map((group: any) => (
                        <div key={group.id}>
                            <p className="text-sm font-medium text-ink dark:text-white">
                                {group.name}
                                {group.isRequired && <span className="ml-1.5 font-normal text-muted">{t('required')}</span>}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {group.options.map((option: any) => {
                                    const checked = (selected[group.id] ?? []).includes(option.id);
                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            onClick={() => toggle(group.id, option.id, group.maxSelect)}
                                            className={`min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                                                checked
                                                    ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink'
                                                    : 'border-hairline text-ink dark:border-gray-700 dark:text-white'
                                            }`}
                                        >
                                            {option.name}
                                            {option.priceDeltaCents > 0 && ` +${formatCents(option.priceDeltaCents, currency)}`}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <button className="btn-secondary" onClick={onClose}>{tc('cancel')}</button>
                    <button className="btn-primary" onClick={confirm}>{t('addToOrder')}</button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function NoteDialog({
                        initialNote,
                        onClose,
                        onSave,
                    }: {
    initialNote: string;
    onClose: () => void;
    onSave: (note: string) => void;
}) {
    const t = useTranslations('order');
    const tc = useTranslations('common');
    const [note, setNote] = useState(initialNote);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogTitle>{t('kitchenNote')}</DialogTitle>
                <textarea
                    className="input mt-3"
                    rows={2}
                    placeholder={t('noteExample')}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    autoFocus
                />
                <div className="mt-4 flex justify-end gap-2">
                    <button className="btn-secondary" onClick={onClose}>{tc('cancel')}</button>
                    <button className="btn-primary" onClick={() => onSave(note)}>{tc('save')}</button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
