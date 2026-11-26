-- Mirror of local migration 0033: where the return date of rented equipment
-- goes. The manual used to say "la fecha de devolución en notas", which means
-- nothing warns when it arrives. Distinct from asset_assignments
-- .expected_return_at, which is the return from a project to our own warehouse.
ALTER TABLE public.assets ADD COLUMN IF NOT EXISTS rental_return_due timestamptz;
ALTER TABLE public.assets ADD COLUMN IF NOT EXISTS rental_supplier text;

CREATE INDEX IF NOT EXISTS idx_assets_rental_return
  ON public.assets(workspace_id, rental_return_due);
