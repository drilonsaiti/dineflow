'use client';

import {useQuery} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {queryKeys} from '@/lib/query-keys';
import type {StaffOrder} from '@/lib/tickets';

export function useOrders(venueId: string, station?: string) {
    return useQuery({
        refetchInterval: 10000,
        queryKey: queryKeys.orders(venueId, station),
        queryFn: () => api.get<StaffOrder[]>(`/venues/${venueId}/orders${station ? `?station=${encodeURIComponent(station)}` : ''}`),
    });
}

export function useOrdersForTable(venueId: string, tableId: string | null) {
    return useQuery({
        queryKey: tableId ? queryKeys.ordersForTable(venueId, tableId) : ['orders-for-table', 'none'],
        queryFn: () => api.get<StaffOrder[]>(`/venues/${venueId}/tables/${tableId}/orders`),
        refetchInterval: 10000,
        enabled: !!tableId, // only fetches once a table is actually selected
    });
}

export function useOrder(venueId: string, orderId: string) {
    return useQuery({
        queryKey: queryKeys.order(venueId, orderId),
        queryFn: () => api.get<StaffOrder>(`/venues/${venueId}/orders/${orderId}`),
    });
}
