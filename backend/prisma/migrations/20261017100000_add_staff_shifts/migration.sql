CREATE TABLE "StaffShift" (
  "id" TEXT NOT NULL,
  "venueId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffShift_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShiftSwapRequest" (
  "id" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "requesterId" UUID NOT NULL,
  "targetId" UUID,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShiftSwapRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StaffShift_venueId_startsAt_idx" ON "StaffShift"("venueId", "startsAt");
CREATE INDEX "StaffShift_userId_startsAt_idx" ON "StaffShift"("userId", "startsAt");
CREATE INDEX "ShiftSwapRequest_shiftId_status_idx" ON "ShiftSwapRequest"("shiftId", "status");
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "StaffShift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
