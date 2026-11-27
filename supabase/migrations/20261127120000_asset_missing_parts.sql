-- Mirror of local migration 0035: what an asset is physically missing.
--
-- Condition has three values and none of them is "works, but the power supply
-- is gone". A technician who sees the equipment running files it as Good, and
-- the system agrees that incomplete gear is fine — the exact habit the
-- warehouse notes set out to end.
--
-- Distinct from asset_pending_fields, which is about the record rather than the
-- object, and which resolves differently: a pending field closes when someone
-- types the value, a missing part closes when someone buys the part.
CREATE TABLE IF NOT EXISTS public.asset_missing_parts (
  asset_id text NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  part text NOT NULL,
  note text,
  reported_by_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  PRIMARY KEY (asset_id, part)
);

CREATE INDEX IF NOT EXISTS idx_asset_missing_parts_open
  ON public.asset_missing_parts(resolved_at, part);

ALTER TABLE public.asset_missing_parts ENABLE ROW LEVEL SECURITY;

-- Scoped through the parent asset's workspace, the way kit_assets scopes
-- through its kit: this table carries no workspace_id because the local one
-- does not. Any workspace member may write, matching public.assets itself —
-- reporting a missing part is the routine act the manual asks for, so it must
-- not need an admin.
DROP POLICY IF EXISTS "members can read asset missing parts" ON public.asset_missing_parts;
CREATE POLICY "members can read asset missing parts"
  ON public.asset_missing_parts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_missing_parts.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  );

DROP POLICY IF EXISTS "members can manage asset missing parts" ON public.asset_missing_parts;
CREATE POLICY "members can manage asset missing parts"
  ON public.asset_missing_parts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_missing_parts.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_missing_parts.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  );
