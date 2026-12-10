ALTER TABLE "OrderItem" ADD COLUMN "itemName" TEXT, ADD COLUMN "stationName" TEXT;
UPDATE "OrderItem" l SET "itemName"=m.name,"stationName"=lower(coalesce(c.station,'kitchen')) FROM "MenuItem" m JOIN "MenuCategory" c ON c.id=m."categoryId" WHERE l."menuItemId"=m.id;
ALTER TABLE "OrderItemModifier" ADD COLUMN "optionName" TEXT, ALTER COLUMN "modifierOptionId" DROP NOT NULL;
UPDATE "OrderItemModifier" m SET "optionName"=o.name FROM "ModifierOption" o WHERE o.id=m."modifierOptionId";
ALTER TABLE "OrderItemModifier" DROP CONSTRAINT "OrderItemModifier_modifierOptionId_fkey", ADD FOREIGN KEY ("modifierOptionId") REFERENCES "ModifierOption"(id) ON DELETE SET NULL ON UPDATE CASCADE;
