import "@fontsource-variable/onest/index.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import "./kds.css";
import type {ReactNode} from "react";
import {ThemeProvider} from "@/components/ThemeProvider";
import {ToastProvider} from "@/components/ui/Toast";
import {PWARegister} from '@/components/PWARegister';
import {QueryProvider} from "@/components/QueryProvider";

export const metadata = {
    title: 'DineFlow — Restaurant ordering, in a better flow',
    description: 'Connect QR menus, table orders, and restaurant teams in one ordering workspace.',
    manifest: '/manifest.json',
    icons: {icon: '/dineflow-icon.svg'},
    openGraph: {
        title: 'DineFlow — Restaurant ordering, in a better flow',
        description: 'Connect QR menus, table orders, and restaurant teams in one ordering workspace.',
        type: 'website',
    },
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem("qr-saas:theme");
    var theme =
      stored ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light");

    document.documentElement.classList.toggle("dark", theme === "dark");
  } catch (e) {}
})();
`;

export default function RootLayout({
                                       children,
                                   }: {
    children: ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning>
        <head>
            <script
                dangerouslySetInnerHTML={{
                    __html: themeInitScript,
                }}
            />
            <PWARegister/>

            <meta name="theme-color" content="#111111"/>
        </head>

        <body>
        <QueryProvider>
            <ThemeProvider>
                <ToastProvider>
                    {children}
                </ToastProvider>
            </ThemeProvider>
        </QueryProvider>
        </body>
        </html>
    );
}
