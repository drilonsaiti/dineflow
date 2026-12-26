import {useLocale} from 'next-intl';

export type DateParts = Pick<Intl.DateTimeFormatOptions, 'weekday' | 'day' | 'month' | 'year' | 'hour' | 'minute' | 'timeZone'>;

// Chrome cannot write dates in Albanian or Macedonian (it answers in English),
// so their names are here. Weeks start on Monday.
const NAMES: Record<string, Record<'weekday' | 'month', Record<'long' | 'short', string[]>>> = {
    sq: {
        weekday: {
            long: ['e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë', 'e diel'],
            short: ['hën', 'mar', 'mër', 'enj', 'pre', 'sht', 'die'],
        },
        month: {
            long: ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'],
            short: ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'korr', 'gush', 'sht', 'tet', 'nën', 'dhj'],
        },
    },
    mk: {
        weekday: {
            long: ['понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота', 'недела'],
            short: ['пон', 'вто', 'сре', 'чет', 'пет', 'саб', 'нед'],
        },
        month: {
            long: ['јануари', 'февруари', 'март', 'април', 'мај', 'јуни', 'јули', 'август', 'септември', 'октомври', 'ноември', 'декември'],
            short: ['јан', 'фев', 'мар', 'апр', 'мај', 'јун', 'јул', 'авг', 'сеп', 'окт', 'ное', 'дек'],
        },
    },
};
const ENGLISH_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The browser's own variant of the language if it has one ("de-CH" for "de"),
 * so times and the order of day and month are the ones people are used to. */
function regional(locale: string) {
    const own = typeof navigator === 'undefined' ? undefined : navigator.languages?.find(entry => entry.split('-')[0] === locale);
    return own ?? (locale === 'en' ? 'en-GB' : locale);
}

export function formatDate(locale: string, value: Date | string | number, parts: DateParts) {
    const date = new Date(value);
    const names = NAMES[locale];
    if (!names) return new Intl.DateTimeFormat(regional(locale), parts).format(date);

    const found = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: parts.timeZone, weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).formatToParts(date).map(part => [part.type, part.value]));
    const text = (kind: 'weekday' | 'month', index: number) => names[kind][parts[kind] === 'long' ? 'long' : 'short'][index];
    const day = [
        parts.day && found.day,
        parts.month && text('month', Number(found.month) - 1),
        parts.year && found.year,
    ].filter(Boolean).join(' ');
    return [
        parts.weekday && text('weekday', ENGLISH_DAYS.indexOf(found.weekday)),
        day,
        parts.hour && `${found.hour}:${found.minute}`,
    ].filter(Boolean).join(', ');
}

/** Dates and times in the language the staff member chose. */
export function useDates() {
    const locale = useLocale();
    return (value: Date | string | number, parts: DateParts) => formatDate(locale, value, parts);
}
