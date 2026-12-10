'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getSessionToken } from '@/lib/session';

export function useTableInfo(token: string) {
    return useQuery({
        queryKey: queryKeys.tableInfo(token),
        queryFn: () => api.get<any>(`/public/tables/${token}`, {'X-Table-Session': getSessionToken(token) ?? ''}),
        retry: false, // a deactivated/unrecognized table won't fix itself on retry
        refetchInterval: 15000,
    });
}
