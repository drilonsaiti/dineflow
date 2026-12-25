'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {LayoutGrid,Rows3,Layers,RefreshCw,SlidersHorizontal} from 'lucide-react';
import {shownFilters,ticketTabs,type StaffOrder,type TicketFilter} from '@/lib/tickets';
import type {TicketActions} from '@/hooks/useTicketActions';
import {OrderCard,TicketClock} from './OrderCard';

interface Props {
    orders:StaffOrder[];venueId:string;now:number;threshold:number;timezone:string;actions:TicketActions;
    online:boolean;loading:boolean;failed:boolean;refresh:()=>void;station:string;setStation:(s:string)=>void;
    settings?:ReactNode;alerts?:ReactNode;
}
const preferenceKey='dineflow-kds-view-v1';
export function TicketBoard({orders,venueId,now,threshold,timezone,actions,online,loading,failed,refresh,station,setStation,settings,alerts}:Props){
    const [tab,setTab]=useState<TicketFilter>('All');
    const [showSettings,setShowSettings]=useState(false);
    const [view,setView]=useState({list:false,group:false,newest:false});
    useEffect(()=>{try {const stored=JSON.parse(localStorage.getItem(preferenceKey) ?? 'null');if(stored)setView({list:stored.list===true,group:stored.group===true,newest:stored.newest===true});}catch{}},[]);
    function toggle(key:keyof typeof view){const next={...view,[key]:!view[key]};setView(next);try{localStorage.setItem(preferenceKey,JSON.stringify(next));}catch{}}
    const sorted=useMemo(()=>[...orders].sort((a,b)=>(Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id))*(view.newest?-1:1)),[orders,view.newest]);
    const {counts,visible}=ticketTabs(sorted,tab,now,threshold);
    const groups=new Map<string,StaffOrder[]>();
    for(const order of visible){const key=view.group ? order.table?.label ?? 'Off premises' : '';const group=groups.get(key);if(group)group.push(order);else groups.set(key,[order]);}
    return <TicketClock.Provider value={{now,threshold,timezone}}><main className="df-board">
        <header className="df-header">
            <div className="df-title"><h1>Orders</h1>
                <span className={`df-connection ${online?'live':''}`} role="status"><i/>{online?'Live':'Reconnecting'}</span></div>
            <div className="df-tools">
                <button title={view.list?'Show as grid':'Show as list'} aria-label={view.list?'Show grid':'Show list'} aria-pressed={view.list} onClick={()=>toggle('list')}>{view.list?<LayoutGrid/>:<Rows3/>}</button>
                <button title="Group by table" aria-label="Group by table" aria-pressed={view.group} onClick={()=>toggle('group')}><Layers/></button>
                <button title="Refresh orders" aria-label="Refresh orders" onClick={refresh}><RefreshCw/></button>
                <button title="Display settings" aria-label="Display settings" aria-expanded={showSettings} onClick={()=>setShowSettings(!showSettings)}><SlidersHorizontal/></button>
            </div></header>
        {showSettings&&<section aria-label="Display settings" className="df-settings"><label>Station <select value={station} onChange={e=>setStation(e.target.value)}><option value="">All stations</option><option value="kitchen">Kitchen</option><option value="bar">Bar</option></select></label>
            <label>Sort <select value={view.newest?'new':'old'} onChange={()=>toggle('newest')}><option value="old">Oldest first</option><option value="new">Newest first</option></select></label>
            {settings}<span className="df-hint">Orders count as late after {threshold} min</span></section>}
        <nav className="df-filters" aria-label="Order filters">{shownFilters(sorted,tab).map(f=><button key={f} aria-pressed={tab===f} className={f==='Delayed'&&counts.Delayed?'late':undefined} onClick={()=>setTab(f)}>{f} <span>{counts[f]}</span></button>)}</nav>
        {alerts}
        {actions.error && <p role="alert" className="df-alert">{actions.error}</p>}
        {(!online||failed)&&!loading && <p className="df-alert" role="status">{failed?'Could not refresh tickets.':'The live connection dropped. Orders are checked every few seconds instead.'} <button onClick={refresh}>Refresh</button></p>}
        {loading?<div className="df-grid df-loading" role="status" aria-label="Loading tickets"><i/><i/><i/></div>:!visible.length&&!failed?<div className="df-empty"><h2>No {tab==='All'?'open':tab.toLowerCase()} tickets</h2><p>{tab==='All'?'New orders appear here as soon as guests send them.':'Choose All to see every open ticket.'}</p></div>:
            [...groups].map(([key,tickets])=><section className="df-section" key={key} aria-label={key||'Open tickets'}>
                {key&&<h2>{key}</h2>}<div className={view.list?'df-grid df-list':'df-grid'}>{tickets.map(order=><OrderCard key={order.id} {...{order,venueId,actions}}/>)}</div></section>)}
    </main></TicketClock.Provider>;
}
