'use client';

import { NextIntlClientProvider } from 'next-intl';
import { ReactNode, useEffect, useState } from 'react';

const messageCache: Record<string, any> = {};

async function loadMessages(locale: string): Promise<any> {
    if (messageCache[locale]) return messageCache[locale];
    try {
        const messages = (await import(`../i18n/locales/${locale}.json`)).default;
        messageCache[locale] = messages;
        return messages;
    } catch {
        // A menu language without interface strings (e.g. Italian) shows the
        // interface in English rather than failing.
        return locale === 'en' ? null : loadMessages('en');
    }
}

/** The app's language codes are mostly ISO 639-1, except Albanian, which is
 * stored as "al" but is "sq" for browsers, screen readers and translators. */
function htmlLang(locale: string) {
    return locale === 'al' ? 'sq' : locale;
}

/** Client-side locale provider for the customer-facing flow — this app's
 * customer pages are all 'use client', so rather than restructure every
 * route under a server-rendered [locale] segment, the UI-string locale is
 * driven the same way menu-content language already is: read from
 * localStorage, applied at runtime. Falls back to English messages while
 * a non-English bundle is loading, rather than rendering blank. */
export function CustomerLocaleProvider({ locale, children }: { locale: string; children: ReactNode }) {
    const [messages, setMessages] = useState<any>(() => messageCache['en'] ?? null);

    useEffect(() => {
        loadMessages(locale).then(setMessages);
    }, [locale]);

    useEffect(() => {
        loadMessages('en'); // always warm the English fallback
    }, []);

    // Screen readers pick their voice from <html lang>, which the root layout
    // sets to English. Match it to the language the guest chose.
    useEffect(() => {
        const root = document.documentElement;
        const previous = root.lang;
        root.lang = htmlLang(locale);
        return () => { root.lang = previous; };
    }, [locale]);

    if (!messages) return null;

    return (
        <NextIntlClientProvider locale={locale} messages={messages}>
            {children}
        </NextIntlClientProvider>
    );
}