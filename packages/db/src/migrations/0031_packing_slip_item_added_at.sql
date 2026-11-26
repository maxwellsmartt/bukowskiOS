-- Record WHEN an item joined a packing slip, so a slip can grow after it is
-- issued without pretending the late arrivals were there from the start.
--
-- Until now packingMutationService had exactly two operations: create a slip
-- and return items from it. There was no third, so an issued slip could not be
-- amended. When a rental turns up on day 12 of a shoot, the system had no
-- correct move: issue a parallel slip, or close and reissue the original (which
-- is how the first Porto Rico reissue closed all three slips and created none),
-- or skip the record and settle it over WhatsApp. A dead end like that is what
-- forces a technician to go ask someone.
--
-- NULL means "part of the original issue", which is every row that exists
-- today. Only items added later carry a timestamp, and the slip PDF prints
-- those in their own dated section — that is what keeps the printed document
-- checkable against reality.
ALTER TABLE packing_slip_items ADD COLUMN added_at TEXT;

CREATE INDEX IF NOT EXISTS idx_packing_slip_items_added_at
  ON packing_slip_items(packing_slip_id, added_at);
