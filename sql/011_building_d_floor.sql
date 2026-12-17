-- NXT: project-assigned floor in building D. Preserve the underlying survey responses,
-- place labels, room keys, consent filter, invoker rights and dependent V3 views.
DO $matrix$
DECLARE
  people_sql text := pg_get_viewdef('public.analytics_v2_persons'::regclass, true);
  places_sql text := pg_get_viewdef('public.analytics_v2_places'::regclass, true);
BEGIN
  IF position('project_building_d' in people_sql)>0 AND position('ELSE floor' in places_sql)>0 THEN RETURN; END IF;
  IF md5(people_sql) <> '5ccb3185436c4395dc5fdce47e4863cf' OR md5(places_sql) <> 'dd1e3c790a3a9e1527ddc4de0ef88298' THEN
    RAISE EXCEPTION 'Unexpected analytics definitions. Check view revisions before applying.';
  END IF;
  people_sql := replace(people_sql, 'WHEN attributes.building = ANY',
    $case$WHEN btrim(attributes.building) IN ('D','D (Alice-Salomon-Haus)') THEN 'EG'::text
                    WHEN attributes.building = ANY$case$);
  people_sql := replace(people_sql,'WHEN floor IS NOT NULL THEN',
    $case$WHEN building IN ('D','D (Alice-Salomon-Haus)') THEN 'project_building_d'::text
            WHEN floor IS NOT NULL THEN$case$);
  places_sql := replace(places_sql, E'    floor,\n    room,\n    place_label,',
    $case$    CASE WHEN building IN ('D','D (Alice-Salomon-Haus)') THEN 'EG'::text ELSE floor END AS floor,
    room,
    place_label,$case$);
  IF position('project_building_d' in people_sql)=0 OR position('ELSE floor END AS floor' in places_sql)=0 THEN
    RAISE EXCEPTION 'Floor mapping missing';
  END IF;
  EXECUTE 'CREATE OR REPLACE VIEW public.analytics_v2_persons WITH (security_invoker=true) AS ' || people_sql;
  EXECUTE 'CREATE OR REPLACE VIEW public.analytics_v2_places WITH (security_invoker=true) AS ' || places_sql;
  IF EXISTS (SELECT FROM public.analytics_v2_persons WHERE building IN ('D','D (Alice-Salomon-Haus)') AND (floor IS DISTINCT FROM 'EG' OR floor_basis IS DISTINCT FROM 'project_building_d'))
    OR EXISTS (SELECT FROM public.analytics_v2_places WHERE building IN ('D','D (Alice-Salomon-Haus)') AND floor IS DISTINCT FROM 'EG') THEN
    RAISE EXCEPTION 'Building D validation failed';
  END IF;
END $matrix$;
