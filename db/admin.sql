-- Content overrides for the portfolio editor (/admin).
-- Apply with: npm run admin:schema
-- Local workerd: npm run admin:schema:local
--
-- The site itself is prerendered, so an edit does not rebuild any HTML: the
-- Worker rewrites the text and <img> tags marked with `data-edit` on the way
-- out. Keys come from dist/_edit-keys.json, which the build writes from the
-- same markup.
CREATE TABLE IF NOT EXISTS edits (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'text',
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Replaced pictures are stored in the database so the editor needs no bucket,
-- no API token and no second service. The browser resizes before upload.
CREATE TABLE IF NOT EXISTS images (
  key TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  b64 TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Failed sign-in attempts, used to slow down a password guesser. Pruned by the
-- 15-minute window rather than a cron.
CREATE TABLE IF NOT EXISTS admin_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS admin_attempts_ip ON admin_attempts (ip_hash, created_at);
