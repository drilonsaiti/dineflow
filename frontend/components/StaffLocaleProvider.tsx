'use client';

import {useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {NextIntlClientProvider, useTranslations} from 'next-intl';
import {Check, Languages} from 'lucide-react';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/DropdownMenu';
import {ThemeToggle} from '@/components/ThemeToggle';
import {setServerText} from '@/lib/api';
import {serverText, type ServerText} from '@/lib/server-text';
import {browserLocale, STAFF_LANGUAGES, StaffLanguageContext, type StaffLanguage} from '@/lib/staff-language';

type Messages = Record<string, Record<string, string>>;

// Each language is its own download, so staff only load the one they use.
const load: Record<StaffLanguage, () => Promise<{default: Messages}>> = {
    en: () => import('@/i18n/admin/en.json'), al: () => import('@/i18n/admin/al.json'), mk: () => import('@/i18n/admin/mk.json'),
    de: () => import('@/i18n/admin/de.json'), fr: () => import('@/i18n/admin/fr.json'), es: () => import('@/i18n/admin/es.json'),
};
const STORED = 'dineflow:staff-lang';

function firstLanguage(): StaffLanguage {
    const known = (code: string | null) => STAFF_LANGUAGES.find(language => language.code === (code === 'sq' ? 'al' : code))?.code;
    let stored: string | null = null;
    try {
        stored = localStorage.getItem(STORED);
    } catch {
        // Storage is blocked: go by the browser's languages.
    }
    return known(stored) ?? navigator.languages.map(entry => known(entry.slice(0, 2).toLowerCase())).find(Boolean) ?? 'en';
}

/** Language of everything staff see. It belongs to the device: the kitchen
 * tablet can be in Albanian while the owner's phone is in English. */
export function StaffLocaleProvider({children}: {children: ReactNode}) {
    const [wanted, setWanted] = useState<StaffLanguage | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [shown, setShown] = useState<{language: StaffLanguage; messages: Messages; text: ServerText} | null>(null);

    useEffect(() => setWanted(firstLanguage()), []);

    useEffect(() => {
        if (!wanted) return;
        let current = true;
        let retry: ReturnType<typeof setTimeout> | undefined;
        Promise.all([load.en(), load[wanted]()]).then(([english, own]) => {
            if (!current) return;
            const text = serverText(english.default.server, own.default.server, browserLocale(wanted));
            setServerText(text);
            setShown({language: wanted, messages: own.default, text});
        }).catch(() => {
            if (current) retry = setTimeout(() => setAttempt(attempt + 1), 3000); // the connection dropped
        });
        return () => {
            current = false;
            clearTimeout(retry);
        };
    }, [wanted, attempt]);

    useEffect(() => () => setServerText(null), []);

    useEffect(() => {
        if (!shown) return;
        const root = document.documentElement;
        const previous = root.lang;
        root.lang = browserLocale(shown.language);
        return () => {root.lang = previous;};
    }, [shown]);

    const choose = useCallback((language: StaffLanguage) => {
        try {
            localStorage.setItem(STORED, language);
        } catch {
            // It still applies until the page is closed.
        }
        setWanted(language);
    }, []);
    const value = useMemo(() => shown && {language: shown.language, choose, text: shown.text}, [shown, choose]);

    if (!shown || !value) return null;

    return <StaffLanguageContext.Provider value={value}>
        <NextIntlClientProvider locale={browserLocale(shown.language)} messages={shown.messages}>{children}</NextIntlClientProvider>
    </StaffLanguageContext.Provider>;
}

export function StaffThemeToggle({variant}: {variant?: 'light' | 'dark'}) {
    const tc = useTranslations('common');
    return <ThemeToggle variant={variant} text={{toLight: tc('toLight'), toDark: tc('toDark'), lightMode: tc('lightMode'), darkMode: tc('darkMode')}}/>;
}

export function LanguageMenu({variant = 'light'}: {variant?: 'light' | 'dark'}) {
    const tc = useTranslations('common');
    const {language, choose} = useContext(StaffLanguageContext);
    const name = STAFF_LANGUAGES.find(entry => entry.code === language)?.native;
    return <DropdownMenu>
        <DropdownMenuTrigger aria-label={`${tc('language')}: ${name}`} title={tc('language')}
            className={variant === 'dark' ? 'flex h-11 w-11 items-center justify-center rounded-lg text-gray-300 transition-colors hover:bg-white/10 hover:text-white' : 'icon-btn'}><Languages className="h-[18px] w-[18px]" aria-hidden/></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
            {STAFF_LANGUAGES.map(({code, native}) => <DropdownMenuItem key={code} lang={browserLocale(code)} aria-current={code === language ? 'true' : undefined} onSelect={() => choose(code)}>
                <Check className={`h-4 w-4 ${code === language ? '' : 'invisible'}`} aria-hidden/>{native}
            </DropdownMenuItem>)}
        </DropdownMenuContent>
    </DropdownMenu>;
}
