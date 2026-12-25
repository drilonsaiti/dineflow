'use client';

import {useState} from 'react';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useCreateCategory} from '@/hooks/useMenu';
import {useToast} from '@/components/ui/Toast';

export function CategoryForm({venueId, onCreated}: { venueId: string; onCreated?: () => void }) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [station, setStation] = useState('');
    const createMutation = useCreateCategory(venueId);
    const showToast = useToast();

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (!name.trim()) return;
        try {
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
            showToast(err instanceof Error ? err.message : 'Failed to create category', 'error');
        }
    }

    return (
        <form onSubmit={submit} className="card grid gap-4 !p-4 sm:grid-cols-2 sm:!p-5 lg:grid-cols-[1fr_1.4fr_11rem_auto] lg:items-end">
            <div>
                <label htmlFor="category-name" className="field-label">Category name</label>
                <input id="category-name" autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Starters"/>
            </div>
            <div>
                <label htmlFor="category-description" className="field-label">Description <span className="font-normal text-muted">(optional)</span></label>
                <input id="category-description" className="input" value={description} onChange={(e) => setDescription(e.target.value)}/>
            </div>
            <div>
                <label htmlFor="category-station" className="field-label">Prepared in</label>
                <Select value={station || 'all'} onValueChange={(v) => setStation(v === 'all' ? '' : v)}>
                    <SelectTrigger id="category-station"><SelectValue/></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Any station</SelectItem>
                        <SelectItem value="kitchen">Kitchen</SelectItem>
                        <SelectItem value="bar">Bar</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <button type="submit" disabled={createMutation.isPending || !name.trim()} className="btn-primary">
                {createMutation.isPending ? 'Adding…' : 'Add category'}
            </button>
        </form>
    );
}
