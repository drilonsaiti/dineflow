import {formatDate} from '@/lib/dates';

/** The server writes its messages in English. For staff who use another
 * language they are recognised by their English text (`server` in
 * i18n/admin/en.json) and shown in the staff member's language. Names, amounts
 * and times inside them are kept. A message nobody has translated stays as it is. */
export type ServerText = (message: string) => string;
type Values = Record<string, string>;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function toPattern(english: string) {
    const parts = english.split(/\{(\w+)\}/);
    // Odd parts are the names between braces.
    return new RegExp(`^${parts.map((part, index) => index % 2 ? `(?<${part}>.+)` : escaped(part)).join('')}$`, 's');
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Sat 27 Dec, 17:00" or "Thursday 24 December" with the names in `locale`. */
export function localDay(text: string, locale: string) {
    return text.replace(/\b([A-Z][a-z]{2,8}) (\d{1,2}) ([A-Z][a-z]{2,8})\b/g, (whole, dayName: string, date: string, monthName: string) => {
        const day = DAYS.findIndex(name => name.startsWith(dayName));
        const month = MONTHS.findIndex(name => name.startsWith(monthName.slice(0, 3)));
        if (day < 0 || month < 0) return whole;
        const size = dayName.length > 3 ? 'long' : 'short';
        // 1 January 2024 was a Monday. Asking for day and month together gives the form used beside a number.
        const weekday = formatDate(locale, Date.UTC(2024, 0, 1 + day), {weekday: size, timeZone: 'UTC'});
        return `${weekday}, ${formatDate(locale, Date.UTC(2024, month, Number(date)), {day: 'numeric', month: size, timeZone: 'UTC'})}`;
    });
}

export function serverText(english: Values, own: Values, locale: string): ServerText {
    if (locale === 'en') return message => friendly(message, own) ?? message;
    const exact = new Map(Object.entries(english).map(([key, text]) => [text, key]));
    const patterns = Object.entries(english).filter(([, text]) => text.includes('{')).map(([key, text]) => ({key, pattern: toPattern(text)}));

    function whole(message: string): string | null {
        const key = exact.get(message);
        if (key && own[key]) return own[key];
        for (const {key, pattern} of patterns) {
            const found = message.match(pattern);
            if (!found || !own[key]) continue;
            const values = {...found.groups};
            if (values.when) values.when = localDay(values.when, locale);
            // "€8.00 cash, €23.00 by card"
            if (values.list) values.list = values.list.split(/, (?=\D*\d)/).map(part => whole(part) ?? part).join(', ');
            return own[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');
        }
        return null;
    }

    return message => {
        const direct = friendly(message, own) ?? whole(message);
        if (direct) return direct;
        // Several sentences in one message, such as the daily report.
        if (/^[\w.]+ (must|should) /.test(message)) return own.invalidInput; // names a field the way the code does
        const sentences = message.split(/(?<=\.) (?=\S)/);
        return sentences.length > 1 ? sentences.map(sentence => whole(sentence) ?? sentence).join(' ') : localDay(message, locale);
    };
}

/** Technical answers that mean nothing to staff in any language. */
function friendly(message: string, own: Values) {
    if (/^ThrottlerException|^Too Many Requests/i.test(message)) return own.wait;
    if (/^Failed to fetch$|^NetworkError|^Load failed$/.test(message)) return own.offline;
    if (/^Internal server error$|^Request failed: /.test(message)) return own.generic;
    return null;
}
