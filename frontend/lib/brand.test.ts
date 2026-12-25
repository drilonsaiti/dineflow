import {expect, test} from 'vitest';
import {brandColors} from './brand';

test('text on the brand colour stays readable', () => {
    expect(brandColors('#8a3b2a', false)).toEqual({color: '#8a3b2a', ink: '#ffffff'});
    expect(brandColors('#f4d03f', false).ink).toBe('#191b19');
    expect(brandColors('#fff', false).ink).toBe('#191b19');
});

test('a near-black brand is lightened on a dark page and left alone on a light one', () => {
    expect(brandColors('#111111', false).color).toBe('#111111');
    expect(brandColors('#111111', true).color).not.toBe('#111111');
    expect(brandColors('#c5ef7c', true).color).toBe('#c5ef7c');
});

test('a missing or broken colour falls back instead of breaking the page', () => {
    expect(brandColors(null, false).color).toBe('#ea580c');
    expect(brandColors('not a colour', false).color).toBe('#ea580c');
    expect(brandColors('#EA580CFF', false).color).toBe('#ea580c');
});
