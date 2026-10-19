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
                body: '#41443e',
                muted: '#73756f',
                'muted-soft': '#92948b',
                'surface-soft': '#f7f6f2',
                'surface-card': '#f1f0eb',
                'surface-strong': '#e4e3dc',
                'surface-dark': '#121411',
                'surface-dark-elevated': '#1b1e19',
                hairline: '#e5e4de',
                'hairline-soft': '#efeee8',
                success: '#10b981',
                warning: '#f59e0b',
                error: '#ef4444',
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
                display: ['"Cal Sans"', 'Inter', '-apple-system', 'sans-serif'],
                sans: ['Inter', '-apple-system', 'sans-serif'],
                mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
            },
            spacing: {
                section: '96px',
            },
            boxShadow: {
                card: '0 1px 2px rgba(0,0,0,0.05)',
                elevated: '0 4px 12px rgba(0,0,0,0.08)',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
};
export default config;
