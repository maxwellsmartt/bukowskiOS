-- Tell a case apart from a kit.
--
-- Both group assets and the grouping machinery is identical — code, name,
-- description, members with quantity — so they shared one table. What is NOT
-- identical is what the grouping MEANS:
--
--   * A kit is a working unit that ships and returns as one. Letting a single
--     member leave on its own is how a module reaches set incomplete, so
--     ensureAssetsAreNotLockedInActiveKits refuses to assign a member
--     individually. That rule is the point of a kit.
--
--   * A case is a box. Taking one monitor out of a box to use it alone is
--     ordinary warehouse work. Applying the kit rule to a case tells the
--     technician to "remove it from the kit" — i.e. to dismantle the case — and
--     doing that loses the grouping that lets the case be checked complete on
--     return.
--
-- Loading the 57 VTR cases as kits put 183 assets behind that refusal. One
-- column fixes it: the lock becomes conditional on kind, and everything that
-- merely groups (the packing slip PDF, the builder's complete-group detection,
-- membership search) keeps working untouched.
--
-- 'kit' is the default so every existing row and every row an older client
-- writes stays a kit — the safe reading, since a kit only ever over-protects.
ALTER TABLE kits ADD COLUMN kind TEXT NOT NULL DEFAULT 'kit';

-- The Porto Rico cases are recognizable by the code the import gave them, which
-- is also how the packing slip prints them ("PAQUETE · CASE 1007").
UPDATE kits SET kind = 'case' WHERE code LIKE 'CASE-%';

CREATE INDEX IF NOT EXISTS idx_kits_workspace_kind ON kits(workspace_id, kind);
