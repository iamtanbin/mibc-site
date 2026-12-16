-- One account list for every organizer tool, with two roles.
ALTER TABLE organizers ADD COLUMN role TEXT NOT NULL DEFAULT 'helper';
ALTER TABLE organizers ADD COLUMN display_name TEXT;
-- Everyone who had an account before roles existed could do everything.
UPDATE organizers SET role = 'super';
