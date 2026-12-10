ALTER TABLE "TableRequest" ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_venue ON "TableRequest"
    USING ("venueId" = NULLIF(current_setting('app.current_venue_id', true), '')::uuid);
ALTER TABLE "StaffTableAssignment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY assignment_venue ON "StaffTableAssignment"
    USING ("venueId" = NULLIF(current_setting('app.current_venue_id', true), '')::uuid);
