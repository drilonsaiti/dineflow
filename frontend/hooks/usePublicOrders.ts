'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import {checkoutKey, finishCheckout} from '@/lib/checkout-key';
import { getSessionToken, sessionHeaders } from '@/lib/session';

export function usePlaceOrder(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: {cartVersion: string; customerName?: string; customerPhone?: string; note?: string; customerLatitude?: number; customerLongitude?: number}) => {
            const sessionToken = getSessionToken(tableToken);
            const scope = `guest:${tableToken}:${sessionToken}`;
            const operation = await checkoutKey(scope, [data.cartVersion, data.customerName, data.customerPhone, data.note]);
            const order = await api.post<{id: string}>('/public/orders', {tableToken, sessionToken, ...data, checkoutKey: operation});
            finishCheckout(scope, operation);
            return order;
        },
        // The server emptied the cart. Without this the old cart stayed on screen
        // until the next poll, looking as if the order had not gone through.
        onSuccess: () => { void queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }); },
        // ApiError.body carries unavailableMenuItemIds when the backend rejects
        // stale cart items — callers read err.body.unavailableMenuItemIds
        // (see cart page's catch block below), not a bespoke field on Error.
    });
}

export function useOrderTracking(orderId: string, tableToken: string) {
    return useQuery({
        queryKey: [...queryKeys.publicOrder(orderId), getSessionToken(tableToken)],
        queryFn: () => api.get<any>(`/public/orders/${orderId}?table=${tableToken}`, sessionHeaders(tableToken)),
        refetchInterval: (query) => {
            const status = query.state.data?.status;
            return status && ['SERVED', 'CANCELLED'].includes(status) ? false : 5000;
        },
    });
}

export function useSubmitFeedback(orderId: string) {
    return useMutation({
        mutationFn: ({ tableToken, rating, comment }: { tableToken: string; rating: number; comment?: string }) =>
            api.post(`/public/orders/${orderId}/feedback`, { tableToken, sessionToken: getSessionToken(tableToken), rating, comment }),
    });
}

export function useEstimatedWait(venueSlug: string) {
    return useQuery({
        queryKey: queryKeys.estimatedWait(venueSlug),
        queryFn: () => api.get<{ avgMinutes: number | null }>(`/public/venues/${venueSlug}/estimated-wait`),
        staleTime: 5 * 60_000,
    });
}

export { ApiError };