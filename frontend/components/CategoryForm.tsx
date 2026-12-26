'use client';

import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useCreateCategory, useUpdateCategory} from '@/hooks/useMenu';
import type {MenuCategory} from '@/types/menu';
import {useToast} from '@/components/ui/Toast';

export function CategoryForm({venueId, existing, onCreated, onCancel}: { venueId: string; existing?: MenuCategory; onCreated?: () => void; onCancel?: () => void }) {
    const t = useTranslations('menu');
    const tc = useTranslations('common');
    const [name, setName] = useState(existing?.name ?? '');
    const [description, setDescription] = useState(existing?.description ?? '');
    const [station, setStation] = useState(existing?.station ?? '');
    const createMutation = useCreateCategory(venueId);
    const updateMutation = useUpdateCategory(venueId);
    const saving = createMutation.isPending || updateMutation.isPending;
    const id = existing ? `category-${existing.id}` : 'category';
    const showToast = useToast();

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            if (existing) {
                await updateMutation.mutateAsync({id: existing.id, name, description: description.trim() || null, station: station || null});
                onCreated?.();
                return;
            }
            await createMutation.mutateAsync({
                name,
                description: description || undefined,
                station: station || undefined
            });
            setName('');
            setDescription('');
            setStation('');
            onCreated?.();
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : t('saveCategoryFailed'), 'error');
        }
    }

    return (
        <form onSubmit={submit} className={`${existing ? 'border-b border-hairline bg-surface-soft dark:border-white/10 dark:bg-white/[0.03]' : 'card'} grid gap-4 !p-4 sm:grid-cols-2 sm:!p-5 lg:grid-cols-[1fr_1.4fr_11rem_auto] lg:items-end`}>
            <div>
                <label htmlFor={`${id}-name`} className="field-label">{t('categoryName')}</label>
                <input id={`${id}-name`} autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('categoryExample')}/>
            </div>
            <div>
                <label htmlFor={`${id}-description`} className="field-label">{t('descriptionLabel')} <span className="font-normal text-muted">{tc('optional')}</span></label>
                <input id={`${id}-description`} className="input" value={description} onChange={(e) => setDescription(e.target.value)}/>
            </div>
            <div>
                <label htmlFor={`${id}-station`} className="field-label">{t('preparedIn')}</label>
                <Select value={station || 'all'} onValueChange={(v) => setStation(v === 'all' ? '' : v)}>
                    <SelectTrigger id={`${id}-station`}><SelectValue/></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">{t('anyStation')}</SelectItem>
                        <SelectItem value="kitchen">{tc('kitchen')}</SelectItem>
                        <SelectItem value="bar">{tc('bar')}</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <div className="flex gap-2">
                <button type="submit" disabled={saving || !name.trim()} className="btn-primary flex-1">
                    {existing ? saving ? tc('saving') : tc('save') : saving ? tc('adding') : t('addCategory')}
                </button>
                {onCancel && <button type="button" onClick={onCancel} className="btn-ghost">{tc('cancel')}</button>}
            </div>
        </form>
    );
}
