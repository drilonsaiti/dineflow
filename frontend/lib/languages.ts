import {useLocale} from 'next-intl';

/** `label` for staff, `native` for guests picking their own language. */
export const AVAILABLE_LANGUAGES = [
    { code: 'al', label: 'Albanian', native: 'Shqip' },
    { code: 'mk', label: 'Macedonian', native: 'Македонски' },
    { code: 'es', label: 'Spanish', native: 'Español' },
    { code: 'fr', label: 'French', native: 'Français' },
    { code: 'de', label: 'German', native: 'Deutsch' },
    { code: 'it', label: 'Italian', native: 'Italiano' },
    { code: 'pt', label: 'Portuguese', native: 'Português' },
    { code: 'zh', label: 'Chinese', native: '中文' },
    { code: 'ja', label: 'Japanese', native: '日本語' },
    { code: 'ar', label: 'Arabic', native: 'العربية' },
    { code: 'ru', label: 'Russian', native: 'Русский' },
    { code: 'tr', label: 'Turkish', native: 'Türkçe' },
] as const;

// Chrome has no language names in Albanian and Macedonian.
const OWN_NAMES: Record<string, Record<string, string>> = {
    sq: {al: 'Shqip', mk: 'Maqedonisht', es: 'Spanjisht', fr: 'Frëngjisht', de: 'Gjermanisht', it: 'Italisht', pt: 'Portugalisht', zh: 'Kinezisht', ja: 'Japonisht', ar: 'Arabisht', ru: 'Rusisht', tr: 'Turqisht'},
    mk: {al: 'Албански', mk: 'Македонски', es: 'Шпански', fr: 'Француски', de: 'Германски', it: 'Италијански', pt: 'Португалски', zh: 'Кинески', ja: 'Јапонски', ar: 'Арапски', ru: 'Руски', tr: 'Турски'},
};

/** Names of the menu languages in the staff member's own language. */
export function useLanguageNames() {
    const locale = useLocale();
    return (code: string) => {
        const english = AVAILABLE_LANGUAGES.find(language => language.code === code)?.label ?? code.toUpperCase();
        if (locale === 'en') return english;
        if (OWN_NAMES[locale]) return OWN_NAMES[locale][code] ?? english;
        try {
            return new Intl.DisplayNames(locale, {type: 'language', fallback: 'none'}).of(code === 'al' ? 'sq' : code) ?? english;
        } catch {
            return english;
        }
    };
}
