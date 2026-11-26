-- Mirror of local migration 0031: record when an item joined a packing slip, so
-- an issued slip can take late arrivals without pretending they were there from
-- the start. NULL means "part of the original issue".
ALTER TABLE public.packing_slip_items ADD COLUMN IF NOT EXISTS added_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_packing_slip_items_added_at
  ON public.packing_slip_items(packing_slip_id, added_at);
