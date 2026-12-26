'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {LayoutGrid,Rows3,Layers,RefreshCw,SlidersHorizontal} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {FILTER_KEYS,shownFilters,ticketTabs,type StaffOrder,type TicketFilter} from '@/lib/tickets';
import type {TicketActions} from '@/hooks/useTicketActions';
import {OrderCard,TicketClock} from './OrderCard';

interface Props {
    orders:StaffOrder[];venueId:string;now:number;threshold:number;timezone:string;actions:TicketActions;
    online:boolean;loading:boolean;failed:boolean;refresh:()=>void;station:string;setStation:(s:string)=>void;
    settings?:ReactNode;alerts?:ReactNode;controls?:ReactNode;
}
const preferenceKey='dineflow-kds-view-v1';
export function TicketBoard({orders,venueId,now,threshold,timezone,actions,online,loading,failed,refresh,station,setStation,settings,alerts,controls}:Props){
    const t = useTranslations('orders');
    const tc = useTranslations('common');
    const [tab,setTab]=useState<TicketFilter>('All');
    const [showSettings,setShowSettings]=useState(false);
    const [view,setView]=useState({list:false,group:false,newest:false});
    useEffect(()=>{try {const stored=JSON.parse(localStorage.getItem(preferenceKey) ?? 'null');if(stored)setView({list:stored.list===true,group:stored.group===true,newest:stored.newest===true});}catch{}},[]);
    function toggle(key:keyof typeof view){const next={...view,[key]:!view[key]};setView(next);try{localStorage.setItem(preferenceKey,JSON.stringify(next));}catch{}}
    const sorted=useMemo(()=>[...orders].sort((a,b)=>(Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id))*(view.newest?-1:1)),[orders,view.newest]);
    const {counts,visible}=ticketTabs(sorted,tab,now,threshold);
    const groups=new Map<string,StaffOrder[]>();
    for(const order of visible){const key=view.group ? order.table?.label ?? t('offPremises') : '';const group=groups.get(key);if(group)group.push(order);else groups.set(key,[order]);}
    return <TicketClock.Provider value={{now,threshold,timezone}}><main className="df-board">
        <header className="df-header">
            <div className="df-title"><h1 className={t('title').length>8?'long':undefined}>{t('title')}</h1>
                <span className={`df-connection ${online?'live':''}`} role="status"><i/>{online?t('live'):t('reconnecting')}</span></div>
            <div className="df-tools">
                <button title={view.list?t('asGrid'):t('asList')} aria-label={view.list?t('showGrid'):t('showList')} aria-pressed={view.list} onClick={()=>toggle('list')}>{view.list?<LayoutGrid/>:<Rows3/>}</button>
                <button title={t('groupByTable')} aria-label={t('groupByTable')} aria-pressed={view.group} onClick={()=>toggle('group')}><Layers/></button>
                <button title={t('refreshOrders')} aria-label={t('refreshOrders')} onClick={refresh}><RefreshCw/></button>
                <button title={t('displaySettings')} aria-label={t('displaySettings')} aria-expanded={showSettings} onClick={()=>setShowSettings(!showSettings)}><SlidersHorizontal/></button>
            </div></header>
        {showSettings&&<section aria-label={t('displaySettings')} className="df-settings"><label>{t('station')} <select value={station} onChange={e=>setStation(e.target.value)}><option value="">{t('allStations')}</option><option value="kitchen">{tc('kitchen')}</option><option value="bar">{tc('bar')}</option></select></label>
            <label>{t('sort')} <select value={view.newest?'new':'old'} onChange={()=>toggle('newest')}><option value="old">{t('oldest')}</option><option value="new">{t('newest')}</option></select></label>
            {settings}<span className="df-hint">{t('lateAfter', {minutes: threshold})}</span></section>}
        <div className="df-row"><nav className="df-filters" aria-label={t('filters')}>{shownFilters(sorted,tab).map(f=><button key={f} aria-pressed={tab===f} className={f==='Delayed'&&counts.Delayed?'late':undefined} onClick={()=>setTab(f)}>{t(FILTER_KEYS[f])} <span>{counts[f]}</span></button>)}</nav>{controls}</div>
        {alerts}
        {actions.error && <p role="alert" className="df-alert">{actions.error}</p>}
        {(!online||failed)&&!loading && <p className="df-alert" role="status">{failed?t('refreshFailed'):t('connectionDropped')} <button onClick={refresh}>{t('refresh')}</button></p>}
        {loading?<div className="df-grid df-loading" role="status" aria-label={t('loadingTickets')}><i/><i/><i/></div>:!visible.length&&!failed?<div className="df-empty"><h2>{tab==='All'?t('noOpen'):t('noneIn',{filter:t(FILTER_KEYS[tab]),lower:t(FILTER_KEYS[tab]).toLowerCase()})}</h2><p>{tab==='All'?t('newAppear'):t('chooseAll')}</p></div>:
            [...groups].map(([key,tickets])=><section className="df-section" key={key} aria-label={key||t('openTickets')}>
                {key&&<h2>{key}</h2>}<div className={view.list?'df-grid df-list':'df-grid'}>{tickets.map(order=><OrderCard key={order.id} {...{order,venueId,actions}}/>)}</div></section>)}
    </main></TicketClock.Provider>;
}
