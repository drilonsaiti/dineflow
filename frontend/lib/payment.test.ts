import {expect, test} from 'vitest';
import {buildPayments, parseAmount} from './payment';

test('amounts are read the way people type them', () => {
    expect(['12,5', '12.50', " 1'200 ", '7', '0'].map(parseAmount)).toEqual([1250, 1250, 120000, 700, 0]);
    expect(['', 'abc', '1,234', '-5', '1.2.3'].map(parseAmount)).toEqual([null, null, null, null, null]);
});

test('a split bill always adds up to the total', () => {
    expect(buildPayments('CARD', 2750, null, 300)).toEqual([{method: 'CARD', amountCents: 2750, tipCents: 300}]);
    expect(buildPayments('SPLIT', 2750, 1000, 200)).toEqual([{method: 'CASH', amountCents: 1000, tipCents: 0}, {method: 'CARD', amountCents: 1750, tipCents: 200}]);
    expect([null, 0, 2750, 3000].map(cash => buildPayments('SPLIT', 2750, cash, 0))).toEqual([null, null, null, null]);
});
