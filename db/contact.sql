-- Contact form inbox for the portfolio Worker.
-- Apply with: npm run contact:schema
-- Local workerd: npm run contact:schema:local
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS messages_created_at ON messages (created_at DESC);
CREATE INDEX IF NOT EXISTS messages_ip ON messages (ip_hash, created_at);
