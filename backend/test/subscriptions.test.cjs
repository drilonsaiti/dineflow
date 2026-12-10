const {test} = require('node:test');
const assert = require('node:assert/strict');
const {BillingService} = require('../src/billing/biling.service');
test('a subscription arriving before checkout binds to its venue and reconciles the current entitlement', async () => {
    const venue={id:'00000000-0000-4000-a000-000000000001',stripeSubscriptionId:null,stripeCustomerId:null};
    const sub={id:'sub_1',customer:'cus_1',metadata:{venueId:venue.id},status:'past_due',items:{data:[{price:{id:'price_pro'}}]}};
    const events = new Set();
    const tx={$queryRaw: async()=>[],venue:{findUniqueOrThrow:async()=>venue,update:async({data})=>Object.assign(venue,data),updateMany:async()=>({count:0})},
        billingEvent:{findUnique:async({where})=>events.has(where.id),create:async({data})=>events.add(data.id)}};
    const config={getOrThrow:()=> 'test',get:key=>key==='STRIPE_PRICE_PRO'?'price_pro':'price_business'};
    const service=new BillingService({...tx,withVenueScope:(_,fn)=>fn(tx)},config);
    let id='first';
    service.stripe={webhooks:{constructEvent:()=>({id,type:'customer.subscription.updated',data:{object:sub}})},subscriptions:{retrieve:async()=>sub}};
    const deliver=()=>service.handleWebhook({rawBody:Buffer.from('fixture')},'fixture');
    await deliver(); assert.equal(venue.plan,'PRO'); assert.equal(venue.subscriptionStatus,'PAST_DUE');
    await deliver(); assert.equal(events.size,1);
    id='later';sub.status='unpaid';await deliver();assert.equal(venue.plan,'FREE');
});
