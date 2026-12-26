'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getSessionToken, sessionHeaders } from '@/lib/session';

export interface SharedCartLine {
    cartVersion: string;
    id: string;
    menuItemId: string;
    name: string;
    photoUrl: string | null;
    isAvailable: boolean;
    quantity: number;
    note: string | null;
    addedByLabel: string | null;
    modifiers: { modifierOptionId: string; name: string; priceDeltaCents: number }[];
    unitPriceCents: number;
    lineTotalCents: number;
}

export function useTableCart(tableToken: string) {
    const queryClient = useQueryClient();
    return useQuery({
        queryKey: queryKeys.tableCart(tableToken),
        queryFn: async () => {
            try {
                return await api.get<SharedCartLine[]>(`/public/table-cart/${tableToken}`, sessionHeaders(tableToken));
            } catch (error) {
                // The visit is over or moved to another table. Look at once
                // instead of leaving the guest on a table that isn't theirs.
                const table = queryKeys.tableInfo(tableToken);
                if (error instanceof ApiError && error.status === 410 && queryClient.getQueryData<{paired: boolean}>(table)?.paired) void queryClient.invalidateQueries({ queryKey: table });
                throw error;
            }
        },
        enabled: Boolean(getSessionToken(tableToken)),
        // Other guests at the table add to the same cart. 5s keeps it feeling
        // shared without one phone using a big share of the rate limit;
        // polling pauses while the tab is hidden, and stops once the visit is over.
        refetchInterval: (query) => query.state.error instanceof ApiError && query.state.error.status === 410 ? false : 5000,
    });
}

interface AddLineInput {
    menuItemId: string;
    quantity: number;
    note?: string;
    modifierOptionIds: string[];
    addedByLabel?: string;
}

export function useAddCartItem(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (line: AddLineInput) =>
            api.post('/public/table-cart', { tableToken, sessionToken: getSessionToken(tableToken), ...line }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }),
    });
}

export function useUpdateCartItem(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ itemId, quantity, note }: { itemId: string; quantity?: number; note?: string }) => {
            return api.patch(`/public/table-cart/${tableToken}/items/${itemId}`, { quantity, note }, sessionHeaders(tableToken));
        },
        onMutate: async ({ itemId, quantity }) => {
            await queryClient.cancelQueries({ queryKey: queryKeys.tableCart(tableToken) });
            const previous = queryClient.getQueryData<SharedCartLine[]>(queryKeys.tableCart(tableToken));
            if (quantity != null) {
                queryClient.setQueryData<SharedCartLine[]>(queryKeys.tableCart(tableToken), (old) =>
                    quantity <= 0
                        ? old?.filter((l) => l.id !== itemId)
                        : old?.map((l) => (l.id === itemId ? { ...l, quantity, lineTotalCents: l.unitPriceCents * quantity } : l)),
                );
            }
            return { previous };
        },
        onError: (_err, _vars, context) => {
            if (context?.previous) queryClient.setQueryData(queryKeys.tableCart(tableToken), context.previous);
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }),
    });
}

export function useRemoveCartItem(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (itemId: string) => {
            return api.delete(`/public/table-cart/${tableToken}/items/${itemId}`, sessionHeaders(tableToken));
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }),
    });
}

/** Puts the dishes of an earlier order back into the cart. */
export function useOrderAgain(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ orderId, addedByLabel }: { orderId: string; addedByLabel?: string }) =>
            api.post<{ added: number; skipped: string[] }>(`/public/table-cart/${tableToken}/again`, { orderId, addedByLabel }, sessionHeaders(tableToken)),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }),
    });
}

export function useBulkRemoveCartItems(tableToken: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (menuItemIds: string[]) => {
            return api.post(`/public/table-cart/${tableToken}/bulk-remove`, { menuItemIds }, sessionHeaders(tableToken));
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tableCart(tableToken) }),
    });
}