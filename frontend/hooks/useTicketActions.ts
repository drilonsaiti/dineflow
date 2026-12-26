'use client';
import {useCallback,useMemo,useRef,useState} from 'react';
import {useTranslations} from 'next-intl';
import {useQueryClient} from '@tanstack/react-query';
import {api} from '@/lib/api';
import {useMyMembership} from './useVenues';
import {useCurrentUserId} from './useCurrentUser';
import {useTableAssignments} from './useTableAssignments';
import type {StaffOrder} from '@/lib/tickets';

export function useTicketActions(venueId:string) {
    const t = useTranslations('orders');
    const cache=useQueryClient();
    const {data:member}=useMyMembership(venueId);
    const {data:claims}=useTableAssignments(venueId);
    const user=useCurrentUserId();
    const active=useRef(new Set<string>());
    const [pending,setPending]=useState<string[]>([]);
    const [error,setError]=useState('');
    const act=useCallback(async(order:StaffOrder,path:string,body:object)=>{
        if(active.current.has(order.id)) return;
        active.current.add(order.id);setPending([...active.current]);setError('');
        try {await api.patch(`/venues/${venueId}/orders/${order.id}/${path}`,body);}
        catch(cause){setError(cause instanceof Error ? cause.message : t('updateFailed'));}
        finally {
            await Promise.all(['orders','orders-for-table'].map(key=>cache.invalidateQueries({queryKey:[key,venueId]})));
            active.current.delete(order.id);setPending([...active.current]);
        }
    },[venueId,cache,t]);
    return useMemo(()=>({role:member?.role ?? '',claimed:(claims ?? []).filter(c=>c.userId===user).map(c=>c.tableId),pending,error,act}),[member?.role,claims,user,pending,error,act]);
}
export type TicketActions=ReturnType<typeof useTicketActions>;
