-- Additive, read-only export view. Existing exports, source answers and V2/V3 are unchanged.
-- Reuse the effective, approved V1 floor assignments rather than recomputing them.
CREATE VIEW public.analytics_v1_binary_location_matrix WITH (security_invoker=true) AS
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
      WHEN arrival='anderer Ort' AND lower(arrival_other)='ash fahrradparkplatz' THEN ARRAY['ASH_BIKE']
      WHEN arrival='anderer Ort' AND arrival_other ~ '^[0-9]+([[:space:]]*[,;][[:space:]]*[0-9]+)*$'
        THEN ARRAY(SELECT DISTINCT x FROM regexp_split_to_table(arrival_other,'[[:space:]]*[,;][[:space:]]*') x
          WHERE x IN ('10','11','12','13','14','15','16') ORDER BY x)
      ELSE ARRAY[]::text[]
    END AS arrival_codes,
    CASE
      WHEN arrival IN ('10 Großer Parkplatz (Südwest)','11 Parkplatz Mitte','12 Parkplatz Ost',
        '13 Fahrradparkplatz','14 Bushaltestelle Ost','15 Bushaltestelle Südost','16 Bushaltestelle Süd',
        'direkt an meinem Gebäude') THEN true
      WHEN arrival='anderer Ort' AND lower(arrival_other) IN ('ash fahrradparkplatz','gebäude 21') THEN true
      WHEN arrival='anderer Ort' AND arrival_other ~ '^(10|11|12|13|14|15|16)([[:space:]]*[,;][[:space:]]*(10|11|12|13|14|15|16))*$'
        THEN true
      ELSE false
    END AS arrival_known
  FROM source s
)
SELECT person_code,office_building,office_room,office_floor,
  printer_buildings,printer_floors,kitchen_buildings,kitchen_floors,
  meeting_buildings,meeting_floors,aula,learning_building,learning_floor,
  mensa_building,mensa_floor,rz_building,rz_floor,community_center,
  other_places,other_buildings,other_floors,answer_flags,arrival_codes,arrival_known
FROM codes;
REVOKE ALL ON public.analytics_v1_binary_location_matrix FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.analytics_v1_binary_location_matrix TO authenticated;
COMMENT ON VIEW public.analytics_v1_binary_location_matrix IS 'Admin-only, consent-filtered V1 binary export source. Uses the approved V1 matrix plus C2/C7 response flags and whitelisted C5 arrival codes, never raw free text. Unknown arrival remains unknown.';
NOTIFY pgrst, 'reload schema';
