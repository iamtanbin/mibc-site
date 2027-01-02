-- Journal stories, written on /organizer/journal/ and read by the public
-- Journal pages through worker/journal.mjs.

CREATE TABLE IF NOT EXISTS journal_stories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE,                       -- the web address, made from the headline when first published, then kept
  status TEXT NOT NULL DEFAULT 'draft',   -- draft or published
  position INTEGER NOT NULL DEFAULT 0,    -- order on the Journal, smallest first
  title TEXT NOT NULL,
  dek TEXT NOT NULL DEFAULT '',           -- the summary under the headline
  body TEXT NOT NULL DEFAULT '',          -- cleaned HTML
  words INTEGER NOT NULL DEFAULT 0,
  section TEXT NOT NULL DEFAULT 'News',
  author TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',         -- /n/i/... address of the cover photo
  cover_alt TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  published_at INTEGER,                   -- first time it was published
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS journal_stories_order ON journal_stories (status, position);
