-- The leftover first event gets a neutral name while nobody is on it.
UPDATE events SET name = 'First event' WHERE id = 1 AND name = 'Orientation Ceremony of Recruitment 10.0'
  AND NOT EXISTS (SELECT 1 FROM attendees WHERE event_id = 1);
