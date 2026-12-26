'use client';

import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useState} from 'react';
import {BarChart3, CalendarDays, ChefHat, ClipboardList, LayoutGrid, LogOut, Menu, QrCode, ReceiptText, Settings, Users, Utensils, X, type LucideIcon} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {supabase} from '@/lib/supabase';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/Dialog';
import {useMyMembership, useVenuesMine} from '@/hooks/useVenues';
import {LanguageMenu, StaffThemeToggle} from '@/components/StaffLocaleProvider';
import {StaffNotificationBell, useStaffNotifications} from '@/components/StaffNotificationCenter';

type NavLink = {href: string; label: string; icon: LucideIcon};

const ROLE_KEYS: Record<string, string> = {OWNER: 'owner', MANAGER: 'manager', STAFF: 'serviceStaff', KITCHEN: 'kitchen', BAR: 'bar'};

function Mark() {
    return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime text-ink"><Utensils className="h-[18px] w-[18px]" aria-hidden/></span>;
}

export function AdminNav() {
    const t = useTranslations('nav');
    const tc = useTranslations('common');
    const pathname = usePathname();
    const router = useRouter();
    const [mobileOpen, setMobileOpen] = useState(false);
    const match = pathname?.match(/^\/admin\/([^/]+)/);
    const venueId = match && !['login', 'onboarding'].includes(match[1]) ? match[1] : null;
    const {data: venues = []} = useVenuesMine();
    const {data: membership} = useMyMembership(venueId ?? '');
    const feed = useStaffNotifications(venueId ?? '');
    const isOwnerOrManager = membership ? ['OWNER', 'MANAGER'].includes(membership.role) : false;
    const venueName = venues.find(venue => venue.id === venueId)?.name;
    // Taking an order needs the bottom edge for the order itself.
    const takingOrder = pathname?.includes('/take-order/') ?? false;

    async function signOut() {
        await supabase.auth.signOut();
        router.replace('/admin/login');
    }

    const serviceLinks: NavLink[] = venueId ? [
        {href: `/admin/${venueId}/dashboard`, label: t('orders'), icon: ClipboardList},
        {href: `/admin/${venueId}/tables-live`, label: t('tables'), icon: LayoutGrid},
        {href: `/admin/${venueId}/schedule`, label: t('schedule'), icon: CalendarDays},
    ] : [];
    const managementLinks: NavLink[] = venueId && isOwnerOrManager ? [
        {href: `/admin/${venueId}/menu`, label: t('menu'), icon: ChefHat},
        {href: `/admin/${venueId}/tables`, label: t('qr'), icon: QrCode},
        {href: `/admin/${venueId}/analytics`, label: t('analytics'), icon: BarChart3},
        {href: `/admin/${venueId}/z-report`, label: t('report'), icon: ReceiptText},
        {href: `/admin/${venueId}/staff`, label: t('staff'), icon: Users},
        {href: `/admin/${venueId}/settings`, label: t('settings'), icon: Settings},
    ] : [];

    const isActive = (href: string) => pathname === href || Boolean(pathname?.startsWith(`${href}/`))
        || (takingOrder && href.endsWith('/tables-live'));

    const links = (items: NavLink[], label: string) => (
        <nav aria-label={label} className="space-y-0.5">
            {items.map(({href, label: text, icon: Icon}) => {
                const active = isActive(href);
                return <Link key={href} href={href} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${active ? 'bg-lime text-ink' : 'text-gray-300 hover:bg-white/[0.07] hover:text-white'}`}>
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden/>{text}
                </Link>;
            })}
        </nav>
    );

    const navigation = (mobile = false) => (
        <>
            <div className="flex items-center gap-3 px-2">
                <Mark/>
                <p className="font-display text-lg font-semibold text-white">DineFlow</p>
                <div className="ml-auto">{mobile
                    ? <button className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-300 hover:bg-white/10 hover:text-white" onClick={() => setMobileOpen(false)} aria-label={t('closeNavigation')}><X className="h-5 w-5" aria-hidden/></button>
                    : venueId && <StaffNotificationBell feed={feed} variant="dark"/>}</div>
            </div>
            {venues.length > 0 && <div className="mt-5">
                <Select value={venueId ?? ''} onValueChange={(id) => {setMobileOpen(false); router.push(`/admin/${id}/dashboard`);}}>
                    <SelectTrigger aria-label={t('venue')} className="w-full border-white/10 bg-white/[0.06] font-medium text-white shadow-none hover:bg-white/[0.09] dark:border-white/10 dark:bg-white/[0.06]"><SelectValue placeholder={t('chooseVenue')}/></SelectTrigger>
                    <SelectContent>{venues.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
                </Select>
            </div>}
            <div className="-mx-1 mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
                {links(serviceLinks, t('service'))}
                {managementLinks.length > 0 && <div className="mt-4 border-t border-white/10 pt-4">{links(managementLinks, t('venueManagement'))}</div>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-white/10 pt-3">
                <p className="w-full truncate px-3 pb-1 text-sm text-gray-300">{membership ? ROLE_KEYS[membership.role] ? tc(ROLE_KEYS[membership.role]) : membership.role : t('signedIn')}</p>
                <LanguageMenu variant="dark"/>
                <StaffThemeToggle variant="dark"/>
                <button onClick={signOut} aria-label={t('signOut')} title={t('signOut')} className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-gray-300 transition-colors hover:bg-white/10 hover:text-white"><LogOut className="h-[18px] w-[18px]" aria-hidden/></button>
            </div>
        </>
    );

    const tab = 'flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium min-[360px]:text-xs transition-colors';

    return <>
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink px-3 py-5 dark:border-r dark:border-white/[0.07] lg:flex print:hidden">{navigation()}</aside>
        <div className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b border-hairline bg-canvas pl-3 pr-2 dark:border-white/10 dark:bg-surface-dark lg:hidden print:hidden">
            <Mark/>
            <span className="min-w-0 flex-1 truncate font-display font-semibold text-ink dark:text-white">{venueName ?? 'DineFlow'}</span>
            {venueId && <StaffNotificationBell feed={feed} variant="light"/>}
            {(!venueId || takingOrder) && <button onClick={() => setMobileOpen(true)} className="icon-btn text-ink" aria-label={t('openNavigation')}><Menu className="h-5 w-5" aria-hidden/></button>}
        </div>
        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}><DialogContent aria-describedby={undefined} className="left-0 top-0 flex h-full w-[min(86vw,300px)] max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-0 border-r border-white/10 bg-ink p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-ink lg:hidden"><DialogTitle className="sr-only">{t('navigation')}</DialogTitle>{navigation(true)}</DialogContent></Dialog>
        {venueId && !takingOrder && <nav aria-label={t('quickNavigation')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 gap-1 border-t border-hairline bg-canvas px-2 pt-1.5 dark:border-white/10 dark:bg-surface-dark lg:hidden print:hidden" style={{paddingBottom: 'max(.375rem, env(safe-area-inset-bottom))'}}>
            {serviceLinks.map(({href, label, icon: Icon}) => {
                const active = isActive(href);
                return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`${tab} ${active ? 'bg-surface-card text-ink dark:bg-white/10 dark:text-lime' : 'text-muted hover:text-ink dark:hover:text-white'}`}><Icon className="h-5 w-5" aria-hidden/>{label}</Link>;
            })}
            <button onClick={() => setMobileOpen(true)} aria-haspopup="dialog" className={`${tab} ${managementLinks.some(link => isActive(link.href)) ? 'bg-surface-card text-ink dark:bg-white/10 dark:text-lime' : 'text-muted hover:text-ink dark:hover:text-white'}`}><Menu className="h-5 w-5" aria-hidden/>{t('more')}</button>
        </nav>}
    </>;
}
