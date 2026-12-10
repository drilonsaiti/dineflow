CREATE TABLE "StaffInvitation" (
    id UUID PRIMARY KEY,
    "venueId" UUID NOT NULL REFERENCES "Venue"(id) ON DELETE CASCADE,
    "inviterId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role "VenueRole" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "StaffInvitation_venueId_idx" ON "StaffInvitation" ("venueId");
ALTER TABLE "StaffInvitation" ENABLE ROW LEVEL SECURITY;
