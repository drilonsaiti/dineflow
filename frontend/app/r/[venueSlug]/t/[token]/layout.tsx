'use client';

import {createContext, ReactNode, useContext, useEffect, useState} from 'react';
import {useParams, usePathname, useRouter} from 'next/navigation';
import Link from 'next/link';
import {ChevronRight, CircleCheck, Globe, Hand, Moon, ReceiptText, Sun} from 'lucide-react';

import {formatCents} from '@/lib/money';
import {CartProvider, useCart} from '@/components/CartContext';
import {VisitPairing} from '@/components/VisitPairing';
import {GuestWifi, PausedBanner, VisitEnded} from '@/components/GuestNotices';
import {useCreateTableRequest} from '@/hooks/useTableRequestsPublic';
import {moveSession} from '@/lib/session';
import {useTheme} from '@/components/ThemeProvider';
import {brandColors} from '@/lib/brand';
import {useOnlineStatus} from '@/lib/online-status';
import {useTableInfo} from '@/hooks/useTableInfo';
import {ApiError} from '@/lib/api';
import {GuestLoadError} from '@/components/GuestLoadError';
import {CustomerLocaleProvider} from '@/components/CustomerLocaleProvider';
import {useTranslations} from 'next-intl';

import {AVAILABLE_LANGUAGES} from '@/lib/languages';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/Select';

export interface TableInfo {
    table: {
        id: string;
        label: string;
    };
    venue: {
        slug: string;
        name: string;
        logoUrl: string | null;
        brandColor: string | null;
        currency: string;
        taxRatePercent: number | null;
        taxInclusive: boolean;
        supportedLanguages: string[];
    };
    area: {
        name: string;
    } | null;
    paired: boolean;
    movedTo: {token: string; label: string} | null;
    ended: {orderId: string | null; rated: boolean} | null;
    ordersPausedUntil: string | null;
    wifi: {name: string; password: string | null} | null;
    reviewUrl: string | null;
}

const VenueCurrencyContext = createContext<string>('USD');

export function useVenueCurrencyPublic() {
    return useContext(VenueCurrencyContext);
}

const VenueTaxContext = createContext<{
    taxRatePercent: number | null;
    taxInclusive: boolean;
}>({
    taxRatePercent: null,
    taxInclusive: true,
});

export function useVenueTaxPublic() {
    return useContext(VenueTaxContext);
}

const VenueLanguagesContext = createContext<string[]>([]);

export function useVenueLanguagesPublic() {
    return useContext(VenueLanguagesContext);
}

const CustomerLangContext = createContext<{
    lang: string;
    setLang: (l: string) => void;
}>({
    lang: '',
    setLang: () => {},
});

export function useCustomerLang() {
    return useContext(CustomerLangContext);
}

export default function TableLayout({
                                        children,
                                    }: {
    children: ReactNode;
}) {
    const params = useParams<{
        venueSlug: string;
        token: string;
    }>();

    const {venueSlug, token} = params;

    const [lang, setLangState] = useState(() =>
        typeof window !== 'undefined'
            ? localStorage.getItem('qr-saas:lang') ?? ''
            : '',
    );

    function setLang(l: string) {
        setLangState(l);
        localStorage.setItem('qr-saas:lang', l);
    }

    return (
        <CustomerLangContext.Provider value={{lang, setLang}}>
            <CustomerLocaleProvider locale={lang || 'en'}>
                <TableLayoutContent
                    venueSlug={venueSlug}
                    token={token}
                >
                    {children}
                </TableLayoutContent>
            </CustomerLocaleProvider>
        </CustomerLangContext.Provider>
    );
}

function TableLayoutContent({
                                children,
                                venueSlug,
                                token,
                            }: {
    children: ReactNode;
    venueSlug: string;
    token: string;
}) {
    const online = useOnlineStatus();
    const t = useTranslations();
    const {theme} = useTheme();

    const pathname = usePathname();
    const router = useRouter();
    const {data: info, error, refetch} = useTableInfo(token) as {data?: TableInfo; error: unknown; refetch: () => void};
    const tableGone = error instanceof ApiError && (error.status === 404 || error.status === 410);

    // Staff moved the party: carry on at the new table, on the same page.
    const movedTo = info?.movedTo?.token;
    useEffect(() => {
        if (!movedTo) return;
        moveSession(token, movedTo);
        router.replace((pathname ?? '').replace(`/t/${token}`, `/t/${movedTo}`));
    }, [movedTo, token, pathname, router]);

    // A failed background refresh keeps the page the guest is using; only a
    // first load that failed, or a table that is gone, replaces it.
    if (error && (!info || tableGone)) {
        return <GuestLoadError error={error} onRetry={() => refetch()} fullScreen scope="table"/>;
    }

    if (!info || movedTo) {
        return (
            <div role="status" aria-label={t('menu.loading')} className="min-h-screen bg-canvas dark:bg-surface-dark">
                <div className="h-[72px] bg-surface-strong motion-safe:animate-pulse dark:bg-white/10"/>
                <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">{[0, 1, 2, 3].map(i => <div key={i} className="h-24 rounded-2xl bg-surface-card motion-safe:animate-pulse dark:bg-white/5"/>)}</div>
            </div>
        );
    }

    const brand = brandColors(info.venue.brandColor, theme === 'dark');
    const menuPath = `/r/${venueSlug}/t/${token}`;

    return (
        <VenueCurrencyContext.Provider value={info.venue.currency}>
            <VenueTaxContext.Provider
                value={{
                    taxRatePercent: info.venue.taxRatePercent,
                    taxInclusive: info.venue.taxInclusive,
                }}
            >
                <VenueLanguagesContext.Provider
                    value={info.venue.supportedLanguages ?? []}
                >
                    <CartProvider token={token}>
                        <div
                            className="flex min-h-screen flex-col bg-canvas dark:bg-surface-dark"
                            style={{'--brand-color': brand.color, '--brand-ink': brand.ink} as React.CSSProperties}
                        >
                            {/* Scrolls away on purpose: on a phone the category bar needs the top edge. */}
                            <header style={{backgroundColor: 'var(--brand-color)', color: 'var(--brand-ink)'}}>
                                <div className="mx-auto flex min-h-[72px] max-w-5xl items-center gap-2 py-3 pl-4 pr-2 md:px-6">
                                    <Link href={menuPath} className="flex min-w-0 flex-1 items-center gap-3">
                                        {info.venue.logoUrl && <img src={info.venue.logoUrl} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain"/>}
                                        <span className="min-w-0">
                                            <span className="block truncate font-display text-lg font-semibold leading-6">{info.venue.name}</span>
                                            <span className="block truncate text-sm leading-5 opacity-90">{info.table.label}{info.area ? `, ${info.area.name}` : ''}</span>
                                        </span>
                                    </Link>
                                    <HeaderLanguageSelector/>
                                    {info.paired && <Link href={`${menuPath}/tab`} aria-label={t('tab.title')} title={t('tab.title')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/10">
                                        <ReceiptText className="h-5 w-5" aria-hidden/>
                                    </Link>}
                                </div>
                            </header>

                            {!online && (
                                <div role="status" className="bg-[#fdf1d6] px-4 py-2.5 text-center text-sm text-warning-ink">
                                    {t('offline.banner')}
                                </div>
                            )}

                            {info.paired && info.ordersPausedUntil && <PausedBanner until={info.ordersPausedUntil}/>}

                            <main className={`mx-auto w-full flex-1 ${pathname === menuPath ? 'max-w-5xl' : 'max-w-xl'}`}>
                                {info.ended && <VisitEnded token={token} orderId={info.ended.rated ? null : info.ended.orderId} reviewUrl={info.reviewUrl}/>}
                                {!info.paired && <VisitPairing token={token}/>}
                                {(info.paired || pathname === menuPath) && children}
                            </main>

                            <footer className="flex flex-wrap items-center justify-center gap-x-2 px-4 py-6">
                                {info.paired && pathname === menuPath && <CallWaiter token={token}/>}
                                {info.wifi && <GuestWifi {...info.wifi}/>}
                                <GuestThemeToggle/>
                            </footer>
                            {info.paired && <CartBar venueSlug={venueSlug} token={token} currency={info.venue.currency}/>}
                        </div>
                    </CartProvider>
                </VenueLanguagesContext.Provider>
            </VenueTaxContext.Provider>
        </VenueCurrencyContext.Provider>
    );
}

/** For guests who need someone before they have ordered. */
function CallWaiter({token}: {token: string}) {
    const t = useTranslations('tracking');
    const call = useCreateTableRequest(token);
    return <button type="button" onClick={() => call.mutate({type: 'CALL_WAITER'})} disabled={call.isPending || call.isSuccess} className="btn-ghost text-muted disabled:!opacity-100">
        {call.isSuccess ? <CircleCheck className="h-4 w-4 text-success" aria-hidden/> : <Hand className="h-4 w-4" aria-hidden/>}<span aria-live="polite">{call.isSuccess ? t('waiterOnWay') : t('callWaiter')}</span>
    </button>;
}

function GuestThemeToggle() {
    const {theme, toggleTheme} = useTheme();
    const t = useTranslations('common');
    const dark = theme === 'dark';
    const Icon = dark ? Sun : Moon;
    return <button type="button" onClick={toggleTheme} className="btn-ghost text-muted"><Icon className="h-4 w-4" aria-hidden/>{dark ? t('lightMode') : t('darkMode')}</button>;
}

function HeaderLanguageSelector() {
    const {lang, setLang} = useCustomerLang();
    const t = useTranslations('common');
    const codes = useVenueLanguagesPublic().filter(code => code !== 'en');
    if (codes.length === 0) return null;

    return (
        <Select value={lang || 'en'} onValueChange={(value) => setLang(value === 'en' ? '' : value)}>
            <SelectTrigger aria-label={t('language')} className="!w-auto shrink-0 !gap-1.5 !border-0 !bg-transparent !px-2.5 !text-sm font-medium !text-inherit !shadow-none hover:!bg-black/10 focus-visible:!ring-current">
                <Globe className="h-[18px] w-[18px] shrink-0" aria-hidden/>
                <SelectValue>{(lang || 'en').toUpperCase()}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
                <SelectItem value="en">English</SelectItem>
                {codes.map((code) => <SelectItem key={code} value={code}>{AVAILABLE_LANGUAGES.find((language) => language.code === code)?.native ?? code.toUpperCase()}</SelectItem>)}
            </SelectContent>
        </Select>
    );
}

/** Sticks to the bottom of the page while there is something in the cart. */
function CartBar({venueSlug, token, currency}: {venueSlug: string; token: string; currency: string}) {
    const {count, subtotalCents} = useCart();
    const pathname = usePathname();
    const t = useTranslations('cart');

    if (count === 0 || pathname?.endsWith('/cart')) return null;

    return (
        <div aria-live="polite" className="sticky bottom-0 z-20 border-t border-hairline bg-canvas px-4 pt-3 dark:border-white/10 dark:bg-surface-dark" style={{paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))'}}>
            <Link href={`/r/${venueSlug}/t/${token}/cart`} className="btn-brand mx-auto !flex max-w-xl justify-between !px-4" aria-label={`${t('viewCart')}, ${count}, ${formatCents(subtotalCents, currency)}`}>
                <span className="flex items-center gap-3">
                    <span className="flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-sm" style={{backgroundColor: 'color-mix(in srgb, var(--brand-ink) 18%, transparent)'}}>{count}</span>
                    {t('viewCart')}
                </span>
                <span className="flex items-center gap-1.5">{formatCents(subtotalCents, currency)}<ChevronRight className="h-5 w-5" aria-hidden/></span>
            </Link>
        </div>
    );
}
