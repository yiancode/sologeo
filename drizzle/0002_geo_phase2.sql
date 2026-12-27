CREATE TABLE IF NOT EXISTS geo_deep_scans (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  url text NOT NULL,
  average_score integer NOT NULL,
  result jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geo_deep_scans_user_id_idx ON geo_deep_scans (user_id);
CREATE INDEX IF NOT EXISTS geo_deep_scans_created_at_idx ON geo_deep_scans (created_at);
CREATE TABLE IF NOT EXISTS geo_comparisons (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  target_domain text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geo_comparisons_user_id_idx ON geo_comparisons (user_id);
CREATE INDEX IF NOT EXISTS geo_comparisons_target_domain_idx ON geo_comparisons (target_domain);
