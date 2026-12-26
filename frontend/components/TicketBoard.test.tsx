// @vitest-environment jsdom
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {afterEach,expect,test,vi} from 'vitest';
import {StaffTexts} from '@/i18n/StaffTexts';
import {TicketBoard} from './TicketBoard';
import type {StaffOrder} from '@/lib/tickets';

afterEach(cleanup);
test('a clock tick updates the late filter without rebuilding item rows', () => {
    const createdAt='2026-12-10T12:00:00Z';
    const name=vi.fn(()=>'Coconut rice');
    const order: StaffOrder={
        id:'one',dailyNumber:1,version:0,tableId:'1',table:{label:'Table 1'},createdAt,
        status:'RECEIVED',totalCents:100,currency:'EUR',note:null,customerName:null,
        firedCourseNumbers:[],items:[{id:'line',quantity:1,courseNumber:1,note:null,
            get itemName(){return name()},menuItem:{name:'Rice'},modifiers:[]}]
    };
    // Order-type tabs only appear once a ticket is not dine-in.
    const pickUp: StaffOrder={...order,id:'two',dailyNumber:2,items:[],status:'READY',orderType:'Pick up'};
    const props={orders:[order,pickUp],venueId:'v',now:Date.parse(createdAt)+599000,threshold:10,timezone:'UTC',
        actions:{role:'KITCHEN',claimed:[],pending:[],error:'',act:async()=>{}},online:true,
        loading:false,failed:false,refresh:()=>{},station:'',setStation:()=>{}};
    const view=render(<TicketBoard {...props}/>,{wrapper:StaffTexts});
    expect(screen.getByRole('button',{name:'Delayed 0'})).toBeDefined();
    const reads=name.mock.calls.length;
    view.rerender(<TicketBoard {...props} now={props.now+1000}/>);
    expect(screen.getByText('Late · 10:00')).toBeDefined();
    fireEvent.click(screen.getByRole('button',{name:'Delayed 1'}));
    expect(screen.getByRole('article',{name:'KOT #1'})).toBeDefined();
    expect(screen.queryByRole('article',{name:'KOT #2'})).toBeNull();
    expect(name).toHaveBeenCalledTimes(reads);
    fireEvent.click(screen.getByRole('button',{name:'Delivery 0'}));
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.getByText('No delivery tickets')).toBeDefined();
    view.rerender(<TicketBoard {...props} orders={[order]}/>);
    fireEvent.click(screen.getByRole('button',{name:'All 1'}));
    expect(screen.queryByRole('button',{name:/Pick up|Delivery|Online/})).toBeNull();
});
