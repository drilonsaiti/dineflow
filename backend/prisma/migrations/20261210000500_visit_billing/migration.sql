-- Deploy between services after cash settlement. Historical sittings cannot be inferred from their timestamps.
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM "TableRequest" WHERE type = 'REQUEST_BILL_CASH' AND status <> 'RESOLVED') THEN
        RAISE EXCEPTION 'Settle outstanding cash bills before migrating visit billing';
    END IF;
END $$;
UPDATE "TableSession" SET status = 'CLOSED', "closedAt" = now() WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX "TableSession_one_active" ON "TableSession" ("tableId") WHERE status = 'ACTIVE';
ALTER TABLE "Order" ADD COLUMN "sessionId" TEXT REFERENCES "TableSession"(id) ON UPDATE CASCADE ON DELETE RESTRICT, ADD COLUMN currency TEXT;
ALTER TABLE "TableCartItem" ADD COLUMN "sessionId" TEXT REFERENCES "TableSession"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "TableRequest" ADD COLUMN "sessionId" TEXT REFERENCES "TableSession"(id) ON UPDATE CASCADE ON DELETE RESTRICT, ADD COLUMN "shareCents" INTEGER[] NOT NULL DEFAULT '{}';
CREATE INDEX "Order_sessionId_idx" ON "Order" ("sessionId");
CREATE INDEX "TableCartItem_sessionId_idx" ON "TableCartItem" ("sessionId");
CREATE INDEX "TableRequest_sessionId_idx" ON "TableRequest" ("sessionId");
