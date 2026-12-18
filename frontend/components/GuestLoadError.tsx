'use client';

import {RotateCcw} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {ApiError} from '@/lib/api';

/** Error state for guest pages, in the guest's language. Backend messages
 * are English, so they are not shown.
 * - `scope="table"` (the layout's table lookup): 404/410 means the QR code is
 *   unknown or the table was deactivated.
 * - `scope="visit"` (cart, tab, order): 404/410 means this phone isn't paired
 *   with the table's current visit.
 * Anything else (network, overload) gets a retry button, because it usually
 * clears on its own. */
export function GuestLoadError({error, onRetry, fullScreen = false, scope = 'visit'}: {error: unknown; onRetry?: () => void; fullScreen?: boolean; scope?: 'table' | 'visit'}) {
    const t = useTranslations();
    const gone = error instanceof ApiError && (error.status === 404 || error.status === 410);
    const title = !gone ? t('common.loadFailed') : scope === 'table' ? t('deactivated.title') : t('common.notPaired');
    return (
        <div role="alert" className={`flex flex-col items-center justify-center p-8 text-center ${fullScreen ? 'min-h-screen' : ''}`}>
            <p className="text-lg font-medium text-ink dark:text-white">
                {title}
            </p>
            {gone && scope === 'table' && <p className="mt-2 text-sm text-muted">{t('deactivated.askStaff')}</p>}
            {!gone && onRetry && (
                <button type="button" onClick={onRetry}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-white/15 dark:text-white dark:hover:bg-white/5">
                    <RotateCcw className="h-4 w-4" aria-hidden/>
                    {t('common.retry')}
                </button>
            )}
        </div>
    );
}
