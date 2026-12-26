'use client';

import {use, useEffect, useRef, useState} from 'react';
import {Plus, Search, SlidersHorizontal, UtensilsCrossed, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {usePublicMenu} from '@/hooks/usePublicMenu';
import {ItemDetailModal} from '@/components/ItemDetailModal';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/Popover';
import {formatCents} from '@/lib/money';
import {useCustomerLang} from './layout';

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
    popularRank: number | null;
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

type Tag = PublicMenuItem['tags'][number]['tag'];
interface PublicCategory {
    id: string;
    name: string;
    description?: string | null;
    items: PublicMenuItem[];
}

export default function MenuPage({params}: MenuPageProps) {
    const {venueSlug} = use(params);
    const {lang} = useCustomerLang();
    const t = useTranslations();
    const {data: menu, error, refetch: refetchMenu} = usePublicMenu(venueSlug, lang || undefined);

    const [activeItem, setActiveItem] = useState<PublicMenuItem | null>(null);
    const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);
    const [requiredDietary, setRequiredDietary] = useState<string[]>([]);
    const [search, setSearch] = useState<string | null>(null); // null while the search is closed

    if (error && !menu) {
        return (
            <div className="px-4 py-16 text-center">
                <p className="text-lg font-medium text-ink dark:text-white">{t('menu.unableToLoad')}</p>
                <button type="button" onClick={() => refetchMenu()} className="btn-secondary mt-5">{t('common.retry')}</button>
            </div>
        );
    }

    if (!menu) {
        return <div role="status" aria-label={t('menu.loading')} className="space-y-4 p-4 md:p-6">
            {[0, 1, 2, 3, 4].map(i => <div key={i} className="h-24 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>)}
        </div>;
    }

    const categories: PublicCategory[] = menu.categories.filter((category: PublicCategory) => category.items.length > 0);
    if (categories.length === 0) {
        return <p className="px-4 py-16 text-center text-muted">{t('menu.notSetUp')}</p>;
    }

    const currency = menu.venue.currency;
    const allItems = categories.flatMap((category) => category.items);
    const tags = [...new Map(allItems.flatMap((item) => item.tags.map(({tag}) => [tag.id, tag] as const))).values()];
    const filterCount = excludedAllergens.length + requiredDietary.length;
    const recommended = allItems.filter((item) => item.isRecommended && item.isAvailable);
    const popular = allItems.filter((item) => item.isAvailable && !item.isRecommended && item.popularRank != null)
        .sort((a, b) => a.popularRank! - b.popularRank!).slice(0, 6);

    function passesFilters(item: PublicMenuItem) {
        const ids = item.tags.map(({tag}) => tag.id);
        return !excludedAllergens.some((id) => ids.includes(id)) && requiredDietary.every((id) => ids.includes(id));
    }

    const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); // "creme" finds "Crème"
    const term = plain(search ?? '').trim();
    const found = term ? categories.flatMap((category) => category.items
        .filter((item) => passesFilters(item) && [item.name, item.description, category.name].some((text) => text && plain(text).includes(term)))) : [];

    const flip = (id: string) => (ids: string[]) => ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

    return (
        <>
            {search === null && (recommended.length > 0 || popular.length > 0) && <div className={`grid gap-x-6 gap-y-7 pt-6 md:px-6 ${recommended.length && popular.length ? 'lg:grid-cols-2' : ''}`}>
                {recommended.length > 0 && <section aria-labelledby="chef-heading" className="px-4 md:px-0">
                    <h2 id="chef-heading" className="text-lg">{t('recommendation.badge')}</h2>
                    <div className="mt-3 space-y-3">{recommended.map((item) => <ChefPick key={item.id} item={item} currency={currency} onOpen={() => setActiveItem(item)}/>)}</div>
                </section>}
                {popular.length > 0 && <section aria-labelledby="popular-heading" className="min-w-0">
                    <h2 id="popular-heading" className="px-4 text-lg md:px-0">{t('popular.title')}</h2>
                    <ul className="mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:px-0">
                        {popular.map((item) => <li key={item.id} className="w-32 shrink-0 snap-start scroll-ml-4 sm:w-36">
                            <button onClick={() => setActiveItem(item)} className="w-full rounded-2xl text-left">
                                <Photo item={item} className="aspect-square w-full rounded-2xl"/>
                                <span className="mt-2 line-clamp-2 text-sm font-medium leading-5 text-ink dark:text-white">{item.name}</span>
                                <span className="mt-0.5 block text-sm text-muted">{formatCents(item.priceCents, currency)}</span>
                            </button>
                        </li>)}
                    </ul>
                </section>}
            </div>}

            {search !== null && <SearchBar value={search} label={t('menu.search')} closeLabel={t('menu.closeSearch')} onChange={setSearch} onClose={() => setSearch(null)}/>}
            {search === null && <CategoryBar key={categories.map((category) => category.id).join()} categories={categories} label={t('menu.categories')}>
                {allItems.length > 8 && <button onClick={() => {setSearch(''); window.scrollTo({top: 0});}} aria-label={t('menu.search')} title={t('menu.search')} className="icon-btn rounded-none text-ink dark:text-white"><Search className="h-5 w-5" aria-hidden/></button>}
                {tags.length > 0 && <Popover>
                    <PopoverTrigger aria-label={t('menu.dietaryFilters') + (filterCount ? ` (${filterCount})` : '')} className="icon-btn relative rounded-none text-ink dark:text-white">
                        <SlidersHorizontal className="h-5 w-5" aria-hidden/>
                        {filterCount > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold" style={{backgroundColor: 'var(--brand-color)', color: 'var(--brand-ink)'}}>{filterCount}</span>}
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-[min(calc(100vw-1.5rem),22rem)] space-y-4 p-4">
                        <TagPicker title={t('menu.showOnly')} tags={tags.filter((tag) => tag.kind === 'dietary')} selected={requiredDietary} onToggle={(id) => setRequiredDietary(flip(id))}/>
                        <TagPicker title={t('menu.excludeAllergens')} tags={tags.filter((tag) => tag.kind === 'allergen')} selected={excludedAllergens} onToggle={(id) => setExcludedAllergens(flip(id))}/>
                        {filterCount > 0 && <button onClick={() => {setRequiredDietary([]); setExcludedAllergens([]);}} className="btn-ghost -mb-2 -ml-3">{t('menu.clearFilters')}</button>}
                    </PopoverContent>
                </Popover>}
            </CategoryBar>}

            {term && <section aria-label={t('menu.search')} className="px-4 pb-4 pt-2 md:px-6">
                {found.length === 0 ? <p role="status" className="py-10 text-center text-muted">{t('menu.noSearchResults', {term: search!.trim()})}</p>
                    : <ul className="grid md:grid-cols-2 md:gap-x-10">{found.map((item) => <li key={item.id} className="border-b border-hairline-soft dark:border-white/10"><Dish item={item} currency={currency} soldOut={t('menu.unavailable')} onOpen={() => setActiveItem(item)}/></li>)}</ul>}
            </section>}

            {!term && <div className="space-y-10 px-4 pb-4 pt-6 md:px-6">
                {categories.map((category) => {
                    const items = category.items.filter(passesFilters);
                    return <section key={category.id} id={`cat-${category.id}`} aria-labelledby={`heading-${category.id}`} className="scroll-mt-[72px]">
                        <h2 id={`heading-${category.id}`} className="text-xl">{category.name}</h2>
                        {category.description && <p className="mt-1 text-sm text-muted">{category.description}</p>}
                        {items.length === 0 ? <p className="mt-3 text-sm text-muted">{t('menu.noItemsMatchFilters')}</p>
                            : <ul className="mt-1 grid md:grid-cols-2 md:gap-x-10">
                                {items.map((item) => <li key={item.id} className="border-b border-hairline-soft dark:border-white/10"><Dish item={item} currency={currency} soldOut={t('menu.unavailable')} onOpen={() => setActiveItem(item)}/></li>)}
                            </ul>}
                    </section>;
                })}
            </div>}

            {activeItem && <ItemDetailModal item={activeItem} currency={currency} onClose={() => setActiveItem(null)}/>}
        </>
    );
}

const brandTint = {backgroundColor: 'color-mix(in srgb, var(--brand-color) 10%, transparent)'};

function Photo({item, className}: {item: PublicMenuItem; className: string}) {
    return item.photoUrl
        ? <img src={item.photoUrl} alt="" width={288} height={288} loading="lazy" decoding="async" className={`object-cover ${className}`}/>
        : <span className={`flex items-center justify-center ${className}`} style={brandTint}><UtensilsCrossed className="h-6 w-6 text-muted-soft" aria-hidden/></span>;
}

function Dish({item, currency, soldOut, onOpen}: {item: PublicMenuItem; currency: string; soldOut: string; onOpen: () => void}) {
    const dietary = item.tags.filter(({tag}) => tag.kind === 'dietary').map(({tag}) => tag.label);
    const add = <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg" style={{backgroundColor: 'var(--brand-color)', color: 'var(--brand-ink)'}}><Plus className="h-5 w-5"/></span>;
    return <button onClick={onOpen} disabled={!item.isAvailable} className="flex w-full items-start gap-4 py-4 text-left disabled:cursor-not-allowed">
        <span className={`min-w-0 flex-1 ${item.isAvailable ? '' : 'opacity-60'}`}>
            <span className="block font-medium leading-6 text-ink dark:text-white">{item.name}</span>
            {item.description && <span className="mt-0.5 line-clamp-2 text-sm leading-5 text-muted">{item.description}</span>}
            <span className="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="text-base font-semibold text-ink dark:text-white">{formatCents(item.priceCents, currency)}</span>
                {!item.isAvailable ? <span className="font-medium text-error dark:text-[#ffaba1]">{soldOut}</span> : dietary.length > 0 && <span className="text-primary-active dark:text-lime">{dietary.join(', ')}</span>}
            </span>
        </span>
        {item.photoUrl
            ? <span className="relative shrink-0"><Photo item={item} className={`h-24 w-24 rounded-2xl sm:h-28 sm:w-28 ${item.isAvailable ? '' : 'opacity-50 grayscale'}`}/>{item.isAvailable && <span className="absolute -bottom-1.5 -right-1.5 rounded-[10px] border-2 border-canvas dark:border-surface-dark">{add}</span>}</span>
            : item.isAvailable && <span className="shrink-0 self-end">{add}</span>}
    </button>;
}

function ChefPick({item, currency, onOpen}: {item: PublicMenuItem; currency: string; onOpen: () => void}) {
    const t = useTranslations('recommendation');
    const limits = [item.stockCount != null && t('remaining', {n: item.stockCount}), item.availableTo && t('until', {time: item.availableTo})].filter(Boolean);
    return <button onClick={onOpen} className="grid w-full grid-cols-[minmax(0,1fr)_40%] overflow-hidden rounded-2xl text-left" style={brandTint}>
        <span className="flex min-h-[168px] flex-col p-4 sm:p-5">
            <span className="text-lg font-semibold leading-6 text-ink dark:text-white">{item.name}</span>
            {item.description && <span className="mt-1 line-clamp-3 text-sm leading-5 text-body dark:text-gray-300">{item.description}</span>}
            <span className="mt-auto pt-3"><span className="text-base font-semibold text-ink dark:text-white">{formatCents(item.priceCents, currency)}</span>{limits.length > 0 && <span className="mt-0.5 block text-sm text-body dark:text-gray-300">{limits.join(', ')}</span>}</span>
        </span>
        <span className="relative"><Photo item={item} className="absolute inset-0 h-full w-full"/></span>
    </button>;
}

function TagPicker({title, tags, selected, onToggle}: {title: string; tags: Tag[]; selected: string[]; onToggle: (id: string) => void}) {
    if (tags.length === 0) return null;
    return <fieldset>
        <legend className="text-sm font-medium text-ink dark:text-white">{title}</legend>
        <div className="mt-2 flex flex-wrap gap-2">{tags.map((tag) => {
            const on = selected.includes(tag.id);
            return <button key={tag.id} type="button" aria-pressed={on} onClick={() => onToggle(tag.id)} className={`min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors ${on ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink' : 'border-hairline text-ink dark:border-white/15 dark:text-white'}`}>{tag.label}</button>;
        })}</div>
    </fieldset>;
}

function SearchBar({value, label, closeLabel, onChange, onClose}: {value: string; label: string; closeLabel: string; onChange: (value: string) => void; onClose: () => void}) {
    return <div role="search" className="sticky top-0 z-10 flex items-center gap-1 border-b border-hairline bg-canvas px-4 focus-within:border-ink dark:border-white/10 dark:focus-within:border-white dark:bg-surface-dark md:px-6">
        <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden/>
        <input type="text" enterKeyHint="search" autoFocus autoComplete="off" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && onClose()}
            className="min-h-14 min-w-0 flex-1 bg-transparent px-2 text-base text-ink !outline-none placeholder:text-muted dark:text-white"/>
        <button onClick={onClose} aria-label={closeLabel} className="icon-btn -mr-2"><X className="h-5 w-5" aria-hidden/></button>
    </div>;
}

/** Sticky row of categories that follows the page as the guest scrolls. */
function CategoryBar({categories, label, children}: {categories: PublicCategory[]; label: string; children?: React.ReactNode}) {
    const [active, setActive] = useState(categories[0].id);
    const row = useRef<HTMLDivElement>(null);
    const jumpingUntil = useRef(0); // a tap already chose the category; ignore the ones scrolled past

    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            const entered = entries.find((entry) => entry.isIntersecting);
            if (entered && Date.now() > jumpingUntil.current) setActive(entered.target.id.slice(4));
        }, {rootMargin: '-80px 0px -65% 0px'});
        for (const {id} of categories) {
            const section = document.getElementById(`cat-${id}`);
            if (section) observer.observe(section);
        }
        return () => observer.disconnect();
        // The bar is keyed by the category ids, so the list never changes under it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const bar = row.current;
        const tab = bar?.querySelector<HTMLElement>('[aria-current]');
        if (bar && tab) bar.scrollTo({left: tab.offsetLeft - bar.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth'});
    }, [active]);

    function jump(id: string) {
        jumpingUntil.current = Date.now() + 900;
        setActive(id);
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById(`cat-${id}`)?.scrollIntoView({behavior: calm ? 'auto' : 'smooth', block: 'start'});
    }

    return <nav aria-label={label} className="sticky top-0 z-10 mt-6 border-b border-hairline bg-canvas dark:border-white/10 dark:bg-surface-dark">
        <div className="flex items-center md:px-3">
            <div ref={row} className="relative flex min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:none] md:px-0">
                {categories.map(({id, name}) => <button key={id} onClick={() => jump(id)} aria-current={active === id ? 'true' : undefined}
                    className={`min-h-[52px] shrink-0 border-b-[3px] px-3 pt-[3px] text-[15px] font-medium transition-colors ${active === id ? 'text-ink dark:text-white' : 'border-transparent text-muted hover:text-ink dark:hover:text-white'}`}
                    style={active === id ? {borderColor: 'var(--brand-color)'} : undefined}>{name}</button>)}
            </div>
            {children && <div className="flex shrink-0 border-l border-hairline px-1 dark:border-white/10">{children}</div>}
        </div>
    </nav>;
}
