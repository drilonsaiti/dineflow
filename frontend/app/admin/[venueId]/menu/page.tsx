'use client';

import {use, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {ChevronDown, TriangleAlert} from 'lucide-react';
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

    if (isLoading) return <div className="p-8 text-muted-soft">Loading menu…</div>;

    const lowStockItems = categories
        .flatMap((c) => c.items)
        .filter((item: any) => item.stockCount != null && item.stockCount <= (item.lowStockThreshold ?? 5));

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
                <header><p className="text-sm font-medium text-muted">Keep things fresh</p><h1 className="mt-1 text-3xl">Menu</h1><p className="mt-1 text-sm text-muted">Update dishes, prices and availability for your guests.</p></header>

                {lowStockItems.length > 0 && (
                    <div
                        className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/[0.08] p-4 text-sm text-warning">
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden/>
                        <span>Running low: {lowStockItems.map((i: any) => `${i.name} (${i.stockCount} left)`).join(', ')}</span>
                    </div>
                )}

                <CategoryForm venueId={venueId} onCreated={invalidateCategories}/>
                <details className="group rounded-xl border border-hairline bg-canvas p-4 shadow-sm dark:border-white/[0.09] dark:bg-surface-dark-elevated">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink marker:hidden dark:text-white"><span className="min-w-0 flex-1">Dietary labels and allergens <span className="ml-1 text-xs font-normal text-muted">Manage the filters guests see</span></span><ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden /></summary>
                    <div className="mt-4"><TagManager venueId={venueId} onChange={() => refetchTags()}/></div>
                </details>

                {categories.length === 0 &&
                    <p className="text-muted">No categories yet — add one above to get started.</p>}

                <div className="space-y-6">
                    {categories.map((category) => (
                        <div key={category.id} className="card !p-0 shadow-sm sm:!p-0">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4 dark:border-white/[0.08] sm:px-6">
                                <div><h2 className="text-lg">{category.name}</h2><p className="mt-0.5 text-xs text-muted">{category.items.length} menu item{category.items.length === 1 ? '' : 's'}</p></div>
                                <div className="flex items-center gap-3">
                                    <button className="btn-secondary !min-h-[36px] !px-3 !py-1.5"
                                            onClick={() => setAddingItemTo(category.id)}>
                                        + Add item
                                    </button>
                                    <button className="text-sm font-medium text-error hover:underline"
                                            onClick={() => setConfirmDeleteCategory(category.id)}>
                                        Delete category
                                    </button>
                                </div>
                            </div>

                            {addingItemTo === category.id && (
                                <ItemForm venueId={venueId} categoryId={category.id} venueTags={venueTags}
                                          onDone={() => {
                                              setAddingItemTo(null);
                                              invalidateCategories();
                                          }}/>
                            )}

                            <ul className="divide-y divide-hairline px-5 dark:divide-white/[0.07] sm:px-6">
                                {category.items.map((item: any) => (
                                    <li key={item.id} className="py-4">
                                        {editingItem?.item.id === item.id ? (
                                            <ItemForm
                                                venueId={venueId}
                                                categoryId={category.id}
                                                existing={item}
                                                venueTags={venueTags}
                                                onDone={() => {
                                                    setEditingItem(null);
                                                    invalidateCategories();
                                                }}
                                            />
                                        ) : (
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                                <div className={`min-w-0 ${!item.isAvailable ? 'opacity-50' : ''}`}>
                                                    <p className="truncate font-medium text-ink dark:text-white">
                                                        {item.name}{' '}
                                                        <span className="font-normal text-muted">{formatCents(item.priceCents, currency)}</span>
                                                        {item.isChefRecommendation && <span className="ml-2 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary dark:text-[#aab1ff]">Chef’s pick</span>}
                                                    </p>
                                                    {item.description && <p className="line-clamp-1 text-sm text-muted">{item.description}</p>}
                                                    {item.modifierGroups.length > 0 && (
                                                        <p className="mt-1 text-xs text-muted-soft">{item.modifierGroups.map((g: any) => g.name).join(' · ')}</p>
                                                    )}
                                                </div>
                                                <div className="flex shrink-0 items-center gap-3 text-sm sm:gap-4">
                                                    <label className="flex cursor-pointer select-none items-center gap-2 text-muted">
                                                        Available
                                                        <Switch checked={item.isAvailable} onCheckedChange={() => toggleAvailability(item.id, item.isAvailable)} />
                                                    </label>
                                                    <button className="font-medium text-ink hover:underline dark:text-white" onClick={() => setEditingItem({categoryId: category.id, item})}>Edit</button>
                                                    <button className="font-medium text-error hover:underline" onClick={() => setConfirmDeleteItem(item.id)}>Delete</button>
                                                </div>
                                            </div>
                                        )}
                                    </li>
                                ))}
                                {category.items.length === 0 &&
                                    <p className="py-2 text-sm text-muted-soft">No items in this category yet.</p>}
                            </ul>
                        </div>
                    ))}
                </div>

                <ConfirmDialog
                    open={!!confirmDeleteItem}
                    onOpenChange={(open) => !open && setConfirmDeleteItem(null)}
                    title="Delete this menu item?"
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
