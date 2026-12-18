-- The club newsletter. Subscribers join with the website's Join boxes. Newsletter
-- campaigns use the same email queue as event emails (emails, email_recipients),
-- with kind = 'newsletter' and event_id = 0, so both share one daily limit.

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  -- Lower case tags between commas, like ",alumni,faculty,", so one LIKE finds a tag.
  tags TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'subscribed', -- subscribed, unsubscribed or bounced
  source TEXT NOT NULL DEFAULT 'website',    -- website, event email, import or manual
  token TEXT NOT NULL UNIQUE,                 -- in every unsubscribe link
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  unsubscribed_at INTEGER,
  unsub_email_id INTEGER                      -- the newsletter they unsubscribed from
);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_status ON newsletter_subscribers (status, id);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_created ON newsletter_subscribers (created_at);

-- kind: event (the organizer Emails screen), newsletter, or newsletter_test.
-- state gains draft and scheduled for newsletters.
ALTER TABLE emails ADD COLUMN kind TEXT NOT NULL DEFAULT 'event';
ALTER TABLE emails ADD COLUMN html TEXT;
ALTER TABLE emails ADD COLUMN preheader TEXT;
ALTER TABLE emails ADD COLUMN audience TEXT;     -- a tag, or empty for every subscriber
ALTER TABLE emails ADD COLUMN send_at INTEGER;   -- when a scheduled newsletter goes out
ALTER TABLE emails ADD COLUMN started_at INTEGER;
ALTER TABLE emails ADD COLUMN updated_at INTEGER;
CREATE INDEX IF NOT EXISTS emails_kind ON emails (kind, state);

ALTER TABLE email_recipients ADD COLUMN subscriber_id INTEGER;
ALTER TABLE email_recipients ADD COLUMN opened_at INTEGER;
ALTER TABLE email_recipients ADD COLUMN clicked_at INTEGER;
ALTER TABLE email_recipients ADD COLUMN opens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE email_recipients ADD COLUMN clicks INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS email_recipients_status ON email_recipients (status);

-- Clicks per link per newsletter, for the report.
CREATE TABLE IF NOT EXISTS newsletter_links (
  email_id INTEGER NOT NULL,
  url TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (email_id, url)
);
