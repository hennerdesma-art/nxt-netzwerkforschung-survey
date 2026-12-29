-- Reviewed 1.6 site projection. Additive and restricted to active administrators.
CREATE OR REPLACE VIEW public.analytics_v1_sites_16 WITH (security_invoker=true, security_barrier=true) AS
 WITH eligible AS (
         SELECT p.person_code,
            p.building,
            p.floor,
            i_1.id AS interview_id
           FROM analytics_v2_persons p
             JOIN LATERAL ( SELECT t.id
                   FROM interviews t
                  WHERE t.person_id = p.person_id AND t.status = 'completed'::text AND (EXISTS ( SELECT 1
                           FROM answers a
                          WHERE a.interview_id = t.id AND a.question_key = 'Einwilligung'::text AND (a.answer #>> '{}'::text[]) = 'Ja, ich bin einverstanden.'::text))
                  ORDER BY t.completed_at DESC NULLS LAST, t.updated_at DESC, t.id
                 LIMIT 1) i_1 ON true
        ), raw AS (
         SELECT p.person_code,
            'C2'::text AS source_question,
            a.question_key,
            x.ord AS occurrence,
            split_part(a.question_key, '_'::text, 2) AS category,
            x.v ->> 'building'::text AS b,
            NULLIF(TRIM(BOTH FROM x.v ->> 'floor'::text), ''::text) AS label
           FROM eligible p
             JOIN answers a ON a.interview_id = p.interview_id
             JOIN answers yes ON yes.interview_id = p.interview_id AND yes.question_key = replace(a.question_key, '_Standorte'::text, ''::text) AND yes.answer = 'true'::jsonb
             CROSS JOIN LATERAL jsonb_array_elements(
                CASE
                    WHEN jsonb_typeof(a.answer) = 'array'::text THEN a.answer
                    ELSE '[]'::jsonb
                END) WITH ORDINALITY x(v, ord)
          WHERE a.question_key = ANY (ARRAY['C2_Drucker_Standorte'::text, 'C2_Meeting_Standorte'::text, 'C2_Kueche_Standorte'::text, 'C2_Sekretariat_Standorte'::text, 'C2_Sanitaer_Standorte'::text])
        UNION ALL
         SELECT p.person_code,
            'C6'::text,
            replace(b.question_key, 'Gebaeude'::text, 'Raum'::text) AS replace,
            1,
            'NXT_Raum'::text,
            b.answer #>> '{}'::text[],
            NULLIF(TRIM(BOTH FROM r.answer #>> '{}'::text[]), ''::text) AS "nullif"
           FROM eligible p
             JOIN answers b ON b.interview_id = p.interview_id
             LEFT JOIN answers r ON r.interview_id = b.interview_id AND r.question_key = replace(b.question_key, 'Gebaeude'::text, 'Raum'::text)
          WHERE b.question_key ~ '^C6_Gebaeude_[1-6]$'::text AND NULLIF(TRIM(BOTH FROM b.answer #>> '{}'::text[]), ''::text) IS NOT NULL
        ), sites AS (
         SELECT raw.person_code,
            raw.source_question,
            raw.question_key,
            raw.occurrence,
            raw.category,
                CASE
                    WHEN raw.b = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text]) THEN 'D'::text
                    WHEN raw.label = 'Gebäude 2 RRI'::text THEN '2'::text
                    WHEN raw.source_question = 'C6'::text AND raw.label = '20-115'::text THEN '20'::text
                    WHEN raw.b ~ '^[1-9][0-9]?$'::text THEN raw.b
                    ELSE NULL::text
                END AS building,
                CASE
                    WHEN raw.b = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text]) THEN 'UG1'::text
                    WHEN raw.source_question = 'C6'::text AND raw.label = '20-115'::text THEN 'OG1'::text
                    WHEN raw.b = '16'::text AND (raw.label = ANY (ARRAY['Stufenhörsaal (Fakultätsraum)'::text, 'Dekanat'::text])) THEN 'OG1'::text
                    WHEN raw.b = '21'::text AND raw.label = 'Seminarraum'::text THEN 'OG1'::text
                    WHEN raw.b = '21'::text AND raw.label = 'Shopfloor'::text THEN 'EG'::text
                    WHEN raw.b = '21'::text AND raw.label ~~ 'Büro von %'::text AND (EXISTS ( SELECT 1
                       FROM persons owner_person
                         JOIN analytics_v2_persons owner_office ON owner_office.person_id = owner_person.id
                      WHERE owner_office.building = '21'::text AND owner_office.floor = 'EG'::text AND (lower(split_part(raw.label, ' '::text, '-1'::integer)) = ANY (string_to_array(lower(owner_person.full_name), ' '::text))))) THEN 'EG'::text
                    WHEN raw.label = 'Gebäude 2 RRI'::text OR raw.label = 'Postraum EG'::text OR raw.label ~ '^0[0-9]{2}$'::text THEN 'EG'::text
                    WHEN raw.label ~ '^1[0-9]{2}$'::text OR raw.b = '21'::text AND raw.label = 'Kaffeeküche'::text THEN 'OG1'::text
                    WHEN raw.label ~ '^2[0-9]{2}$'::text THEN 'OG2'::text
                    WHEN raw.label ~ '^UG[0-9]{2}$'::text THEN 'UG'::text
                    WHEN raw.label ~ '^(UG[0-9]?|EG|OG[1-9])([ ,]|$)'::text THEN "substring"(raw.label, '^(UG[0-9]?|EG|OG[1-9])'::text)
                    ELSE NULL::text
                END AS floor,
                CASE
                    WHEN raw.source_question = 'C6'::text AND (raw.label = ANY (ARRAY['11'::text, 'Real-Labor sozialer Raum'::text])) AND raw.b = 'anderes Gebäude'::text THEN 'excluded'::text
                    WHEN raw.source_question = 'C2'::text AND raw.category = 'Sanitaer'::text AND raw.b = 'anderes Gebäude'::text AND raw.label IS NULL THEN 'excluded'::text
                    WHEN raw.label = ANY (ARRAY['Gemeindezentrum Hohbuch'::text, 'Gemeindehaus Hohbuch'::text, 'GZ EG, GZ UG'::text]) THEN 'community'::text
                    WHEN raw.b = '16'::text AND lower(raw.label) = 'jedes stockwerk'::text THEN 'all16'::text
                    WHEN raw.b = '21'::text AND lower(raw.label) = 'alle räume'::text THEN 'all21'::text
                    WHEN raw.label IS NULL THEN 'empty'::text
                    ELSE 'reported'::text
                END AS kind
           FROM raw
        ), grouped AS (
         SELECT s.person_code,
            jsonb_agg(to_jsonb(s.*) - 'person_code'::text ORDER BY s.question_key, s.occurrence) AS visits
           FROM sites s
          GROUP BY s.person_code
        ), inputs AS (
         SELECT e.person_code,
            jsonb_build_object('visits', COALESCE(g.visits, '[]'::jsonb), 'direct', COALESCE((a.answer #>> '{}'::text[]) = 'direkt an meinem Gebäude'::text, false), 'extra',
                CASE
                    WHEN lower(TRIM(BOTH FROM o.answer #>> '{}'::text[])) = ANY (ARRAY['gebäude 21'::text, '21'::text, 'anderer ort: vor gebäude 21'::text]) THEN '21'::text
                    WHEN lower(TRIM(BOTH FROM o.answer #>> '{}'::text[])) = 'gebäude 16'::text THEN '16'::text
                    WHEN lower(TRIM(BOTH FROM o.answer #>> '{}'::text[])) = 'zu fuß'::text THEN 'walk'::text
                    WHEN lower(TRIM(BOTH FROM o.answer #>> '{}'::text[])) = 'bushaltestelle süd'::text AND (a.answer #>> '{}'::text[]) ~~ '14 %'::text THEN 'conflict'::text
                    ELSE NULL::text
                END) AS site_sources
           FROM eligible e
             LEFT JOIN grouped g USING (person_code)
             LEFT JOIN answers a ON a.interview_id = e.interview_id AND a.question_key = 'C5_Ankunft'::text
             LEFT JOIN answers o ON o.interview_id = e.interview_id AND o.question_key = 'C5_anderer_Ort'::text
        )
 SELECT m.person_code,
    m.office_building,
    m.office_room,
    m.office_floor,
    m.printer_buildings,
    m.printer_floors,
    m.kitchen_buildings,
    m.kitchen_floors,
    m.meeting_buildings,
    m.meeting_floors,
    m.aula,
    m.learning_building,
    m.learning_floor,
    m.mensa_building,
    m.mensa_floor,
    m.rz_building,
    m.rz_floor,
    m.community_center,
    m.other_places,
    m.other_buildings,
    m.other_floors,
    m.answer_flags,
    m.arrival_codes,
    m.arrival_known,
    i.site_sources
   FROM analytics_v1_binary_location_matrix m
     JOIN inputs i USING (person_code)
  WHERE (EXISTS ( SELECT 1
           FROM survey_members s
          WHERE s.user_id = (( SELECT auth.uid() AS uid)) AND s.active IS TRUE AND s.role = 'admin'::text));
REVOKE ALL ON public.analytics_v1_sites_16 FROM public, anon, authenticated;
GRANT SELECT ON public.analytics_v1_sites_16 TO authenticated;

