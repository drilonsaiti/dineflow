'use client';

import {Moon, Sun} from "lucide-react";
import {useTheme} from "@/components/ThemeProvider";

const ENGLISH = {toLight: 'Switch to light mode', toDark: 'Switch to dark mode', lightMode: 'Light mode', darkMode: 'Dark mode'};

/** Staff pages use StaffThemeToggle, which passes the texts in their language. */
export function ThemeToggle({variant = 'light', text = ENGLISH}: {variant?: 'light' | 'dark'; text?: typeof ENGLISH}) {
    const {theme, toggleTheme} = useTheme();

    return (
        <button
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? text.toLight : text.toDark}
            title={theme === 'dark' ? text.lightMode : text.darkMode}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${variant === 'dark' ? 'text-gray-300 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-surface-card hover:text-ink dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white'}`}
        >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" aria-hidden/> : <Moon className="h-[18px] w-[18px]" aria-hidden/>}
        </button>
    );
}
