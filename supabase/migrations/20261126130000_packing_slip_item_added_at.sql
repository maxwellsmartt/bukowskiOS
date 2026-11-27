-- Mirror of local migration 0031: record when an item joined a packing slip, so
-- an issued slip can take late arrivals without pretending they were there from
-- the start. NULL means "part of the original issue".
--
-- The cloud has no packing_slip_items table: a slip travels inside the
-- operational_snapshots payload, whose `SELECT *` already carries added_at, and
-- the restore filters the row against the local columns. So this migration
-- normally has nothing to do. It is kept, and guarded, because an unguarded
-- ALTER on a missing table aborts the whole transaction it is pasted into —
-- which is exactly how the first attempt at this batch applied nothing at all.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = 'packing_slip_items'
  ) THEN
    ALTER TABLE public.packing_slip_items ADD COLUMN IF NOT EXISTS added_at timestamptz;
    CREATE INDEX IF NOT EXISTS idx_packing_slip_items_added_at
      ON public.packing_slip_items(packing_slip_id, added_at);
  ELSE
    RAISE NOTICE 'public.packing_slip_items is local-only; nothing to alter in the cloud';
  END IF;
END $$;
