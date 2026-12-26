'use client';

import {useId, useRef, useState} from 'react';
import {ChevronDown, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {errorText} from '@/lib/api';
import {centsToInput, inputToCents} from '@/lib/money';
import {MenuItem} from '@/types/menu';
import {ModifierGroup} from '@/types/modifier';
import {useToast} from '@/components/ui/Toast';
import {Checkbox} from '@/components/ui/Checkbox';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useMenuCategories, useSaveItem} from '@/hooks/useMenu';
import {useLanguageNames} from '@/lib/languages';
import {useVenueBasics} from "@/hooks/useVenueBasics";

type Props = {
    venueId: string;
    categoryId: string;
    existing?: MenuItem;
    /** Start from another dish's details, for a new dish. */
    copyOf?: MenuItem;
    venueTags: { id: string; label: string; kind: string }[];
    onDone: () => void;
};

type DraftGroup = Omit<ModifierGroup, 'id' | 'options'> & {
    id?: string;
    options: (Omit<ModifierGroup['options'][number], 'id'> & { id?: string })[];
};

export function ItemForm({venueId, categoryId: initialCategoryId, existing, copyOf, venueTags, onDone}: Props) {
    const t = useTranslations('menu');
    const tc = useTranslations('common');
    const source = existing ?? copyOf;
    const {data: categories = []} = useMenuCategories(venueId);
    const [categoryId, setCategoryId] = useState(initialCategoryId);
    const [name, setName] = useState(existing?.name ?? (copyOf ? t('copyName', {name: copyOf.name}) : ''));
    const [description, setDescription] = useState(source?.description ?? '');
    const [price, setPrice] = useState(source ? centsToInput(source.priceCents) : '');
    const [groups, setGroups] = useState<DraftGroup[]>(source?.modifierGroups.map((g) => ({...g})) ?? []);
    const [selectedTagIds, setSelectedTagIds] = useState<string[]>(source?.tags.map((t) => t.tag.id) ?? []);
    const [photoUrl, setPhotoUrl] = useState(source?.photoUrl ?? '');
    const [uploading, setUploading] = useState(false);
    const [stockCount, setStockCount] = useState(source?.stockCount?.toString() ?? '');
    const [lowStockThreshold, setLowStockThreshold] = useState(source?.lowStockThreshold?.toString() ?? '');
    const [availableFrom, setAvailableFrom] = useState(source?.availableFrom ?? '');
    const [availableTo, setAvailableTo] = useState(source?.availableTo ?? '');
    const [isChefRecommendation, setIsChefRecommendation] = useState(source?.isChefRecommendation ?? false);
    const [translations, setTranslations] = useState<Record<string, { name?: string; description?: string }>>(source?.translations ?? {});
    const [chosenLang, setTranslationLang] = useState('');
    const { data: venueBasics } = useVenueBasics(venueId);
    const configuredLanguages: string[] = venueBasics?.supportedLanguages ?? [];
    // Start on a language this venue really uses.
    const translationLang = configuredLanguages.includes(chosenLang) ? chosenLang : configuredLanguages[0] ?? '';
    const languageName = useLanguageNames();

    const formId = useId();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const showToast = useToast();
    const saveItemMutation = useSaveItem(venueId);

    function addGroup() {
        setGroups([
            ...groups,
            {name: '', isRequired: false, minSelect: 0, maxSelect: 1, displayOrder: groups.length, options: []},
        ]);
    }

    function updateGroup(index: number, patch: Partial<DraftGroup>) {
        setGroups(groups.map((g, i) => (i === index ? {...g, ...patch} : g)));
    }

    function removeGroup(index: number) {
        setGroups(groups.filter((_, i) => i !== index));
    }

    function addOption(groupIndex: number) {
        updateGroup(groupIndex, {
            options: [...groups[groupIndex].options, {
                name: '',
                priceDeltaCents: 0,
                displayOrder: groups[groupIndex].options.length
            }],
        });
    }

    function updateOption(groupIndex: number, optionIndex: number, patch: Record<string, any>) {
        const options = groups[groupIndex].options.map((o, i) => (i === optionIndex ? {...o, ...patch} : o));
        updateGroup(groupIndex, {options});
    }

    function removeOption(groupIndex: number, optionIndex: number) {
        updateGroup(groupIndex, {options: groups[groupIndex].options.filter((_, i) => i !== optionIndex)});
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault();

        if (!name.trim() || !price) {
            showToast(t('nameAndPrice'), 'error');
            return;
        }

        // Drop languages where both fields are empty so we don't persist
        // empty-string translation entries.
        const cleanedTranslations = Object.fromEntries(
            Object.entries(translations).filter(([, t]) => t.name?.trim() || t.description?.trim()),
        );

        const payload = {
            categoryId,
            name,
            description: description.trim() || null,
            photoUrl: photoUrl || null,
            priceCents: inputToCents(price),
            modifierGroups: groups.map((g) => ({
                name: g.name,
                isRequired: g.isRequired,
                minSelect: g.minSelect,
                maxSelect: g.maxSelect,
                options: g.options.map((o) => ({name: o.name, priceDeltaCents: o.priceDeltaCents})),
            })),
            stockCount: stockCount === '' ? null : Number(stockCount),
            lowStockThreshold: lowStockThreshold === '' ? null : Number(lowStockThreshold),
            tagIds: selectedTagIds,
            availableFrom: availableFrom || null, // null clears the hours; leaving it out would keep them
            availableTo: availableTo || null,
            isChefRecommendation,
            translations: cleanedTranslations,
        };

        try {
            await saveItemMutation.mutateAsync({itemId: existing?.id, payload});
            showToast(existing ? t('changesSaved') : t('dishAdded'), 'success');
            onDone();
        } catch (err: unknown) {
            showToast(
                err instanceof Error ? err.message : existing ? t('updateDishFailed') : t('createDishFailed'),
                'error',
            );
        }
    }

    async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            const token = await (await import('@/lib/supabase')).getAccessToken();
            const formData = new FormData();
            formData.append('file', file);

            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/venues/${venueId}/uploads/image`, {
                method: 'POST',
                headers: {Authorization: `Bearer ${token}`},
                body: formData,
            });

            if (!res.ok) {
                throw new Error(errorText(await res.json().catch(() => ({})), res.status));
            }

            const {url} = await res.json();
            setPhotoUrl(url);
            showToast(t('photoUploaded'), 'success');
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : t('photoFailed'), 'error');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    }

    return (
        <form onSubmit={submit} className="space-y-5 border-b border-hairline bg-surface-soft p-4 dark:border-white/10 dark:bg-white/[0.03] sm:p-5">
            <div className="flex gap-3">
                <div className="flex-1">
                    <label htmlFor={`${formId}-1`} className="field-label">{t('dishName')}</label>
                    <input id={`${formId}-1`} className="input" value={name} onChange={(e) => setName(e.target.value)}/>
                </div>
                <div className="w-28">
                    <label htmlFor={`${formId}-2`} className="field-label">{t('price')}</label>
                    <input id={`${formId}-2`} className="input" value={price} onChange={(e) => setPrice(e.target.value)}
                           placeholder="12.50" inputMode="decimal"/>
                </div>
            </div>

            {existing && categories.length > 1 && <div>
                <label htmlFor={`${formId}-category`} className="field-label">{t('category')}</label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger id={`${formId}-category`}><SelectValue/></SelectTrigger>
                    <SelectContent>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent>
                </Select>
            </div>}

            <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-ink dark:text-white">
                <Checkbox checked={isChefRecommendation} onCheckedChange={(checked) => setIsChefRecommendation(checked === true)} />
                {t('chefRecommendation')}
            </label>

            <div className="flex gap-3">
                <div className="flex-1">
                    <label htmlFor={`${formId}-3`} className="field-label">{t('availableFrom')}</label>
                    <input id={`${formId}-3`} type="time" className="input" value={availableFrom}
                           onChange={(e) => setAvailableFrom(e.target.value)}/>
                </div>
                <div className="flex-1">
                    <label htmlFor={`${formId}-4`} className="field-label">{t('availableUntil')}</label>
                    <input id={`${formId}-4`} type="time" className="input" value={availableTo}
                           onChange={(e) => setAvailableTo(e.target.value)}/>
                </div>
                {(availableFrom || availableTo) && <button type="button" className="btn-ghost self-end" onClick={() => {setAvailableFrom(''); setAvailableTo('');}}>{t('allDay')}</button>}
            </div>

            <div>
                <label htmlFor={`${formId}-5`} className="field-label">{t('descriptionLabel')}</label>
                <textarea id={`${formId}-5`} className="input" value={description} onChange={(e) => setDescription(e.target.value)}
                          rows={2}/>
            </div>

            <div>
                <label className="field-label">{t('photo')}</label>
                <div className="mt-1 flex items-center gap-3">
                    {photoUrl ? (
                        <img src={photoUrl} alt="" className="h-16 w-16 rounded-lg object-cover"/>
                    ) : (
                        <div className="h-16 w-16 rounded-lg border border-dashed border-muted-soft/50"/>
                    )}
                    <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}
                            className="btn-secondary">
                        {uploading ? t('uploading') : photoUrl ? t('replacePhoto') : t('uploadPhoto')}
                    </button>
                    {photoUrl && <button type="button" className="btn-ghost" onClick={() => setPhotoUrl('')}>{tc('remove')}</button>}
                    <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                           onChange={handleFileSelected}/>
                </div>
            </div>

            <details className="group rounded-xl border border-hairline bg-canvas px-4 py-1 dark:border-white/10 dark:bg-surface-dark">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink marker:hidden dark:text-white"><span className="min-w-0 flex-1">{t('moreOptions')} <span className="ml-1 text-sm font-normal text-muted">{t('moreOptionsText')}</span></span><ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden /></summary>
                <div className="space-y-5 pb-4 pt-3">

            <div className="flex gap-3">
                <div className="flex-1">
                    <label htmlFor={`${formId}-6`} className="field-label">{t('trackStock')}</label>
                    <input id={`${formId}-6`} type="number" min={0} className="input" placeholder={t('unlimited')}
                           value={stockCount} onChange={(e) => setStockCount(e.target.value)}/>
                </div>
                {stockCount !== '' && (
                    <div className="w-32">
                        <label htmlFor={`${formId}-7`} className="field-label">{t('lowStockAt')}</label>
                        <input id={`${formId}-7`} type="number" min={0} className="input" placeholder="5" value={lowStockThreshold}
                               onChange={(e) => setLowStockThreshold(e.target.value)}/>
                    </div>
                )}
            </div>

            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-ink dark:text-white">{t('choicesGroups')}</p>
                    <button type="button" className="btn-ghost text-primary-active dark:text-lime" onClick={addGroup}>
                        {t('addGroup')}
                    </button>
                </div>

                {groups.map((group, gi) => (
                    <div key={gi} className="card space-y-3 !p-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                className="input min-w-[140px] flex-1"
                                placeholder={t('groupExample')}
                                value={group.name}
                                onChange={(e) => updateGroup(gi, {name: e.target.value})}
                            />
                            <button type="button" className="btn-ghost-danger shrink-0" onClick={() => removeGroup(gi)}>{tc('remove')}</button>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-sm">
                            <label className="flex cursor-pointer select-none items-center gap-1.5 text-muted">
                                <Checkbox checked={group.isRequired} onCheckedChange={(checked) => updateGroup(gi, {isRequired: checked === true})} />
                                {t('required')}
                            </label>
                            <label className="flex items-center gap-1.5 text-muted">
                                {t('min')}
                                <input type="number" className="input !w-20" value={group.minSelect} onChange={(e) => updateGroup(gi, {minSelect: Number(e.target.value)})} />
                            </label>
                            <label className="flex items-center gap-1.5 text-muted">
                                {t('max')}
                                <input type="number" className="input !w-20" value={group.maxSelect} onChange={(e) => updateGroup(gi, {maxSelect: Number(e.target.value)})} />
                            </label>
                        </div>

                        <div className="space-y-1 pl-2">
                            {group.options.map((option, oi) => (
                                <div key={oi} className="flex items-center gap-2">
                                    <input className="input min-w-0 flex-1" placeholder={t('optionExample')}
                                           value={option.name}
                                           onChange={(e) => updateOption(gi, oi, {name: e.target.value})}/>
                                    <input
                                        className="input w-24"
                                        placeholder="+1.50"
                                        value={centsToInput(option.priceDeltaCents)}
                                        onChange={(e) => updateOption(gi, oi, {priceDeltaCents: inputToCents(e.target.value || '0')})}
                                    />
                                    <button type="button" className="icon-btn" aria-label={t('removeOption', {name: option.name || t('option')})} onClick={() => removeOption(gi, oi)}><X className="h-4 w-4" aria-hidden/></button>
                                </div>
                            ))}
                            <button type="button"
                                    className="btn-ghost -ml-3 text-primary-active dark:text-lime" onClick={() => addOption(gi)}>
                                {t('addOption')}
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {venueTags.length > 0 && (
                <div>
                    <p className="text-sm font-medium text-ink dark:text-white">{t('tags')}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                        {venueTags.map((tag) => {
                            const checked = selectedTagIds.includes(tag.id);
                            return (
                                <button
                                    key={tag.id}
                                    type="button"
                                    onClick={() => setSelectedTagIds((prev) => (checked ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]))}
                                    className={`min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                                        checked ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-hairline bg-canvas text-ink dark:border-white/15 dark:bg-transparent dark:text-white'
                                    }`}
                                >
                                    {tag.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            <div>
                <p className="text-sm font-medium text-ink dark:text-white">{t('translations')}</p>
                {configuredLanguages.length === 0 ? (
                    <p className="mt-1 text-sm text-muted">
                        {t('translationsHint')}
                    </p>
                ) : (
                    <div className="mt-1 flex flex-wrap gap-2">
                        {configuredLanguages.map((l: string) => (
                            <button
                                key={l}
                                type="button"
                                onClick={() => setTranslationLang(l)}
                                className={`min-h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                                    translationLang === l
                                        ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink'
                                        : 'border-hairline bg-canvas text-ink dark:border-white/15 dark:bg-transparent dark:text-white'
                                }`}
                            >
                                {languageName(l)}
                            </button>
                        ))}
                    </div>
                )}
                {configuredLanguages.length > 0 && (
                    <>
                        <input
                            className="input mt-2"
                            placeholder={t('nameIn', {language: languageName(translationLang)})}
                            value={translations[translationLang]?.name ?? ''}
                            onChange={(e) => setTranslations((prev) => ({ ...prev, [translationLang]: { ...prev[translationLang], name: e.target.value } }))}
                        />
                        <textarea
                            className="input mt-2"
                            rows={2}
                            placeholder={t('descriptionIn', {language: languageName(translationLang)})}
                            value={translations[translationLang]?.description ?? ''}
                            onChange={(e) => setTranslations((prev) => ({ ...prev, [translationLang]: { ...prev[translationLang], description: e.target.value } }))}
                        />
                    </>
                )}
            </div>

                </div>
            </details>

            <div className="flex gap-2">
                <button type="submit" disabled={saveItemMutation.isPending} className="btn-primary">
                    {saveItemMutation.isPending ? tc('saving') : existing ? t('saveChanges') : t('addDish')}
                </button>
                <button type="button" className="btn-ghost" onClick={onDone}>{tc('cancel')}</button>
            </div>
        </form>
    );
}
