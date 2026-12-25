/** Language codes a venue can offer its menu in. Keep in step with
 * frontend/lib/languages.ts. */
export const MENU_LANGUAGES = ['en', 'al', 'mk', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ar', 'ru', 'tr'] as const;
export type MenuLanguage = (typeof MENU_LANGUAGES)[number];

/** Returns the code when it is one we know, otherwise undefined. Anything a
 * client sends in ?lang= goes through here before it reaches a cache key, so
 * made-up values can't create unbounded cache entries. */
export function menuLanguage(value: unknown): MenuLanguage | undefined {
    if (typeof value !== 'string') return undefined;
    const code = value.trim().toLowerCase();
    return (MENU_LANGUAGES as readonly string[]).includes(code) ? code as MenuLanguage : undefined;
}
