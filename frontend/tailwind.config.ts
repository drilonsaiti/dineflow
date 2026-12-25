import type {Config} from 'tailwindcss';

const config: Config = {
    darkMode: 'class',
    content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
    theme: {
        extend: {
            colors: {
                canvas: '#ffffff',
                ink: '#191b19',
                primary: '#657b3e',
                'primary-active': '#50652f',
                'brand-accent': '#657b3e',
                body: '#3b3f38',
                muted: '#5f635a',
                'muted-soft': '#72766c',
                'surface-soft': '#f5f6f2',
                'surface-card': '#eef0ea',
                'surface-strong': '#dfe2d8',
                'surface-dark': '#121411',
                'surface-dark-elevated': '#1b1e19',
                hairline: '#e0e3da',
                'hairline-soft': '#ebede6',
                success: '#25804c',
                warning: '#d98a0b',
                // Amber text on light backgrounds; `warning` itself is too pale to read.
                'warning-ink': '#7a4b05',
                // Brand lime: highlights on dark surfaces only.
                lime: '#c5ef7c',
                error: '#c93328',
                'badge-orange': '#fb923c',
                'badge-pink': '#ec4899',
                'badge-violet': '#8b5cf6',
                'badge-emerald': '#34d399',
                'accent': '#657b3e',
                'accent-active': '#50652f',
                'accent-soft': '#eff2e9',
            },
            borderRadius: {
                xs: '4px',
                sm: '6px',
                md: '8px',
                lg: '12px',
                xl: '16px',
                pill: '9999px',
            },
            fontFamily: {
                display: ['"Onest Variable"', '-apple-system', 'sans-serif'],
                // One family with Latin, Albanian and Macedonian letters, so a menu
                // looks the same in every language. Self-hosted (app/layout.tsx).
                sans: ['"Onest Variable"', '-apple-system', 'sans-serif'],
                mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
            },
            spacing: {
                section: '96px',
            },
            boxShadow: {
                card: '0 1px 2px rgba(25,27,25,0.04)',
                elevated: '0 8px 28px -6px rgba(25,27,25,0.18)',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
};
export default config;
