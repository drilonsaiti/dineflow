/** Sorts labels the way people read them: Table 2 before Table 10. */
const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

export function byLabel(a: {label: string}, b: {label: string}) {
    return collator.compare(a.label, b.label);
}

/** Tables grouped by area, areas in alphabetical order, tables without an
 * area last. */
export function groupByArea<T extends {label: string; area: {id: string; name: string} | null}>(tables: T[]) {
    const groups = new Map<string, {id: string; name: string | null; tables: T[]}>();
    for (const table of [...tables].sort(byLabel)) {
        const id = table.area?.id ?? '';
        const group = groups.get(id) ?? {id, name: table.area?.name ?? null, tables: []};
        group.tables.push(table);
        groups.set(id, group);
    }
    return [...groups.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : collator.compare(a.name, b.name)));
}
