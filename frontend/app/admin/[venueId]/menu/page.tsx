'use client';

import {use, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Ellipsis, Pencil, Plus, Tags, Trash2, TriangleAlert, UtensilsCrossed} from 'lucide-react';
import {
    useDeleteCategory,
    useDeleteItem,
    useMenuCategories,
    useMenuTags,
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
    const {venueId} = use(params);
    const currency = useVenueCurrency(venueId);
    const showToast = useToast();
    const queryClient = useQueryClient();

    const {data: categories = [], isLoading} = useMenuCategories(venueId);
    const {data: venueTags = [], refetch: refetchTags} = useMenuTags(venueId);

    const toggleAvailabilityMutation = useToggleItemAvailability(venueId);
    const deleteCategoryMutation = useDeleteCategory(venueId);
    const deleteItemMutation = useDeleteItem(venueId);

    const [panel, setPanel] = useState<'category' | 'labels' | null>(null);
    const [addingItemTo, setAddingItemTo] = useState<string | null>(null);
    const [editingItem, setEditingItem] = useState<{ categoryId: string; item: any } | null>(null);
    const [confirmDeleteItem, setConfirmDeleteItem] = useState<string | null>(null);
    const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<string | null>(null);

    function invalidateCategories() {
        queryClient.invalidateQueries({queryKey: queryKeys.menuCategories(venueId)});
    }

    function toggleAvailability(itemId: string, isAvailable: boolean) {
        toggleAvailabilityMutation.mutate({itemId, isAvailable: !isAvailable});
    }

    if (isLoading) return <PageLoading label="Loading menu"/>;

    const lowStockItems = categories
        .flatMap((c) => c.items)
        .filter((item: any) => item.stockCount != null && item.stockCount <= (item.lowStockThreshold ?? 5));

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader
                    title="Menu"
                    description="Changes show on your guests’ phones straight away."
                    actions={<>
                        <button className="btn-secondary" aria-expanded={panel === 'labels'} onClick={() => setPanel(panel === 'labels' ? null : 'labels')}><Tags className="h-4 w-4" aria-hidden/>Labels</button>
                        <button className="btn-primary" aria-expanded={panel === 'category'} onClick={() => setPanel(panel === 'category' ? null : 'category')}><Plus className="h-4 w-4" aria-hidden/>Add category</button>
                    </>}
                />

                {(panel === 'category' || categories.length === 0) && <CategoryForm venueId={venueId} onCreated={() => {setPanel(null); invalidateCategories();}}/>}
                {panel === 'labels' && <TagManager venueId={venueId} onChange={() => refetchTags()}/>}

                {lowStockItems.length > 0 && (
                    <div className="flex items-start gap-3 rounded-xl border border-warning/50 bg-[#fdf6e3] px-4 py-3 text-sm text-ink dark:border-warning/30 dark:bg-[#2f2a1a] dark:text-white">
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-ink dark:text-warning" aria-hidden/>
                        <p><span className="font-semibold">Running low:</span> {lowStockItems.map((i: any) => `${i.name} (${i.stockCount} left)`).join(', ')}</p>
                    </div>
                )}

                {categories.length > 1 && <nav aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                    {categories.map((category) => <a key={category.id} href={`#category-${category.id}`} className="flex min-h-11 shrink-0 items-center rounded-lg border border-hairline bg-canvas px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-card dark:border-white/10 dark:bg-surface-dark-elevated dark:text-white dark:hover:bg-white/10">{category.name}</a>)}
                </nav>}

                <div className="space-y-6">
                    {categories.map((category) => (
                        <section key={category.id} id={`category-${category.id}`} aria-label={category.name} className="card scroll-mt-20 overflow-hidden !p-0 lg:scroll-mt-6">
                            <div className="flex items-center gap-2 border-b border-hairline py-2 pl-4 pr-2 dark:border-white/10 sm:pl-5">
                                <h2 className="min-w-0 flex-1 truncate text-lg">{category.name} <span className="text-sm font-normal text-muted">{category.items.length}</span></h2>
                                <button className="btn-ghost text-primary-active dark:text-lime" onClick={() => setAddingItemTo(category.id)}><Plus className="h-4 w-4" aria-hidden/>Add dish</button>
                                <DropdownMenu>
                                    <DropdownMenuTrigger className="icon-btn" aria-label={`More for ${category.name}`}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                    <DropdownMenuContent align="end"><DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeleteCategory(category.id)}><Trash2 className="h-4 w-4" aria-hidden/>Delete category</DropdownMenuItem></DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {addingItemTo === category.id && <ItemForm venueId={venueId} categoryId={category.id} venueTags={venueTags} onDone={() => {setAddingItemTo(null); invalidateCategories();}}/>}

                            <ul className="divide-y divide-hairline-soft dark:divide-white/[0.07]">
                                {category.items.map((item: any) => editingItem?.item.id === item.id
                                    ? <li key={item.id}><ItemForm venueId={venueId} categoryId={category.id} existing={item} venueTags={venueTags} onDone={() => {setEditingItem(null); invalidateCategories();}}/></li>
                                    : <li key={item.id} className="flex items-center gap-3 py-2 pl-4 pr-2 sm:gap-4 sm:pl-5">
                                        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                                            {item.photoUrl
                                                ? <img src={item.photoUrl} alt="" width={52} height={52} loading="lazy" className={`h-[52px] w-[52px] shrink-0 rounded-lg object-cover ${item.isAvailable ? '' : 'opacity-50 grayscale'}`}/>
                                                : <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-lg bg-surface-card dark:bg-white/[0.06]"><UtensilsCrossed className="h-[18px] w-[18px] text-muted-soft" aria-hidden/></span>}
                                            <div className="min-w-0 flex-1">
                                                <p className={`font-medium ${item.isAvailable ? 'text-ink dark:text-white' : 'text-muted'}`}>{item.name}{!item.isAvailable && <span className="ml-2 whitespace-nowrap text-sm font-normal text-error dark:text-[#ffaba1]">Sold out</span>}{item.isChefRecommendation && <span className="ml-2 whitespace-nowrap text-sm font-normal text-primary-active dark:text-lime">Chef’s pick</span>}</p>
                                                {item.description && <p className="line-clamp-1 text-sm text-muted">{item.description}</p>}
                                                {item.modifierGroups.length > 0 && <p className="hidden text-sm text-muted sm:block">Choices: {item.modifierGroups.map((g: any) => g.name).join(', ')}</p>}
                                                <p className="mt-0.5 text-sm font-medium text-ink dark:text-white sm:hidden">{formatCents(item.priceCents, currency)}</p>
                                            </div>
                                            <p className="hidden shrink-0 text-right font-medium text-ink dark:text-white sm:block">{formatCents(item.priceCents, currency)}</p>
                                        </div>
                                        <Switch aria-label={`${item.name} is available`} title={item.isAvailable ? 'Available' : 'Sold out'} checked={item.isAvailable} onCheckedChange={() => toggleAvailability(item.id, item.isAvailable)}/>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger className="icon-btn" aria-label={`More for ${item.name}`}><Ellipsis className="h-5 w-5" aria-hidden/></DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onSelect={() => setEditingItem({categoryId: category.id, item})}><Pencil className="h-4 w-4" aria-hidden/>Edit</DropdownMenuItem>
                                                <DropdownMenuItem className="!text-error dark:!text-[#ffaba1]" onSelect={() => setConfirmDeleteItem(item.id)}><Trash2 className="h-4 w-4" aria-hidden/>Delete</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </li>)}
                                {category.items.length === 0 && addingItemTo !== category.id && <li className="px-5 py-8 text-center text-sm text-muted">No dishes in this category yet.</li>}
                            </ul>
                        </section>
                    ))}
                </div>

                <ConfirmDialog
                    open={!!confirmDeleteItem}
                    onOpenChange={(open) => !open && setConfirmDeleteItem(null)}
                    title="Delete this dish?"
                    description="This can't be undone."
                    confirmLabel="Delete"
                    danger
                    onConfirm={async () => {
                        if (!confirmDeleteItem) return;
                        try {
                            await deleteItemMutation.mutateAsync(confirmDeleteItem);
                        } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Failed to delete item', 'error');
                        }
                    }}
                />

                <ConfirmDialog
                    open={!!confirmDeleteCategory}
                    onOpenChange={(open) => !open && setConfirmDeleteCategory(null)}
                    title="Delete this category?"
                    description="It must be empty first."
                    confirmLabel="Delete"
                    danger
                    onConfirm={async () => {
                        if (!confirmDeleteCategory) return;
                        try {
                            await deleteCategoryMutation.mutateAsync(confirmDeleteCategory);
                        } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Failed to delete category', 'error');
                        }
                    }}
                />
            </div>
        </RequireOwnerOrManager>
    );
}
