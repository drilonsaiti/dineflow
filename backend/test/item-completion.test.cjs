const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
test('item completion persists, readies the full ticket, and dispatch can be replayed', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db,venue,cook,item,line,place,service}) => {
        await db.menuItem.update({where:{id:item.id},data:{stockCount:null}});
        const order=await place([line,{...line,note:'No salt'}]);
        const toggle=(index,done,version,role='KITCHEN')=>service.setItemDone(venue.id,order.id,order.items[index].id,done,version,cook.id,role);
        await assert.rejects(toggle(0,true,0,'BAR'),e=>e.getStatus()===403);
        await toggle(0,true,0);
        await toggle(0,true,0);
        await assert.rejects(service.advanceStatus(venue.id,order.id,'SERVED',cook.id,'MANAGER',1));
        await toggle(1,true,1);
        const ready=await service.getOneForVenue(venue.id,order.id);
        assert.equal(ready.status,'READY');
        assert.ok(ready.items.every(i=>i.completedAt));
        await service.advanceStatus(venue.id,order.id,'SERVED',cook.id,'MANAGER',2);
        await service.advanceStatus(venue.id,order.id,'SERVED',cook.id,'MANAGER',2);
        assert.equal(await db.orderStatusEvent.count({where:{orderId:order.id,status:'SERVED'}}),1);
    }));
