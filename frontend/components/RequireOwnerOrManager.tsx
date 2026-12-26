'use client';
import {ReactNode} from 'react';
import {useTranslations} from 'next-intl';
import {useMyMembership} from '@/hooks/useVenues';

export function RequireOwnerOrManager({venueId, children}: { venueId: string; children: ReactNode }) {
    const tc = useTranslations('common');
    const {data: membership, isLoading} = useMyMembership(venueId);
    if (isLoading) return <div className="p-8 text-muted-soft">{tc('loading')}</div>;
    const allowed = membership && ['OWNER', 'MANAGER'].includes(membership.role);
    if (!allowed) {
        return (
            <div className="mx-auto max-w-md p-8 text-center">
                <h1 className="text-xl">{tc('restricted')}</h1>
                <p className="mt-2 text-muted">
                    {tc('restrictedText')}
                </p>
            </div>
        );
    }
    return <>{children}</>;
}