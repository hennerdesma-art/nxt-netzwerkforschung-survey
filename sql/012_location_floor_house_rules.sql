-- Apply approved floor defaults only if no explicit floor is available.
-- The original survey answers remain untouched. Existing place keys stay stable.
DO $guard$
BEGIN
 IF md5(pg_get_viewdef('public.analytics_v2_places'::regclass,true)) <> '361b52a7f6d41edffca7c89bba7d4a75' THEN
   RAISE EXCEPTION 'Unexpected version of analytics_v2_places';
 END IF;
END $guard$;
CREATE OR REPLACE VIEW public.analytics_v2_places WITH (security_invoker=true) AS
WITH eligible AS (
         SELECT p.person_id,
            p.person_code,
            p.building AS office_building,
            p.arrival_place,
            i.id AS interview_id
           FROM analytics_v2_persons p
             JOIN interviews i ON i.person_id = p.person_id AND i.status = 'completed'::text
        ), c2_raw AS (
         SELECT p.person_id,
            p.person_code,
            a.question_key,
            x.ord::integer AS occurrence,
            split_part(a.question_key, '_'::text, 2) AS category,
                CASE
                    WHEN (x.v ->> 'building'::text) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text, 'D (Alice-Salomon-Haus)'::text, 'anderes Gebäude'::text]) THEN x.v ->> 'building'::text
                    ELSE NULL::text
                END AS building,
            NULLIF(btrim(x.v ->> 'floor'::text), ''::text) AS label
           FROM eligible p
             JOIN answers a ON a.interview_id = p.interview_id
             JOIN answers selected ON selected.interview_id = a.interview_id AND selected.question_key = replace(a.question_key, '_Standorte'::text, ''::text) AND selected.answer = 'true'::jsonb
             CROSS JOIN LATERAL jsonb_array_elements(
                CASE
                    WHEN jsonb_typeof(a.answer) = 'array'::text THEN a.answer
                    ELSE '[]'::jsonb
                END) WITH ORDINALITY x(v, ord)
          WHERE a.question_key = ANY (ARRAY['C2_Drucker_Standorte'::text, 'C2_Kueche_Standorte'::text, 'C2_Meeting_Standorte'::text, 'C2_Sanitaer_Standorte'::text, 'C2_Sekretariat_Standorte'::text])
        ), c2 AS (
         SELECT c2_raw.person_id,
            c2_raw.person_code,
            'C2'::text AS source_question,
            c2_raw.question_key,
            c2_raw.occurrence,
            c2_raw.category,
            c2_raw.building,
                CASE
                    WHEN c2_raw.label = ANY (ARRAY['UG'::text, 'UG1'::text, 'EG'::text, 'OG1'::text, 'OG2'::text]) THEN c2_raw.label
                    WHEN c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2) \('::text THEN split_part(c2_raw.label, ' '::text, 1)
                    WHEN (c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND c2_raw.label ~ '^0[0-9]{2}$'::text THEN 'EG'::text
                    WHEN (c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND c2_raw.label ~ '^1[0-9]{2}$'::text THEN 'OG1'::text
                    WHEN (c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND c2_raw.label ~ '^2[0-9]{2}$'::text THEN 'OG2'::text
                    ELSE NULL::text
                END AS floor,
                CASE
                    WHEN c2_raw.label ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text THEN c2_raw.label
                    WHEN c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2) \((UG[0-9]{2}|[0-9]{3,4})\)$'::text THEN "substring"(c2_raw.label, '\(([^)]+)\)'::text)
                    ELSE NULL::text
                END AS room,
                CASE
                    WHEN c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2)( \((UG[0-9]{2}|[0-9]{3,4})\))?$|^[0-9]{3,4}$|^UG[0-9]{2}$'::text OR (c2_raw.label = ANY (ARRAY['Dekanat'::text, 'Seminarraum'::text, 'Stufenhörsaal (Fakultätsraum)'::text, 'EG, Leere Vorlesungsräume'::text, 'jedes Stockwerk'::text])) THEN c2_raw.label
                    ELSE NULL::text
                END AS place_label
           FROM c2_raw
        ), c6 AS (
         SELECT p.person_id,
            p.person_code,
            'C6'::text AS source_question,
            a.question_key,
            split_part(a.question_key, '_'::text, 3)::integer AS occurrence,
            'NXT_Raum'::text AS category,
                CASE
                    WHEN (b.answer #>> '{}'::text[]) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text, 'D (Alice-Salomon-Haus)'::text, 'anderes Gebäude'::text]) THEN b.answer #>> '{}'::text[]
                    ELSE NULL::text
                END AS building,
                CASE
                    WHEN (b.answer #>> '{}'::text[]) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text]) THEN
                    CASE
                        WHEN (a.answer #>> '{}'::text[]) ~ '^UG[0-9]{2}$'::text THEN 'UG'::text
                        WHEN (a.answer #>> '{}'::text[]) ~ '^0[0-9]{2}$'::text THEN 'EG'::text
                        WHEN (a.answer #>> '{}'::text[]) ~ '^1[0-9]{2}$'::text THEN 'OG1'::text
                        WHEN (a.answer #>> '{}'::text[]) ~ '^2[0-9]{2}$'::text THEN 'OG2'::text
                        ELSE NULL::text
                    END
                    ELSE NULL::text
                END AS floor,
                CASE
                    WHEN (a.answer #>> '{}'::text[]) ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text THEN a.answer #>> '{}'::text[]
                    ELSE NULL::text
                END AS room,
                CASE
                    WHEN (a.answer #>> '{}'::text[]) ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text OR ((a.answer #>> '{}'::text[]) = ANY (ARRAY['Postraum EG'::text, 'Kaffeeküche'::text, 'Seminarraum'::text, 'Shopfloor'::text, 'alle Räume'::text, 'EG'::text, 'Gemeindezentrum Hohbuch'::text, 'GZ EG, GZ UG'::text, '20-115'::text, 'Gebäude 2 RRI'::text, 'Real-Labor sozialer Raum'::text, '11'::text])) THEN a.answer #>> '{}'::text[]
                    ELSE NULL::text
                END AS place_label
           FROM eligible p
             JOIN answers a ON a.interview_id = p.interview_id
             JOIN answers b ON b.interview_id = a.interview_id AND b.question_key = replace(a.question_key, 'Raum'::text, 'Gebaeude'::text)
          WHERE a.question_key ~ '^C6_Raum_[1-6]$'::text AND NULLIF(btrim(b.answer #>> '{}'::text[]), ''::text) IS NOT NULL
        ), campus AS (
         SELECT p.person_id,
            p.person_code,
            'C7'::text AS source_question,
            a.question_key,
            1 AS occurrence,
            'Campusort'::text AS category,
            NULL::text AS building,
            NULL::text AS floor,
            NULL::text AS room,
                CASE a.question_key
                    WHEN 'C7_Aula'::text THEN 'Aula'::text
                    WHEN 'C7_Lernzentrum'::text THEN 'Lernzentrum'::text
                    WHEN 'C7_Mensa'::text THEN 'Mensa'::text
                    WHEN 'C7_RZ'::text THEN 'Rechenzentrum'::text
                    ELSE NULL::text
                END AS place_label
           FROM eligible p
             JOIN answers a ON a.interview_id = p.interview_id
          WHERE (a.question_key = ANY (ARRAY['C7_Aula'::text, 'C7_Lernzentrum'::text, 'C7_Mensa'::text, 'C7_RZ'::text, 'C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND a.answer = 'true'::jsonb
        ), meetings AS (
         SELECT p.person_id,
            p.person_code,
            'C8'::text AS source_question,
            a.question_key,
            1 AS occurrence,
            'Begegnungsort'::text AS category,
            NULL::text AS building,
            NULL::text AS floor,
            NULL::text AS room,
                CASE a.question_key
                    WHEN 'C8_Buero'::text THEN 'Büro'::text
                    WHEN 'C8_Digital'::text THEN 'Digital'::text
                    WHEN 'C8_Flure'::text THEN 'Flure'::text
                    WHEN 'C8_Kueche'::text THEN 'Kaffeeküche'::text
                    WHEN 'C8_Lernzentrum'::text THEN 'Lernzentrum'::text
                    WHEN 'C8_Meeting'::text THEN 'Meetingraum'::text
                    WHEN 'C8_Mensa'::text THEN 'Mensa'::text
                    WHEN 'C8_Parkplatz'::text THEN 'Parkplatz'::text
                    WHEN 'C8_Sekretariat'::text THEN 'Sekretariat'::text
                    WHEN 'C8_Wege'::text THEN 'Wege'::text
                    ELSE NULL::text
                END AS place_label
           FROM eligible p
             JOIN answers a ON a.interview_id = p.interview_id
          WHERE (a.question_key = ANY (ARRAY['C8_Buero'::text, 'C8_Digital'::text, 'C8_Flure'::text, 'C8_Kueche'::text, 'C8_Lernzentrum'::text, 'C8_Meeting'::text, 'C8_Mensa'::text, 'C8_Parkplatz'::text, 'C8_Sekretariat'::text, 'C8_Wege'::text, 'C8_Sonstige'::text])) AND a.answer = 'true'::jsonb
        ), arrivals AS (
         SELECT eligible.person_id,
            eligible.person_code,
            'C5'::text AS source_question,
            'C5_Ankunft'::text AS question_key,
            1 AS occurrence,
            'Startpunkt'::text AS category,
                CASE
                    WHEN eligible.arrival_place = 'direkt an meinem Gebäude'::text THEN eligible.office_building
                    ELSE NULL::text
                END AS building,
            NULL::text AS floor,
            NULL::text AS room,
                CASE
                    WHEN eligible.arrival_place <> 'anderer Ort'::text THEN eligible.arrival_place
                    ELSE NULL::text
                END AS place_label
           FROM eligible
          WHERE eligible.arrival_place IS NOT NULL
        ), all_places AS (
         SELECT c2.person_id,
            c2.person_code,
            c2.source_question,
            c2.question_key,
            c2.occurrence,
            c2.category,
            c2.building,
            c2.floor,
            c2.room,
            c2.place_label
           FROM c2
        UNION ALL
         SELECT c6.person_id,
            c6.person_code,
            c6.source_question,
            c6.question_key,
            c6.occurrence,
            c6.category,
            c6.building,
            c6.floor,
            c6.room,
            c6.place_label
           FROM c6
        UNION ALL
         SELECT campus.person_id,
            campus.person_code,
            campus.source_question,
            campus.question_key,
            campus.occurrence,
            campus.category,
            campus.building,
            campus.floor,
            campus.room,
            campus.place_label
           FROM campus
        UNION ALL
         SELECT meetings.person_id,
            meetings.person_code,
            meetings.source_question,
            meetings.question_key,
            meetings.occurrence,
            meetings.category,
            meetings.building,
            meetings.floor,
            meetings.room,
            meetings.place_label
           FROM meetings
        UNION ALL
         SELECT arrivals.person_id,
            arrivals.person_code,
            arrivals.source_question,
            arrivals.question_key,
            arrivals.occurrence,
            arrivals.category,
            arrivals.building,
            arrivals.floor,
            arrivals.room,
            arrivals.place_label
           FROM arrivals
        ), location_inputs AS (
  SELECT ap.*, p.floor AS office_floor, p.building AS office_building,
    CASE WHEN ap.source_question='C2' THEN NULLIF(btrim(a.answer->(ap.occurrence-1)->>'floor'),'')
         WHEN ap.source_question='C6' OR ap.question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') THEN NULLIF(btrim(a.answer#>>'{}'),'') END AS source_label
  FROM all_places ap
  JOIN public.analytics_v2_persons p USING(person_id)
  JOIN eligible e ON e.person_id=ap.person_id
  LEFT JOIN public.answers a ON a.interview_id=e.interview_id AND a.question_key=CASE WHEN ap.source_question IN ('C2','C6') THEN ap.question_key
    WHEN ap.question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') THEN ap.question_key||'_Text' END
), located AS (
  SELECT li.*,
    CASE WHEN question_key='C8_Buero' THEN office_building
         WHEN question_key IN ('C7_Mensa','C8_Mensa') THEN '11'
         WHEN question_key IN ('C7_Lernzentrum','C8_Lernzentrum') THEN '3'
         WHEN question_key IN ('C7_RZ','C8_RZ') THEN '8'
         WHEN question_key IN ('C7_Aula','C8_Aula') THEN '6'
         WHEN building IS NOT NULL AND building<>'anderes Gebäude' THEN building
         WHEN source_label ~* 'Basketballplatz' THEN NULL
         WHEN question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') AND source_label ~* '^(ASH|Alice-Salomon-Haus|D)$' THEN 'D (Alice-Salomon-Haus)'
         WHEN source_question IN ('C6','C7','C8') AND source_label ~* '\mGebäude\s+[0-9]{1,2}\M' THEN substring(source_label from '(?i)\mGebäude\s+([0-9]{1,2})\M')
         WHEN question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') AND source_label ~* '^Halle\s+[0-9]{1,2}\M' THEN substring(source_label from '(?i)^Halle\s+([0-9]{1,2})\M')
         WHEN question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') AND source_label ~ '^[0-9]{1,2}$' THEN source_label
         WHEN question_key IN ('C7_Sonstige','C7_Sonstige2','C8_Sonstige') AND source_label ~* '\mAula\M' THEN '6'
         ELSE building END AS resolved_building,
    CASE WHEN question_key='C8_Buero' THEN office_floor
         WHEN li.floor IS NOT NULL THEN li.floor
         WHEN source_label ~* '^UG[0-9]{2}$' THEN 'UG'
         WHEN cardinality(tokens.floors)=1 THEN tokens.floors[1] END AS reported_floor,
    (cardinality(tokens.floors)>1 OR coalesce(source_label ~* '(jedes|alle)\s+Stockwerk|alle\s+Etagen',false)) AS multiple_floors
  FROM location_inputs li
  CROSS JOIN LATERAL (
    SELECT coalesce(array_agg(DISTINCT upper(m[1])),ARRAY[]::text[]) floors
    FROM regexp_matches(coalesce(li.source_label,''),'\m(UG1?|EG|OG[1-9])\M','gi') m
  ) tokens
), final_places AS (
  SELECT located.*,
    CASE WHEN source_question='C5' THEN CASE WHEN resolved_building IN ('D','D (Alice-Salomon-Haus)') THEN 'EG' ELSE floor END
         WHEN multiple_floors THEN NULL
         WHEN reported_floor IS NOT NULL THEN reported_floor
         WHEN resolved_building IN ('D','D (Alice-Salomon-Haus)') THEN 'EG'
         WHEN resolved_building='21' THEN 'OG1'
         WHEN resolved_building ~ '^[0-9]+$' THEN office_floor END AS assigned_floor,
    CASE WHEN source_question='C5' THEN 'unchanged_arrival'
         WHEN multiple_floors THEN 'multiple_floors_reported'
         WHEN question_key='C8_Buero' AND reported_floor IS NOT NULL THEN 'own_office'
         WHEN reported_floor IS NOT NULL THEN 'reported_or_room_number'
         WHEN resolved_building IN ('D','D (Alice-Salomon-Haus)') THEN 'house_rule_d'
         WHEN resolved_building='21' THEN 'house_rule_21'
         WHEN resolved_building ~ '^[0-9]+$' AND office_floor IS NOT NULL THEN 'house_rule_office_floor'
         ELSE 'unresolved' END AS assigned_basis
  FROM located
)
 SELECT person_id,
    person_code,
    source_question,
    question_key,
    occurrence,
    category,
    resolved_building AS building,
    assigned_floor AS floor,
    room,
    place_label,
        CASE
            WHEN place_label IS NULL THEN NULL::text
            WHEN room IS NOT NULL AND building IS NOT NULL THEN (('room:'::text || building) || ':'::text) || room
            WHEN (source_question = ANY (ARRAY['C2'::text, 'C6'::text])) AND building IS NOT NULL THEN (((((source_question || ':'::text) || category) || ':'::text) || building) || ':'::text) || place_label
            WHEN source_question = 'C5'::text THEN ('arrival:'::text || COALESCE(building || ':'::text, ''::text)) || place_label
            WHEN source_question = ANY (ARRAY['C7'::text, 'C8'::text]) THEN (source_question || ':'::text) || place_label
            ELSE NULL::text
        END AS place_key,
    source_question = ANY (ARRAY['C2'::text, 'C5'::text, 'C6'::text, 'C7'::text]) AS is_route_target,
    place_label IS NULL OR (source_question = ANY (ARRAY['C2'::text, 'C6'::text])) AND building IS NULL AS label_unresolved,
    assigned_basis AS floor_basis
   FROM final_places;
COMMENT ON COLUMN public.analytics_v2_places.floor_basis IS 'reported_or_room_number: original floor or room convention; own_office: own office; house_rule_*: imputed floor; multiple_floors_reported: no unique floor; unresolved: missing location; unchanged_arrival: no new arrival rule.';
DO $verify$
BEGIN
 IF EXISTS (SELECT FROM public.analytics_v2_places WHERE floor_basis='house_rule_21' AND (building IS DISTINCT FROM '21' OR floor IS DISTINCT FROM 'OG1'))
 OR EXISTS (SELECT FROM public.analytics_v2_places WHERE floor_basis='house_rule_d' AND floor IS DISTINCT FROM 'EG')
 OR EXISTS (SELECT FROM public.analytics_v2_places v JOIN public.analytics_v2_persons p USING(person_id) WHERE v.floor_basis='house_rule_office_floor' AND v.floor IS DISTINCT FROM p.floor)
 THEN RAISE EXCEPTION 'Floor rule verification failed'; END IF;
END $verify$;
