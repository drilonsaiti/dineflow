import {expect,test} from 'vitest';
import {ticketAge, ticketTabs, lineInfo, readyToDispatch, type TicketLine} from './tickets';
test('the same filtered tickets drive counts and delayed state',()=>{
    const createdAt = '2026-01-01T12:00:00Z';
    const now=Date.parse(createdAt)+601000;
    const base={id:'a',createdAt,status:'PREPARING',items:[]} as any;
    const tickets=[base,{...base,id:'b',status:'READY'}];
    expect(ticketTabs(tickets,'Delayed',now,10).visible.map(o=>o.id)).toEqual(['a']);
    expect(ticketTabs(tickets,'All',now,10).counts['Dine in']).toBe(2);
    expect(ticketAge(base,now,10)).toMatchObject({text:'10:01',level:'delayed'});
    expect(ticketAge(base,Date.parse(createdAt)-1000,10).text).toBe('00:00');
});

test('line labels use purchased names, modifiers and explicit dietary data',()=>{
    const line:TicketLine={id:'i',quantity:1,courseNumber:1,note:null,itemName:'Dosa',menuItem:{name:'Updated'},modifiers:[{optionName:'2 pcs'}]};
    expect(lineInfo(line)).toEqual({name:'Dosa',variant:'2 pcs',diet:'Dietary status unknown'});
    const tagged={...line,menuItem:{...line.menuItem,tags:[{tag:{label:'Vegan',kind:'dietary'}}]}};
    expect(lineInfo(tagged).diet).toBe('Vegetarian');
    const ready={status:'READY',items:[line]} as Parameters<typeof readyToDispatch>[0];
    expect(readyToDispatch(ready)).toBe(false);
    expect(readyToDispatch({...ready,items:[]})).toBe(false);
    expect(readyToDispatch({...ready,items:[{...line,completedAt:'2026-01-01'}]})).toBe(true);
});

test.each([50,100,200])('a rush with %i active tickets preserves every filter count', count=>{
    const now=Date.parse('2026-12-10T12:00:00Z');
    const orders=Array.from({length:count},(_,i)=>({
        id:String(i),createdAt:new Date(now-i*60000).toISOString(),status:'PREPARING'
    } as Parameters<typeof ticketTabs>[0][number]));
    const {visible,counts}=ticketTabs(orders,'Delayed',now,10);
    expect(visible).toHaveLength(count-10);
    expect(counts.Delayed).toBe(visible.length);
    expect(counts.All).toBe(count);
});
