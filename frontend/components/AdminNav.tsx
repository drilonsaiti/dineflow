'use client';

import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useState} from 'react';
import {BarChart3, CalendarDays, ChefHat, ClipboardList, LayoutDashboard, LogOut, Menu, QrCode, Settings, Users, Utensils, X} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';
import {useMyMembership, useVenuesMine} from '@/hooks/useVenues';
import {ThemeToggle} from '@/components/ThemeToggle';

const iconMap = {Orders: ClipboardList, Tables: Utensils, Schedule: CalendarDays, Menu: ChefHat, 'Tables & QR': QrCode, Analytics: BarChart3, Staff: Users, 'Z-report': LayoutDashboard, Settings};

export function AdminNav() {
    const pathname = usePathname();
    const router = useRouter();
    const [mobileOpen, setMobileOpen] = useState(false);
    const match = pathname?.match(/^\/admin\/([^/]+)/);
    const venueId = match && !['login', 'onboarding'].includes(match[1]) ? match[1] : null;
    const {data: venues = []} = useVenuesMine();
    const {data: membership} = useMyMembership(venueId ?? '');
    const isOwnerOrManager = membership ? ['OWNER', 'MANAGER'].includes(membership.role) : false;

    async function signOut() {
        await supabase.auth.signOut();
        router.replace('/admin/login');
    }

    const serviceLinks = venueId ? [
        {href: `/admin/${venueId}/dashboard`, label: 'Orders'},
        {href: `/admin/${venueId}/tables-live`, label: 'Tables'},
        {href: `/admin/${venueId}/schedule`, label: 'Schedule'},
    ] : [];
    const managementLinks = venueId && isOwnerOrManager ? [
            {href: `/admin/${venueId}/menu`, label: 'Menu'},
            {href: `/admin/${venueId}/tables`, label: 'Tables & QR'},
            {href: `/admin/${venueId}/analytics`, label: 'Analytics'},
            {href: `/admin/${venueId}/staff`, label: 'Staff'},
            {href: `/admin/${venueId}/z-report`, label: 'Z-report'},
            {href: `/admin/${venueId}/settings`, label: 'Settings'},
        ] : [];

    const navigation = (mobile = false) => (
        <>
            <div className="mb-8 flex items-center gap-3 px-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c5ef7c]"><Utensils className="h-5 w-5 text-[#191b19]"/></div>
                <div><p className="font-display text-lg font-semibold leading-tight text-white">DineFlow</p><p className="text-xs text-[#a4a69d]">Restaurant workspace</p></div>
                {mobile && <button className="ml-auto rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X className="h-5 w-5"/></button>}
            </div>
            {venues.length > 0 && <div className="mb-7 px-1"><p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#8d9085]">Workspace</p><Select value={venueId ?? undefined} onValueChange={(id) => {setMobileOpen(false); router.push(`/admin/${id}/dashboard`);}}><SelectTrigger className="w-full border-white/10 bg-white/[0.06] text-white shadow-none hover:bg-white/[0.09]"><SelectValue placeholder="Choose a venue…"/></SelectTrigger><SelectContent>{venues.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent></Select></div>}
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#8d9085]">Service</p>
            <nav aria-label="Service navigation" className="space-y-1">
                {serviceLinks.map((link) => {
                    const Icon = iconMap[link.label as keyof typeof iconMap];
                    const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
                    return <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined} className={`flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${active ? 'bg-[#c5ef7c] text-[#191b19] shadow-[0_5px_18px_rgba(197,239,124,.14)]' : 'text-[#c4c6bf] hover:bg-white/[0.07] hover:text-white'}`}><Icon className={`h-[19px] w-[19px] ${active ? 'text-[#191b19]' : 'text-[#a4a69d]'}`} aria-hidden/><span>{link.label}</span>{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#191b19]"/>}</Link>;
                })}
            </nav>
            {managementLinks.length > 0 && <>
                <p className="mb-2 mt-8 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#8d9085]">Manage venue</p>
                <nav aria-label="Venue management" className="space-y-1">
                    {managementLinks.map((link) => {
                        const Icon = iconMap[link.label as keyof typeof iconMap];
                        const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
                        return <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined} className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors ${active ? 'bg-white/10 text-white' : 'text-[#a4a69d] hover:bg-white/[0.06] hover:text-white'}`}><Icon className={`h-[17px] w-[17px] ${active ? 'text-[#c5ef7c]' : 'text-[#86897f]'}`} aria-hidden/><span>{link.label}</span>{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#c5ef7c]"/>}</Link>;
                    })}
                </nav>
            </>}
            <div className="mt-auto border-t border-white/[0.09] pt-4"><div className="flex items-center gap-3 px-2"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">{(membership?.role ?? 'W').slice(0,1)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">Your account</p><p className="text-xs capitalize text-[#a4a69d]">{membership?.role?.toLowerCase() ?? 'Workspace'}</p></div><ThemeToggle variant="dark"/></div><button onClick={signOut} className="mt-3 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-[#a4a69d] transition-colors hover:bg-white/5 hover:text-white"><LogOut className="h-[18px] w-[18px]"/>Sign out</button></div>
        </>
    );

    return <>
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.07] bg-[#191b19] px-3 py-6 lg:flex">{navigation()}</aside>
        <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-hairline bg-canvas/95 px-4 backdrop-blur dark:border-gray-800 dark:bg-surface-dark/95 lg:hidden"><button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-ink hover:bg-surface-card dark:text-white" aria-label="Open navigation"><Menu className="h-5 w-5"/></button><span className="font-display font-semibold text-ink dark:text-white">DineFlow</span></div>
        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}><DialogContent aria-describedby={undefined} className="left-0 top-0 flex h-full w-[min(86vw,300px)] max-w-none translate-x-0 translate-y-0 flex-col overflow-y-auto overscroll-contain rounded-none border-r border-white/[0.07] bg-[#191b19] p-5 lg:hidden"><DialogTitle className="sr-only">Navigation</DialogTitle>{navigation(true)}</DialogContent></Dialog>
        {venueId && <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-hairline bg-canvas/95 px-2 pt-2 shadow-[0_-8px_24px_rgba(0,0,0,.08)] backdrop-blur dark:border-white/10 dark:bg-surface-dark/95 lg:hidden" style={{paddingBottom: 'max(.5rem, env(safe-area-inset-bottom))'}}>
            {serviceLinks.map(link => {
                const Icon = iconMap[link.label as keyof typeof iconMap];
                const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
                return <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors ${active ? 'text-[#50682d] dark:text-[#c5ef7c]' : 'text-muted hover:text-ink dark:hover:text-white'}`}><Icon className="h-5 w-5" aria-hidden/><span>{link.label}</span></Link>;
            })}
        </nav>}
    </>;
}
