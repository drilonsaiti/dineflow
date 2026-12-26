// @vitest-environment jsdom
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {afterEach,expect,test,vi} from 'vitest';
import {StaffTexts} from '@/i18n/StaffTexts';
import {OrderCard,TicketClock} from './OrderCard';
import type {StaffOrder} from '@/lib/tickets';

afterEach(cleanup);
test('dispatch waits for the confirmed last item and the table claim', () => {
    const order: StaffOrder = {
        id:'o1', dailyNumber:822, createdAt:'2026-12-10T12:00:00Z', status:'PREPARING',
        table:{label:'12'},tableId:'t12',version:4,note:null,customerName:null,currency:'EUR',
        totalCents:750,firedCourseNumbers:[],items:[{id:'i1',quantity:1,courseNumber:1,note:null,
            menuItem:{name:'Masala Dosa'},modifiers:[]}]
    };
    const act = vi.fn(async()=>{});
    const props = {venueId:'v',timezone:'UTC',now:Date.parse(order.createdAt),threshold:10,
        actions:{role:'KITCHEN',claimed:[],pending:[],error:'',act},order};
    const wrap=(card:React.ReactNode)=><TicketClock.Provider value={props}>{card}</TicketClock.Provider>;
    const view = render(wrap(<OrderCard {...props}/>),{wrapper:StaffTexts});
    const toggle=screen.getByRole('switch',{name:'Mark Masala Dosa done'});
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(act).toHaveBeenCalledWith(order,'items/i1',{done:true,expectedVersion:4});
    expect((screen.getByRole('button',{name:'Preparing'}) as HTMLButtonElement).disabled).toBe(true);

    const ready:StaffOrder={...order,version:5,status:'READY',items:[{...order.items[0],completedAt:order.createdAt}]};
    view.rerender(wrap(<OrderCard {...props} order={ready}/>));
    expect(screen.queryByRole('switch')).toBeNull();
    const dispatch=screen.getByRole('button',{name:'Dispatch Order'}) as HTMLButtonElement;
    expect(dispatch.disabled).toBe(true);
    view.rerender(wrap(<OrderCard {...props} order={ready} actions={{...props.actions,role:'STAFF',claimed:['t12']}}/>));
    expect(dispatch.disabled).toBe(false);
    fireEvent.click(dispatch);
    expect(act).toHaveBeenLastCalledWith(ready,'status',{status:'SERVED',expectedVersion:5});
});
