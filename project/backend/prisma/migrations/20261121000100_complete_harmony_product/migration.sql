-- Additive schema updates for Harmony SE100 full product
ALTER TABLE "ProgramTopic" ADD COLUMN "objective" TEXT;
ALTER TABLE "ProgramTopic" ADD COLUMN "practiceMaterials" TEXT;

ALTER TABLE "Room" ADD COLUMN "maintenanceStatus" TEXT NOT NULL DEFAULT 'READY';
ALTER TABLE "Room" ADD COLUMN "maintenanceNote" TEXT;

ALTER TABLE "ClassSession" ADD COLUMN "onlineMeetingUrl" TEXT;
ALTER TABLE "ClassSession" ADD COLUMN "meetingPlatform" TEXT;
ALTER TABLE "ClassSession" ADD COLUMN "roomNote" TEXT;

ALTER TABLE "Account" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Account" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorAccountId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
