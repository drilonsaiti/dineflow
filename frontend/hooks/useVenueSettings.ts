'use client';
import {checkoutKey} from '@/lib/checkout-key';

import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {queryKeys} from '@/lib/query-keys';

/** `untilPaid` asks again every few seconds until the venue has left the free plan. */
export function useVenueSettings(venueId: string, untilPaid = false) {
    return useQuery({
        queryKey: queryKeys.venue(venueId),
        queryFn: () => api.get<any>(`/venues/${venueId}`), // full record — this page is owner/manager-only, matches the restricted backend route
        refetchInterval: (query) => untilPaid && query.state.data?.plan === 'FREE' ? 3000 : false,
    });
}

export function useUpdateVenueSettings(venueId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (data: any) => api.post(`/venues/${venueId}/settings`, data),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: queryKeys.venue(venueId)});
            queryClient.invalidateQueries({queryKey: queryKeys.venueBasics(venueId)}); // basics reflects the same underlying row — keep both in sync
        },
    });
}

export function useCreateCheckoutSession(venueId: string) {
    return useMutation({
        mutationFn: async (plan: 'PRO' | 'BUSINESS') => api.post<{
            url: string
        }>(`/venues/${venueId}/billing/checkout-session`, {plan, operation: await checkoutKey('billing:' + venueId, [plan, new Date().toISOString().slice(0, 10)])}),
    });
}

export function useCreatePortalSession(venueId: string) {
    return useMutation({
        mutationFn: () => api.post<{ url: string }>(`/venues/${venueId}/billing/portal-session`, {}),
    });
}