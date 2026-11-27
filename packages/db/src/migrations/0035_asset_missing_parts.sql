-- "Funciona, pero le falta una pieza" as a fact the system holds.
--
-- Condition has three values and none of them is this one. Good means "works,
-- complete and undamaged"; Review means "something looks physically wrong";
-- Damaged means a confirmed break. A computer that works but has no power
-- supply is none of the three, so the technician — who sees it running — leaves
-- it in Good, and the system quietly agrees that an incomplete piece of
-- equipment is fine. That is the exact habit the warehouse notes set out to
-- kill: people kept using equipment with parts missing while the spare sat on a
-- shelf, because nothing anywhere said a part was missing.
--
-- Separate from asset_pending_fields, which answers a different question. That
-- one is about the record ("we never wrote down its serial"); this one is about
-- the object ("the serial is fine, the power supply is gone"). They resolve
-- differently too: a pending field closes when someone types the value, a
-- missing part closes when someone buys the part.
--
-- `part` is free text on purpose. The list of things that can go missing is
-- open — a power supply, a cable, a mount, a lid, a battery plate — and a
-- closed list would send people back to writing it in a note nobody reads.
-- NOCASE on the key so "Power" and "power" are the same missing part rather
-- than two.
CREATE TABLE IF NOT EXISTS asset_missing_parts (
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  part TEXT NOT NULL COLLATE NOCASE,
  note TEXT,
  reported_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  PRIMARY KEY (asset_id, part)
);

-- The two questions asked of this table: "what is this one missing?" and "what
-- is incomplete across the warehouse, so we can buy it once".
CREATE INDEX IF NOT EXISTS idx_asset_missing_parts_open
  ON asset_missing_parts(resolved_at, part);
