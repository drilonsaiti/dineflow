/** The venue picks any colour it likes; these helpers keep text on it readable
 * and keep a very dark brand visible in dark mode. */
type Rgb = [number, number, number];
const FALLBACK: Rgb = [234, 88, 12];
const WHITE: Rgb = [255, 255, 255];
const INK: Rgb = [25, 27, 25];

function parse(hex: string | null | undefined): Rgb {
    let digits = (hex ?? '').trim().replace(/^#/, '');
    if (digits.length === 3 || digits.length === 4) digits = digits.replace(/./g, '$&$&');
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(digits)) return FALLBACK;
    return [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16)) as Rgb;
}

function luminance(rgb: Rgb) {
    const [r, g, b] = rgb.map(value => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb) {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

const toHex = (rgb: Rgb) => '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');

/** `color` for buttons and accents, `ink` for text on top of it. */
export function brandColors(hex: string | null | undefined, darkMode: boolean) {
    let color = parse(hex);
    // On a dark page a black or navy button would disappear: lighten it just
    // enough to stand out, keeping the hue.
    for (let step = 0; darkMode && step < 12 && contrast(color, INK) < 3; step++) {
        color = color.map((value, i) => value + (WHITE[i] - value) * 0.12) as Rgb;
    }
    // White reads better on mid-tones, so prefer it as long as it is legible.
    const ink = contrast(color, WHITE) >= 4 ? WHITE : contrast(color, INK) > contrast(color, WHITE) ? INK : WHITE;
    return {color: toHex(color), ink: toHex(ink)};
}
