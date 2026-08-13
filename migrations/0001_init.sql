CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  timezone TEXT NOT NULL DEFAULT 'America/Lima',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (id, timezone, updated_at)
VALUES (1, 'America/Lima', datetime('now'));

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  source_event_id TEXT NOT NULL UNIQUE,
  magnitude REAL NOT NULL,
  place TEXT NOT NULL,
  country_code TEXT,
  region TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  depth_km REAL,
  occurred_at TEXT NOT NULL,
  tsunami INTEGER NOT NULL DEFAULT 0,
  pager_alert TEXT,
  source_url TEXT,
  is_aftershock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_occurred ON events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_source_id ON events (source_event_id);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN (
      'pending_review',
      'queued_auto',
      'approved',
      'publishing',
      'published',
      'failed',
      'rejected'
    )),
  decision TEXT NOT NULL CHECK (decision IN ('auto', 'review')),
  decision_reason TEXT NOT NULL,
  copy_feed TEXT NOT NULL,
  copy_short TEXT NOT NULL,
  image_key TEXT,
  instagram_post_id TEXT,
  facebook_post_id TEXT,
  error_message TEXT,
  approved_at TEXT,
  published_at TEXT,
  notified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (event_id) REFERENCES events(id)
);

CREATE INDEX IF NOT EXISTS idx_posts_status ON posts (status, created_at);
