'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { sessionHeaders } from '@/lib/session';

export function useTableInfo(token: string) {
    return useQuery({
        queryKey: queryKeys.tableInfo(token),
        queryFn: () => api.get<any>(`/public/tables/${token}`, sessionHeaders(token)),
        retry: false, // a deactivated/unrecognized table won't fix itself on retry
        refetchInterval: 30000,
    });
}
