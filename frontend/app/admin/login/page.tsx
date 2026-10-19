'use client';

import {useState} from 'react';
import {ArrowRight, Check, Mail} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {AuthLayout} from '@/components/auth/AuthLayout';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function sendMagicLink(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setSending(true);
        try {
            const {error: authError} = await supabase.auth.signInWithOtp({email, options: {emailRedirectTo: `${window.location.origin}/admin`}});
            if (authError) setError(authError.message);
            else setSent(true);
        } catch {
            setError('We couldn’t send your sign-in link. Please try again.');
        } finally {
            setSending(false);
        }
    }

    return <AuthLayout>
        {sent ? <div role="status" aria-live="polite">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf4e2] text-[#5f773b] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]"><Check className="h-5 w-5"/></span>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.16em] text-[#657a3c] dark:text-[#c5ef7c]">Check your inbox</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.055em] text-[#191b19] dark:text-white">Your link is on its way.</h1>
            <p className="mt-3 text-sm leading-6 text-[#73756f] dark:text-gray-400">We sent a secure sign-in link to <strong className="font-semibold text-[#30322d] dark:text-gray-200">{email}</strong>. Follow it to open your workspace.</p>
            <button type="button" onClick={() => setSent(false)} className="mt-6 text-sm font-semibold text-[#586f37] underline decoration-[#a6b68a] underline-offset-4 hover:text-[#35451e] dark:text-[#c5ef7c] dark:hover:text-white">Use a different email</button>
        </div> : <>
            <div className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf4e2] text-[#5f773b] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]"><Mail className="h-5 w-5"/></div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#657a3c] dark:text-[#c5ef7c]">Owner & manager access</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.055em] text-[#191b19] dark:text-white">Welcome to DineFlow.</h1>
            <p className="mt-3 text-sm leading-6 text-[#73756f] dark:text-gray-400">Enter your work email and we’ll send you a secure sign-in link. New to DineFlow? You can create your venue after signing in.</p>
            <form onSubmit={sendMagicLink} className="mt-7 space-y-4">
                <div><label htmlFor="owner-email" className="mb-2 block text-xs font-semibold text-[#363832] dark:text-gray-200">Work email</label><input id="owner-email" type="email" required autoComplete="email" placeholder="you@restaurant.com" className="min-h-12 w-full rounded-lg border border-[#deded6] bg-white px-3.5 text-sm text-[#191b19] outline-none transition placeholder:text-[#a2a49d] focus:border-[#849b60] focus:ring-2 focus:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035] dark:text-white dark:placeholder:text-gray-500 dark:focus:border-[#c5ef7c]/60 dark:focus:ring-[#c5ef7c]/10" value={email} onChange={(e) => setEmail(e.target.value)}/></div>
                {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700 dark:border-red-400/20 dark:bg-red-400/5 dark:text-red-300">{error}</p>}
                <button type="submit" disabled={sending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white transition hover:bg-[#343832] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6c843f] disabled:cursor-wait disabled:opacity-60 dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">{sending ? 'Sending your link…' : 'Continue with email'}{!sending && <ArrowRight className="h-4 w-4"/>}</button>
            </form>
            <p className="mt-5 text-[11px] leading-5 text-[#85877f] dark:text-gray-500">By continuing, you’ll receive a one-time link by email. No password to remember.</p>
        </>}
    </AuthLayout>;
}
