import {createContext, useContext} from 'react';
import type {ServerText} from '@/lib/server-text';

/** Languages staff can use. The texts are in i18n/admin. */
export const STAFF_LANGUAGES = [
    {code: 'en', native: 'English'}, {code: 'al', native: 'Shqip'}, {code: 'mk', native: 'Македонски'},
    {code: 'de', native: 'Deutsch'}, {code: 'fr', native: 'Français'}, {code: 'es', native: 'Español'},
] as const;
export type StaffLanguage = typeof STAFF_LANGUAGES[number]['code'];

/** Albanian is "al" in this app and "sq" for browsers. */
export const browserLocale = (language: string) => language === 'al' ? 'sq' : language;

export const StaffLanguageContext = createContext<{language: StaffLanguage; choose: (language: StaffLanguage) => void; text: ServerText}>({language: 'en', choose: () => undefined, text: message => message});

/** Translates a text that came from the server, such as a notification. */
export const useServerText = () => useContext(StaffLanguageContext).text;
