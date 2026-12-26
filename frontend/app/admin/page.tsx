'use client';

import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {ArrowUpRight, Plus, Utensils} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useVenuesMine} from '@/hooks/useVenues';

export default function AdminHomePage() {
    const t = useTranslations('setup');
    const router = useRouter();
    const {data: venues} = useVenuesMine();

    useEffect(() => {
        if (venues?.length === 1) router.replace(`/admin/${venues[0].id}/dashboard`);
    }, [venues, router]);

    if (!venues) return <main className="mx-auto max-w-5xl px-6 py-12" aria-label={t('loadingVenues')}><div className="h-4 w-28 animate-pulse rounded bg-gray-200 dark:bg-white/10"/><div className="mt-4 h-10 w-64 animate-pulse rounded bg-gray-200 dark:bg-white/10"/><div className="mt-8 h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-white/5"/></main>;

    if (venues.length === 0) return <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-14">
        <section className="overflow-hidden rounded-2xl border border-[#e5e4de] bg-white dark:border-white/[0.08] dark:bg-[#191b19]">
            <div className="grid lg:grid-cols-[1fr_0.8fr]">
                <div className="p-7 sm:p-10"><h1 className="max-w-lg text-2xl font-semibold leading-tight sm:text-3xl">{t('firstVenue')}</h1><p className="mt-3 max-w-lg text-sm leading-6 text-[#73756f] dark:text-gray-400">{t('firstVenueText')}</p><Link href="/admin/onboarding" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white hover:bg-[#343832] dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">{t('createAVenue')}</Link></div>
                <div className="flex min-h-48 items-center justify-center bg-[#f1f2ec] p-8 dark:bg-white/[0.025]"><div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-[#191b19] text-[#c5ef7c] shadow-xl dark:bg-[#c5ef7c] dark:text-[#191b19]"><Utensils className="h-10 w-10"/></div></div>
            </div>
        </section>
    </main>;

    return <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-semibold sm:text-3xl">{t('chooseVenue')}</h1><p className="mt-2 text-sm text-[#73756f] dark:text-gray-400">{t('switchAnyTime')}</p></div><Link href="/admin/onboarding" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#deded6] px-4 text-sm font-semibold text-[#30322d] hover:bg-white dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/[0.04]"><Plus className="h-4 w-4"/>{t('addVenue')}</Link></div>
        <ul className="mt-7 grid gap-3 sm:grid-cols-2">{venues.map((venue) => <li key={venue.id}><Link href={`/admin/${venue.id}/dashboard`} className="group flex min-h-24 items-center gap-4 rounded-xl border border-[#e5e4de] bg-white p-4 transition hover:border-[#b8c39f] hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6c843f] dark:border-white/[0.08] dark:bg-[#191b19] dark:hover:border-[#c5ef7c]/30"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf2e6] text-[#627747] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]"><Utensils className="h-5 w-5"/></span><span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-[#191b19] dark:text-white">{venue.name}</span></span><ArrowUpRight className="h-4 w-4 text-[#92948b] transition group-hover:text-[#657a3c] dark:group-hover:text-[#c5ef7c]"/></Link></li>)}</ul>
    </main>;
}
