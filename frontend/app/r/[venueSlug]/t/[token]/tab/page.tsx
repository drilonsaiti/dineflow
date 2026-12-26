'use client';

import {use} from 'react';
import Link from 'next/link';
import {ChevronRight} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {TableHelp} from '@/components/TableHelp';
import {useTableTab} from '@/hooks/useTableRequestsPublic';
import {useVenueCurrencyPublic} from '../layout';
import {formatCents} from '@/lib/money';
import {getSessionToken} from '@/lib/session';
import {GuestLoadError} from '@/components/GuestLoadError';

const STATUS: Record<string, string> = {RECEIVED: 'statusReceived', VIEWED: 'statusViewed', PREPARING: 'statusPreparing', READY: 'statusReady', SERVED: 'statusServed'};

export default function TableTabPage({
                                         params,
                                     }: {
    params: Promise<{
        venueSlug: string;
        token: string;
    }>;
}) {
    const {token, venueSlug} = use(params);

    const t = useTranslations('tab');
    const tCommon = useTranslations('common');
    const tStatus = useTranslations('tracking');

    const currency = useVenueCurrencyPublic();

    const {
        data: tab,
        isLoading,
        error,
        refetch,
    } = useTableTab(token);

    if (!getSessionToken(token)) {
        return <p className="p-8 text-center text-muted">{tCommon('notPaired')}</p>;
    }

    if (error && !tab) {
        return <GuestLoadError error={error} onRetry={() => refetch()}/>;
    }

    if (isLoading || !tab) {
        return <div role="status" aria-label={t('loading')} className="space-y-3 p-4">{[0, 1].map(i => <div key={i} className="h-28 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>)}</div>;
    }

    if (tab.orderCount === 0) {
        return <p className="px-4 py-16 text-center text-lg font-medium text-ink dark:text-white">{t('nothingOrdered')}</p>;
    }

    // The server calls everything ordered without a name "Shared".
    const nameOf = (label: string) => label === 'Shared' ? t('shared') : label;

    return (
        <div className="px-4 pt-6">
            <h1 className="text-2xl">{t('title')}</h1>
            <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
            {tab.note && <p className="mt-3 text-sm text-muted">{tab.note}</p>}

            <div className="mt-5 divide-y divide-hairline border-y border-hairline dark:divide-white/10 dark:border-white/10">
                {tab.byPerson.map((person: any) => (
                    <section key={person.label} aria-label={nameOf(person.label)} className="py-4">
                        <div className="flex items-baseline justify-between gap-4 text-ink dark:text-white">
                            <h2 className="text-base">{nameOf(person.label)}</h2>
                            <p className="font-semibold">{formatCents(person.totalCents, currency)}</p>
                        </div>
                        <ul className="mt-2 space-y-1.5 text-body dark:text-gray-300">
                            {person.items.map((item: any, i: number) => <li key={i} className="flex gap-3">
                                <span className="w-6 shrink-0 text-muted">{item.quantity}×</span>
                                <span className="min-w-0">{item.name}
                                    {item.modifiers.length > 0 && <span className="block text-sm text-muted">{item.modifiers.join(', ')}</span>}
                                    {item.note && <span className="block text-sm text-muted">{t('note')}: {item.note}</span>}
                                </span>
                            </li>)}
                        </ul>
                    </section>
                ))}
            </div>
            <div className="flex items-baseline justify-between py-5 text-xl font-semibold text-ink dark:text-white"><span>{t('tableTotal')}</span><span>{formatCents(tab.grandTotalCents, currency)}</span></div>
            <TableHelp token={token} currency={currency}/>
            <h2 className="mt-8 text-lg">{t('orders')}</h2>
            <ul className="mt-1 divide-y divide-hairline-soft dark:divide-white/[0.07]">
                {tab.orders.map((order: {id: string; dailyNumber: number; status: string}) => <li key={order.id}>
                    <Link href={`/r/${venueSlug}/t/${token}/order/${order.id}`} className="flex min-h-[52px] items-center gap-3 text-ink dark:text-white">
                        <span className="flex-1 font-medium">{tStatus('orderLabel')} #{order.dailyNumber}</span>
                        <span className={order.status === 'READY' ? 'font-medium' : 'text-muted'}>{tStatus(STATUS[order.status])}</span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden/>
                    </Link>
                </li>)}
            </ul>
        </div>
    );
}
