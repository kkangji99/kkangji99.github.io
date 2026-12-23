CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY,
    visited_at INTEGER NOT NULL,
    day TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    visit_slot INTEGER NOT NULL,
    entry_section TEXT NOT NULL,
    referrer_domain TEXT NOT NULL,
    device TEXT NOT NULL CHECK (device IN ('desktop', 'mobile', 'tablet', 'unknown')),
    country TEXT NOT NULL,
    UNIQUE (visitor_id, visit_slot)
);

CREATE INDEX IF NOT EXISTS visits_time ON visits (visited_at DESC);

CREATE TABLE IF NOT EXISTS daily_counts (
    day TEXT PRIMARY KEY,
    count INTEGER NOT NULL CHECK (count >= 0)
);

CREATE TRIGGER IF NOT EXISTS visits_daily_limit
BEFORE INSERT ON visits
WHEN COALESCE((SELECT count FROM daily_counts WHERE day = NEW.day), 0) >= 3000
BEGIN
    SELECT RAISE(IGNORE);
END;

CREATE TRIGGER IF NOT EXISTS visits_count
AFTER INSERT ON visits
BEGIN
    INSERT INTO daily_counts (day, count) VALUES (NEW.day, 1)
    ON CONFLICT(day) DO UPDATE SET count = count + 1;
END;

CREATE VIEW IF NOT EXISTS visit_log AS
SELECT
    datetime(visited_at / 1000, 'unixepoch', '+9 hours') AS visited_at_kst,
    visitor_id,
    entry_section,
    referrer_domain,
    device,
    country,
    visited_at
FROM visits;
