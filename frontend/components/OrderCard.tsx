'use client';

import {createContext, memo, useContext} from 'react';
import {formatCents} from '@/lib/money';
import {AlarmClock,Check,Clock3,Ellipsis,Printer,UserRound,UtensilsCrossed} from 'lucide-react';
import {lineInfo,readyToDispatch,ticketAge,type StaffOrder} from '@/lib/tickets';
import type {TicketActions} from '@/hooks/useTicketActions';

export const TicketClock = createContext({now:0,threshold:10,timezone:"UTC"});

export interface CardProps {
    order:StaffOrder; actions:TicketActions; venueId:string;
}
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
    const ready=readyToDispatch(order);
    const closed=order.status==='SERVED'||order.status==='CANCELLED';
    const manager=['MANAGER','OWNER'].includes(actions.role);
    const floor=manager||(actions.role==='STAFF'&&actions.claimed.includes(order.tableId));
    const ownStation = order.items.length > 0 && order.items.every(item=>(item.stationName ?? 'kitchen').toUpperCase()===actions.role);
    const canPrepare = manager || (['KITCHEN','BAR'].includes(actions.role) && ownStation);
    const busy=actions.pending.includes(order.id);
    const change=(status:string)=>actions.act(order,'status',{status,expectedVersion:order.version});
    const type=order.orderType ?? 'Dine in';
    return <article className="df-ticket" aria-label={`KOT #${order.dailyNumber}`} aria-busy={busy}>
        <div className="df-ticket-top">
            <span className="df-channel"><UtensilsCrossed size={15}/>{type}</span>
            <div className="df-table">{order.table && <span><UtensilsCrossed size={14}/>{order.table.label}</span>}
                <details className="df-menu"><summary aria-label={`Actions for ticket ${order.dailyNumber}`}><Ellipsis size={17}/></summary>
                    <div><p>{order.status.toLowerCase()}</p>{order.customerName && <p>{order.customerName}</p>}<p>{formatCents(order.totalCents,order.currency ?? undefined)}</p><a href={`/admin/${venueId}/print-ticket/${order.id}`} target="_blank" rel="noreferrer"><Printer size={15}/>Print ticket</a>
                        {canPrepare && order.status==='RECEIVED' && <button disabled={busy} onClick={()=>change('VIEWED')}>Acknowledge</button>}
                        {canPrepare && order.status==='VIEWED' && <button disabled={busy} onClick={()=>change('PREPARING')}>Start preparation</button>}
                        {canPrepare && ready && <button disabled={busy} onClick={()=>change('PREPARING')}>Reopen preparation</button>}
                        {manager && ['RECEIVED','VIEWED'].includes(order.status) && <button disabled={busy} onClick={()=>{if(window.confirm('Cancel ticket #'+order.dailyNumber+'?')) change('CANCELLED');}}>Cancel ticket</button>}
                    </div></details></div>
        </div>
        <TicketMeta order={order}/>
        <TicketLines order={order} act={actions.act} role={actions.role} {...{busy,closed,floor,manager,ready}}/>
        <button className={`df-foot ${ready?'dispatch':''}`} disabled={!ready||!floor||busy} onClick={()=>change('SERVED')}>
            {ready&&<Check size={17}/>} {closed ? (order.status==='SERVED'?'Dispatched':'Cancelled') : ready?'Dispatch Order':'Preparing'}</button>
    </article>;
});

function TicketMeta({order}:{order:StaffOrder}) {
    const {now,threshold,timezone}=useContext(TicketClock);
    const end=['SERVED','CANCELLED'].includes(order.status) && order.statusEvents?.[0]?.changedAt;
    const age=ticketAge(order,end ? Date.parse(end) : now,threshold);
    const source=order.placedBy ? order.placedBy.fullName || order.placedBy.email || 'Staff' : 'Table QR';
    const today=serviceDate(now,timezone);
    const day=order.businessDate?.slice(0,10);
    return <div className="df-meta"><div><span className="df-kot">KOT</span><strong>#{order.dailyNumber}</strong>{day && day!==today && <small>{day}</small>}</div>
            <div className="df-attribution"><span className={`df-age ${age.level}`}>{age.level==='delayed'?<AlarmClock size={14}/>:<Clock3 size={14}/>}
                {age.level==='delayed'?'Late · ':age.level==='warning'?'Due soon · ':''}{age.text}</span>
                <span className="df-source"><UserRound size={13}/>{source}</span></div></div>;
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
    const courses=[...new Set(order.items.map(i=>i.courseNumber))].sort((a,b)=>a-b);
    return (
        <div className="df-lines">{order.locationFlagged && <p className="df-note">Check guest location</p>}{order.note && <p className="df-note">{order.note}</p>}
            {courses.map(course=><div key={course}>
                {courses.length>1 && <div className="df-course">Course {course} · {order.firedCourseNumbers.includes(course)?'Fired':'Held'}
                    {floor && !closed && !order.firedCourseNumbers.includes(course) && <button disabled={busy} onClick={()=>act(order,'fire-course',{courseNumber:course})}>Fire course</button>}
                </div>}
                {order.items.filter(line=>line.courseNumber===course).map(line=>{
                    const {name,variant,diet}=lineInfo(line);
                    const completed=Boolean(line.completedAt);
                    const editable=manager||(['KITCHEN','BAR'].includes(role) && (line.stationName ?? 'kitchen').toUpperCase()===role);
                    return <div className={`df-line ${completed?'done':''}`} key={line.id}><b>{line.quantity}×</b>
                        <span className={`df-diet ${diet==='Vegetarian'?'veg':diet==='Non-vegetarian'?'meat':''}`} role="img" aria-label={diet} title={diet}/>
                        <div className="df-item"><span>{name}{variant && <em> ({variant})</em>}</span>{line.note && <small>{line.note}</small>}</div>
                        {!ready&&!closed&&<button className="df-switch" role="switch" aria-checked={completed} aria-label={`Mark ${name} ${completed?'pending':'done'}`}
                            disabled={!editable||busy} onClick={()=>act(order,`items/${line.id}`,{done:!completed,expectedVersion:order.version})}><i><span/></i></button>}
                    </div>})}
            </div>)}</div>
    );
});
