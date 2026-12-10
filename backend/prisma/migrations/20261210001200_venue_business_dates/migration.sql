ALTER TABLE "Order" ADD COLUMN "businessDate" DATE;
WITH dates AS (SELECT o.id, o."venueId", o."dailyNumber", (o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE coalesce(z.name,'UTC'))::date AS day FROM "Order" o JOIN "Venue" v ON v.id=o."venueId" LEFT JOIN pg_timezone_names z ON z.name=v.timezone),
ranked AS (SELECT *,count(*) OVER (PARTITION BY "venueId",day,"dailyNumber") AS n FROM dates)
UPDATE "Order" o SET "businessDate"=r.day FROM ranked r WHERE r.id=o.id AND r.n=1;
INSERT INTO "DailyOrderCounter" ("venueId",day,"lastValue") SELECT o."venueId"::text, (o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE coalesce(z.name,'UTC'))::date, max(o."dailyNumber") FROM "Order" o JOIN "Venue" v ON v.id=o."venueId" LEFT JOIN pg_timezone_names z ON z.name=v.timezone GROUP BY 1,2
ON CONFLICT ("venueId",day) DO UPDATE SET "lastValue"=greatest(EXCLUDED."lastValue","DailyOrderCounter"."lastValue");
CREATE UNIQUE INDEX "Order_venueId_businessDate_dailyNumber_key" ON "Order"("venueId","businessDate","dailyNumber");
