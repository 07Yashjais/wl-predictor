-- CreateEnum
CREATE TYPE "WlType" AS ENUM ('GNWL', 'RLWL', 'PQWL', 'TQWL', 'RAC');

-- CreateEnum
CREATE TYPE "StatusKind" AS ENUM ('CNF', 'RAC', 'WL', 'OTHER');

-- CreateEnum
CREATE TYPE "OutcomeResult" AS ENUM ('CONFIRMED', 'RAC', 'WAITLISTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OutcomeSource" AS ENUM ('API', 'USER');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('ODDS_CHANGED', 'WL_MOVED', 'CONFIRMED', 'MOVED_TO_RAC', 'CHART_PREPARED');

-- CreateEnum
CREATE TYPE "AlertChannel" AS ENUM ('TELEGRAM', 'WEB_PUSH');

-- CreateEnum
CREATE TYPE "PredictionSource" AS ENUM ('PREDICT', 'PNR_CHECK', 'TRACK');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "telegramId" TEXT,
    "name" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "notifyTelegram" BOOLEAN NOT NULL DEFAULT true,
    "notifyPush" BOOLEAN NOT NULL DEFAULT true,
    "alertThreshold" INTEGER NOT NULL DEFAULT 10,
    "quietHoursStart" INTEGER,
    "quietHoursEnd" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stations" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "state" TEXT,

    CONSTRAINT "stations_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "trains" (
    "number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT,
    "originCode" TEXT,
    "destinationCode" TEXT,

    CONSTRAINT "trains_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "train_classes" (
    "id" TEXT NOT NULL,
    "trainNumber" TEXT NOT NULL,
    "classCode" TEXT NOT NULL,
    "seats" INTEGER,

    CONSTRAINT "train_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "region" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'festival',

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracked_pnrs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pnrHash" TEXT NOT NULL,
    "trainNumber" TEXT NOT NULL,
    "trainName" TEXT,
    "fromStation" TEXT,
    "toStation" TEXT,
    "travelDate" DATE NOT NULL,
    "travelClass" TEXT NOT NULL,
    "quota" TEXT NOT NULL DEFAULT 'GN',
    "wlType" "WlType",
    "originalWlPosition" INTEGER,
    "currentStatus" TEXT,
    "lastProbability" DOUBLE PRECISION,
    "chartPrepared" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "nextPollAt" TIMESTAMP(3),
    "lastPolledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tracked_pnrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pnr_snapshots" (
    "id" TEXT NOT NULL,
    "trackedPnrId" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawStatus" TEXT NOT NULL,
    "statusKind" "StatusKind" NOT NULL,
    "wlType" "WlType",
    "wlPosition" INTEGER,
    "daysToTravel" INTEGER NOT NULL,
    "chartPrepared" BOOLEAN NOT NULL DEFAULT false,
    "probability" DOUBLE PRECISION,
    "modelVersion" TEXT,

    CONSTRAINT "pnr_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outcomes" (
    "id" TEXT NOT NULL,
    "trackedPnrId" TEXT NOT NULL,
    "result" "OutcomeResult" NOT NULL,
    "source" "OutcomeSource" NOT NULL,
    "finalStatus" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trackedPnrId" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "channel" "AlertChannel" NOT NULL,
    "message" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "predictions_log" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "PredictionSource" NOT NULL,
    "trackedPnrId" TEXT,
    "inputs" JSONB NOT NULL,
    "probability" DOUBLE PRECISION NOT NULL,
    "rangeLow" DOUBLE PRECISION NOT NULL,
    "rangeHigh" DOUBLE PRECISION NOT NULL,
    "modelVersion" TEXT NOT NULL,

    CONSTRAINT "predictions_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_versions" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "trainedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metrics" JSONB,
    "artifactPath" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "model_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_telegramId_key" ON "users"("telegramId");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "train_classes_trainNumber_classCode_key" ON "train_classes"("trainNumber", "classCode");

-- CreateIndex
CREATE INDEX "holidays_date_idx" ON "holidays"("date");

-- CreateIndex
CREATE INDEX "tracked_pnrs_active_nextPollAt_idx" ON "tracked_pnrs"("active", "nextPollAt");

-- CreateIndex
CREATE UNIQUE INDEX "tracked_pnrs_userId_pnrHash_key" ON "tracked_pnrs"("userId", "pnrHash");

-- CreateIndex
CREATE INDEX "pnr_snapshots_trackedPnrId_checkedAt_idx" ON "pnr_snapshots"("trackedPnrId", "checkedAt");

-- CreateIndex
CREATE UNIQUE INDEX "outcomes_trackedPnrId_key" ON "outcomes"("trackedPnrId");

-- CreateIndex
CREATE INDEX "alerts_userId_sentAt_idx" ON "alerts"("userId", "sentAt");

-- CreateIndex
CREATE INDEX "predictions_log_createdAt_idx" ON "predictions_log"("createdAt");

-- CreateIndex
CREATE INDEX "predictions_log_modelVersion_idx" ON "predictions_log"("modelVersion");

-- CreateIndex
CREATE UNIQUE INDEX "model_versions_version_key" ON "model_versions"("version");

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "train_classes" ADD CONSTRAINT "train_classes_trainNumber_fkey" FOREIGN KEY ("trainNumber") REFERENCES "trains"("number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_pnrs" ADD CONSTRAINT "tracked_pnrs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pnr_snapshots" ADD CONSTRAINT "pnr_snapshots_trackedPnrId_fkey" FOREIGN KEY ("trackedPnrId") REFERENCES "tracked_pnrs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_trackedPnrId_fkey" FOREIGN KEY ("trackedPnrId") REFERENCES "tracked_pnrs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_trackedPnrId_fkey" FOREIGN KEY ("trackedPnrId") REFERENCES "tracked_pnrs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "predictions_log" ADD CONSTRAINT "predictions_log_trackedPnrId_fkey" FOREIGN KEY ("trackedPnrId") REFERENCES "tracked_pnrs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
