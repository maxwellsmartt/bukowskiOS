-- Mirror of local migration 0032: "this asset is missing a piece of data" as a
-- fact the system holds, instead of overloading condition_status (which means
-- "something looks physically wrong"), the internal code, or a note the asset
-- search cannot see.
CREATE TABLE IF NOT EXISTS public.asset_pending_fields (
  asset_id text NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  field text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  PRIMARY KEY (asset_id, field)
);

CREATE INDEX IF NOT EXISTS idx_asset_pending_fields_open
  ON public.asset_pending_fields(field, resolved_at);

ALTER TABLE public.asset_pending_fields ENABLE ROW LEVEL SECURITY;

-- Scoped through the parent asset's workspace, the way kit_assets scopes through
-- its kit: this table carries no workspace_id because the local one does not.
-- Any workspace member may write, matching public.assets itself — marking a
-- field as pending is the routine act the manual asks for ("ante la duda, se
-- marca pendiente"), so it must not need an admin.
DROP POLICY IF EXISTS "members can read asset pending fields" ON public.asset_pending_fields;
CREATE POLICY "members can read asset pending fields"
  ON public.asset_pending_fields FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_pending_fields.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  );

DROP POLICY IF EXISTS "members can manage asset pending fields" ON public.asset_pending_fields;
CREATE POLICY "members can manage asset pending fields"
  ON public.asset_pending_fields FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_pending_fields.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assets a
      WHERE a.id = asset_pending_fields.asset_id AND public.is_workspace_member(a.workspace_id)
    )
  );
