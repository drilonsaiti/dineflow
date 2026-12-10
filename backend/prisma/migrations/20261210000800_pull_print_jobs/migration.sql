CREATE TYPE "PrintJobStatus" AS ENUM ('QUEUED','CLAIMED','PRINTED','FAILED');
CREATE TABLE "PrinterAgent" ("venueId" UUID PRIMARY KEY REFERENCES "Venue"(id) ON DELETE CASCADE ON UPDATE CASCADE, "tokenHash" TEXT NOT NULL);
CREATE UNIQUE INDEX "PrinterAgent_tokenHash_key" ON "PrinterAgent" ("tokenHash");
CREATE TABLE "PrintJob" (id UUID PRIMARY KEY, "orderId" UUID NOT NULL REFERENCES "Order"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    "venueId" UUID NOT NULL REFERENCES "Venue"(id) ON DELETE CASCADE ON UPDATE CASCADE, status "PrintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE UNIQUE INDEX "PrintJob_orderId_key" ON "PrintJob" ("orderId");
CREATE INDEX "PrintJob_venueId_status_createdAt_idx" ON "PrintJob" ("venueId", status, "createdAt");
ALTER TABLE "PrintJob" ENABLE ROW LEVEL SECURITY;
CREATE POLICY venue_scope ON "PrintJob" USING ("venueId" = NULLIF(current_setting('app.current_venue_id', true), '')::uuid);
ALTER TABLE "PrinterAgent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY venue_scope ON "PrinterAgent" USING ("venueId" = NULLIF(current_setting('app.current_venue_id', true), '')::uuid);
UPDATE "NotificationLog" SET recipient = 'venue-webhook' WHERE channel = 'WEBHOOK' AND recipient LIKE '%://%';
