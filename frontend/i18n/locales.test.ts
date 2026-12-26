import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect, test} from 'vitest';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(path, 'utf8');

function texts(value: object, prefix = ''): [string, string][] {
    return Object.entries(value).flatMap(([key, child]): [string, string][] =>
        typeof child === 'object' && child ? texts(child, `${prefix}${key}.`) : [[`${prefix}${key}`, String(child)]]);
}
const load = (folder: string, file: string) => new Map(texts(JSON.parse(read(join(__dirname, folder, file)))));

/** Every file a page pulls in, so that shared components are checked against
 * the texts of whoever really sees them. */
function reachable(folders: string[]) {
    const files = (dir: string): string[] => readdirSync(dir, {withFileTypes: true}).flatMap(entry =>
        entry.isDirectory() ? files(join(dir, entry.name)) : /(?<!\.test)\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : []);
    const waiting = folders.flatMap(folder => files(join(root, 'app', folder)));
    const seen = new Set<string>();
    for (let file = waiting.pop(); file; file = waiting.pop()) {
        if (seen.has(file)) continue;
        seen.add(file);
        for (const [, target] of read(file).matchAll(/from ['"]((?:@\/|\.)[^'"]+)['"]/g)) {
            const base = target.startsWith('@/') ? join(root, target.slice(2)) : join(file, '..', target);
            const found = [base + '.tsx', base + '.ts', join(base, 'index.ts')].find(existsSync);
            if (found) waiting.push(found);
        }
    }
    return [...seen];
}

/** Texts a file asks for by name. Names in a variable cannot be followed. */
function asked(code: string) {
    return [...code.matchAll(/const (\w+) = useTranslations\((?:'(\w+)')?\)/g)].flatMap(([, name]) => {
        // A second component in the file may reuse `t` for another group.
        const groups = [...code.matchAll(new RegExp(`const ${name} = useTranslations\\((?:'(\\w+)')?\\)`, 'g'))].map(match => match[1]);
        return [...code.matchAll(new RegExp(`\\b${name}(?:\\.rich)?\\(\\s*'([\\w.]+)'`, 'g'))].map(([, key]) => groups.map(group => group ? `${group}.${key}` : key));
    });
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)[,}]|<(\w+)>/g)].map(match => match[1] ?? `<${match[2]}>`))].sort();

const sides = [
    {who: 'guests', folder: 'locales', pages: ['r']},
    {who: 'staff', folder: 'admin', pages: ['admin', 'staff-login', 'staff-invite']},
];

for (const {who, folder, pages} of sides) {
    const english = load(folder, 'en.json');

    test(`every language has the same texts for ${who}`, () => {
        const files = readdirSync(join(__dirname, folder));
        expect(files).toHaveLength(6);
        for (const file of files) {
            const own = load(folder, file);
            expect([...own.keys()].sort(), file).toEqual([...english.keys()].sort());
            expect([...own].filter(([, text]) => !text.trim()), file).toEqual([]);
        }
    });

    // A key that exists nowhere is shown as "cart.phoneHint".
    test(`every text the pages for ${who} ask for exists`, () => {
        const missing = reachable(pages).flatMap(file => asked(read(file)).filter(names => !names.some(name => english.has(name))).map(names => `${file.slice(root.length + 1)}: ${names[0]}`));
        expect([...new Set(missing)]).toEqual([]);
    });
}

test('staff texts keep their placeholders in every language', () => {
    const english = load('admin', 'en.json');
    // Left out on purpose: the list of roles is in English, and "No {lower} tickets" is worded differently elsewhere.
    const free = new Set(['orders.noneIn', 'server.rolesNeeded']);
    for (const file of readdirSync(join(__dirname, 'admin'))) {
        for (const [key, text] of load('admin', file)) if (!free.has(key)) expect(placeholders(text), `${file} ${key}`).toEqual(placeholders(english.get(key)!));
    }
});

test('no staff text is left over', () => {
    const code = reachable(['admin', 'staff-login', 'staff-invite']).map(read).join('\n');
    const unused = [...load('admin', 'en.json').keys()].filter(name => !name.startsWith('server.') && !code.includes(`'${name.split('.')[1]}'`));
    expect(unused).toEqual([]);
});
