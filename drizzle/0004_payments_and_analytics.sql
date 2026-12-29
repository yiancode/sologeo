CREATE TABLE IF NOT EXISTS payments (id text PRIMARY KEY,user_id text REFERENCES "user"(id) ON DELETE SET NULL,provider text NOT NULL DEFAULT 'creem',creem_checkout_id text,creem_order_id text,creem_transaction_id text,product_id text,plan_key text,amount_cents integer NOT NULL,refunded_amount_cents integer NOT NULL DEFAULT 0,currency text NOT NULL DEFAULT 'USD',status text NOT NULL DEFAULT 'paid',payment_method text,is_internal boolean NOT NULL DEFAULT false,metadata jsonb,paid_at timestamptz,refunded_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS payments_creem_checkout_uidx ON payments(creem_checkout_id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_creem_order_uidx ON payments(creem_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_creem_transaction_uidx ON payments(creem_transaction_id);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments(user_id);
CREATE TABLE IF NOT EXISTS analytics_events (id text PRIMARY KEY,event_type text NOT NULL,path text NOT NULL,locale text,referrer_host text,utm_source text,utm_medium text,utm_campaign text,visitor_hash text NOT NULL,user_id text REFERENCES "user"(id) ON DELETE SET NULL,is_internal boolean NOT NULL DEFAULT false,metadata jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS analytics_events_created_idx ON analytics_events(created_at);
CREATE INDEX IF NOT EXISTS analytics_events_visitor_idx ON analytics_events(visitor_hash);
