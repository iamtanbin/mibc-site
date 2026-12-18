-- Messages sent from the Contact page (site/contact.html). Each one picks a door:
-- partner, events, press or hi. Organizers read them on /organizer/messages/.
-- A copy goes to the club inbox through the email queue, as an emails row with
-- kind = 'contact' and event_id = 0.

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  door TEXT NOT NULL,                    -- partner, events, press or hi
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',    -- the door's own fields, as JSON
  status TEXT NOT NULL DEFAULT 'new',    -- new, answered or archived
  ip_hash TEXT,
  email_id INTEGER,                      -- the alert in the email queue, if one was sent
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  handled_by TEXT
);
CREATE INDEX IF NOT EXISTS contact_messages_status ON contact_messages (status, created_at);
CREATE INDEX IF NOT EXISTS contact_messages_ip ON contact_messages (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS contact_messages_email ON contact_messages (email_id);
