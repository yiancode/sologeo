ALTER TABLE "geo_audit_reports" ADD COLUMN IF NOT EXISTS "user_id" text;
CREATE INDEX IF NOT EXISTS "geo_audit_reports_user_id_idx" ON "geo_audit_reports" ("user_id");
CREATE INDEX IF NOT EXISTS "geo_audit_reports_user_domain_created_idx" ON "geo_audit_reports" ("user_id", "domain", "created_at");
