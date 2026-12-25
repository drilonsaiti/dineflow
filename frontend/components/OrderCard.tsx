'use client';

import {createContext, memo, useContext, type ReactNode} from 'react';
import {formatCents} from '@/lib/money';
import {Check,Ellipsis,Printer} from 'lucide-react';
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
    const done=order.items.filter(item=>item.completedAt).length;
    const status=closed ? (order.status==='SERVED'?'Dispatched':'Cancelled') : order.status==='RECEIVED'&&!done ? 'New' : order.status==='VIEWED'&&!done ? 'Seen' : 'Preparing';
    return <article className="df-ticket" aria-label={`KOT #${order.dailyNumber}`} aria-busy={busy}>
        <TicketHeader order={order}>
            <details className="df-menu"><summary aria-label={`Actions for ticket ${order.dailyNumber}`}><Ellipsis size={18}/></summary>
                <div>{order.customerName && <p>{order.customerName}</p>}<p>{formatCents(order.totalCents,order.currency ?? undefined)}</p><a href={`/admin/${venueId}/print-ticket/${order.id}`} target="_blank" rel="noreferrer"><Printer size={16}/>Print ticket</a>
                    {canPrepare && order.status==='RECEIVED' && <button disabled={busy} onClick={()=>change('VIEWED')}>Acknowledge</button>}
                    {canPrepare && order.status==='VIEWED' && <button disabled={busy} onClick={()=>change('PREPARING')}>Start preparation</button>}
                    {canPrepare && ready && <button disabled={busy} onClick={()=>change('PREPARING')}>Reopen preparation</button>}
                    {manager && ['RECEIVED','VIEWED'].includes(order.status) && <button className="danger" disabled={busy} onClick={()=>{if(window.confirm('Cancel ticket #'+order.dailyNumber+'?')) change('CANCELLED');}}>Cancel ticket</button>}
                </div></details>
        </TicketHeader>
        <TicketLines order={order} act={actions.act} role={actions.role} {...{busy,closed,floor,manager,ready}}/>
        <button className={`df-foot ${ready?'dispatch':''}`} disabled={!ready||!floor||busy} onClick={()=>change('SERVED')}>
            {ready ? <><Check size={18}/>Dispatch Order</> : <>{status}{!closed && order.items.length>1 && <span aria-hidden="true">{done} of {order.items.length} done</span>}</>}</button>
    </article>;
});

function TicketHeader({order,children}:{order:StaffOrder;children:ReactNode}) {
    const {now,threshold,timezone}=useContext(TicketClock);
    const end=['SERVED','CANCELLED'].includes(order.status) && order.statusEvents?.[0]?.changedAt;
    const age=ticketAge(order,end ? Date.parse(end) : now,threshold);
    const source=order.placedBy ? order.placedBy.fullName || order.placedBy.email || 'Staff' : 'Guest order';
    const day=order.businessDate?.slice(0,10);
    const facts=[order.orderType && order.orderType!=='Dine in' ? order.orderType : '', source, day && day!==serviceDate(now,timezone) ? day : ''].filter(Boolean);
    return <header className={`df-ticket-top ${age.level}`}>
        <div className="df-where"><strong>{order.table?.label ?? order.orderType ?? 'Off premises'}</strong>
            <span>#{order.dailyNumber}, {facts.join(', ')}</span></div>
        <span className={`df-age ${age.level}`}>{age.level==='delayed'?'Late · ':age.level==='warning'?'Due soon · ':''}{age.text}</span>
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
    const courses=[...new Set(order.items.map(i=>i.courseNumber))].sort((a,b)=>a-b);
    return (
        <div className="df-lines">{order.locationFlagged && <p className="df-note">Check guest location</p>}{order.note && <p className="df-note">{order.note}</p>}
            {courses.map(course=><div key={course}>
                {courses.length>1 && <div className="df-course"><span>Course {course}, {order.firedCourseNumbers.includes(course)?'fired':'held'}</span>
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
