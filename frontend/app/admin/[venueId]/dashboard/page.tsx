'use client';
import {use,useEffect,useRef,useState} from 'react';
import {TicketBoard} from '@/components/TicketBoard';
import {PrinterAttention} from '@/components/PrinterAttention';
import {TableRequestsPanel} from '@/components/TableRequestsPanel';
import {ScreenAwake} from '@/components/ScreenAwake';
import {useOrders} from '@/hooks/useOrders';
import {useServiceClock} from '@/hooks/useServiceClock';
import {useTicketActions} from '@/hooks/useTicketActions';
import {subscribeQueue} from '@/lib/queue-sync';
import {acquireSocket,joinVenueRoom} from '@/lib/socket';
import {enableSound,playNotificationSound} from '@/lib/notification-sound';

export default function Dashboard({params}:{params:Promise<{venueId:string}>}){
    const {venueId}=use(params);
    const [station,setStation]=useState('');
    const [live,setLive]=useState(false);
    const [sound,setSound]=useState(false);
    const [audioError,setAudioError]=useState('');
    const actions=useTicketActions(venueId);
    const clock=useServiceClock(venueId);
    const {data:orders,refetch,isPending,isError}=useOrders(venueId,station||undefined);
    const alerts=useRef({sound,actions}); alerts.current={sound,actions};
    useEffect(()=>{
        const {socket,release}=acquireSocket();
        const stop=subscribeQueue(socket,{venueId,station},()=>joinVenueRoom(venueId,station||undefined),()=>refetch(),setLive,(event,notice)=>{
            if(!alerts.current.sound) return;
            if(event==='order_created') playNotificationSound('order');
            else if(notice.status==='READY' && (['OWNER','MANAGER'].includes(alerts.current.actions.role)||alerts.current.actions.claimed.includes(notice.tableId))) playNotificationSound('ready');
        });
        return ()=>{stop();release();};
    },[venueId,station,refetch]);
    return <TicketBoard {...clock} orders={orders??[]} actions={actions} venueId={venueId} station={station} setStation={setStation}
        online={live&&!isError} loading={isPending} failed={isError} refresh={()=>void refetch()}
        alerts={<><PrinterAttention venueId={venueId}/><TableRequestsPanel venueId={venueId} soundOn={sound}/></>}
        settings={<><button aria-pressed={sound} onClick={async()=>{if(sound){setSound(false);return;}try{await enableSound();setSound(true);setAudioError('');}catch{setAudioError('Sound is blocked.');}}}>{sound?'Mute alerts':'Enable and test sound'}</button>
            <ScreenAwake/>{audioError&&<span role="alert">{audioError}</span>}</>}/>;
}
