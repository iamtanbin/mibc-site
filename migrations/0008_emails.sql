-- One email engine for information and ticket emails, for any event.
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  ticket INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'running', -- running, paused or done
  failures_in_row INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS email_recipients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_id INTEGER NOT NULL,
  attendee_id INTEGER,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  team TEXT,
  test INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, sending, sent or failed
  error TEXT,
  claim TEXT,
  started_at INTEGER,
  sent_at INTEGER
);
CREATE INDEX IF NOT EXISTS email_recipients_queue ON email_recipients (email_id, status);
CREATE INDEX IF NOT EXISTS email_recipients_usage ON email_recipients (started_at);
