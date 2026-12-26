import type {ReactNode} from 'react';
import {NextIntlClientProvider} from 'next-intl';
import english from './admin/en.json';

/** English staff texts for component tests: render(ui, {wrapper: StaffTexts}). */
export function StaffTexts({children}: {children: ReactNode}) {
    return <NextIntlClientProvider locale="en" messages={english}>{children}</NextIntlClientProvider>;
}
