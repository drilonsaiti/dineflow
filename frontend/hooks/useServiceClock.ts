'use client';
import {useEffect,useState} from 'react';
import {useVenueBasics} from './useVenueBasics';
export function useServiceClock(venueId: string) {
    const {data} = useVenueBasics(venueId);
    const [tick,setTick] = useState(0);
    useEffect(()=>{setTick(performance.now()); const id=setInterval(()=>setTick(performance.now()),1000);return ()=>clearInterval(id);},[]);
    return {now:data ? Date.parse(data.serverNow) + Math.max(0,tick-data.receivedAt) : Date.now(),threshold:data?.lateOrderThresholdMinutes ?? 10,timezone:data?.timezone ?? 'UTC'};
}
