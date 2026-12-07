-- First-party page-view counts for the private status page (/status).
-- Apply with: npm run analytics:schema
-- Local workerd: npm run analytics:schema:local
--
-- Counts only. No IP, no user agent, no cookie and no session id is stored: the
-- Worker increments one integer per path per UTC day for requests the browser
-- itself marks as navigations, and only when D1 is bound. Anything richer
-- belongs in Cloudflare Web Analytics, which is cookieless and free.
CREATE TABLE IF NOT EXISTS views (
  path TEXT NOT NULL,
  day TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (path, day)
);

CREATE INDEX IF NOT EXISTS views_day ON views (day);
