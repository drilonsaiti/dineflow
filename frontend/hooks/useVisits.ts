'use client';

import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {queryKeys} from '@/lib/query-keys';

export type PaymentMethod = 'CASH' | 'CARD' | 'OTHER';
export interface Payment {method: PaymentMethod; amountCents: number; tipCents: number}

/** A party with something on the bill, seen from the floor. */
export interface OpenVisit {
    id: string;
    tableId: string;
    createdAt: string;
    orderCount: number;
    unservedCount: number;
    totalCents: number;
}

export interface BillItem {
    id: string;
    name: string;
    quantity: number;
    lineTotalCents: number;
    voidedAt: string | null;
    voidedCents: number | null;
    voidReason: string | null;
    addedByLabel: string | null;
    modifiers: string[];
}

export interface Bill {
    table: {id: string; label: string};
    venue: {name: string; timezone: string; taxRatePercent: number | null};
    visitId: string | null;
    startedAt: string | null;
    request: {id: string; paymentMethod: PaymentMethod | null; tipPercentAtRequest: number | null; guestCount: number | null} | null;
    currency: string;
    totalCents: number;
    taxCents: number;
    unservedCount: number;
    orders: {id: string; dailyNumber: number; status: string; version: number; totalCents: number; createdAt: string; items: BillItem[]}[];
}

/** Everything on the floor that changes when a bill does. */
function useRefreshFloor(venueId: string) {
    const cache = useQueryClient();
    return () => Promise.all(['open-visits', 'bill', 'orders', 'orders-for-table', 'table-requests', 'table-assignments', 'z-report']
        .map(key => cache.invalidateQueries({queryKey: [key, venueId]})));
}

export function useOpenVisits(venueId: string, enabled = true) {
    return useQuery({
        queryKey: queryKeys.openVisits(venueId),
        queryFn: () => api.get<OpenVisit[]>(`/venues/${venueId}/visits`),
        refetchInterval: 15_000,
        enabled,
    });
}

export function useBill(venueId: string, tableId: string | null) {
    return useQuery({
        queryKey: queryKeys.bill(venueId, tableId ?? 'none'),
        queryFn: () => api.get<Bill>(`/venues/${venueId}/tables/${tableId}/bill`),
        refetchInterval: 10_000,
        enabled: Boolean(tableId),
    });
}

export function useCheckoutTable(venueId: string, tableId: string) {
    const refresh = useRefreshFloor(venueId);
    return useMutation({
        mutationFn: (body: {expectedTotalCents: number; payments: Payment[]}) => api.post(`/venues/${venueId}/tables/${tableId}/checkout`, body),
        onSettled: refresh,
    });
}

export function useMoveVisit(venueId: string) {
    const refresh = useRefreshFloor(venueId);
    return useMutation({
        mutationFn: ({from, to}: {from: string; to: string}) => api.post(`/venues/${venueId}/tables/${from}/move`, {toTableId: to}),
        onSettled: refresh,
    });
}

export function useRemoveOrderItem(venueId: string) {
    const refresh = useRefreshFloor(venueId);
    return useMutation({
        mutationFn: ({orderId, itemId, reason, expectedVersion}: {orderId: string; itemId: string; reason: string; expectedVersion: number}) =>
            api.post(`/venues/${venueId}/orders/${orderId}/items/${itemId}/remove`, {reason, expectedVersion}),
        onSettled: refresh,
    });
}
