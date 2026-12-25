'use client';

import {api} from '@/lib/api';

import {use, useEffect, useState, type ReactNode} from 'react';
import {
    useCreateCheckoutSession,
    useCreatePortalSession,
    useUpdateVenueSettings,
    useVenueSettings,
} from '@/hooks/useVenueSettings';
import {Checkbox} from '@/components/ui/Checkbox';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/Select';
import {useToast} from '@/components/ui/Toast';
import {PageHeader, PageLoading} from '@/components/PageHeader';
import {RequireOwnerOrManager} from "@/components/RequireOwnerOrManager";
import {AVAILABLE_LANGUAGES} from "@/lib/languages";
import {Check, Image as ImageIcon, LocateFixed} from 'lucide-react';

export default function VenueSettingsPage({params}: { params: Promise<{ venueId: string }> }) {
    const {venueId} = use(params);
    const {data: venue, isLoading} = useVenueSettings(venueId);
    const updateMutation = useUpdateVenueSettings(venueId);
    const checkoutMutation = useCreateCheckoutSession(venueId);
    const portalMutation = useCreatePortalSession(venueId);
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

    // Seed local form state once the query resolves — a form needs editable
    // local state distinct from server cache, so this doesn't collapse into
    // "just read venue.* directly" the way a read-only display would.
    useEffect(() => {
        if (!venue) return;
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
            if (!res.ok) throw new Error((await res.json()).message ?? 'Upload failed');
            const {url} = await res.json();
            setLogoUrl(url);
            showToast('Logo uploaded. Save settings to use it.', 'success');
        } catch (err: any) {
            showToast(err.message ?? 'Upload failed', 'error');
        } finally {
            setUploadingLogo(false);
        }
    }

    async function save(e: React.FormEvent) {
        e.preventDefault();
        try {
            await updateMutation.mutateAsync({
                staffAlertWebhookUrl: webhookUrl || undefined,
                lateOrderThresholdMinutes: thresholdMinutes,
                type,
                logoUrl: logoUrl || undefined,
                brandColor,
                currency,
                timezone,
                taxRatePercent: taxRatePercent ? Number(taxRatePercent) : undefined,
                taxInclusive,
                latitude: latitude ? Number(latitude) : undefined,
                longitude: longitude ? Number(longitude) : undefined,
                supportedLanguages
            });
            showToast('Settings saved', 'success');
        } catch (err: any) {
            showToast(err.message ?? 'Failed to save settings', 'error');
        }
    }

    async function upgrade(plan: 'PRO' | 'BUSINESS') {
        try {
            const {url} = await checkoutMutation.mutateAsync(plan);
            window.location.href = url;
        } catch (err: any) {
            showToast(err.message ?? 'Failed to start checkout', 'error');
        }
    }

    async function manageBilling() {
        try {
            const {url} = await portalMutation.mutateAsync();
            window.location.href = url;
        } catch (err: any) {
            showToast(err.message ?? 'Failed to open billing portal', 'error');
        }
    }

    async function issuePrinterCredential() {
        try {
            const result = await api.post<{token: string}>(`/venues/${venueId}/printer-agent`);
            setPrinterCredential(result.token);
            setPrinterMessage('Paste this key into the printer program on your computer. It is shown only once.');
        } catch { setPrinterMessage('Could not create a printer key. Try again.'); }
    }

    async function disconnectPrinter() {
        try {
            await api.delete(`/venues/${venueId}/printer-agent`);
            setPrinterCredential('');
            setPrinterMessage('Printer disconnected.');
        } catch { setPrinterMessage('Could not disconnect the printer. Try again.'); }
    }

    if (isLoading) return <PageLoading label="Loading settings"/>;

    return (
        <RequireOwnerOrManager venueId={venueId}>
            <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
                <PageHeader title="Settings"/>
                <form onSubmit={save} className="space-y-5">
                    <Section title="Guest menu" text="How the menu looks on your guests’ phones.">
                        <div>
                            <p className="field-label">Logo</p>
                            <div className="flex items-center gap-4">
                                {logoUrl
                                    ? <img src={logoUrl} alt="Your logo" className="h-16 w-16 rounded-lg border border-hairline bg-white object-contain p-1 dark:border-white/15"/>
                                    : <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-muted-soft/60 text-muted-soft"><ImageIcon className="h-5 w-5" aria-hidden/></span>}
                                <label className={`btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-primary ${uploadingLogo ? 'opacity-50' : ''}`}>
                                    {uploadingLogo ? 'Uploading…' : logoUrl ? 'Change logo' : 'Upload logo'}
                                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploadingLogo} onChange={handleLogoUpload}/>
                                </label>
                            </div>
                        </div>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="brand-color" className="field-label">Brand color</label>
                                <div className="flex items-center gap-3">
                                    <input id="brand-color" type="color" className="h-11 w-16 cursor-pointer rounded-lg border border-hairline bg-canvas p-1 dark:border-white/15 dark:bg-transparent" value={brandColor} onChange={(e) => setBrandColor(e.target.value)}/>
                                    <span className="font-mono text-sm text-muted">{brandColor}</span>
                                </div>
                                <p className="field-hint">Used for buttons on the menu.</p>
                            </div>
                            <div>
                                <label htmlFor="currency" className="field-label">Currency</label>
                                <Select value={currency} onValueChange={setCurrency}>
                                    <SelectTrigger id="currency"><SelectValue/></SelectTrigger>
                                    <SelectContent>{['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'MKD'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <fieldset>
                            <legend className="field-label">Menu languages</legend>
                            <p className="-mt-1 text-sm text-muted">Guests always see your original menu text. Choose more languages here, then add the translations to each dish.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {AVAILABLE_LANGUAGES.map((lang) => {
                                    const checked = supportedLanguages.includes(lang.code);
                                    return <button key={lang.code} type="button" aria-pressed={checked}
                                        onClick={() => setSupportedLanguages((prev) => checked ? prev.filter((c) => c !== lang.code) : [...prev, lang.code])}
                                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors ${checked ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-hairline text-ink hover:bg-surface-soft dark:border-white/15 dark:text-white dark:hover:bg-white/5'}`}>{checked && <Check className="h-4 w-4" aria-hidden/>}{lang.label}</button>;
                                })}
                            </div>
                        </fieldset>
                    </Section>

                    <Section title="Tax and location" text="Used on bills, reports and for opening hours.">
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="tax-rate" className="field-label">Tax rate <span className="font-normal text-muted">(optional)</span></label>
                                <div className="relative"><input id="tax-rate" type="number" inputMode="decimal" min={0} step={1} className="input pr-9" value={taxRatePercent} onChange={(e) => setTaxRatePercent(e.target.value)}/><span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">%</span></div>
                                <label className="mt-1.5 flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm text-ink dark:text-white">
                                    <Checkbox checked={taxInclusive} onCheckedChange={(c) => setTaxInclusive(c === true)}/>Menu prices include tax
                                </label>
                            </div>
                            <div>
                                <label htmlFor="timezone" className="field-label">Time zone</label>
                                <input id="timezone" list="timezones" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Europe/Skopje"/>
                                <datalist id="timezones">{timeZones().map(zone => <option key={zone} value={zone}/>)}</datalist>
                            </div>
                        </div>
                        <fieldset>
                            <legend className="field-label">Venue location <span className="font-normal text-muted">(optional)</span></legend>
                            <p className="-mt-1 text-sm text-muted">Marks orders placed far away from the venue so staff can check them. It never blocks an order.</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                                <input aria-label="Latitude" inputMode="decimal" placeholder="Latitude" className="input" value={latitude} onChange={(e) => setLatitude(e.target.value)}/>
                                <input aria-label="Longitude" inputMode="decimal" placeholder="Longitude" className="input" value={longitude} onChange={(e) => setLongitude(e.target.value)}/>
                                <button type="button" className="btn-secondary" onClick={() => navigator.geolocation.getCurrentPosition((p) => {
                                    setLatitude(p.coords.latitude.toString());
                                    setLongitude(p.coords.longitude.toString());
                                }, () => showToast('Your browser did not share a location', 'error'))}><LocateFixed className="h-4 w-4" aria-hidden/>Use my location</button>
                            </div>
                        </fieldset>
                    </Section>

                    <Section title="Service" text="When an order counts as late, and who hears about it.">
                        <div>
                            <label htmlFor="late-after" className="field-label">Orders are late after</label>
                            <div className="flex items-center gap-3"><input id="late-after" type="number" inputMode="numeric" min={1} className="input !w-24" value={thresholdMinutes} onChange={(e) => setThresholdMinutes(Number(e.target.value))}/><span className="text-sm text-muted">minutes</span></div>
                        </div>
                        <div>
                            <label htmlFor="webhook" className="field-label">Slack alerts <span className="font-normal text-muted">(optional)</span></label>
                            <input id="webhook" type="url" className="input" placeholder="https://hooks.slack.com/services/…" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)}/>
                            <p className="field-hint">Paste a Slack “incoming webhook” address to get a message when an order or a table request is late.</p>
                        </div>
                        <div>
                            <h3 className="text-sm font-medium">Kitchen printer</h3>
                            <p className="mt-0.5 text-sm text-muted">Connects the DineFlow printer program on your computer to this venue.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <button type="button" className="btn-secondary" onClick={issuePrinterCredential}>Create printer key</button>
                                <button type="button" className="btn-ghost" onClick={disconnectPrinter}>Disconnect printer</button>
                            </div>
                            <p role="status" className="mt-2 text-sm text-ink empty:hidden dark:text-white">{printerMessage}</p>
                            {printerCredential && <input className="input mt-2 font-mono" aria-label="Printer key" readOnly onFocus={e => e.target.select()} value={printerCredential}/>}
                        </div>
                    </Section>

                    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex border-t border-hairline bg-canvas px-4 py-3 dark:border-white/10 dark:bg-surface-dark-elevated sm:mx-0 sm:justify-end sm:rounded-xl sm:border sm:px-5 lg:bottom-4">
                        <button type="submit" disabled={updateMutation.isPending} className="btn-primary w-full sm:w-auto">{updateMutation.isPending ? 'Saving…' : 'Save settings'}</button>
                    </div>
                </form>

                <Section title="Plan and billing" text="The free plan covers 10 tables and 30 days of analytics.">
                    <div className="flex flex-wrap gap-3">
                        <button onClick={() => upgrade('PRO')} disabled={checkoutMutation.isPending} className="btn-primary">Upgrade to Pro</button>
                        <button onClick={manageBilling} disabled={portalMutation.isPending} className="btn-secondary">Manage billing</button>
                    </div>
                </Section>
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
