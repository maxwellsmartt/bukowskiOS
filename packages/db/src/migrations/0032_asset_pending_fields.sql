-- Make "this asset is missing a piece of data" a fact the system holds, instead
-- of three things that each fail in their own way.
--
-- Until now it was expressed three ways, none of them usable:
--
--   * condition_status = 'Review'. But that axis means "something looks
--     physically wrong, go look at it". All 175 assets currently in Review are
--     there because a field is empty, and not one of them has a physical
--     concern — so a technician filtering Review to find equipment to inspect
--     gets 175 false positives and zero real ones. The signal is drowned.
--
--   * A TMP- prefix on internal_code. Honest about the code itself, but it
--     loads the code with a meaning the manual (§03) says a code must never
--     carry, and it says nothing about a missing serial or category.
--
--   * A note. Invisible: the asset search covers name, code, category,
--     location, project, unit, department, responsible, serial and QR — not
--     notes. A pending mark written there cannot be found.
--
-- One row per (asset, field) that is known to be missing, with the note that
-- explains it and a resolved_at that closes it. `field` is a closed list so the
-- values stay countable: codigo, serial, categoria, ubicacion, modelo,
-- cantidad, nombre.
CREATE TABLE IF NOT EXISTS asset_pending_fields (
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  PRIMARY KEY (asset_id, field)
);

-- The two questions asked of this table: "what does this asset still need?" and
-- "what is still open across the warehouse?"
CREATE INDEX IF NOT EXISTS idx_asset_pending_fields_open
  ON asset_pending_fields(field, resolved_at);
