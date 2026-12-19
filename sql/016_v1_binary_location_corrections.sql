-- V1 binary export correction, approved 2026-12-19. Source interviews and legacy exports remain unchanged.
-- 16 UG -> UG1; 21 OG2 -> OG1; explicit arrival near buildings 21/D, never infer an arrival from the office building.
CREATE OR REPLACE VIEW public.analytics_v1_binary_location_matrix WITH (security_invoker=true) AS
WITH source AS (
  SELECT m.*, coalesce(a.flags,'{}'::jsonb) AS answer_flags,
    a.arrival, coalesce(btrim(a.arrival_other),'') AS arrival_other
  FROM public.analytics_v1_location_matrix m
  JOIN public.analytics_v2_persons p USING(person_code)
  LEFT JOIN LATERAL (
    SELECT jsonb_object_agg(q.question_key,q.answer) FILTER (
             WHERE q.question_key IN ('C2_Drucker','C2_Kueche','C2_Meeting',
               'C7_Aula','C7_Lernzentrum','C7_Mensa','C7_RZ','C7_Sonstige','C7_Sonstige2')
               AND jsonb_typeof(q.answer)='boolean') AS flags,
      max(q.answer #>> '{}') FILTER (WHERE q.question_key='C5_Ankunft') AS arrival,
      max(q.answer #>> '{}') FILTER (WHERE q.question_key='C5_anderer_Ort') AS arrival_other
    FROM public.answers q
    WHERE q.interview_id=(
      SELECT i.id FROM public.interviews i
      WHERE i.person_id=p.person_id AND i.status='completed'
        AND EXISTS(SELECT 1 FROM public.answers consent WHERE consent.interview_id=i.id
          AND consent.question_key='Einwilligung' AND consent.answer #>> '{}'='Ja, ich bin einverstanden.')
      ORDER BY i.completed_at DESC NULLS LAST,i.updated_at DESC,i.id LIMIT 1
    )
  ) a ON true
  WHERE EXISTS (SELECT 1 FROM public.survey_members s
    WHERE s.user_id=(SELECT auth.uid()) AND s.active IS TRUE AND s.role='admin')
), codes AS (
  SELECT s.*,
    CASE
      WHEN arrival IN ('10 Großer Parkplatz (Südwest)','11 Parkplatz Mitte','12 Parkplatz Ost',
        '13 Fahrradparkplatz','14 Bushaltestelle Ost','15 Bushaltestelle Südost','16 Bushaltestelle Süd')
        THEN ARRAY[split_part(arrival,' ',1)]
      WHEN arrival='anderer Ort' AND lower(arrival_other)='ash fahrradparkplatz' THEN ARRAY['BUILDING_D']
      WHEN arrival='anderer Ort' AND lower(arrival_other)='gebäude 21' THEN ARRAY['BUILDING_21']
      WHEN arrival='anderer Ort' AND arrival_other ~ '^[0-9]+([[:space:]]*[,;][[:space:]]*[0-9]+)*$'
        THEN ARRAY(SELECT DISTINCT CASE x WHEN '1' THEN 'BUILDING_21' WHEN '3' THEN 'BUILDING_D' ELSE x END
          FROM regexp_split_to_table(arrival_other,'[[:space:]]*[,;][[:space:]]*') x
          WHERE x IN ('1','3','10','11','12','13','14','15','16') ORDER BY 1)
      ELSE ARRAY[]::text[]
    END AS arrival_codes,
    CASE
      WHEN arrival IN ('10 Großer Parkplatz (Südwest)','11 Parkplatz Mitte','12 Parkplatz Ost',
        '13 Fahrradparkplatz','14 Bushaltestelle Ost','15 Bushaltestelle Südost','16 Bushaltestelle Süd',
        'direkt an meinem Gebäude') THEN true
      WHEN arrival='anderer Ort' AND lower(arrival_other) IN ('ash fahrradparkplatz','gebäude 21') THEN true
      WHEN arrival='anderer Ort' AND arrival_other ~ '^(1|3|10|11|12|13|14|15|16)([[:space:]]*[,;][[:space:]]*(1|3|10|11|12|13|14|15|16))*$'
        THEN true
      ELSE false
    END AS arrival_known
  FROM source s
)
SELECT person_code,office_building,office_room,
  CASE WHEN office_building='16' AND office_floor='UG' THEN 'UG1' WHEN office_building='21' AND office_floor='OG2' THEN 'OG1' ELSE office_floor END AS office_floor,
  printer_buildings,coalesce((SELECT string_agg(CASE WHEN x.b='16' AND x.f='UG' THEN 'UG1' WHEN x.b='21' AND x.f='OG2' THEN 'OG1' ELSE x.f END,', ' ORDER BY x.ord)
    FROM unnest(string_to_array(printer_buildings,', '),string_to_array(printer_floors,', ')) WITH ORDINALITY x(b,f,ord)),'') AS printer_floors,
  kitchen_buildings,coalesce((SELECT string_agg(CASE WHEN x.b='16' AND x.f='UG' THEN 'UG1' WHEN x.b='21' AND x.f='OG2' THEN 'OG1' ELSE x.f END,', ' ORDER BY x.ord)
    FROM unnest(string_to_array(kitchen_buildings,', '),string_to_array(kitchen_floors,', ')) WITH ORDINALITY x(b,f,ord)),'') AS kitchen_floors,
  meeting_buildings,coalesce((SELECT string_agg(CASE WHEN x.b='16' AND x.f='UG' THEN 'UG1' WHEN x.b='21' AND x.f='OG2' THEN 'OG1' ELSE x.f END,', ' ORDER BY x.ord)
    FROM unnest(string_to_array(meeting_buildings,', '),string_to_array(meeting_floors,', ')) WITH ORDINALITY x(b,f,ord)),'') AS meeting_floors,
  aula,learning_building,learning_floor,
  mensa_building,mensa_floor,rz_building,rz_floor,community_center,
  other_places,other_buildings,coalesce((SELECT string_agg(CASE WHEN x.b='16' AND x.f='UG' THEN 'UG1' WHEN x.b='21' AND x.f='OG2' THEN 'OG1' ELSE x.f END,', ' ORDER BY x.ord)
    FROM unnest(string_to_array(other_buildings,', '),string_to_array(other_floors,', ')) WITH ORDINALITY x(b,f,ord)),'') AS other_floors,answer_flags,arrival_codes,arrival_known
FROM codes;
REVOKE ALL ON public.analytics_v1_binary_location_matrix FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.analytics_v1_binary_location_matrix TO authenticated;
COMMENT ON VIEW public.analytics_v1_binary_location_matrix IS 'Admin-only, consent-filtered V1 binary export source. Uses approved binary floor corrections and explicit C5 building areas (map codes 1/3); own-building arrival has no extra category. Unknown arrival remains unknown; source data is retained.';
NOTIFY pgrst, 'reload schema';
