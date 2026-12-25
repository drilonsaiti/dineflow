'use client';

import {Moon, Sun} from "lucide-react";
import {useTheme} from "@/components/ThemeProvider";

export function ThemeToggle({variant = 'light'}: {variant?: 'light' | 'dark'}) {
    const {theme, toggleTheme} = useTheme();

    return (
        <button
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${variant === 'dark' ? 'text-gray-300 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-surface-card hover:text-ink dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white'}`}
        >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" aria-hidden/> : <Moon className="h-[18px] w-[18px]" aria-hidden/>}
        </button>
    );
}
