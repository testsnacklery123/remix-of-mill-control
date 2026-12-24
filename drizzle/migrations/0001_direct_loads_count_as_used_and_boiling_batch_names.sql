-- 1. Paddy placed in the plant straight from the truck counts as used on its input batch.
ALTER TABLE public.paddy_issued_for_production
  ADD COLUMN IF NOT EXISTS direct_loaded_qty numeric NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.paddy_issued_for_production.direct_loaded_qty IS
  'Quantity of this input batch that was unloaded straight into the plant at intake. used_qty = production runs + this.';

CREATE OR REPLACE FUNCTION public.update_issued_used_qty()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.paddy_issued_for_production AS issue
  SET used_qty = COALESCE(issue.direct_loaded_qty, 0) + (
    SELECT COALESCE(SUM(paddy_used_qtl), 0)
    FROM public.production_runs
    WHERE paddy_issued_for_production_id = NEW.paddy_issued_for_production_id
  )
  WHERE issue.id = NEW.paddy_issued_for_production_id;

  RETURN NEW;
END;
$function$;

-- A direct unload always places the whole input batch (in one place or split over several).
CREATE OR REPLACE FUNCTION public.mark_issue_placed_in_plant(p_issue_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_runs numeric;
BEGIN
  IF p_issue_id IS NULL THEN RETURN; END IF;
  SELECT COALESCE(SUM(paddy_used_qtl), 0) INTO v_runs
  FROM public.production_runs WHERE paddy_issued_for_production_id = p_issue_id;
  UPDATE public.paddy_issued_for_production AS issue
  SET direct_loaded_qty = GREATEST(0, COALESCE(issue.issued_qty, 0) - v_runs),
      used_qty = GREATEST(COALESCE(issue.used_qty, 0), COALESCE(issue.issued_qty, 0))
  WHERE issue.id = p_issue_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.mark_issue_placed_in_plant(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.count_direct_load_as_used()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.mark_issue_placed_in_plant(NEW.paddy_issued_for_production_id);
  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.count_direct_load_as_used() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_count_direct_load_as_used ON public.drying_events;
CREATE TRIGGER trg_count_direct_load_as_used
  AFTER INSERT ON public.drying_events
  FOR EACH ROW
  WHEN (NEW.status = 'issued_to_production' AND NEW.unload_silo_id IS NOT NULL
        AND NEW.paddy_issued_for_production_id IS NOT NULL)
  EXECUTE FUNCTION public.count_direct_load_as_used();

-- Direct unloads into a dryer, cooker, boiler or godown are written by land_intake_in_place.
DO $do$
DECLARE
  v_def text := pg_get_functiondef('public.land_intake_in_place(uuid,uuid,uuid,numeric,text,text,text)'::regprocedure);
  v_anchor text := 'IF v_qty <= 0 THEN RETURN; END IF;';
BEGIN
  IF position('mark_issue_placed_in_plant' IN v_def) > 0 THEN RETURN; END IF;
  IF position(v_anchor IN v_def) = 0 THEN
    RAISE EXCEPTION 'land_intake_in_place has changed; cannot add the used-quantity step';
  END IF;
  EXECUTE replace(v_def, v_anchor, v_anchor || E'\n  PERFORM public.mark_issue_placed_in_plant(p_issue_id);');
END;
$do$;

-- Input batches already loaded directly.
UPDATE public.paddy_issued_for_production AS issue
SET direct_loaded_qty = COALESCE(issue.issued_qty, 0),
    used_qty = COALESCE(issue.issued_qty, 0)
WHERE issue.auto_issued IS TRUE
  AND NOT EXISTS (SELECT 1 FROM public.production_runs AS r WHERE r.paddy_issued_for_production_id = issue.id)
  AND EXISTS (
    SELECT 1 FROM public.drying_events AS e
    WHERE e.paddy_issued_for_production_id = issue.id
      AND e.unload_silo_id IS NOT NULL
      AND e.status IN ('issued_to_production', 'unloaded')
      AND e.dryer_id IS NULL AND e.drying_session_id IS NULL
      AND e.dried_plant_batch_id IS NULL AND e.cooked_plant_batch_id IS NULL
  );

-- 2. Grain that leaves a boiler is a Boiling Batch, not a Cooking Batch.
DO $do$
DECLARE
  v_def text := pg_get_functiondef('public.stamp_unload_ledger()'::regprocedure);
  v_old text := $s$'Cooking Batch ' || COALESCE(v_number::text, '—')$s$;
  v_new text := $s$(CASE WHEN (
        SELECT sp.type FROM public.cooked_plant_batches AS c
        JOIN public.cooker_operations AS o ON o.id = c.cooker_operation_id
        JOIN public.storage_places AS sp ON sp.id = o.cooker_id
        WHERE c.id = NEW.cooked_plant_batch_id) = 'boiler'
      THEN 'Boiling Batch ' ELSE 'Cooking Batch ' END) || COALESCE(v_number::text, '—')$s$;
BEGIN
  IF position('Boiling Batch' IN v_def) > 0 THEN RETURN; END IF;
  IF position(v_old IN v_def) = 0 THEN
    RAISE EXCEPTION 'stamp_unload_ledger has changed; cannot add the boiler name';
  END IF;
  EXECUTE replace(v_def, v_old, v_new);
END;
$do$;

UPDATE public.drying_events AS e
SET issued_group_key = regexp_replace(e.issued_group_key, '^Cooking Batch ', 'Boiling Batch ')
FROM public.cooked_plant_batches AS c
JOIN public.cooker_operations AS o ON o.id = c.cooker_operation_id
JOIN public.storage_places AS sp ON sp.id = o.cooker_id
WHERE c.id = e.cooked_plant_batch_id
  AND sp.type = 'boiler'
  AND e.issued_group_key LIKE 'Cooking Batch %';