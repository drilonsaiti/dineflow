'use client';

import {supabase} from '@/lib/supabase';
import {api} from '@/lib/api';
import {useState} from 'react';
import {ArrowRight, Eye, EyeOff, KeyRound} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {useStaffLogin} from '@/hooks/useStaffLogin';
import {useServerText} from '@/lib/staff-language';
import {AuthLayout} from '@/components/auth/AuthLayout';

export default function StaffLoginPage() {
    const t = useTranslations('signin');
    const serverText = useServerText();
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
                setMessage(t('pinUpdated'));
                return;
            }
            await loginMutation.mutateAsync({email, pin});
            router.push('/admin');
        } catch (err) {
            setMessage(err instanceof Error ? err.message : t('signInFailed'));
            // The mutation exposes its error below.
        }
    }

    return <AuthLayout footerHref="/admin/login" footerLabel={t('ownerSignIn')}>
        <div className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf4e2] text-[#5f773b] dark:bg-[#c5ef7c]/10 dark:text-[#c5ef7c]"><KeyRound className="h-5 w-5"/></div>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-[#191b19] dark:text-white">{t('goodToSee')}</h1>
        <p className="mt-3 text-sm leading-6 text-muted">{t('pinIntro')}</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
            <div><label htmlFor="staff-email" className="field-label">{t('workEmail')}</label><input id="staff-email" type="email" required autoComplete="username" placeholder="you@restaurant.com" className="min-h-12 w-full rounded-lg border border-[#deded6] bg-white px-3.5 text-base text-[#191b19] sm:text-sm outline-none transition placeholder:text-[#a2a49d] focus:border-[#849b60] focus:ring-2 focus:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035] dark:text-white dark:placeholder:text-gray-500 dark:focus:border-[#c5ef7c]/60 dark:focus:ring-[#c5ef7c]/10" value={email} onChange={(e) => setEmail(e.target.value)}/></div>
            {recovering && <div><label htmlFor="staff-code" className="field-label">{t('emailCode')}</label><input id="staff-code" className="input min-h-12" value={code} onChange={e=>setCode(e.target.value)} required inputMode="numeric" autoComplete="one-time-code" spellCheck={false}/></div>}
            <div><label htmlFor="staff-pin" className="field-label">{recovering ? t('newPin') : t('teamPin')}</label><div className="relative"><input id="staff-pin" type={showPin ? 'text' : 'password'} inputMode="numeric" autoComplete="current-password" required minLength={4} maxLength={6} pattern="[0-9]{4,6}" placeholder={t('pinDigits')} className="min-h-12 w-full rounded-lg border border-[#deded6] bg-white px-3.5 pr-12 text-base tracking-[0.35em] text-[#191b19] outline-none transition placeholder:tracking-normal placeholder:text-[#a2a49d] focus:border-[#849b60] focus:ring-2 focus:ring-[#849b60]/20 dark:border-white/15 dark:bg-white/[0.035] dark:text-white dark:placeholder:text-gray-500 dark:focus:border-[#c5ef7c]/60 dark:focus:ring-[#c5ef7c]/10" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}/><button type="button" onClick={() => setShowPin((value) => !value)} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-[#73756f] hover:bg-[#f3f2ed] hover:text-[#191b19] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#6c843f] dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white" aria-label={showPin ? t('hidePin') : t('showPin')}>{showPin ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div></div>
            {loginMutation.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-5 text-red-700 dark:border-red-400/20 dark:bg-red-400/5 dark:text-red-300">{(loginMutation.error as Error).message}</p>}
            <button type="submit" disabled={loginMutation.isPending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#191b19] px-4 text-sm font-semibold text-white transition hover:bg-[#343832] disabled:cursor-wait disabled:opacity-60 dark:bg-[#c5ef7c] dark:text-[#191b19] dark:hover:bg-[#d4f69a]">{loginMutation.isPending ? t('signingIn') : recovering ? t('savePin') : t('signIn')}{!loginMutation.isPending && <ArrowRight className="h-4 w-4"/>}</button>
        </form>
        <button className="btn-ghost mt-2 w-full" type="button" onClick={async () => {
            if (!email) {setMessage(t('emailFirst')); return;}
            const {error} = await supabase.auth.signInWithOtp({email, options:{shouldCreateUser:false}});
            setRecovering(!error);
            setMessage(error ? serverText(error.message) : t('codeSent'));
        }}>{t('resetPin')}</button>
        <p role="status" className="mt-2 text-center text-sm text-ink empty:hidden dark:text-white">{message}</p>
        <p className="mt-5 text-sm leading-5 text-muted">{t('needPin')}</p>
    </AuthLayout>;
}
