'use client';

import {useState} from 'react';
import {X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useCreateTag, useDeleteTag, useMenuTags} from '@/hooks/useMenu';
import {useToast} from '@/components/ui/Toast';

export function TagManager({venueId, onChange}: { venueId: string; onChange?: () => void }) {
    const t = useTranslations('menu');
    const tc = useTranslations('common');
    const {data: tags = []} = useMenuTags(venueId);
    const createMutation = useCreateTag(venueId);
    const deleteMutation = useDeleteTag(venueId);
    const showToast = useToast();

    const [label, setLabel] = useState('');
    const [kind, setKind] = useState('dietary');

    async function addTag(e: React.FormEvent) {
        e.preventDefault();
        if (!label.trim()) return;
        try {
            await createMutation.mutateAsync({label, kind});
            setLabel('');
            onChange?.();
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : t('addTagFailed'), 'error');
        }
    }

    async function removeTag(tagId: string) {
        try {
            await deleteMutation.mutateAsync(tagId);
            onChange?.();
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : t('deleteTagFailed'), 'error');
        }
    }

    return (
        <section aria-label={t('labels')} className="card !p-4 sm:!p-5">
            <h2 className="text-base">{t('labels')}</h2>
            <p className="mt-0.5 text-sm text-muted">{t('labelsText')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                {tags.map((tag) => (
                    <span key={tag.id} className="flex items-center rounded-lg bg-surface-card pl-3 text-sm text-ink dark:bg-white/10 dark:text-white">
                        {tag.label}
                        <button onClick={() => removeTag(tag.id)} className="flex h-10 w-10 items-center justify-center text-muted hover:text-error dark:text-gray-300" aria-label={t('deleteName', {name: tag.label})}>
                            <X className="h-4 w-4" aria-hidden/>
                        </button>
                    </span>
                ))}
                {tags.length === 0 && <p className="text-sm text-muted">{t('noLabels')}</p>}
            </div>
            <form onSubmit={addTag} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,20rem)_9rem_auto] sm:justify-start">
                <input aria-label={t('newLabel')} className="input" placeholder={t('labelExample')} value={label} onChange={(e) => setLabel(e.target.value)}/>
                <Select value={kind} onValueChange={setKind}>
                    <SelectTrigger aria-label={t('labelKind')}><SelectValue/></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="dietary">{t('dietary')}</SelectItem>
                        <SelectItem value="allergen">{t('allergen')}</SelectItem>
                        <SelectItem value="other">{t('other')}</SelectItem>
                    </SelectContent>
                </Select>
                <button type="submit" disabled={createMutation.isPending || !label.trim()} className="btn-secondary">{createMutation.isPending ? tc('adding') : t('addLabel')}</button>
            </form>
        </section>
    );
}
