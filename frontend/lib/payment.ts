import type {Payment} from '@/hooks/useVisits';

export type PayChoice = 'CASH' | 'CARD' | 'SPLIT' | 'OTHER';

/** "12,5", "12.50" or "1'200" as people type it, in cents. Null when it is not
 * an amount, so an empty or half-typed field never counts as zero. */
export function parseAmount(text: string): number | null {
    const clean = text.trim().replace(/[\s'’]/g, '').replace(',', '.');
    if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
    return Math.round(Number(clean) * 100);
}

/** The payments to record, or null while the split does not add up yet. The
 * tip goes with the card when the bill is split: that is where it is typed in. */
export function buildPayments(choice: PayChoice, totalCents: number, cashPart: number | null, tipCents: number): Payment[] | null {
    if (choice !== 'SPLIT') return [{method: choice, amountCents: totalCents, tipCents}];
    if (cashPart === null || cashPart <= 0 || cashPart >= totalCents) return null;
    return [{method: 'CASH', amountCents: cashPart, tipCents: 0}, {method: 'CARD', amountCents: totalCents - cashPart, tipCents}];
}
