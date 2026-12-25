import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect, test} from 'vitest';

const root = join(__dirname, '..');
const locales = readdirSync(join(__dirname, 'locales'));

function keys(value: object, prefix = ''): string[] {
    return Object.entries(value).flatMap(([key, child]) =>
        typeof child === 'object' && child ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`]);
}
const load = (file: string) => keys(JSON.parse(readFileSync(join(__dirname, 'locales', file), 'utf8'))).sort();

function sources(dir: string): string[] {
    return readdirSync(dir, {withFileTypes: true}).flatMap(entry =>
        entry.isDirectory() ? sources(join(dir, entry.name)) : /(?<!\.test)\.tsx$/.test(entry.name) ? [join(dir, entry.name)] : []);
}

test('every language has the same texts', () => {
    const english = load('en.json');
    for (const file of locales) expect(load(file), file).toEqual(english);
});

// A key that exists nowhere is shown to guests as "cart.phoneHint".
test('every text the guest pages ask for exists', () => {
    const known = new Set(load('en.json'));
    const missing: string[] = [];
    for (const file of [...sources(join(root, 'app', 'r')), ...sources(join(root, 'components'))]) {
        const code = readFileSync(file, 'utf8');
        for (const [, name, namespace] of code.matchAll(/const (\w+) = useTranslations\((?:'(\w+)')?\)/g)) {
            // Only files with one meaning per name; a second component reusing `t` widens the check.
            const namespaces = [...code.matchAll(new RegExp(`const ${name} = useTranslations\\((?:'(\\w+)')?\\)`, 'g'))].map(match => match[1]);
            for (const [, key] of code.matchAll(new RegExp(`\\b${name}\\(\\s*'([\\w.]+)'`, 'g'))) {
                if (!namespaces.some(space => known.has(space ? `${space}.${key}` : key))) missing.push(`${file.slice(root.length + 1)}: ${namespace ? namespace + '.' : ''}${key}`);
            }
        }
    }
    expect([...new Set(missing)]).toEqual([]);
});
