import {createHash} from 'node:crypto';
import type {TableCartItem} from '@prisma/client';

export function cartVersion(lines: TableCartItem[]) {
    const snapshot = [...lines].sort((a, b) => a.id.localeCompare(b.id)).map(line =>
        [line.id, line.menuItemId, line.quantity, line.note, line.addedByLabel, line.modifierOptionIds]);
    return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}
