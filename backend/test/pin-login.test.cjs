const {test} = require('node:test');
const assert = require('node:assert/strict');
const {StaffAuthController} = require('../src/staff/staff-auth.controller');
test('a failure from another device does not consume this device’s PIN attempts', async () => {
    let scope;
    const tx={venueMembership:{count:async()=>0},$queryRaw:async()=>[],staffLoginAttempt:{deleteMany:async()=>{},count:async({where})=>{scope=where;return where.sourceKey?0:5;},create:async()=>({id:'fixture'})}};
    const ctrl=new StaffAuthController({...tx,$transaction:fn=>fn(tx)}, {getOrThrow:()=> 'fixture'});
    await assert.rejects(ctrl.login({email:'worker@example.invalid',pin:'1234'},{ip:'127.0.0.1'}));
    assert.ok(scope.sourceKey);
});
