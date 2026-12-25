'use client';

import Link from 'next/link';
import {ArrowUpRight, Menu, Utensils} from 'lucide-react';
import {ThemeToggle} from '@/components/ThemeToggle';

const links = [
    {href: '#product', label: 'Product'},
    {href: '#workflow', label: 'How it works'},
    {href: '#features', label: 'Features'},
    {href: '#technology', label: 'Technology'},
];

export function MarketingNav() {
    function closeMobileMenu(event: React.MouseEvent<HTMLAnchorElement>) {
        event.currentTarget.closest('details')?.removeAttribute('open');
    }

    return <header className="sticky top-0 z-30 border-b border-[#e5e4de]/80 bg-[#f7f6f2]/90 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#121411]/90">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
            <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="DineFlow home">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#191b19] dark:bg-[#c5ef7c]"><Utensils className="h-[17px] w-[17px] text-[#c5ef7c] dark:text-[#191b19]"/></span>
                <span className="text-[17px] font-bold tracking-[-0.025em] text-[#191b19] dark:text-white">DineFlow</span>
            </Link>

            <nav aria-label="Main navigation" className="hidden items-center gap-7 text-[13px] font-medium text-[#73756f] lg:flex">
                {links.map((link) => <a key={link.href} href={link.href} className="transition-colors hover:text-[#191b19] dark:hover:text-white">{link.label}</a>)}
                <Link href="https://github.com/drilonsaiti/dineflow" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 transition-colors hover:text-[#191b19] dark:hover:text-white">GitHub <ArrowUpRight className="h-3.5 w-3.5"/><span className="sr-only">(opens in a new tab)</span></Link>
            </nav>

            <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
                <ThemeToggle/>
                <Link href="/admin/login" className="hidden text-[13px] font-semibold text-[#555750] transition-colors hover:text-[#191b19] dark:text-gray-300 dark:hover:text-white sm:block">Sign in</Link>
                <Link href="/admin/login" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#191b19] px-3 text-[13px] font-semibold text-white transition hover:bg-[#343832] dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a] sm:px-4"><span className="sm:hidden">Create venue</span><span className="hidden sm:inline">Create your venue — free</span><ArrowUpRight className="hidden h-4 w-4 sm:block"/></Link>
                <details className="relative lg:hidden">
                    <summary aria-label="Open navigation menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg border border-[#e5e4de] text-[#191b19] hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c9d42] dark:border-white/10 dark:text-white dark:hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                        <Menu className="h-[18px] w-[18px]"/>
                    </summary>
                    <nav aria-label="Mobile navigation" className="absolute right-0 top-12 z-40 flex w-56 flex-col rounded-xl border border-[#e5e4de] bg-white p-2 shadow-xl dark:border-white/10 dark:bg-[#191b19]">
                        {links.map((link) => <a key={link.href} href={link.href} onClick={closeMobileMenu} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#555750] hover:bg-[#f7f6f2] dark:text-gray-200 dark:hover:bg-white/5">{link.label}</a>)}
                        <Link href="https://github.com/drilonsaiti/dineflow" onClick={closeMobileMenu} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#555750] hover:bg-[#f7f6f2] dark:text-gray-200 dark:hover:bg-white/5">GitHub <span className="sr-only">(opens in a new tab)</span></Link>
                    </nav>
                </details>
            </div>
        </div>
    </header>;
}
