import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect, test} from 'vitest';
import {localDay, serverText} from './server-text';

const texts = (language: string) => JSON.parse(readFileSync(join(__dirname, '../i18n/admin', `${language}.json`), 'utf8')).server as Record<string, string>;
const english = texts('en');
const german = serverText(english, texts('de'), 'de');
const macedonian = serverText(english, texts('mk'), 'mk');
const albanian = serverText(english, texts('al'), 'sq');

test('names, amounts and dates inside a server message are kept', () => {
    expect(localDay('Sat 27 Dec, 17:00', 'mk')).toBe('саб, 27 дек, 17:00');
    expect(localDay('Thursday 24 December: €31.00', 'sq')).toBe('e enjte, 24 dhjetor: €31.00');
    expect(localDay('Table 12 Marta', 'de')).toBe('Table 12 Marta');
});

test('a message nobody has translated stays as it is', () => {
    expect(german('Something brand new')).toBe('Something brand new');
    expect(serverText(english, english, 'en')('Something brand new')).toBe('Something brand new');
});

test('technical answers are replaced in every language, English included', () => {
    expect(serverText(english, english, 'en')('Failed to fetch')).toBe(english.offline);
    expect(albanian('ThrottlerException: Too Many Requests')).toBe(texts('al').wait);
    expect(macedonian('priceCents must be an integer number')).toBe(texts('mk').invalidInput);
});

// Keeps the list complete: a new message in the server needs its translations.
const backend = join(__dirname, '../../backend/src');
test.runIf(existsSync(backend))('every message the server sends to staff is translated', () => {
    const files = readdirSync(backend, {recursive: true, encoding: 'utf8'}).filter(file => file.endsWith('.ts'));
    const known = Object.values(english).map(text => text.replace(/\{\w+\}/g, '\0'));
    // Only guests, printers, Stripe or developers ever get these.
    const notForStaff = [/QR code is not recognized/, /ask staff|ask your server/i, /(table )?cart/i, /kitchen is not taking orders/, /Too many orders placed/, /rate your order/, /checkout\.$/,
        /raw body|signature|binding does not match/, /printer credential|job is no longer claimed/, /venue id|venueId param|No authenticated user/];
    const missing: string[] = [];
    for (const file of files) {
        const code = readFileSync(join(backend, file), 'utf8');
        for (const [, quote, raw] of code.matchAll(/new \w+Exception\(\s*(?:\{[^}]*?message: )?(['"`])((?:\\.|(?!\1).)+)\1/g)) {
            const message = (quote === '`' ? raw.replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, '\0') : raw).replace(/\\(.)/g, '$1');
            // A long message may continue on the next line of the code.
            if (!known.some(text => text.startsWith(message)) && !notForStaff.some(pattern => pattern.test(message))) missing.push(`${file}: ${raw}`);
        }
    }
    expect(missing).toEqual([]);
});
