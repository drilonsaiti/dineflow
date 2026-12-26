'use client';

import {use, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {ArrowDown, ArrowUp, CalendarClock, Copy, Ellipsis, Pencil, Plus, Tags, Trash2, TriangleAlert, UtensilsCrossed} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {
    useDeleteCategory,
    useDeleteItem,
    useMenuCategories,
    useMenuTags,
    useReorderMenu,
    useToggleItemAvailability
} from '@/hooks/useMenu';
import {formatCents} from '@/lib/money';
import {useVenueCurrency} from '@/hooks/useVenueCurrency';
import {useToast} from '@/components/ui/Toast';
import {ConfirmDialog} from '@/components/ui/ConfirmDialog';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/DropdownMenu';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {Switch} from '@/components/ui/Switch';
import {CategoryForm} from "@/components/CategoryForm";
import {TagManager} from "@/components/TagManager";
import {ItemForm} from "@/components/ItemForm";
import {queryKeys} from "@/lib/query-keys";
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";

export default function MenuAdminPage({params}: { params: Promise<{ venueId: string }> }) {
    const t = useTranslations('menu');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const currency = useVenueCurrency(venueId);
    const showToast = useToast();
    const queryClient = useQueryClient();

    const {data: categories = [], isLoading} = useMenuCategories(venueId);
    const {data: venueTags = [], refetch: refetchTags} = useMenuTags(venueId);

    const toggleAvailabilityMutation = useToggleItemAvailability(venueId);
    const deleteCategoryMutation = useDeleteCategory(venueId);
    const deleteItemMutation = useDeleteItem(venueId);
    const orderCategories = useReorderMenu(venueId, 'categories');
    const orderItems = useReorderMenu(venueId, 'items');

    const [panel, setPanel] = useState<'category' | 'labels' | null>(null);
    const [addingItemTo, setAddingItemTo] = useState<string | null>(null);
    const [editingCategory, setEditingCategory] = useState<string | null>(null);
    const [copyingItem, setCopyingItem] = useState<any>(null);
    const [editingItem, setEditingItem] = useState<{ categoryId: string; item: any } | null>(null);
    const [confirmDeleteItem, setConfirmDeleteItem] = useState<string | null>(null);
    const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<string | null>(null);

    function invalidateCategories() {
        queryClient.invalidateQueries({queryKey: queryKeys.menuCategories(venueId)});
    }

    function toggleAvailability(itemId: string, isAvailable: boolean) {
        toggleAvailabilityMutation.mutate({itemId, isAvailable: !isAvailable});
    }

    /** One step up or down. The whole list is sent, so the order is always complete. */
    function move(mutation: typeof orderItems, ids: string[], id: string, step: -1 | 1) {
        const from = ids.indexOf(id);
        const next = [...ids];
        next.splice(from, 1);
        next.splice(from + step, 0, id);
        mutation.mutate(next, {onError: (error) => showToast(error.message, 'error')});
    }

    if (isLoading) return <PageLoading label={t('loadingMenu')}/>;

    const lowStockItems = categories
        .flatMap((c) => c.items)
        .filter((item: any) => item.stockCount != null && item.stockCount <= (item.lowStockThreshold ?? 5));

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader
                    title={t('title')}
                    description={t('description')}
                    actions={<>
                        <button className="btn-secondary" aria-expanded={panel === 'labels'} onClick={() => setPanel(panel === 'labels' ? null : 'labels')}><Tags className="h-4 w-4" aria-hidden/>{t('labels')}</button>
                        <button className="btn-primary" aria-expanded={panel === 'category'} onClick={() => setPanel(panel === 'category' ? null : 'category')}><Plus className="h-4 w-4" aria-hidden/>{t('addCategory')}</button>
                    </>}
                />

                {(panel === 'category' || categories.length === 0) && <CategoryForm venueId={venueId} onCreated={() => {setPanel(null); invalidateCategories();}}/>}
                {panel === 'labels' && <TagManager venueId={venueId} onChange={() => refetchTags()}/>}

                {lowStockItems.length > 0 && (
                    <div className="flex items-start gap-3 rounded-xl border border-warning/50 bg-[#fdf6e3] px-4 py-3 text-sm text-ink dark:border-warning/30 dark:bg-[#2f2a1a] dark:text-white">
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-ink dark:text-warning" aria-hidden/>
                        <p><span className="font-semibold">{t('runningLow')}</span> {lowStockItems.map((i: any) => t('leftOf', {name: i.name, count: i.stockCount})).join(', ')}</p>
                    </div>
                )}

                {categories.length > 1 && <nav aria-label={t('categories')} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                    {categories.map((category) => <a key={category.id} href={`#category-${category.id}`} className="flex min-h-11 shrink-0 items-center rounded-lg border border-hairline bg-canvas px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-card dark:border-white/10 dark:bg-surface-dark-elevated dark:text-white dark:hover:bg-white/10">{category.name}</a>)}
                </nav>}

                <div className="space-y-6">
                    {categories.map((category, place) => (
                        <section key={category.id} id={`category-${category.id}`} aria-label={category.name} className="card scroll-mt-20 overflow-hidden !p-0 lg:scroll-mt-6">
                            <div className="flex items-center gap-2 border-b border-hairline py-2 pl-4 pr-2 dark:border-white/10 sm:pl-5">
                                <h2 className="min-w-0 flex-1 truncate text-lg">{category.name} <span className="text-sm font-normal text-muted">{category.items.length}</span></h2>
                                <button className="btn-ghost text-primary-active dark:text-lime" onClick={() => {setCopyingItem(null); setAddingItemTo(category.id);}}><Plus className="h-4 w-4" aria-hidden/><span className="max-[399px]:sr-only">{t('addDish')}</span></button>
                                <DropdownMenu>
                                    <DropdownMenuTrigger className="icon-btn" aria-label={t('moreFor', {name: category.name})}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onSelect={() => setEditingCategory(category.id)}><Pencil className="h-4 w-4" aria-hidden/>{t('editCategory')}</DropdownMenuItem>
                                        {place > 0 && <DropdownMenuItem onSelect={() => move(orderCategories, categories.map((entry) => entry.id), category.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden/>{t('moveUp')}</DropdownMenuItem>}
                                        {place < categories.length - 1 && <DropdownMenuItem onSelect={() => move(orderCategories, categories.map((entry) => entry.id), category.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden/>{t('moveDown')}</DropdownMenuItem>}
                                        <DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeleteCategory(category.id)}><Trash2 className="h-4 w-4" aria-hidden/>{t('deleteCategory')}</DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {editingCategory === category.id && <CategoryForm venueId={venueId} existing={category} onCreated={() => setEditingCategory(null)} onCancel={() => setEditingCategory(null)}/>}
                            {addingItemTo === category.id && <ItemForm key={copyingItem?.id ?? 'new'} venueId={venueId} categoryId={category.id} copyOf={copyingItem ?? undefined} venueTags={venueTags} onDone={() => {setAddingItemTo(null); invalidateCategories();}}/>}

                            <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                                {category.items.map((item: any, index: number) => editingItem?.item.id === item.id
                                    ? <li key={item.id}><ItemForm venueId={venueId} categoryId={category.id} existing={item} venueTags={venueTags} onDone={() => {setEditingItem(null); invalidateCategories();}}/></li>
                                    : <li key={item.id} className="flex items-center gap-3 py-2 pl-4 pr-2 sm:gap-4 sm:pl-5">
                                        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                                            {item.photoUrl
                                                ? <img src={item.photoUrl} alt="" width={52} height={52} loading="lazy" className={`h-[52px] w-[52px] shrink-0 rounded-lg object-cover ${item.isAvailable ? '' : 'opacity-50 grayscale'}`}/>
                                                : <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-lg bg-surface-card dark:bg-white/[0.06]"><UtensilsCrossed className="h-[18px] w-[18px] text-muted-soft" aria-hidden/></span>}
                                            <div className="min-w-0 flex-1">
                                                <p className={`font-medium ${item.isAvailable ? 'text-ink dark:text-white' : 'text-muted'}`}>{item.name}{!item.isAvailable && <span className="ml-2 inline-block text-sm font-normal text-error dark:text-[#ffaba1]">{item.backAt ? t('soldOutToday') : t('soldOut')}</span>}{item.isChefRecommendation && <span className="ml-2 inline-block text-sm font-normal text-primary-active dark:text-lime">{t('chefsPick')}</span>}</p>
                                                {item.description && <p className="line-clamp-1 text-sm text-muted">{item.description}</p>}
                                                {item.modifierGroups.length > 0 && <p className="hidden text-sm text-muted sm:block">{t('choicesLabel', {names: item.modifierGroups.map((g: any) => g.name).join(', ')})}</p>}
                                                <p className="mt-0.5 text-sm font-medium text-ink dark:text-white sm:hidden">{formatCents(item.priceCents, currency)}</p>
                                            </div>
                                            <p className="hidden shrink-0 text-right font-medium text-ink dark:text-white sm:block">{formatCents(item.priceCents, currency)}</p>
                                        </div>
                                        <Switch aria-label={t('isAvailable', {name: item.name})} title={item.isAvailable ? t('available') : t('soldOut')} checked={item.isAvailable} onCheckedChange={() => toggleAvailability(item.id, item.isAvailable)}/>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger className="icon-btn" aria-label={t('moreFor', {name: item.name})}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onSelect={() => setEditingItem({categoryId: category.id, item})}><Pencil className="h-4 w-4" aria-hidden/>{tc('edit')}</DropdownMenuItem>
                                                <DropdownMenuItem onSelect={() => {setCopyingItem(item); setAddingItemTo(category.id); document.getElementById(`category-${category.id}`)?.scrollIntoView();}}><Copy className="h-4 w-4" aria-hidden/>{t('duplicate')}</DropdownMenuItem>
                                                {item.isAvailable && <DropdownMenuItem onSelect={() => toggleAvailabilityMutation.mutate({itemId: item.id, isAvailable: false, untilTomorrow: true})}><CalendarClock className="h-4 w-4" aria-hidden/>{t('soldOutOnlyToday')}</DropdownMenuItem>}
                                                {index > 0 && <DropdownMenuItem onSelect={() => move(orderItems, category.items.map((entry) => entry.id), item.id, -1)}><ArrowUp className="h-4 w-4" aria-hidden/>{t('moveUp')}</DropdownMenuItem>}
                                                {index < category.items.length - 1 && <DropdownMenuItem onSelect={() => move(orderItems, category.items.map((entry) => entry.id), item.id, 1)}><ArrowDown className="h-4 w-4" aria-hidden/>{t('moveDown')}</DropdownMenuItem>}
                                                <DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeleteItem(item.id)}><Trash2 className="h-4 w-4" aria-hidden/>{tc('delete')}</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </li>)}
                                {category.items.length === 0 && addingItemTo !== category.id && <li className="px-5 py-8 text-center text-sm text-muted">{t('emptyCategory')}</li>}
                            </ul>
                        </section>
                    ))}
                </div>

                <ConfirmDialog
                    open={!!confirmDeleteItem}
                    onOpenChange={(open) => !open && setConfirmDeleteItem(null)}
                    title={t('deleteDishAsk')}
                    description={t('deleteDishText')}
                    confirmLabel={tc('delete')}
                    danger
                    onConfirm={async () => {
                        if (!confirmDeleteItem) return;
                        try {
                            await deleteItemMutation.mutateAsync(confirmDeleteItem);
                        } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : t('deleteDishFailed'), 'error');
                        }
                    }}
                />

                <ConfirmDialog
                    open={!!confirmDeleteCategory}
                    onOpenChange={(open) => !open && setConfirmDeleteCategory(null)}
                    title={t('deleteCategoryAsk')}
                    description={t('deleteCategoryText')}
                    confirmLabel={tc('delete')}
                    danger
                    onConfirm={async () => {
                        if (!confirmDeleteCategory) return;
                        try {
                            await deleteCategoryMutation.mutateAsync(confirmDeleteCategory);
                        } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : t('deleteCategoryFailed'), 'error');
                        }
                    }}
                />
            </div>
        </RequireOwnerOrManager>
    );
}
