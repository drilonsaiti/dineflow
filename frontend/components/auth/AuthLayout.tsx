import type {ReactNode} from 'react';
import Link from 'next/link';
import {ArrowRight, Check, ClipboardList, Utensils} from 'lucide-react';
import {ThemeToggle} from '@/components/ThemeToggle';

export function AuthLayout({children, footerHref = '/staff-login', footerLabel = 'Team sign in'}: {children: ReactNode; footerHref?: string; footerLabel?: string}) {
    return <main className="min-h-screen bg-[#f7f6f2] text-[#191b19] dark:bg-[#121411] dark:text-gray-100">
        <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-[1.02fr_0.98fr]">
            <aside className="relative hidden overflow-hidden bg-[#191b19] px-10 py-9 text-white lg:flex lg:flex-col xl:px-14">
                <div aria-hidden className="absolute -right-36 top-32 h-96 w-96 rounded-full border border-white/[0.07]"/>
                <div aria-hidden className="absolute -right-20 top-48 h-64 w-64 rounded-full border border-white/[0.07]"/>
                <Link href="/" className="relative flex w-fit items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#c5ef7c] text-[#191b19]"><Utensils className="h-4 w-4"/></span><span className="text-base font-bold tracking-[-0.05em]">DineFlow</span></Link>
                <div className="relative my-auto max-w-xl py-16">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#c5ef7c]">Restaurant ordering, in a better flow</p>
                    <p className="mt-5 max-w-lg text-5xl font-semibold leading-[1.02] tracking-[-0.065em] text-white xl:text-6xl">A smoother shift starts with a clearer picture.</p>
                    <p className="mt-5 max-w-md text-sm leading-6 text-gray-400">Keep tables, orders, and your team connected in one focused workspace.</p>
                    <div className="mt-9 max-w-md rounded-xl border border-white/10 bg-white/[0.035] p-4">
                        <div className="flex items-center justify-between"><div className="flex items-center gap-2"><ClipboardList className="h-4 w-4 text-[#c5ef7c]"/><span className="text-xs font-semibold">The shift, at a glance</span></div><span className="rounded-full bg-[#c5ef7c]/10 px-2 py-1 text-[9px] font-semibold text-[#c5ef7c]">Team workspace</span></div>
                        <div className="mt-4 space-y-2"><div className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2.5"><div><p className="text-[11px] font-semibold">Table 04</p><p className="mt-0.5 text-[10px] text-gray-500">2 items · received</p></div><span className="h-2 w-2 rounded-full bg-[#c5ef7c]"/></div><div className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2.5"><div><p className="text-[11px] font-semibold">Table 08</p><p className="mt-0.5 text-[10px] text-gray-500">2 items · preparing</p></div><span className="h-2 w-2 rounded-full bg-[#e7c36a]"/></div></div>
                    </div>
                    <p className="mt-7 inline-flex items-center gap-2 text-xs text-gray-400"><Check className="h-3.5 w-3.5 text-[#c5ef7c]"/>Designed for service, from the first scan on</p>
                </div>
                <p className="relative text-[10px] text-gray-500">DineFlow · Restaurant ordering and operations</p>
            </aside>
            <section className="flex min-h-screen flex-col px-5 py-5 sm:px-8 lg:px-12 xl:px-20">
                <div className="flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-2 text-sm font-bold lg:hidden"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191b19] text-[#c5ef7c] dark:bg-[#c5ef7c] dark:text-[#191b19]"><Utensils className="h-3.5 w-3.5"/></span>DineFlow</Link>
                    <span className="hidden lg:block"/>
                    <div className="flex items-center gap-3"><Link href="/" className="hidden text-xs font-medium text-[#73756f] hover:text-[#191b19] dark:text-gray-400 dark:hover:text-white sm:block">Back to home</Link><ThemeToggle/></div>
                </div>
                <div className="flex flex-1 items-center justify-center py-10">
                    <div className="w-full max-w-[410px]">{children}</div>
                </div>
                <footer className="flex items-center justify-between gap-4 border-t border-[#e5e4de] py-4 text-[10px] text-[#85877f] dark:border-white/[0.08] dark:text-gray-500"><span>Secure workspace access</span><Link href={footerHref} className="inline-flex items-center gap-1.5 font-medium hover:text-[#191b19] dark:hover:text-white">{footerLabel} <ArrowRight className="h-3 w-3"/></Link></footer>
            </section>
        </div>
    </main>;
}
