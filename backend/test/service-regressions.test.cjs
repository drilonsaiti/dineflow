const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
const {OrdersGateway} = require('../src/orders/orders.gateway');

test('publishing after membership removal leaves the room and sends no ticket', async () => {
    const events=[];
    const socket={data:{membership:{venueId:'venue',userId:'old',exp:Date.now()/1000+300}}, leave:()=>{},emit:event=>events.push(event)};
    const gateway=new OrdersGateway({}, {venueMembership:{findMany:async()=>[]}});
    gateway.server={sockets:{adapter:{rooms:new Map([['venue:venue',new Set(['socket'])]])},sockets:new Map([['socket',socket]])}};
    await gateway.publish('venue','order_created',{});
    assert.deepEqual(events,['join_venue_error']);
});

test('stock reservations roll back together and separate course releases survive', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db,venue,cook,item,line,place,service}) => {
        const dessert=await db.menuItem.create({data:{venueId:venue.id,categoryId:item.categoryId,name:'Cake',priceCents:100,courseNumber:2,stockCount:0}});
        const second={...line,menuItemId:dessert.id};
        await assert.rejects(place([line,second]));
        assert.equal((await db.menuItem.findUnique({where:{id:item.id}})).stockCount,1);
        await db.menuItem.update({where:{id:dessert.id},data:{stockCount:1}});
        const ticket=await place([line,second]);
        await Promise.all([1,2].map(n=>service.fireCourse(venue.id,ticket.id,n,cook.id,'MANAGER')));
        const saved=await db.order.findUniqueOrThrow({where:{id:ticket.id}});
        assert.deepEqual(saved.firedCourseNumbers.sort(),[1,2]);
    }));
