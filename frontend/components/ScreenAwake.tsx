'use client';
import {useEffect,useState} from 'react';
import {useTranslations} from 'next-intl';
export function ScreenAwake(){
    const tc = useTranslations('common');
    const [wanted,setWanted]=useState(false);
    const [error,setError]=useState(false);
    useEffect(()=>{
        if(!wanted) return;
        let disposed=false;
        let handle:WakeLockSentinel | undefined;
        async function acquire(){
            if(document.visibilityState!=='visible') return;
            try { const next=await navigator.wakeLock.request('screen'); if(disposed) await next.release(); else handle=next; }
            catch {if(!disposed){setError(true);setWanted(false);}}
        }
        void acquire();document.addEventListener('visibilitychange',acquire);
        return ()=>{disposed=true;document.removeEventListener('visibilitychange',acquire);void handle?.release();};
    },[wanted]);
    return <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={wanted} onChange={e=>{setError(false);setWanted(e.target.checked);}}/>{tc('keepAwake')} {error && <span role="status">{tc('unavailable')}</span>}</label>;
}
