'use client';

import {ReactNode, useEffect, useState} from 'react';
import {usePathname, useRouter} from 'next/navigation';
import {supabase} from '@/lib/supabase';
import {AdminNav} from '@/components/AdminNav';
import {StaffLocaleProvider} from '@/components/StaffLocaleProvider';

export default function AdminLayout({children}: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [checked, setChecked] = useState(false);
    const isLoginPage = pathname === '/admin/login';

    useEffect(() => {
        // Magic-link redirects land here with #access_token=... in the URL.
        // supabase-js's detectSessionInUrl (on by default) parses that hash and
        // persists the session the first time anything touches the client —
        // getSession() is enough to trigger it. We then strip the hash so a
        // raw access token doesn't sit visibly in the address bar/history.
        supabase.auth.getSession().then(({data}) => {
            if (window.location.hash.includes('access_token')) {
                window.history.replaceState(null, '', window.location.pathname);
            }
            if (!data.session && !isLoginPage) {
                router.replace('/admin/login');
                return;
            }
            setChecked(true);
        });

        const {data: sub} = supabase.auth.onAuthStateChange((_event, session) => {
            if (!session && !isLoginPage) router.replace('/admin/login');
        });
        return () => sub.subscription.unsubscribe();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname]);

    // The texts load while the session is checked.
    return <StaffLocaleProvider>
        {isLoginPage ? children : checked && <div className="admin-workspace min-h-screen bg-surface-soft pb-20 text-body dark:bg-surface-dark dark:text-gray-100 lg:pb-0 lg:pl-60 print:bg-white print:p-0">
            <AdminNav/>
            {children}
        </div>}
    </StaffLocaleProvider>;
}
