'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Minus, Plus, X} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useCart} from './CartContext';
import {formatCents} from '@/lib/money';
import {ApiError} from '@/lib/api';
import {PublicMenuItem} from '@/types/menu';

export function ItemDetailModal({
                                    item,
                                    currency,
                                    onClose,
                                }: {
    item: PublicMenuItem;
    currency: string;
    onClose: () => void;
}) {
    const {addLine} = useCart();
    const t = useTranslations('itemDetail');
    const tCommon = useTranslations('common');

    const [selected, setSelected] = useState<Record<string, string[]>>({});
    const [quantity, setQuantity] = useState(1);
    const [note, setNote] = useState('');
    const [adding, setAdding] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);

    const dialogRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        const {overflow} = document.body.style;
        document.body.style.overflow = 'hidden'; // the menu behind must not scroll
        closeButtonRef.current?.focus({preventScroll: true});

        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                onClose();
                return;
            }

            if (e.key !== 'Tab' || !dialogRef.current) return;

            const focusable =
                dialogRef.current.querySelectorAll<HTMLElement>(
                    'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])',
                );

            if (focusable.length === 0) return;

            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (
                e.shiftKey &&
                document.activeElement === first
            ) {
                e.preventDefault();
                last.focus();
            } else if (
                !e.shiftKey &&
                document.activeElement === last
            ) {
                e.preventDefault();
                first.focus();
            }
        }

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = overflow;
            opener?.focus({preventScroll: true});
        };

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const modifierDelta = useMemo(() => {
        return item.modifierGroups.reduce((sum, group) => {
            const chosenIds = selected[group.id] ?? [];

            const groupSum = group.options
                .filter((option) =>
                    chosenIds.includes(option.id),
                )
                .reduce(
                    (subtotal, option) =>
                        subtotal + option.priceDeltaCents,
                    0,
                );

            return sum + groupSum;
        }, 0);
    }, [selected, item.modifierGroups]);

    const unitPriceCents =
        item.priceCents + modifierDelta;

    function toggleOption(
        groupId: string,
        optionId: string,
        maxSelect: number,
    ) {
        setSelected((prev) => {
            const current = prev[groupId] ?? [];

            if (maxSelect === 1) {
                return {
                    ...prev,
                    [groupId]: current.includes(optionId)
                        ? []
                        : [optionId],
                };
            }

            const next = current.includes(optionId)
                ? current.filter((id) => id !== optionId)
                : current.length < maxSelect
                    ? [...current, optionId]
                    : current;

            return {
                ...prev,
                [groupId]: next,
            };
        });
    }

    async function handleAdd() {
        setValidationError(null);

        for (const group of item.modifierGroups) {
            const chosenCount =
                (selected[group.id] ?? []).length;

            if (chosenCount < group.minSelect) {
                setValidationError(
                    group.minSelect === 1
                        ? t('choose', {
                            group: group.name.toLowerCase(),
                        })
                        : t('chooseAtLeast', {
                            n: group.minSelect,
                            group: group.name.toLowerCase(),
                        }),
                );

                return;
            }
        }

        const modifierOptionIds =
            item.modifierGroups.flatMap(
                (group) => selected[group.id] ?? [],
            );

        setAdding(true);
        try {
            await addLine({
                menuItemId: item.id,
                quantity,
                note: note || undefined,
                modifierOptionIds,
            });

            onClose();
        } catch (err: unknown) {
            const notPaired = err instanceof ApiError && (err.status === 404 || err.status === 410);
            setValidationError(notPaired ? tCommon('notPaired') : t('addError'));
            setAdding(false);
        }
    }

    const stepper = 'flex h-12 w-12 items-center justify-center text-ink disabled:text-muted-soft/50 dark:text-white';

    return (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 motion-safe:animate-in motion-safe:fade-in sm:items-center sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="item-detail-title"
                className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-canvas motion-safe:animate-in motion-safe:slide-in-from-bottom-6 dark:bg-surface-dark-elevated sm:max-h-[min(90dvh,760px)] sm:max-w-lg sm:rounded-3xl">
                <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {item.photoUrl && <img src={item.photoUrl} alt="" width={640} height={400} decoding="async" className="aspect-[16/10] w-full object-cover"/>}
                    <div className={`px-5 pb-6 ${item.photoUrl ? 'pt-5' : 'pr-16 pt-6'}`}>
                        <h2 id="item-detail-title" className="text-2xl">{item.name}</h2>
                        {item.description && <p className="mt-1.5 text-body dark:text-gray-300">{item.description}</p>}
                        <p className="mt-3 text-lg font-semibold text-ink dark:text-white">{formatCents(item.priceCents, currency)}</p>
                        {item.tags.length > 0 && <p className="mt-1 text-sm text-muted">{item.tags.map(({tag}) => tag.label).join(', ')}</p>}
                    </div>

                    {item.modifierGroups.map((group) => {
                        const single = group.maxSelect === 1;
                        return <fieldset key={group.id} className="border-t border-hairline px-5 pb-2 pt-4 dark:border-white/10">
                            <legend className="sr-only">{group.name}</legend>
                            <div aria-hidden className="flex items-baseline justify-between gap-3">
                                <p className="font-semibold text-ink dark:text-white">{group.name}</p>
                                <p className="text-sm text-muted">{group.isRequired ? t('required') : t('optional')}{group.maxSelect > 1 ? `, ${t('upTo', {n: group.maxSelect})}` : ''}</p>
                            </div>
                            <div className="mt-1 divide-y divide-hairline-soft dark:divide-white/[0.07]">
                                {group.options.map((option) => {
                                    const checked = (selected[group.id] ?? []).includes(option.id);
                                    return <button key={option.id} type="button" role={single ? 'radio' : 'checkbox'} aria-checked={checked} onClick={() => toggleOption(group.id, option.id, group.maxSelect)}
                                        className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left">
                                        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 ${single ? 'rounded-full' : 'rounded-md'} ${checked ? '' : 'border-muted-soft/60'}`}
                                            style={checked ? {backgroundColor: 'var(--brand-color)', borderColor: 'var(--brand-color)', color: 'var(--brand-ink)'} : undefined}>{checked && <Check className="h-4 w-4" strokeWidth={3}/>}</span>
                                        <span className="flex-1 text-ink dark:text-white">{option.name}</span>
                                        {option.priceDeltaCents !== 0 && <span className="text-sm text-muted">{option.priceDeltaCents > 0 ? '+' : ''}{formatCents(option.priceDeltaCents, currency)}</span>}
                                    </button>;
                                })}
                            </div>
                        </fieldset>;
                    })}

                    <div className="border-t border-hairline px-5 py-4 dark:border-white/10">
                        <label htmlFor="item-note" className="field-label">{t('noteLabel')}</label>
                        <textarea id="item-note" className="input" rows={2} placeholder={t('notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)}/>
                    </div>
                </div>

                <button ref={closeButtonRef} onClick={onClose} aria-label={t('close')} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-canvas text-ink shadow-elevated dark:bg-surface-dark dark:text-white"><X className="h-5 w-5" aria-hidden/></button>

                <div className="border-t border-hairline px-4 pt-3 dark:border-white/10 sm:px-5" style={{paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))'}}>
                    {validationError && <p role="alert" className="pb-3 text-sm font-medium text-error dark:text-[#ffaba1]">{validationError}</p>}
                    <div className="flex items-center gap-3">
                        <div className="flex shrink-0 items-center rounded-xl border border-hairline dark:border-white/15">
                            <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity === 1} className={stepper} aria-label={t('decreaseQuantity')}><Minus className="h-4 w-4" aria-hidden/></button>
                            <span aria-live="polite" className="w-6 text-center font-semibold text-ink dark:text-white">{quantity}</span>
                            <button onClick={() => setQuantity((q) => q + 1)} className={stepper} aria-label={t('increaseQuantity')}><Plus className="h-4 w-4" aria-hidden/></button>
                        </div>
                        <button onClick={handleAdd} disabled={adding} className="btn-brand min-w-0 flex-1 justify-between !px-4 text-left leading-5"><span>{t('addToCart')}</span><span className="shrink-0">{formatCents(unitPriceCents * quantity, currency)}</span></button>
                    </div>
                </div>
            </div>
        </div>
    );
}
