import type {ReactNode} from 'react';
import {StaffLocaleProvider} from '@/components/StaffLocaleProvider';

export default function StaffInviteLayout({children}: {children: ReactNode}) {
    return <StaffLocaleProvider>{children}</StaffLocaleProvider>;
}
