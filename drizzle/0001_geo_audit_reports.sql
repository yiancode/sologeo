CREATE TABLE IF NOT EXISTS geo_audit_reports (id text PRIMARY KEY, domain text NOT NULL, url text NOT NULL, score integer NOT NULL, grade text NOT NULL, summary text, checks jsonb NOT NULL, patches jsonb NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS geo_audit_reports_domain_idx ON geo_audit_reports(domain);
CREATE INDEX IF NOT EXISTS geo_audit_reports_domain_created_idx ON geo_audit_reports(domain, created_at);
