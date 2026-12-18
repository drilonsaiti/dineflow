'use client';

import {supabase} from '@/lib/supabase';
import {api} from '@/lib/api';
import {useState} from 'react';
import {ArrowRight, Eye, EyeOff, KeyRound} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useStaffLogin} from '@/hooks/useStaffLogin';
import {AuthLayout} from '@/components/auth/AuthLayout';

export default function StaffLoginPage() {
    const [recovering, setRecovering] = useState(false);
    const [code, setCode] = useState('');
    const [message, setMessage] = useState('');
    const [email, setEmail] = useState('');
    const [pin, setPin] = useState('');
    const [showPin, setShowPin] = useState(false);
    const router = useRouter();
    const loginMutation = useStaffLogin();

    async function submit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        try {
            if (recovering) {
                await api.post('/auth/staff-login/enroll', {email, pin, code});
                setRecovering(false);
                setMessage('PIN updated. Sign in with your new PIN.');
                return;
            }
            await loginMutation.mutateAsync({email, pin});
            router.push('/admin');
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Sign-in failed.');
            // The mutation exposes its error below.
        }
    }

    return <AuthLayout footerHref="/admin/login" footerLabel="Owner or manager sign in">
        <div className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf4e2] text-[#5f773b] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]"><KeyRound className="h-5 w-5"/></div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#657a3c] dark:text-[#c5ef7c]">Team access</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.055em] text-[#191b19] dark:text-white">Good to see you.</h1>
        <p className="mt-3 text-sm leading-6 text-[#73756f] dark:text-gray-400">Sign in with your work email and personal PIN.</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
            <div><label htmlFor="staff-email" className="mb-2 block text-xs font-semibold text-[#363832] dark:text-gray-200">Work email</label><input id="staff-email" type="email" required autoComplete="username" placeholder="you@restaurant.com" className="min-h-12 w-full rounded-lg border border-[#deded6] bg-white px-3.5 text-sm text-[#191b19] outline-none transition placeholder:text-[#a2a49d] focus:border-[#849b60] focus:ring-2 focus:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035] dark:text-white dark:placeholder:text-gray-500 dark:focus:border-[#c5ef7c]/60 dark:focus:ring-[#c5ef7c]/10" value={email} onChange={(e) => setEmail(e.target.value)}/></div>
            <div><label htmlFor="staff-pin" className="mb-2 block text-xs font-semibold text-[#363832] dark:text-gray-200">Team PIN</label><div className="relative"><input id="staff-pin" type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete="current-password" required minLength={4} maxLength={6} pattern="[0-9]{4,6}" placeholder="4–6 digits" className="min-h-12 w-full rounded-lg border border-[#deded6] bg-white px-3.5 pr-12 text-base tracking-[0.35em] text-[#191b19] outline-none transition placeholder:tracking-normal placeholder:text-[#a2a49d] focus:border-[#849b60] focus:ring-2 focus:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035] dark:text-white dark:placeholder:text-gray-500 dark:focus:border-[#c5ef7c]/60 dark:focus:ring-[#c5ef7c]/10" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}/><button type="button" onClick={() => setShowPin((value) => !value)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-[#73756f] hover:bg-[#f3f2ed] hover:text-[#191b19] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#6c843f] dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white" aria-label={showPin ? 'Hide PIN' : 'Show PIN'}>{showPin ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div></div>
            {loginMutation.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700 dark:border-red-400/20 dark:bg-red-400/5 dark:text-red-300">{(loginMutation.error as Error).message}</p>}
            <button type="submit" disabled={loginMutation.isPending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white transition hover:bg-[#343832] disabled:cursor-wait disabled:opacity-60 dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">{loginMutation.isPending ? 'Signing in…' : 'Sign in'}{!loginMutation.isPending && <ArrowRight className="h-4 w-4"/>}</button>
            {recovering && <label className="block">Email verification code<input className="input" value={code} onChange={e=>setCode(e.target.value)} required inputMode="numeric" autoComplete="one-time-code" spellCheck={false}/></label>}
        </form>
        <button className="min-h-11 underline" type="button" onClick={async () => {
            if (!email) {setMessage('Enter your work email first.'); return;}
            const {error} = await supabase.auth.signInWithOtp({email, options:{shouldCreateUser:false}});
            setRecovering(!error);
            setMessage(error ? error.message : 'Enter the code from your email and a new 6-digit PIN, then submit.');
        }}>Set or recover PIN by email</button>
        <p role="status">{message}</p>
        <p className="mt-5 text-[11px] leading-5 text-[#85877f] dark:text-gray-500">Need a PIN? Ask your manager to add you to the venue team.</p>
    </AuthLayout>;
}
