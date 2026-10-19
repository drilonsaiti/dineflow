'use client';

import Link from 'next/link';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft, ArrowRight, Check, ChefHat, QrCode, Store, Utensils} from 'lucide-react';
import {api} from '@/lib/api';

const STEPS = ['venue', 'category', 'table'] as const;
type Step = (typeof STEPS)[number];
const stepTitles = ['Your venue', 'Your menu', 'Your tables'];

export default function OnboardingPage() {
    const router = useRouter();
    const [step, setStep] = useState<Step>('venue');
    const [venueId, setVenueId] = useState<string | null>(null);
    const [venueName, setVenueName] = useState('');
    const [slug, setSlug] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const stepIndex = STEPS.indexOf(step);

    async function createVenue(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setCreating(true);
        setError(null);
        try {
            const venue = await api.post<{id: string}>('/venues', {name: venueName, slug: slug || undefined});
            setVenueId(venue.id);
            setStep('category');
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'We couldn’t create your venue. Please try again.');
        } finally {
            setCreating(false);
        }
    }

    function goToStep(nextStep: Step) {
        if (venueId || nextStep === 'venue') setStep(nextStep);
    }

    return <main className="mx-auto max-w-6xl px-5 py-8 text-[#191b19] dark:text-gray-100 sm:px-8 sm:py-12">
        <div className="mb-8 flex items-center justify-between gap-4"><Link href="/admin" className="inline-flex items-center gap-2 text-xs font-medium text-[#73756f] hover:text-[#191b19] dark:text-gray-400 dark:hover:text-white"><ArrowLeft className="h-3.5 w-3.5"/>Workspace</Link>{venueId && <Link href={`/admin/${venueId}/dashboard`} className="text-xs font-semibold text-[#5f773b] hover:text-[#35451e] dark:text-[#c5ef7c] dark:hover:text-white">Skip setup <ArrowRight className="ml-1 inline h-3.5 w-3.5"/></Link>}</div>
        <div className="grid gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
            <section className="lg:sticky lg:top-10 lg:self-start">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#191b19] text-[#c5ef7c] dark:bg-[#c5ef7c] dark:text-[#191b19]"><Utensils className="h-5 w-5"/></div>
                <p className="mt-7 text-[10px] font-bold uppercase tracking-[0.16em] text-[#657a3c] dark:text-[#c5ef7c]">A good place to begin</p>
                <h1 className="mt-2 max-w-md text-3xl font-semibold leading-tight tracking-[-0.055em] text-[#191b19] dark:text-white sm:text-4xl">Let’s set up your venue.</h1>
                <p className="mt-3 max-w-md text-sm leading-6 text-[#73756f] dark:text-gray-400">Add a few basics first. You can come back to your menu and tables whenever you’re ready.</p>
                <ol aria-label="Setup progress" className="mt-8 space-y-2">
                    {STEPS.map((item,index) => {
                        const active = item === step;
                        const complete = item === 'venue' && Boolean(venueId);
                        const Icon = item === 'venue' ? Store : item === 'category' ? ChefHat : QrCode;
                        return <li key={item}><button type="button" onClick={() => goToStep(item)} disabled={!venueId && index > 0} aria-current={active ? 'step' : undefined} className={`flex min-h-[58px] w-full items-center gap-3 rounded-xl border px-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-[#9ba881] bg-white dark:border-[#c5ef7c]/30 dark:bg-white/[0.04]' : 'border-transparent hover:bg-white/60 dark:hover:bg-white/[0.03]'}`}><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${active ? 'bg-[#edf4e2] text-[#5f773b] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]' : 'bg-[#eeeee9] text-[#73756f] dark:bg-white/[0.06] dark:text-gray-400'}`}>{complete ? <Check className="h-4 w-4"/> : <Icon className="h-4 w-4"/>}</span><span className="flex-1"><span className={`block text-xs font-semibold ${active ? 'text-[#191b19] dark:text-white' : 'text-[#73756f] dark:text-gray-400'}`}>{stepTitles[index]}</span><span className="mt-0.5 block text-[10px] text-[#85877f] dark:text-gray-500">{index === 0 ? 'Create your workspace' : index === 1 ? 'Add dishes and categories' : 'Connect your tables with QR'}</span></span><span className="font-mono text-[10px] text-[#92948b] dark:text-gray-600">0{index+1}</span></button></li>;
                    })}
                </ol>
                <div className="mt-6 rounded-xl border border-[#e5e4de] bg-white/60 p-4 dark:border-white/[0.08] dark:bg-white/[0.025]"><p className="text-xs font-semibold">No need to have everything ready</p><p className="mt-1.5 text-[11px] leading-5 text-[#73756f] dark:text-gray-400">You can skip ahead to the workspace and finish the setup later.</p></div>
            </section>

            <section className="rounded-2xl border border-[#e5e4de] bg-white p-5 shadow-[0_18px_50px_-40px_rgba(24,27,23,.32)] dark:border-white/[0.08] dark:bg-[#191b19] sm:p-8">
                <div className="mb-7 flex items-center justify-between border-b border-[#eeeee8] pb-5 dark:border-white/[0.08]"><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#85877f] dark:text-gray-500">Step 0{stepIndex+1} of 03</p><h2 className="mt-1.5 text-xl font-semibold tracking-[-0.04em] text-[#191b19] dark:text-white">{stepTitles[stepIndex]}</h2></div><div className="flex gap-1.5" aria-hidden>{STEPS.map((item,index)=><span key={item} className={`h-1.5 w-7 rounded-full ${index === stepIndex || (index === 0 && venueId) ? 'bg-[#7e9653] dark:bg-[#c5ef7c]' : 'bg-[#e6e6df] dark:bg-white/10'}`}/>)}</div></div>
                {step === 'venue' && <form onSubmit={createVenue} className="space-y-5">
                    <p className="mb-1 text-sm leading-6 text-[#73756f] dark:text-gray-400">Start with the name guests and your team will recognize.</p>
                    <div><label htmlFor="venue-name" className="mb-2 block text-xs font-semibold text-[#363832] dark:text-gray-200">Venue name</label><input id="venue-name" required autoFocus className="input min-h-12 rounded-lg" value={venueName} onChange={(e) => setVenueName(e.target.value)} placeholder="e.g. Juniper Kitchen"/></div>
                    <div><label htmlFor="venue-slug" className="mb-2 block text-xs font-semibold text-[#363832] dark:text-gray-200">Menu link <span className="font-normal text-[#85877f] dark:text-gray-500">· optional</span></label><div className="flex min-h-12 items-center overflow-hidden rounded-lg border border-[#deded6] bg-white focus-within:border-[#849b60] focus-within:ring-2 focus-within:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035]"><span className="hidden shrink-0 border-r border-[#eeeee8] px-3 text-[11px] text-[#85877f] dark:border-white/10 dark:text-gray-500 sm:block">/r/</span><input id="venue-slug" className="min-h-11 w-full min-w-0 border-0 bg-transparent px-3 text-sm text-[#191b19] outline-none placeholder:text-[#a2a49d] dark:text-gray-100 dark:placeholder:text-gray-500" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="juniper-kitchen"/></div><p className="mt-1.5 text-[10px] leading-5 text-[#85877f] dark:text-gray-500">Leave blank to create one from your venue name.</p></div>
                    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700 dark:border-red-400/20 dark:bg-red-400/5 dark:text-red-300">{error}</p>}
                    <button type="submit" disabled={creating} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white transition hover:bg-[#343832] disabled:cursor-wait disabled:opacity-60 dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">{creating ? 'Creating your venue…' : 'Create venue'}{!creating && <ArrowRight className="h-4 w-4"/>}</button>
                </form>}

                {step === 'category' && venueId && <div><p className="text-sm leading-6 text-[#73756f] dark:text-gray-400">Your venue is ready. Add a few menu categories and items, or continue setting up tables and come back to the menu later.</p><div className="mt-6 flex flex-col gap-3 sm:flex-row"><Link href={`/admin/${venueId}/menu`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white hover:bg-[#343832] dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">Open menu editor <ArrowRight className="h-4 w-4"/></Link><button type="button" onClick={() => setStep('table')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#deded6] px-4 text-sm font-semibold text-[#30322d] hover:bg-[#f7f6f2] dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/[0.04]">Set up tables <ArrowRight className="h-4 w-4"/></button></div><Link href={`/admin/${venueId}/dashboard`} className="mt-5 inline-block text-xs font-semibold text-[#657a3c] hover:underline dark:text-[#c5ef7c]">Go to workspace for now</Link></div>}

                {step === 'table' && venueId && <div><p className="text-sm leading-6 text-[#73756f] dark:text-gray-400">Create tables for your floor and print a QR code for each one. Guests can scan a code to open the menu for their table.</p><div className="mt-6 flex flex-col gap-3 sm:flex-row"><Link href={`/admin/${venueId}/tables`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white hover:bg-[#343832] dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">Open tables & QR <ArrowRight className="h-4 w-4"/></Link><button type="button" onClick={() => setStep('category')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#deded6] px-4 text-sm font-semibold text-[#30322d] hover:bg-[#f7f6f2] dark:border-white/15 dark:text-gray-200 dark:hover:bg-white/[0.04]"><ArrowLeft className="h-4 w-4"/>Back to menu</button></div><Link href={`/admin/${venueId}/dashboard`} className="mt-5 inline-block text-xs font-semibold text-[#657a3c] hover:underline dark:text-[#c5ef7c]">Finish setup and open workspace</Link></div>}
            </section>
        </div>
    </main>;
}
