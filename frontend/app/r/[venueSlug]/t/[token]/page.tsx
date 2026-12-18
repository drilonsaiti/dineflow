'use client';

import {use, useState} from 'react';
import {Flame, Sparkles, SlidersHorizontal, Globe, UtensilsCrossed} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {usePublicMenu} from '@/hooks/usePublicMenu';
import {ItemDetailModal} from '@/components/ItemDetailModal';
import {formatCents} from '@/lib/money';
import {useCustomerLang, useVenueLanguagesPublic} from './layout';
import {AVAILABLE_LANGUAGES} from '@/lib/languages';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/Select';
import {Popover, PopoverContent, PopoverTrigger} from "@/components/Popover";

interface MenuPageProps {
    params: Promise<{venueSlug: string; token: string}>;
}

export interface PublicMenuItem {
    id: string;
    name: string;
    description: string | null;
    photoUrl: string | null;
    priceCents: number;
    isAvailable: boolean;
    isRecommended: boolean;
    orderCountToday: number;
    availableTo: string | null;
    stockCount: number | null;
    tags: {
        tag: {
            id: string;
            label: string;
            kind: string;
        };
    }[];
    modifierGroups: {
        id: string;
        name: string;
        isRequired: boolean;
        minSelect: number;
        maxSelect: number;
        options: {
            id: string;
            name: string;
            priceDeltaCents: number;
        }[];
    }[];
}

export default function MenuPage({params}: MenuPageProps) {
    const {venueSlug} = use(params);

    const {lang, setLang: changeLang} = useCustomerLang();
    const t = useTranslations();

    const {data: menu, error, refetch: refetchMenu} = usePublicMenu(
        venueSlug,
        lang || undefined
    );

    const supportedLanguages = useVenueLanguagesPublic();

    const [activeItem, setActiveItem] = useState<PublicMenuItem | null>(null);
    const [activeCategory, setActiveCategory] = useState<string | null>(null);
    const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);
    const [requiredDietary, setRequiredDietary] = useState<string[]>([]);

    if (error && !menu) {
        return (
            <div className="p-8 text-center text-muted">
                <p>{t('menu.unableToLoad')}</p>
                <button type="button" onClick={() => refetchMenu()}
                    className="mt-4 inline-flex min-h-11 items-center rounded-full border border-hairline px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-white/15 dark:text-white dark:hover:bg-white/5">
                    {t('common.retry')}
                </button>
            </div>
        );
    }

    if (!menu) {
        return (
            <div className="p-8 text-center text-muted-soft">
                {t('menu.loading')}
            </div>
        );
    }

    if (
        menu.categories.length === 0 ||
        menu.categories.every((c: any) => c.items.length === 0)
    ) {
        return (
            <div className="p-8 text-center text-muted">
                {t('menu.notSetUp')}
            </div>
        );
    }

    const effectiveActiveCategory =
        activeCategory ?? menu.categories[0]?.id ?? null;

    function handleCategoryClick(categoryId: string) {
        setActiveCategory(categoryId);

        document
            .getElementById(`cat-${categoryId}`)
            ?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            });
    }

    const allTags = Array.from(
        new Map(
            menu.categories.flatMap((c: any) =>
                c.items.flatMap((i: any) =>
                    i.tags.map((t: any) => [t.tag.id, t.tag])
                )
            )
        )
    ).map(
        ([, t]) =>
            t as {
                id: string;
                label: string;
                kind: string;
            }
    );

    const allergenTags = allTags.filter(
        (t) => t.kind === 'allergen'
    );

    const dietaryTags = allTags.filter(
        (t) => t.kind === 'dietary'
    );

    const activeFilterCount =
        excludedAllergens.length + requiredDietary.length;

    const allItems: PublicMenuItem[] = menu.categories.flatMap((category: any) => category.items as PublicMenuItem[]);
    const recommendedItems = allItems.filter((item) => item.isRecommended && item.isAvailable);
    const popularItems = [...allItems].filter((item) => item.isAvailable && (item.orderCountToday ?? 0) > 0)
        .sort((a, b) => (b.orderCountToday ?? 0) - (a.orderCountToday ?? 0)).slice(0, 3);

    function itemPassesFilters(item: PublicMenuItem): boolean {
        const itemTagIds = item.tags.map((t) => t.tag.id);

        if (
            excludedAllergens.some((id) =>
                itemTagIds.includes(id)
            )
        ) {
            return false;
        }

        if (
            requiredDietary.length > 0 &&
            !requiredDietary.every((id) =>
                itemTagIds.includes(id)
            )
        ) {
            return false;
        }

        return true;
    }

    return (
        <div>
            {(recommendedItems.length > 0 || popularItems.length > 0) && <div className="space-y-3 px-4 pt-4">
                {recommendedItems.map((item) => <button key={item.id} onClick={() => setActiveItem(item)} className="group grid min-h-[176px] w-full grid-cols-[minmax(0,1fr)_112px] overflow-hidden rounded-xl border border-white/10 bg-[#0b0c0f] text-left text-white shadow-sm transition-colors hover:bg-[#111318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#828fff] sm:grid-cols-[minmax(0,1fr)_144px]">
                    <span className="flex min-w-0 flex-col p-4 sm:p-5"><span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-[#f4c948] px-2.5 py-1 text-[11px] font-bold text-[#322500]"><Sparkles className="h-3.5 w-3.5" aria-hidden/>{t('recommendation.badge')}</span><span className="mt-2 truncate text-lg font-bold tracking-tight sm:text-xl">{item.name}</span>{item.description && <span className="mt-1 line-clamp-2 text-xs leading-5 text-gray-300 sm:text-sm">{item.description}</span>}<span className="mt-auto grid grid-cols-[1fr_auto] items-end gap-3 pt-3"><span className="min-w-0 text-[11px] leading-4 text-gray-400">{item.stockCount != null && <><span className="block uppercase tracking-wide">{t('recommendation.limitedQuantity')}</span><span className="font-semibold text-[#f4d36e]">{t('recommendation.remaining', {n: item.stockCount})}</span></>}{item.availableTo && <span className="block font-semibold text-[#f4d36e]">{t('recommendation.until', {time: item.availableTo})}</span>}</span><span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-right text-sm font-bold leading-tight">{formatCents(item.priceCents, menu.venue.currency)}</span></span></span>
                    {item.photoUrl ? <img src={item.photoUrl} alt="" width={288} height={352} loading="lazy" decoding="async" className="h-full min-h-[176px] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"/> : <span className="flex h-full items-center justify-center bg-[#17191f]"><UtensilsCrossed className="h-8 w-8 text-gray-500" aria-hidden/></span>}
                </button>)}
                {popularItems.length > 0 && <section className="rounded-xl border border-[#efdfc8] bg-[#fff8ed] p-4 text-[#3a281c] shadow-sm dark:border-white/10 dark:bg-[#111216] dark:text-gray-100 sm:p-5"><div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-base font-bold text-[#3a281c] dark:text-white"><Flame className="h-4 w-4 text-[#a94e1e] dark:text-[#f4b183]" aria-hidden/>{t('popular.title')}</h2><span className="shrink-0 rounded-full border border-[#f0dfc8] bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-[#9c5124] dark:border-white/10 dark:bg-white/5 dark:text-gray-300">{t('popular.ordersToday', {n: menu.totalOrdersToday ?? 0})}</span></div><div className="mt-3 flex gap-2.5 overflow-x-auto pb-0.5">{popularItems.map((item) => <button key={item.id} onClick={() => setActiveItem(item)} className="min-w-[104px] shrink-0 rounded-lg border border-[#f1e6d7] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#d6b99a] hover:bg-[#fffdf9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a94e1e] dark:border-white/10 dark:bg-[#1a1b20] dark:hover:border-white/20 dark:hover:bg-[#202127] dark:focus-visible:ring-[#828fff]"><span className="block max-w-[150px] truncate text-sm font-bold text-[#211b16] dark:text-white">{item.name}</span><span className="mt-1 block text-xs font-medium text-[#75695f] dark:text-gray-300">{formatCents(item.priceCents, menu.venue.currency)}</span></button>)}</div></section>}
            </div>}
            <div className="sticky top-[52px] z-10 bg-canvas shadow-sm dark:bg-surface-dark">
                <div className="flex gap-2 overflow-x-auto px-4 py-3">
                    {menu.categories.map((c: any) => (
                        <button
                            key={c.id}
                            onClick={() =>
                                handleCategoryClick(c.id)
                            }
                            className={`flex min-h-[44px] shrink-0 items-center rounded-full px-4 py-2 text-sm font-medium ${
                                effectiveActiveCategory === c.id
                                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                                    : 'border border-hairline bg-canvas dark:border-gray-700'
                            }`}
                        >
                            {c.name}
                        </button>
                    ))}
                </div>

                {(allergenTags.length > 0 ||
                    dietaryTags.length > 0 ||
                    supportedLanguages.length > 0) && (
                    <div className="flex items-center justify-between gap-2 px-4 pb-2">
                        {allergenTags.length > 0 || dietaryTags.length > 0 ? (
                            <Popover>
                                <PopoverTrigger asChild>
                                    <button className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-hairline px-3 text-xs font-medium text-muted dark:border-gray-700">
                                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                                        {t('menu.dietaryFilters')}
                                        {activeFilterCount > 0 && ` (${activeFilterCount})`}
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent>
                                    <div className="space-y-3">
                                        {dietaryTags.length > 0 && (
                                            <div>
                                                <p className="text-xs font-medium text-muted">{t('menu.showOnly')}</p>
                                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                    {dietaryTags.map((tag) => (
                                                        <button
                                                            key={tag.id}
                                                            onClick={() =>
                                                                setRequiredDietary((prev) =>
                                                                    prev.includes(tag.id)
                                                                        ? prev.filter((id) => id !== tag.id)
                                                                        : [...prev, tag.id],
                                                                )
                                                            }
                                                            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                                                requiredDietary.includes(tag.id)
                                                                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                                                                    : 'bg-surface-strong text-muted dark:bg-gray-700 dark:text-gray-300'
                                                            }`}
                                                        >
                                                            {tag.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {allergenTags.length > 0 && (
                                            <div>
                                                <p className="text-xs font-medium text-muted">{t('menu.excludeAllergens')}</p>
                                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                    {allergenTags.map((tag) => (
                                                        <button
                                                            key={tag.id}
                                                            onClick={() =>
                                                                setExcludedAllergens((prev) =>
                                                                    prev.includes(tag.id)
                                                                        ? prev.filter((id) => id !== tag.id)
                                                                        : [...prev, tag.id],
                                                                )
                                                            }
                                                            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                                                excludedAllergens.includes(tag.id)
                                                                    ? 'bg-error text-white'
                                                                    : 'bg-surface-strong text-muted dark:bg-gray-700 dark:text-gray-300'
                                                            }`}
                                                        >
                                                            {tag.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {activeFilterCount > 0 && (
                                            <button
                                                onClick={() => {
                                                    setRequiredDietary([]);
                                                    setExcludedAllergens([]);
                                                }}
                                                className="text-xs font-medium text-muted underline"
                                            >
                                                Clear filters
                                            </button>
                                        )}
                                    </div>
                                </PopoverContent>
                            </Popover>
                        ) : (
                            <span />
                        )}

                        {supportedLanguages.length > 0 && (
                            <Select value={lang || 'en'} onValueChange={(v) => changeLang(v === 'en' ? '' : v)}>
                                <SelectTrigger className="!min-h-[36px] w-auto gap-1.5 !py-1.5 text-xs">
                                    <Globe className="h-3.5 w-3.5 text-muted" aria-hidden />
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="en">EN</SelectItem>
                                    {supportedLanguages.map((code) => {
                                        const label = AVAILABLE_LANGUAGES.find((l) => l.code === code)?.code.toUpperCase() ?? code.toUpperCase();
                                        return <SelectItem key={code} value={code}>{label}</SelectItem>;
                                    })}
                                </SelectContent>
                            </Select>
                        )}
                    </div>
                )}
            </div>

            <div className="space-y-8 px-4 py-4">
                {menu.categories.map((category: any) => {
                    const filteredItems =
                        category.items.filter(
                            itemPassesFilters
                        );

                    return (
                        <section
                            key={category.id}
                            id={`cat-${category.id}`}
                        >
                            <h2 className="text-lg">
                                {category.name}
                            </h2>

                            {category.description && (
                                <p className="text-sm text-muted">
                                    {category.description}
                                </p>
                            )}

                            <div className="mt-3 space-y-3">
                                {filteredItems.length === 0 &&
                                    activeFilterCount > 0 && (
                                        <p className="text-sm text-muted-soft">
                                            {t(
                                                'menu.noItemsMatchFilters'
                                            )}
                                        </p>
                                    )}

                                {filteredItems.map(
                                    (
                                        item: PublicMenuItem
                                    ) => (
                                        <button
                                            key={item.id}
                                            onClick={() =>
                                                item.isAvailable &&
                                                setActiveItem(item)
                                            }
                                            disabled={
                                                !item.isAvailable
                                            }
                                            className={`flex w-full items-center gap-3 rounded-xl border border-hairline bg-canvas p-3 text-left dark:border-gray-700 dark:bg-surface-dark-elevated ${
                                                !item.isAvailable
                                                    ? 'opacity-50'
                                                    : 'active:scale-[0.99]'
                                            }`}
                                        >
                                            {item.photoUrl ? (
                                                <img
                                                    src={
                                                        item.photoUrl
                                                    }
                                                    alt=""
                                                    width={64}
                                                    height={64}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="h-16 w-16 shrink-0 rounded-lg object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-card dark:border-gray-700 dark:bg-surface-dark">
                                                    <UtensilsCrossed className="h-5 w-5 text-muted-soft" aria-hidden />
                                                </div>
                                            )}

                                            <div className="min-w-0 flex-1">
                                                <p className="truncate font-medium text-ink dark:text-white">
                                                    {item.name}
                                                </p>

                                                {item.description && (
                                                    <p className="line-clamp-2 text-sm text-muted">
                                                        {
                                                            item.description
                                                        }
                                                    </p>
                                                )}

                                                <div className="mt-1 flex items-center gap-2">
                                                    <span className="text-sm font-semibold text-ink dark:text-white">
                                                        {formatCents(
                                                            item.priceCents,
                                                            menu.venue
                                                                .currency
                                                        )}
                                                    </span>

                                                    {!item.isAvailable && (
                                                        <span className="text-xs font-medium text-error">
                                                            {t(
                                                                'menu.unavailable'
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    )
                                )}
                            </div>
                        </section>
                    );
                })}
            </div>

            {activeItem && (
                <ItemDetailModal
                    item={activeItem}
                    currency={menu.venue.currency}
                    onClose={() =>
                        setActiveItem(null)
                    }
                />
            )}
        </div>
    );
}
