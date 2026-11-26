-- Mirror of local migration 0030_kit_kind: tell a case apart from a kit.
--
-- Both group assets with the same machinery; what differs is whether a single
-- member may be assigned on its own. A kit refuses it (that is the point of a
-- kit: a module must not reach set incomplete). A case allows it, because a
-- case is a box and taking one monitor out of a box is ordinary work.
--
-- Default 'kit' so rows written by an older client stay locked rather than
-- silently losing their protection — a kit only ever over-protects.
ALTER TABLE public.kits ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'kit';

ALTER TABLE public.kits DROP CONSTRAINT IF EXISTS kits_kind_check;
ALTER TABLE public.kits ADD CONSTRAINT kits_kind_check CHECK (kind IN ('kit', 'case'));

UPDATE public.kits SET kind = 'case' WHERE code LIKE 'CASE-%' AND kind <> 'case';

CREATE INDEX IF NOT EXISTS idx_kits_workspace_kind ON public.kits(workspace_id, kind);
