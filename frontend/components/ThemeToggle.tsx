'use client';

import {Moon, Sun} from "lucide-react";
import {useTheme} from "@/components/ThemeProvider";

export function ThemeToggle({variant = 'light'}: {variant?: 'light' | 'dark'}) {
    const {theme, toggleTheme} = useTheme();

    return (
        <button
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ba65c] ${variant === 'dark' ? 'border-white/10 bg-white/[0.04] text-gray-300 hover:bg-white/[0.1] hover:text-white' : 'border-[#e5e4de] bg-white/70 text-[#555750] hover:bg-white hover:text-[#191b19] dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.08] dark:hover:text-white'}`}
        >
            {theme === 'dark' ? <Sun className="h-5 w-5"/> : <Moon className="h-5 w-5"/>}
        </button>
    );
}
