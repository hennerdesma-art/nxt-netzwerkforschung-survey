-- Consolidate only the export. Keep the underlying survey rows and the other analytics.
DO $guard$
DECLARE def text:=pg_get_viewdef('public.analytics_v2_places'::regclass,true);
BEGIN
 IF md5(def)<>'92ddb21ae5592456f593feb8793ca4e3' THEN RAISE EXCEPTION 'Unexpected place view version'; END IF;
 IF position('assigned_floor AS floor,' in def)=0 OR position('assigned_basis AS floor_basis' in def)=0 THEN
   RAISE EXCEPTION 'Expected place columns missing';
 END IF;
 def:=replace(def,'assigned_floor AS floor,',$floor$CASE WHEN source_question='C2' AND category='Sekretariat' THEN 'OG1' ELSE assigned_floor END AS floor,$floor$);
 def:=replace(def,'assigned_basis AS floor_basis',$basis$CASE WHEN source_question='C2' AND category='Sekretariat' THEN 'project_rule_nxt_stop_og1' ELSE assigned_basis END AS floor_basis$basis$);
 EXECUTE 'CREATE OR REPLACE VIEW public.analytics_v2_places WITH (security_invoker=true) AS '||def;
END $guard$;
COMMENT ON COLUMN public.analytics_v2_places.floor_basis IS 'reported_or_room_number: original floor or room convention; own_office: own office; house_rule_*: imputed floor; project_rule_nxt_stop_og1: approved OG1 for C2 Sekretariat/NXT Stop/Postraum; multiple_floors_reported: no unique floor; unresolved: missing location; unchanged_arrival: no new arrival rule.';
CREATE VIEW public.analytics_v1_location_matrix WITH (security_invoker=true) AS
WITH normalized AS (
  SELECT person_id, category, occurrence,
    CASE WHEN building IN ('D','D (Alice-Salomon-Haus)') THEN 'D'
         WHEN building IS NULL OR btrim(building)='' OR building='anderes Gebäude' THEN 'Offen'
         ELSE building END AS site_building,
    CASE WHEN floor_basis='multiple_floors_reported' THEN 'Mehrere Etagen'
         ELSE coalesce(nullif(btrim(floor),''),'Offen') END AS site_floor,
    CASE WHEN floor_basis IN ('reported_or_room_number','multiple_floors_reported') THEN 0
         WHEN floor_basis LIKE 'house_rule_%' THEN 1 ELSE 2 END AS priority
  FROM public.analytics_v2_places
  WHERE source_question='C2' AND category IN ('Drucker','Kueche','Meeting')
), pairs AS (
  SELECT DISTINCT ON (person_id,category,site_building,site_floor)
    person_id,category,site_building,site_floor,occurrence
  FROM normalized
  ORDER BY person_id,category,site_building,site_floor,priority,occurrence
), grouped AS (
  SELECT person_id,category,
    string_agg(site_building,', ' ORDER BY occurrence,site_building,site_floor) AS buildings,
    string_agg(site_floor,', ' ORDER BY occurrence,site_building,site_floor) AS floors
  FROM pairs GROUP BY person_id,category
)
SELECT p.person_code,
  CASE WHEN p.building IN ('D','D (Alice-Salomon-Haus)') THEN 'D'
       WHEN p.building IS NULL OR btrim(p.building)='' OR p.building='anderes Gebäude' THEN 'Offen'
       ELSE p.building END AS office_building,
  COALESCE(NULLIF(btrim(p.room),''),'Offen') AS office_room,
  COALESCE(NULLIF(btrim(p.floor),''),'Offen') AS office_floor,
  coalesce(d.buildings,'') AS printer_buildings, coalesce(d.floors,'') AS printer_floors,
  coalesce(k.buildings,'') AS kitchen_buildings, coalesce(k.floors,'') AS kitchen_floors,
  coalesce(m.buildings,'') AS meeting_buildings, coalesce(m.floors,'') AS meeting_floors
FROM public.analytics_v2_persons p
LEFT JOIN grouped d ON d.person_id=p.person_id AND d.category='Drucker'
LEFT JOIN grouped k ON k.person_id=p.person_id AND k.category='Kueche'
LEFT JOIN grouped m ON m.person_id=p.person_id AND m.category='Meeting'
WHERE EXISTS (SELECT 1 FROM public.survey_members s WHERE s.user_id=(SELECT auth.uid()) AND s.active IS TRUE AND s.role='admin');
REVOKE ALL ON public.analytics_v1_location_matrix FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.analytics_v1_location_matrix TO authenticated;
COMMENT ON VIEW public.analytics_v1_location_matrix IS 'Admin-only, consent-filtered, 10-column V1 room matrix. Parallel comma-separated building/floor lists are ordered identically. Identical pairs deduplicated and reported entries preferred. Source records retained.';
DO $verify$
BEGIN
 IF EXISTS (SELECT 1 FROM public.analytics_v2_places WHERE source_question='C2' AND category='Sekretariat' AND (floor IS DISTINCT FROM 'OG1' OR floor_basis IS DISTINCT FROM 'project_rule_nxt_stop_og1')) THEN
   RAISE EXCEPTION 'NXT Stop floor correction failed';
 END IF;
END $verify$;
