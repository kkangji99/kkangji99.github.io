-- 기존 기록의 IP 접두어와 추정 위치는 NULL로 유지한다.
ALTER TABLE visits ADD COLUMN ip_prefix TEXT;
ALTER TABLE visits ADD COLUMN region TEXT;
ALTER TABLE visits ADD COLUMN city TEXT;

DROP VIEW IF EXISTS visit_log;
CREATE VIEW visit_log AS
SELECT datetime(visited_at / 1000, 'unixepoch', '+9 hours') AS visited_at_kst,
       visitor_id, entry_section, referrer_domain, device, country,
       ip_prefix, region, city, visited_at
FROM visits;

CREATE TABLE IF NOT EXISTS admin_oauth_states (
    state_hash TEXT PRIMARY KEY,
    verifier TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_expiry ON admin_oauth_states (expires_at);
CREATE INDEX IF NOT EXISTS admin_session_expiry ON admin_sessions (expires_at);
