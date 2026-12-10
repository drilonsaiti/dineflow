'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {checkoutKey, finishCheckout} from '@/lib/checkout-key';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface StaffOrderItemInput {
    menuItemId: string;
    quantity: number;
    note?: string;
    modifiers: { modifierOptionId: string }[];
}

export function useStaffPlaceOrder(venueId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (data: { tableId: string; items: StaffOrderItemInput[]; customerName?: string; note?: string }) => {
            const scope = `staff:${venueId}:${data.tableId}`;
            const operation = await checkoutKey(scope, data);
            const order = await api.post(`/venues/${venueId}/orders`, {...data, checkoutKey: operation});
            finishCheckout(scope, operation);
            return order;
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.orders(venueId) }),
    });
}