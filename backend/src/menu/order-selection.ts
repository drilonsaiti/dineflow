import {BadRequestException} from '@nestjs/common';
import type {ModifierGroup, ModifierOption} from '@prisma/client';

export const MAX_LINES = 100;
export const MAX_QUANTITY = 99;
export const MAX_OPTIONS = 32;

export function availableAt(from: string | null, to: string | null, timezone: string, now = new Date()) {
    if (!from && !to) return true;
    const clock = new Intl.DateTimeFormat('en-GB', {timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(now);
    const start = from ?? '00:00';
    const end = to ?? '23:59';
    return start <= end ? start <= clock && clock <= end : clock >= start || clock <= end;
}

export function selectOptions(groups: (ModifierGroup & {options: ModifierOption[]})[], ids: string[]) {
    const selected = new Set(ids);
    if (ids.length > MAX_OPTIONS || selected.size !== ids.length) throw new BadRequestException('Too many or duplicate modifier options.');
    const choices: ModifierOption[] = [];
    for (const group of groups) {
        const matches = group.options.filter(option => selected.has(option.id));
        if (matches.length < Math.max(group.minSelect, Number(group.isRequired)) || matches.length > group.maxSelect) {
            throw new BadRequestException(`Check the number of choices for ${group.name}.`);
        }
        choices.push(...matches);
    }
    if (choices.length !== ids.length) throw new BadRequestException('Invalid modifier selection.');
    return choices;
}

export function checkedCents(value: number) {
    if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647) throw new BadRequestException('Order price is outside the supported range.');
    return value;
}
