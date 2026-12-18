'use client';

import {useQuery} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {queryKeys} from '@/lib/query-keys';
import type {StaffOrder} from '@/lib/tickets';
import {isVenueRoomLive} from '@/lib/socket';

/** Live socket: events trigger refetches, so a slow poll is only a safety net.
 * No socket: poll every 10s so tickets still show up promptly. */
const orderPollInterval = () => (isVenueRoomLive() ? 30_000 : 10_000);

export function useOrders(venueId: string, station?: string) {
    return useQuery({
        refetchInterval: orderPollInterval,
        queryKey: queryKeys.orders(venueId, station),
        queryFn: () => api.get<StaffOrder[]>(`/venues/${venueId}/orders${station ? `?station=${encodeURIComponent(station)}` : ''}`),
    });
}

export function useOrdersForTable(venueId: string, tableId: string | null) {
    return useQuery({
        queryKey: tableId ? queryKeys.ordersForTable(venueId, tableId) : ['orders-for-table', 'none'],
        queryFn: () => api.get<StaffOrder[]>(`/venues/${venueId}/tables/${tableId}/orders`),
        refetchInterval: orderPollInterval,
        enabled: !!tableId, // only fetches once a table is actually selected
    });
}

export function useOrder(venueId: string, orderId: string) {
    return useQuery({
        queryKey: queryKeys.order(venueId, orderId),
        queryFn: () => api.get<StaffOrder>(`/venues/${venueId}/orders/${orderId}`),
    });
}
