'use client';

import {api, errorText} from '@/lib/api';

import {use, useEffect, useRef, useState, type ReactNode} from 'react';
import {
    useCreateCheckoutSession,
    useCreatePortalSession,
    useUpdateVenueSettings,
    useVenueSettings,
} from '@/hooks/useVenueSettings';
import {Checkbox} from '@/components/ui/Checkbox';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useMyMembership} from '@/hooks/useVenues';
import {useToast} from '@/components/ui/Toast';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";
import {AVAILABLE_LANGUAGES, useLanguageNames} from "@/lib/languages";
import {Check, Image as ImageIcon, LocateFixed} from 'lucide-react';
import {useTranslations} from 'next-intl';

export default function VenueSettingsPage({params}: { params: Promise<{ venueId: string }> }) {
    const t = useTranslations('settings');
    const tc = useTranslations('common');
    const {venueId} = use(params);
    const {data: membership} = useMyMembership(venueId);
    const [backFromPayment, setBackFromPayment] = useState(false);
    const {data: venue, isLoading} = useVenueSettings(venueId, backFromPayment);
    const updateMutation = useUpdateVenueSettings(venueId);
    const checkoutMutation = useCreateCheckoutSession(venueId);
    const portalMutation = useCreatePortalSession(venueId);
    const languageName = useLanguageNames();
    const showToast = useToast();

    const [webhookUrl, setWebhookUrl] = useState('');
    const [thresholdMinutes, setThresholdMinutes] = useState(10);
    const [type, setType] = useState('restaurant');
    const [logoUrl, setLogoUrl] = useState('');
    const [brandColor, setBrandColor] = useState('#111111');
    const [currency, setCurrency] = useState('USD');
    const [timezone, setTimezone] = useState('UTC');
    const [taxRatePercent, setTaxRatePercent] = useState('');
    const [taxInclusive, setTaxInclusive] = useState(true);
    const [printerCredential, setPrinterCredential] = useState('');
    const [printerMessage, setPrinterMessage] = useState('');
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [supportedLanguages, setSupportedLanguages] = useState<string[]>([]);
    const [dailyReport, setDailyReport] = useState(false);
    const [wifiName, setWifiName] = useState('');
    const [wifiPassword, setWifiPassword] = useState('');
    const [reviewUrl, setReviewUrl] = useState('');
    const touched = useRef(false);
    const touch = () => {touched.current = true;};

    // Stripe sends people back before it has told the server about the payment.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get('billing') !== 'success') return;
        setBackFromPayment(true);
        window.history.replaceState(null, '', window.location.pathname); // a reload later on should not ask again
        const giveUp = setTimeout(() => setBackFromPayment(false), 60_000);
        return () => clearTimeout(giveUp);
    }, []);

    // Seed local form state once the query resolves — a form needs editable
    // local state distinct from server cache, so this doesn't collapse into
    // "just read venue.* directly" the way a read-only display would.
    // Newer data does not replace what someone is typing.
    useEffect(() => {
        if (!venue || touched.current) return;
        setWebhookUrl(venue.staffAlertWebhookUrl ?? '');
        setThresholdMinutes(venue.lateOrderThresholdMinutes ?? 10);
        setType(venue.type ?? 'restaurant');
        setLogoUrl(venue.logoUrl ?? '');
        setBrandColor(venue.brandColor ?? '#111111');
        setCurrency(venue.currency ?? 'USD');
        setTimezone(venue.timezone ?? 'UTC');
        setTaxRatePercent(venue.taxRatePercent?.toString() ?? '');
        setTaxInclusive(venue.taxInclusive ?? true);
        setLatitude(venue.latitude?.toString() ?? '');
        setLongitude(venue.longitude?.toString() ?? '');
        setSupportedLanguages(venue.supportedLanguages ?? []);
        setDailyReport(venue.dailyReport ?? false);
        setWifiName(venue.wifiName ?? '');
        setWifiPassword(venue.wifiPassword ?? '');
        setReviewUrl(venue.reviewUrl ?? '');
    }, [venue]);

    async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingLogo(true);
        try {
            const token = await (await import('@/lib/supabase')).getAccessToken();
            const formData = new FormData();
            formData.append('file', file);
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/venues/${venueId}/uploads/image`, {
                method: 'POST',
                headers: {Authorization: `Bearer ${token}`},
                body: formData,
            });
            if (!res.ok) throw new Error(errorText(await res.json().catch(() => ({})), res.status));
            const {url} = await res.json();
            setLogoUrl(url);
            showToast(t('logoReady'), 'success');
        } catch (err: any) {
            showToast(err.message ?? t('uploadFailed'), 'error');
        } finally {
            setUploadingLogo(false);
        }
    }

    async function save(e: React.FormEvent) {
        e.preventDefault();
        // An empty field is sent as null, which clears it.
        const number = (text: string) => text.trim() ? Number(text.trim().replace(',', '.')) : null;
        try {
            await updateMutation.mutateAsync({
                staffAlertWebhookUrl: webhookUrl.trim() || null,
                lateOrderThresholdMinutes: thresholdMinutes,
                type,
                logoUrl: logoUrl || undefined,
                brandColor,
                currency,
                timezone,
                taxRatePercent: number(taxRatePercent),
                taxInclusive,
                latitude: number(latitude),
                longitude: number(longitude),
                supportedLanguages,
                dailyReport,
                wifiName: wifiName.trim() || null,
                wifiPassword: wifiName.trim() && wifiPassword ? wifiPassword : null,
                reviewUrl: reviewUrl.trim() || null,
            });
            touched.current = false;
            showToast(t('saved'), 'success');
        } catch (err: any) {
            showToast(err.message ?? t('saveFailed'), 'error');
        }
    }

    async function upgrade(plan: 'PRO' | 'BUSINESS') {
        try {
            const {url} = await checkoutMutation.mutateAsync(plan);
            window.location.href = url;
        } catch (err: any) {
            showToast(err.message ?? t('checkoutFailed'), 'error');
        }
    }

    async function manageBilling() {
        try {
            const {url} = await portalMutation.mutateAsync();
            window.location.href = url;
        } catch (err: any) {
            showToast(err.message ?? t('portalFailed'), 'error');
        }
    }

    async function issuePrinterCredential() {
        try {
            const result = await api.post<{token: string}>(`/venues/${venueId}/printer-agent`);
            setPrinterCredential(result.token);
            setPrinterMessage(t('printerKeyText'));
        } catch { setPrinterMessage(t('printerKeyFailed')); }
    }

    async function disconnectPrinter() {
        try {
            await api.delete(`/venues/${venueId}/printer-agent`);
            setPrinterCredential('');
            setPrinterMessage(t('printerOff'));
        } catch { setPrinterMessage(t('printerOffFailed')); }
    }

    if (isLoading) return <PageLoading label={t('loadingSettings')}/>;
    const free = venue?.plan === 'FREE';
    const confirmingPayment = backFromPayment && free;

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader title={t('title')}/>
                <form onSubmit={save} onChange={touch} onClick={touch} className="space-y-5">
                    <Section title={t('guestMenu')} text={t('guestMenuText')}>
                        <div>
                            <p className="field-label">{t('logo')}</p>
                            <div className="flex items-center gap-4">
                                {logoUrl
                                    ? <img src={logoUrl} alt={t('yourLogo')} className="h-16 w-16 rounded-lg border border-hairline bg-white object-contain p-1 dark:border-white/15"/>
                                    : <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-muted-soft/60 text-muted-soft"><ImageIcon className="h-5 w-5" aria-hidden/></span>}
                                <label className={`btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-primary ${uploadingLogo ? 'opacity-50' : ''}`}>
                                    {uploadingLogo ? t('uploading') : logoUrl ? t('changeLogo') : t('uploadLogo')}
                                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploadingLogo} onChange={handleLogoUpload}/>
                                </label>
                            </div>
                        </div>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="brand-color" className="field-label">{t('brandColor')}</label>
                                <div className="flex items-center gap-3">
                                    <input id="brand-color" type="color" className="h-11 w-16 cursor-pointer rounded-lg border border-hairline bg-canvas p-1 dark:border-white/15 dark:bg-transparent" value={brandColor} onChange={(e) => setBrandColor(e.target.value)}/>
                                    <span className="font-mono text-sm text-muted">{brandColor}</span>
                                </div>
                                <p className="field-hint">{t('brandColorText')}</p>
                            </div>
                            <div>
                                <label htmlFor="currency" className="field-label">{t('currency')}</label>
                                <Select value={currency} onValueChange={setCurrency}>
                                    <SelectTrigger id="currency"><SelectValue/></SelectTrigger>
                                    <SelectContent>{['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'MKD'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <fieldset>
                            <legend className="field-label">{t('menuLanguages')}</legend>
                            <p className="-mt-1 text-sm text-muted">{t('menuLanguagesText')}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {AVAILABLE_LANGUAGES.map((lang) => {
                                    const checked = supportedLanguages.includes(lang.code);
                                    return <button key={lang.code} type="button" aria-pressed={checked}
                                        onClick={() => setSupportedLanguages((prev) => checked ? prev.filter((c) => c !== lang.code) : [...prev, lang.code])}
                                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors ${checked ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-hairline text-ink hover:bg-surface-soft dark:border-white/15 dark:text-white dark:hover:bg-white/5'}`}>{checked && <Check className="h-4 w-4" aria-hidden/>}{languageName(lang.code)}</button>;
                                })}
                            </div>
                        </fieldset>
                    </Section>

                    <Section title={t('taxLocation')} text={t('taxLocationText')}>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="tax-rate" className="field-label">{t('taxRate')} <span className="font-normal text-muted">{tc('optional')}</span></label>
                                <div className="relative"><input id="tax-rate" type="number" inputMode="decimal" min={0} max={100} step="any" className="input pr-9" value={taxRatePercent} onChange={(e) => setTaxRatePercent(e.target.value)}/><span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">%</span></div>
                                <label className="mt-1.5 flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-ink dark:text-white">
                                    <Checkbox checked={taxInclusive} onCheckedChange={(c) => setTaxInclusive(c === true)}/>{t('taxIncluded')}
                                </label>
                            </div>
                            <div>
                                <label htmlFor="timezone" className="field-label">{t('timeZone')}</label>
                                <input id="timezone" list="timezones" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Europe/Skopje"/>
                                <datalist id="timezones">{timeZones().map(zone => <option key={zone} value={zone}/>)}</datalist>
                            </div>
                        </div>
                        <fieldset>
                            <legend className="field-label">{t('location')} <span className="font-normal text-muted">{tc('optional')}</span></legend>
                            <p className="-mt-1 text-sm text-muted">{t('locationText')}</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                                <input aria-label={t('latitude')} inputMode="decimal" placeholder={t('latitude')} className="input" value={latitude} onChange={(e) => setLatitude(e.target.value)}/>
                                <input aria-label={t('longitude')} inputMode="decimal" placeholder={t('longitude')} className="input" value={longitude} onChange={(e) => setLongitude(e.target.value)}/>
                                <button type="button" className="btn-secondary" onClick={() => navigator.geolocation.getCurrentPosition((p) => {
                                    setLatitude(p.coords.latitude.toString());
                                    setLongitude(p.coords.longitude.toString());
                                }, () => showToast(t('noLocation'), 'error'))}><LocateFixed className="h-4 w-4" aria-hidden/>{t('useMyLocation')}</button>
                            </div>
                        </fieldset>
                    </Section>

                    <Section title={t('forGuests')} text={t('forGuestsText')}>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="wifi-name" className="field-label">{t('wifiName')} <span className="font-normal text-muted">{tc('optional')}</span></label>
                                <input id="wifi-name" className="input" maxLength={64} autoComplete="off" value={wifiName} onChange={(e) => setWifiName(e.target.value)}/>
                            </div>
                            <div>
                                <label htmlFor="wifi-password" className="field-label">{t('wifiPassword')}</label>
                                <input id="wifi-password" className="input" maxLength={64} autoComplete="off" disabled={!wifiName.trim()} value={wifiPassword} onChange={(e) => setWifiPassword(e.target.value)}/>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="review-url" className="field-label">{t('reviewPage')} <span className="font-normal text-muted">{tc('optional')}</span></label>
                            <input id="review-url" type="url" className="input" placeholder="https://g.page/r/…/review" value={reviewUrl} onChange={(e) => setReviewUrl(e.target.value)}/>
                            <p className="field-hint">{t('reviewPageText')}</p>
                        </div>
                    </Section>

                    <Section title={t('service')} text={t('serviceText')}>
                        <div>
                            <label htmlFor="late-after" className="field-label">{t('lateAfter')}</label>
                            <div className="flex items-center gap-3"><input id="late-after" type="number" inputMode="numeric" min={1} className="input !w-24" value={thresholdMinutes} onChange={(e) => setThresholdMinutes(Number(e.target.value))}/><span className="text-sm text-muted">{t('minutes')}</span></div>
                        </div>
                        <div>
                            <label htmlFor="webhook" className="field-label">{t('slack')} <span className="font-normal text-muted">{tc('optional')}</span></label>
                            <input id="webhook" type="url" className="input" placeholder="https://hooks.slack.com/services/…" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)}/>
                            <p className="field-hint">{t('slackText')}</p>
                        </div>
                        <div>
                            <label className="flex min-h-11 cursor-pointer select-none items-center gap-2.5 font-medium text-ink dark:text-white">
                                <Checkbox checked={dailyReport} onCheckedChange={(c) => setDailyReport(c === true)}/>{t('dailyReport')}
                            </label>
                            <p className="text-sm text-muted sm:pl-[30px]">{t('dailyReportText')}</p>
                        </div>
                        <div>
                            <h3 className="text-sm font-medium">{t('kitchenPrinter')}</h3>
                            <p className="mt-0.5 text-sm text-muted">{t('kitchenPrinterText')}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <button type="button" className="btn-secondary" onClick={issuePrinterCredential}>{t('createKey')}</button>
                                <button type="button" className="btn-ghost" onClick={disconnectPrinter}>{t('disconnect')}</button>
                            </div>
                            <p role="status" className="mt-2 text-sm text-ink empty:hidden dark:text-white">{printerMessage}</p>
                            {printerCredential && <input className="input mt-2 font-mono" aria-label={t('printerKey')} readOnly onFocus={e => e.target.select()} value={printerCredential}/>}
                        </div>
                    </Section>

                    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex border-t border-hairline bg-canvas px-4 py-3 dark:border-white/10 dark:bg-surface-dark-elevated sm:mx-0 sm:justify-end sm:rounded-xl sm:border sm:px-5 lg:bottom-4">
                        <button type="submit" disabled={updateMutation.isPending} className="btn-primary w-full sm:w-auto">{updateMutation.isPending ? tc('saving') : t('saveSettings')}</button>
                    </div>
                </form>

                {venue && <Section title={t('billing')} text={t(free ? 'planFree' : 'planPaid', {plan: venue.plan === 'BUSINESS' ? 'Business' : 'Pro', tables: venue.maxTables, days: venue.analyticsHistoryDays})}>
                    {confirmingPayment && <p role="status" className="text-sm text-ink dark:text-white">{t('confirmingPayment')}</p>}
                    {venue.subscriptionStatus === 'PAST_DUE' && <p role="alert" className="text-sm text-error dark:text-[#ffaba1]">{t('paymentDue')}</p>}
                    {membership?.role === 'OWNER'
                        ? <div className="flex flex-wrap gap-3">
                            {free && !confirmingPayment && <button onClick={() => upgrade('PRO')} disabled={checkoutMutation.isPending} className="btn-primary">{t('upgradePro')}</button>}
                            <button onClick={manageBilling} disabled={portalMutation.isPending} className={free ? 'btn-secondary' : 'btn-primary'}>{t('manageBilling')}</button>
                        </div>
                        : <p className="text-sm text-muted">{t('ownerBills')}</p>}
                </Section>}
            </div>
        </RequireOwnerOrManager>
    );
}

/** Title on the left, fields on the right; stacked on phones. */
function Section({title, text, children}: {title: string; text: string; children: ReactNode}) {
    return <section className="card grid gap-5 !p-4 sm:!p-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <div><h2 className="text-lg">{title}</h2><p className="mt-1 text-sm text-muted">{text}</p></div>
        <div className="space-y-6">{children}</div>
    </section>;
}

function timeZones(): string[] {
    return typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
}
