-- Where the return date of rented equipment goes.
--
-- The manual's §13 says "se registra con propiedad «alquilado» y la fecha de
-- devolución en notas". Notes are prose: nothing warns when the date arrives,
-- and until recently the asset search did not even look at them. So the one
-- fact that matters about a rental — when it has to go back to its owner —
-- lived where nobody would find it.
--
-- Not the same as asset_assignments.expected_return_at, which is when the
-- equipment comes back from a project to our own warehouse. This is when we
-- hand it back to whoever owns it, and missing it costs money.
ALTER TABLE assets ADD COLUMN rental_return_due TEXT;
ALTER TABLE assets ADD COLUMN rental_supplier TEXT;

-- The question this answers: "what do we owe back, and when?"
CREATE INDEX IF NOT EXISTS idx_assets_rental_return
  ON assets(workspace_id, rental_return_due);
