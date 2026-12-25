import type {ReactNode} from 'react';

/** Title row for every staff page, so titles, spacing and actions line up. */
export function PageHeader({title, description, actions}: {title: ReactNode; description?: ReactNode; actions?: ReactNode}) {
    return (
        <header className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
            <div className="min-w-0">
                <h1 className="text-2xl sm:text-[1.75rem] sm:leading-9">{title}</h1>
                {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
    );
}

/** Shown while a page loads: keeps the layout steady instead of a bare word. */
export function PageLoading({label}: {label: string}) {
    return (
        <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8" role="status" aria-label={label}>
            <div className="h-9 w-48 rounded-lg bg-surface-strong/70 motion-safe:animate-pulse dark:bg-white/10"/>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-32 rounded-xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>)}
            </div>
        </div>
    );
}
