'use client';

import {useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowRight, Eye, EyeOff, Utensils} from 'lucide-react';
import {useStaffLogin} from '@/hooks/useStaffLogin';

export default function StaffLoginPage() {
    const [email, setEmail] = useState('');
    const [pin, setPin] = useState('');
    const [showPin, setShowPin] = useState(false);
    const router = useRouter();
    const loginMutation = useStaffLogin();

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        try {
            await loginMutation.mutateAsync({email, pin});
            router.push('/admin');
        } catch {
            // The mutation exposes the error below.
        }
    }

    return <main className="flex min-h-screen items-center justify-center bg-[#010102] px-5 py-10 text-white">
        <div className="w-full max-w-md">
            <Link href="/" className="mx-auto mb-8 flex w-fit items-center gap-2 text-sm font-semibold"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#5e6ad2]"><Utensils className="h-4 w-4"/></span>DineFlow</Link>
            <section className="rounded-2xl border border-white/10 bg-[#111216] p-6 sm:p-8">
                <p className="text-sm font-medium text-[#aab1ff]">Team access</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Good to see you.</h1>
                <p className="mt-2 text-sm leading-6 text-gray-400">Sign in with the email and PIN your manager shared with you.</p>
                <form onSubmit={submit} className="mt-7 space-y-4">
                    <div><label htmlFor="staff-email" className="mb-2 block text-sm font-medium text-gray-200">Work email</label><input id="staff-email" type="email" required autoComplete="username" placeholder="you@restaurant.com" className="min-h-12 w-full rounded-lg border border-white/15 bg-[#010102] px-3.5 text-sm text-white placeholder:text-gray-500 focus:border-[#5e6ad2] focus:outline-none focus:ring-2 focus:ring-[#5e6ad2]/30" value={email} onChange={(e) => setEmail(e.target.value)}/></div>
                    <div><label htmlFor="staff-pin" className="mb-2 block text-sm font-medium text-gray-200">Team PIN</label><div className="relative"><input id="staff-pin" type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete="current-password" required maxLength={6} placeholder="4–6 digits" className="min-h-12 w-full rounded-lg border border-white/15 bg-[#010102] px-3.5 pr-12 text-base tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-gray-500 focus:border-[#5e6ad2] focus:outline-none focus:ring-2 focus:ring-[#5e6ad2]/30" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}/><button type="button" onClick={() => setShowPin((v) => !v)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 hover:bg-white/5 hover:text-white" aria-label={showPin ? 'Hide PIN' : 'Show PIN'}>{showPin ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div></div>
                    {loginMutation.error && <p role="alert" className="text-sm text-red-300">{(loginMutation.error as Error).message}</p>}
                    <button disabled={loginMutation.isPending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#5e6ad2] px-4 text-sm font-semibold text-white hover:bg-[#828fff] disabled:opacity-60">{loginMutation.isPending ? 'Signing in…' : 'Sign in'}{!loginMutation.isPending && <ArrowRight className="h-4 w-4"/>}</button>
                </form>
                <p className="mt-6 text-center text-xs text-gray-500">Need a PIN? Ask your manager to set one up for you.</p>
            </section>
            <Link href="/admin/login" className="mt-5 block text-center text-sm text-gray-400 hover:text-white">Owner or manager? Sign in with email</Link>
        </div>
    </main>;
}
