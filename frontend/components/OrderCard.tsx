'use client';

import {createContext, memo, useContext, type ReactNode} from 'react';
import {formatCents} from '@/lib/money';
import {Check,Ellipsis,Printer} from 'lucide-react';
import {useTranslations} from 'next-intl';
import {useServerText} from '@/lib/staff-language';
import {DIET_KEYS,FILTER_KEYS,lineInfo,readyToDispatch,ticketAge,type StaffOrder} from '@/lib/tickets';
import type {TicketActions} from '@/hooks/useTicketActions';

export const TicketClock = createContext({now:0,threshold:10,timezone:"UTC"});

export interface CardProps {
    order:StaffOrder; actions:TicketActions; venueId:string;
}
// Only the first letter: German nouns and names keep their capitals.
const startLower = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);
const dates = new Map<string,Intl.DateTimeFormat>();
function serviceDate(now:number,timezone:string) {
    let formatter = dates.get(timezone);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'});
        dates.set(timezone,formatter);
    }
    return formatter.format(now);
}

export const OrderCard = memo(function OrderCard({order,actions,venueId}:CardProps) {
    const t = useTranslations('orders');
    const ready=readyToDispatch(order);
    const closed=order.status==='SERVED'||order.status==='CANCELLED';
    const manager=['MANAGER','OWNER'].includes(actions.role);
    const floor=manager||(actions.role==='STAFF'&&actions.claimed.includes(order.tableId));
    const ownStation = order.items.length > 0 && order.items.every(item=>(item.stationName ?? 'kitchen').toUpperCase()===actions.role);
    const canPrepare = manager || (['KITCHEN','BAR'].includes(actions.role) && ownStation);
    const busy=actions.pending.includes(order.id);
    const change=(status:string)=>actions.act(order,'status',{status,expectedVersion:order.version});
    const lines=order.items.filter(item=>!item.voidedAt);
    const done=lines.filter(item=>item.completedAt).length;
    const status=closed ? (order.status==='SERVED'?t('dispatched'):t('cancelled')) : order.status==='RECEIVED'&&!done ? t('new') : order.status==='VIEWED'&&!done ? t('seen') : t('preparing');
    return <article className="df-ticket" aria-label={t('kot', {number: order.dailyNumber})} aria-busy={busy}>
        <TicketHeader order={order}>
            <details className="df-menu"><summary aria-label={t('actionsFor', {number: order.dailyNumber})}><Ellipsis size={18}/></summary>
                <div>{order.customerName && <p>{order.customerName}</p>}{order.customerPhone && <a href={`tel:${order.customerPhone.replace(/[^+\d]/g,'')}`}>{order.customerPhone}</a>}<p>{formatCents(order.totalCents,order.currency ?? undefined)}</p><a href={`/admin/${venueId}/print-ticket/${order.id}`} target="_blank" rel="noreferrer"><Printer size={16}/>{t('printTicket')}</a>
                    {canPrepare && order.status==='RECEIVED' && <button disabled={busy} onClick={()=>change('VIEWED')}>{t('acknowledge')}</button>}
                    {canPrepare && order.status==='VIEWED' && <button disabled={busy} onClick={()=>change('PREPARING')}>{t('startPreparation')}</button>}
                    {canPrepare && ready && <button disabled={busy} onClick={()=>change('PREPARING')}>{t('reopenPreparation')}</button>}
                    {manager && ['RECEIVED','VIEWED'].includes(order.status) && <button className="danger" disabled={busy} onClick={()=>{if(window.confirm(t('cancelTicketAsk', {number: order.dailyNumber}))) change('CANCELLED');}}>{t('cancelTicket')}</button>}
                </div></details>
        </TicketHeader>
        <TicketLines order={order} act={actions.act} role={actions.role} {...{busy,closed,floor,manager,ready}}/>
        <button className={`df-foot ${ready?'dispatch':''}`} disabled={!ready||!floor||busy} onClick={()=>change('SERVED')}>
            {ready ? <><Check size={18}/>{t('dispatch')}</> : <>{status}{!closed && lines.length>1 && <span aria-hidden="true">{t('doneOf', {done, count: lines.length})}</span>}</>}</button>
    </article>;
});

function TicketHeader({order,children}:{order:StaffOrder;children:ReactNode}) {
    const t = useTranslations('orders');
    const {now,threshold,timezone}=useContext(TicketClock);
    const end=['SERVED','CANCELLED'].includes(order.status) && order.statusEvents?.[0]?.changedAt;
    const age=ticketAge(order,end ? Date.parse(end) : now,threshold);
    const source=order.placedBy ? order.placedBy.fullName || order.placedBy.email || t('staffOrder') : t('guestOrder');
    const day=order.businessDate?.slice(0,10);
    const type=order.orderType && order.orderType!=='Dine in' ? t(FILTER_KEYS[order.orderType]) : '';
    const facts=[type, source, day && day!==serviceDate(now,timezone) ? day : ''].filter(Boolean);
    return <header className={`df-ticket-top ${age.level}`}>
        <div className="df-where"><strong>{order.table?.label ?? (type || t('offPremises'))}</strong>
            <span>#{order.dailyNumber}, {facts.join(', ')}</span></div>
        <span className={`df-age ${age.level}`}>{age.level==='delayed'?t('late'):age.level==='warning'?t('dueSoon'):''}{age.text}</span>
        {children}
    </header>;
}

interface LineProps {
    order: StaffOrder;
    act: TicketActions['act'];
    role: string;
    busy: boolean;
    closed: boolean;
    floor: boolean;
    manager: boolean;
    ready: boolean;
}
const TicketLines = memo(function TicketLines({order,act,role,busy,closed,floor,manager,ready}:LineProps) {
    const t = useTranslations('orders');
    const serverText=useServerText();
    const courses=[...new Set(order.items.map(i=>i.courseNumber))].sort((a,b)=>a-b);
    return (
        <div className="df-lines">{order.locationFlagged && <p className="df-note">{t('checkLocation')}</p>}{order.note && <p className="df-note">{order.note}</p>}
            {courses.map(course=><div key={course}>
                {courses.length>1 && <div className="df-course"><span>{t(order.firedCourseNumbers.includes(course)?'courseFired':'courseHeld', {course})}</span>
                    {floor && !closed && !order.firedCourseNumbers.includes(course) && <button disabled={busy} onClick={()=>act(order,'fire-course',{courseNumber:course})}>{t('fireCourse')}</button>}
                </div>}
                {order.items.filter(line=>line.courseNumber===course).map(line=>{
                    const {name,variant,diet}=lineInfo(line);
                    if(line.voidedAt) return <div className="df-line done removed" key={line.id}><b>{line.quantity}×</b><span className="df-diet"/><div className="df-item"><span>{name}</span><small>{t(line.completedAt && line.completedAt < line.voidedAt ? 'takenOff' : 'dontMake', {reason: startLower(serverText(line.voidReason ?? ''))})}</small></div></div>;
                    const completed=Boolean(line.completedAt);
                    const editable=manager||(['KITCHEN','BAR'].includes(role) && (line.stationName ?? 'kitchen').toUpperCase()===role);
                    return <div className={`df-line ${completed?'done':''}`} key={line.id}><b>{line.quantity}×</b>
                        <span className={`df-diet ${diet==='Vegetarian'?'veg':diet==='Non-vegetarian'?'meat':''}`} role="img" aria-label={t(DIET_KEYS[diet])} title={t(DIET_KEYS[diet])}/>
                        <div className="df-item"><span>{name}{variant && <em> ({variant})</em>}</span>{line.note && <small>{line.note}</small>}</div>
                        {!ready&&!closed&&<button className="df-switch" role="switch" aria-checked={completed} aria-label={t(completed?'markPending':'markDone', {name})}
                            disabled={!editable||busy} onClick={()=>act(order,`items/${line.id}`,{done:!completed,expectedVersion:order.version})}><i><span/></i></button>}
                    </div>})}
            </div>)}</div>
    );
});
