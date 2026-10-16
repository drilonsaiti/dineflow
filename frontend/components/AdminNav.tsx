'use client';

import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useState} from 'react';
import {BarChart3, ChefHat, ClipboardList, LayoutDashboard, LogOut, Menu, QrCode, Settings, Users, Utensils, X} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {Dialog, DialogContent} from '@/components/ui/Dialog';
import {useMyMembership, useVenuesMine} from '@/hooks/useVenues';

const iconMap = {Orders: ClipboardList, Tables: Utensils, Menu: ChefHat, 'Tables & QR': QrCode, Analytics: BarChart3, Staff: Users, 'Z-report': LayoutDashboard, Settings};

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

    const links = venueId ? [
        {href: `/admin/${venueId}/dashboard`, label: 'Orders'},
        {href: `/admin/${venueId}/tables-live`, label: 'Tables'},
        ...(isOwnerOrManager ? [
            {href: `/admin/${venueId}/menu`, label: 'Menu'},
            {href: `/admin/${venueId}/tables`, label: 'Tables & QR'},
            {href: `/admin/${venueId}/analytics`, label: 'Analytics'},
            {href: `/admin/${venueId}/staff`, label: 'Staff'},
            {href: `/admin/${venueId}/z-report`, label: 'Z-report'},
            {href: `/admin/${venueId}/settings`, label: 'Settings'},
        ] : []),
    ] : [];

    const navigation = (mobile = false) => (
        <>
            <div className="mb-7 flex items-center gap-3 px-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white"><Utensils className="h-5 w-5"/></div>
                <div><p className="font-display text-lg font-semibold leading-tight text-ink dark:text-white">DineFlow</p><p className="text-xs text-muted">Restaurant workspace</p></div>
                {mobile && <button className="ml-auto rounded-lg p-2 text-muted hover:bg-surface-card" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X className="h-5 w-5"/></button>}
            </div>
            {venues.length > 0 && <div className="mb-6 px-2"><p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Workspace</p><Select value={venueId ?? undefined} onValueChange={(id) => {setMobileOpen(false); router.push(`/admin/${id}/dashboard`);}}><SelectTrigger className="w-full"><SelectValue placeholder="Choose a venue…"/></SelectTrigger><SelectContent>{venues.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent></Select></div>}
            <p className="mb-2 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Manage</p>
            <nav className="space-y-1">
                {links.map((link) => {
                    const Icon = iconMap[link.label as keyof typeof iconMap];
                    const active = pathname === link.href || (link.label === 'Tables' && pathname === link.href) || pathname?.startsWith(`${link.href}/`);
                    return <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${active ? 'bg-primary/10 text-primary dark:bg-white/10 dark:text-white' : 'text-body hover:bg-surface-card hover:text-ink dark:text-gray-300 dark:hover:bg-surface-dark-elevated dark:hover:text-white'}`}><Icon className="h-[18px] w-[18px]" aria-hidden/><span>{link.label}</span>{active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary dark:bg-white"/>}</Link>;
                })}
            </nav>
            <div className="mt-auto border-t border-white/10 pt-4"><div className="px-3"><p className="truncate text-sm font-medium text-white">Your account</p><p className="text-xs capitalize text-gray-400">{membership?.role?.toLowerCase() ?? 'Workspace'}</p></div><button onClick={signOut} className="mt-3 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-gray-400 transition-colors hover:bg-white/5 hover:text-white"><LogOut className="h-[18px] w-[18px]"/>Sign out</button></div>
        </>
    );

    return <>
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-hairline bg-canvas px-3 py-6 dark:border-gray-800 dark:bg-surface-dark lg:flex">{navigation()}</aside>
        <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-hairline bg-canvas/95 px-4 backdrop-blur dark:border-gray-800 dark:bg-surface-dark/95 lg:hidden"><button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-ink hover:bg-surface-card dark:text-white" aria-label="Open navigation"><Menu className="h-5 w-5"/></button><span className="font-display font-semibold text-ink dark:text-white">DineFlow</span></div>
        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}><DialogContent className="left-0 top-0 flex h-full w-[min(86vw,300px)] max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-r border-hairline p-5 dark:border-gray-800 sm:hidden">{navigation(true)}</DialogContent></Dialog>
    </>;
}
