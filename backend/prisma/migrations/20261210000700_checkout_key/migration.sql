ALTER TABLE "Order" ADD COLUMN "checkoutKey" UUID, ADD COLUMN "checkoutSignature" TEXT;
CREATE UNIQUE INDEX "Order_venueId_checkoutKey_key" ON "Order" ("venueId", "checkoutKey");
