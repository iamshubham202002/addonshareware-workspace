import { pool } from './client.js';

const schema = `
CREATE TABLE IF NOT EXISTS "Organization" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "phone" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "logoUrl" TEXT,
  "description" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "AdminUser" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Event" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "eventDate" TIMESTAMPTZ NOT NULL,
  "startTime" TEXT NOT NULL,
  "endTime" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'OFFLINE',
  "venue" TEXT NOT NULL,
  "organizerDetails" TEXT NOT NULL,
  "contactEmail" TEXT NOT NULL,
  "contactPhone" TEXT NOT NULL,
  "bannerUrl" TEXT,
  "logoUrl" TEXT,
  "galleryImages" TEXT NOT NULL DEFAULT '[]',
  "promoVideoUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "takenDownReason" TEXT,
  "maxCapacity" INTEGER NOT NULL DEFAULT 100,
  "registrationStart" TIMESTAMPTZ NOT NULL,
  "registrationEnd" TIMESTAMPTZ NOT NULL,
  "landingPageConfig" TEXT NOT NULL,
  "formSchema" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "TicketCategory" (
  "id" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "quantity" INTEGER NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Registration" (
  "id" TEXT PRIMARY KEY,
  "registrationCode" TEXT NOT NULL UNIQUE,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE,
  "ticketCategoryId" TEXT NOT NULL REFERENCES "TicketCategory"("id"),
  "participantName" TEXT NOT NULL,
  "participantEmail" TEXT NOT NULL,
  "participantPhone" TEXT NOT NULL DEFAULT '',
  "formData" TEXT NOT NULL,
  "uploadedFiles" TEXT NOT NULL DEFAULT '[]',
  "qrPayload" TEXT NOT NULL,
  "emailStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "emailPreviewUrl" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "EventReport" (
  "id" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE,
  "reporterEmail" TEXT,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "Organization" ALTER COLUMN "updatedAt" SET DEFAULT NOW();
ALTER TABLE "Event" ALTER COLUMN "updatedAt" SET DEFAULT NOW();
ALTER TABLE "TicketCategory" ALTER COLUMN "updatedAt" SET DEFAULT NOW();

CREATE INDEX IF NOT EXISTS "Event_organizationId_idx" ON "Event"("organizationId");
CREATE INDEX IF NOT EXISTS "Event_status_idx" ON "Event"("status");
CREATE INDEX IF NOT EXISTS "TicketCategory_eventId_idx" ON "TicketCategory"("eventId");
CREATE INDEX IF NOT EXISTS "Registration_eventId_idx" ON "Registration"("eventId");
CREATE INDEX IF NOT EXISTS "Registration_ticketCategoryId_idx" ON "Registration"("ticketCategoryId");
CREATE INDEX IF NOT EXISTS "Registration_participantEmail_idx" ON "Registration"("participantEmail");
CREATE INDEX IF NOT EXISTS "Registration_createdAt_idx" ON "Registration"("createdAt");
CREATE INDEX IF NOT EXISTS "EventReport_eventId_idx" ON "EventReport"("eventId");
`;

export async function ensureSchema() {
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
}
