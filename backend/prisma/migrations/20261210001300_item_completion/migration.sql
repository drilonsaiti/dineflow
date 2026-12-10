ALTER TABLE "OrderItem" ADD COLUMN "completedAt" TIMESTAMP(3);
UPDATE "OrderItem" l SET "completedAt" = o."updatedAt" FROM "Order" o WHERE l."orderId"=o.id AND o.status IN ('READY','SERVED');
