const {test} = require('node:test');
const assert = require('node:assert/strict');
const {withOrders} = require('./helpers/orders-db.cjs');
test('a ticket keeps its course and names after menu editing', {skip: !process.env.DINEFLOW_TEST_DATABASE_URL}, () =>
    withOrders(async ({db, venue, item, line, place, service}) => {
        await db.menuItem.update({where:{id:item.id},data:{courseNumber:2}});
        const group = await db.modifierGroup.create({data:{menuItemId:item.id,name:'Size',options:{create:{name:'Large'}}},include:{options:true}});
        const order = await place([{...line,modifiers:[{modifierOptionId:group.options[0].id}]}]);
        assert.equal(order.items[0].courseNumber,2);
        await db.menuItem.update({where:{id:item.id},data:{name:'Other'}});
        await db.modifierGroup.delete({where:{id:group.id}});
        const [old] = (await service.getOneForVenue(venue.id, order.id)).items;
        assert.equal(old.itemName,'Soup');
        assert.equal(old.modifiers[0].optionName,'Large');
    }));
