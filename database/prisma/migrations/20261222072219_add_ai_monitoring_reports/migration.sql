-- CreateEnum
CREATE TYPE "MonitoringReportType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "MonitoringReportStatus" AS ENUM ('PENDING', 'COMPLETED', 'FALLBACK', 'FAILED');

-- CreateTable
CREATE TABLE "ai_monitoring_reports" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "report_type" "MonitoringReportType" NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "content" JSONB NOT NULL,
    "summary_text" TEXT NOT NULL,
    "status" "MonitoringReportStatus" NOT NULL DEFAULT 'PENDING',
    "trigger_source" TEXT NOT NULL DEFAULT 'MANUAL',
    "generated_by_id" TEXT,
    "error_message" TEXT,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_monitoring_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_monitoring_reports_workspace_id_report_type_generated_at_idx" ON "ai_monitoring_reports"("workspace_id", "report_type", "generated_at");

-- CreateIndex
CREATE INDEX "ai_monitoring_reports_workspace_id_status_idx" ON "ai_monitoring_reports"("workspace_id", "status");

-- AddForeignKey
ALTER TABLE "ai_monitoring_reports" ADD CONSTRAINT "ai_monitoring_reports_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_monitoring_reports" ADD CONSTRAINT "ai_monitoring_reports_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
