'use client';

import {useState} from 'react';
import Link from 'next/link';
import {ArrowRight, Check, ChefHat, ClipboardList, Utensils} from 'lucide-react';
import {supabase} from '@/lib/supabase';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function sendMagicLink(e: React.FormEvent) {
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

    return <main className="flex min-h-screen bg-[#010102] text-white">
        <section className="relative hidden flex-1 flex-col justify-between border-r border-white/10 p-10 lg:flex xl:p-14">
            <Link href="/" className="flex w-fit items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#5e6ad2]"><Utensils className="h-5 w-5"/></span><span className="font-display text-lg font-semibold">DineFlow</span></Link>
            <div className="mx-auto w-full max-w-xl">
                <p className="text-sm font-medium text-[#aab1ff]">A calmer service starts here</p>
                <h1 className="mt-4 max-w-lg text-5xl font-semibold leading-tight tracking-[-0.04em] text-white">Everything your team needs to run service.</h1>
                <p className="mt-5 max-w-md text-base leading-7 text-gray-400">Orders, tables and your menu, together in one easy workspace.</p>
                <div className="mt-10 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-white/10 bg-[#111216] p-4"><ClipboardList className="h-5 w-5 text-[#828fff]"/><p className="mt-4 text-sm font-medium">Stay on top of orders</p><p className="mt-1 text-xs leading-5 text-gray-400">See what needs attention at a glance.</p></div>
                    <div className="rounded-xl border border-white/10 bg-[#111216] p-4"><ChefHat className="h-5 w-5 text-[#828fff]"/><p className="mt-4 text-sm font-medium">Keep the menu fresh</p><p className="mt-1 text-xs leading-5 text-gray-400">Make quick changes as service moves.</p></div>
                </div>
            </div>
            <p className="text-xs text-gray-500">Made for smooth, welcoming service.</p>
        </section>
        <section className="flex w-full items-center justify-center px-5 py-10 lg:w-[480px] lg:flex-none xl:w-[540px]">
            <div className="w-full max-w-sm">
                <Link href="/" className="mb-10 flex items-center gap-2 text-sm font-semibold text-white lg:hidden"><Utensils className="h-5 w-5 text-[#828fff]"/>DineFlow</Link>
                <p className="text-sm font-medium text-[#aab1ff]">Welcome back</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-white">Sign in to your workspace</h2>
                <p className="mt-2 text-sm leading-6 text-gray-400">We’ll email you a secure link. New here? It also creates your account.</p>
                {sent ? <div role="status" className="mt-7 rounded-xl border border-[#27a644]/30 bg-[#27a644]/10 p-4"><div className="flex items-center gap-2 font-medium text-white"><Check className="h-5 w-5 text-[#27a644]"/>Check your inbox</div><p className="mt-2 text-sm leading-6 text-gray-300">Your sign-in link is on its way to <strong className="font-medium text-white">{email}</strong>.</p><button onClick={() => setSent(false)} className="mt-3 text-sm text-[#aab1ff] hover:text-white">Use a different email</button></div> : <form onSubmit={sendMagicLink} className="mt-7 space-y-4">
                    <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-gray-200">Work email</label><input id="email" type="email" required autoComplete="email" placeholder="you@restaurant.com" className="min-h-12 w-full rounded-lg border border-white/15 bg-[#111216] px-3.5 text-sm text-white placeholder:text-gray-500 focus:border-[#5e6ad2] focus:outline-none focus:ring-2 focus:ring-[#5e6ad2]/30" value={email} onChange={(e) => setEmail(e.target.value)}/></div>
                    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                    <button type="submit" disabled={sending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#5e6ad2] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#828fff] disabled:cursor-wait disabled:opacity-60">{sending ? 'Sending link…' : 'Continue with email'}{!sending && <ArrowRight className="h-4 w-4"/>}</button>
                </form>}
                <div className="my-7 flex items-center gap-3 text-xs text-gray-500"><span className="h-px flex-1 bg-white/10"/>TEAM ACCESS<span className="h-px flex-1 bg-white/10"/></div>
                <Link href="/staff-login" className="flex min-h-12 items-center justify-between rounded-lg border border-white/10 bg-[#111216] px-4 text-sm text-gray-200 transition-colors hover:border-white/20 hover:bg-[#191a1f]">Staff member? Sign in with your PIN<ArrowRight className="h-4 w-4 text-gray-400"/></Link>
            </div>
        </section>
    </main>;
}
