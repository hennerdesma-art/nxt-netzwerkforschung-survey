CREATE OR REPLACE VIEW public.analytics_v1_location_matrix WITH (security_invoker = true) AS
 WITH offices AS (
         SELECT p_1.person_id,
            p_1.person_code,
                CASE
                    WHEN (p_1.building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'D'::text
                    WHEN ((p_1.building IS NULL) OR (btrim(p_1.building) = ANY (ARRAY[''::text, 'anderes Gebäude'::text]))) THEN 'Offen'::text
                    ELSE p_1.building
                END AS office_building,
            COALESCE(NULLIF(btrim(p_1.room), ''::text), 'Offen'::text) AS office_room,
                CASE
                    WHEN (p_1.building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'UG1'::text
                    ELSE COALESCE(NULLIF(btrim(p_1.floor), ''::text), 'Offen'::text)
                END AS office_floor
           FROM analytics_v2_persons p_1
          WHERE (EXISTS ( SELECT 1
                   FROM survey_members s
                  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND (s.active IS TRUE) AND (s.role = 'admin'::text))))
        ), selected AS (
         SELECT v.person_id,
            v.source_question,
            v.question_key,
            v.category,
            v.occurrence,
            v.building,
            v.floor,
            v.floor_basis,
            v.room,
            o.office_floor
           FROM (offices o
             JOIN analytics_v2_places v USING (person_id))
          WHERE ((v.source_question = 'C7'::text) OR ((v.source_question = 'C2'::text) AND (v.category = ANY (ARRAY['Drucker'::text, 'Kueche'::text, 'Meeting'::text]))))
        ), c2 AS (
         SELECT selected.person_id,
            selected.category,
            selected.occurrence,
                CASE
                    WHEN (selected.building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'D'::text
                    WHEN ((selected.building IS NULL) OR (btrim(selected.building) = ANY (ARRAY[''::text, 'anderes Gebäude'::text]))) THEN 'Offen'::text
                    ELSE selected.building
                END AS site_building,
                CASE
                    WHEN (selected.building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'UG1'::text
                    WHEN (selected.floor_basis = 'multiple_floors_reported'::text) THEN 'Mehrere Etagen'::text
                    WHEN (selected.floor_basis = 'house_rule_office_floor'::text) THEN selected.office_floor
                    ELSE COALESCE(NULLIF(btrim(selected.floor), ''::text), 'Offen'::text)
                END AS site_floor,
                CASE
                    WHEN (selected.floor_basis = ANY (ARRAY['reported_or_room_number'::text, 'multiple_floors_reported'::text])) THEN 0
                    WHEN (selected.floor_basis ~~ 'house_rule_%'::text) THEN 1
                    ELSE 2
                END AS priority,
            selected.room
           FROM selected
          WHERE (selected.source_question = 'C2'::text)
        ), pairs AS (
         SELECT c2.person_id,
            c2.category,
            c2.site_building,
            c2.site_floor,
            (array_agg(c2.occurrence ORDER BY c2.priority, c2.occurrence))[1] AS occurrence,
            (count(DISTINCT c2.room) > 1) AS multiple_rooms
           FROM c2
          GROUP BY c2.person_id, c2.category, c2.site_building, c2.site_floor
        ), grouped AS (
         SELECT pairs.person_id,
            pairs.category,
            string_agg(pairs.site_building, ', '::text ORDER BY pairs.multiple_rooms DESC, pairs.occurrence, pairs.site_building, pairs.site_floor) AS buildings,
            string_agg(pairs.site_floor, ', '::text ORDER BY pairs.multiple_rooms DESC, pairs.occurrence, pairs.site_building, pairs.site_floor) AS floors
           FROM pairs
          GROUP BY pairs.person_id, pairs.category
        ), campus AS (
         SELECT selected.person_id,
            bool_or((selected.question_key = 'C7_Aula'::text)) AS aula,
            bool_or((selected.question_key = 'C7_Lernzentrum'::text)) AS learning,
            bool_or((selected.question_key = 'C7_Mensa'::text)) AS mensa,
            bool_or((selected.question_key = 'C7_RZ'::text)) AS computing
           FROM selected
          WHERE (selected.source_question = 'C7'::text)
          GROUP BY selected.person_id
        ), free_text AS (
         SELECT s.person_id,
            s.office_floor,
            s.question_key,
            s.floor,
            s.floor_basis,
            s.building,
            COALESCE(NULLIF(btrim((a.answer #>> '{}'::text[])), ''::text), ''::text) AS raw
           FROM ((selected s
             JOIN interviews i ON (((i.person_id = s.person_id) AND (i.status = 'completed'::text))))
             LEFT JOIN answers a ON (((a.interview_id = i.id) AND (a.question_key = (s.question_key || '_Text'::text)))))
          WHERE ((s.source_question = 'C7'::text) AND (s.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (EXISTS ( SELECT 1
                   FROM answers consent
                  WHERE ((consent.interview_id = i.id) AND (consent.question_key = 'Einwilligung'::text) AND ((consent.answer #>> '{}'::text[]) = 'Ja, ich bin einverstanden.'::text)))))
        ), tokens AS (
         SELECT f.person_id,
            f.office_floor,
            f.question_key,
            f.floor,
            f.floor_basis,
            f.building,
            f.raw,
            t.ord,
            lower(btrim(t.token)) AS token
           FROM (free_text f
             CROSS JOIN LATERAL regexp_split_to_table(f.raw, '(?i)\s*[,;]\s*(?=(?:gemeinde|büro\s+gleichstellung|gleichstellung|diversity|gebäude\s+\d|[0-9]{1,2}\M|ash\M))'::text) WITH ORDINALITY t(token, ord))
        ), classified AS (
         SELECT t.person_id,
            t.office_floor,
            t.question_key,
            t.floor,
            t.floor_basis,
            t.building,
            t.raw,
            t.ord,
            t.token,
                CASE
                    WHEN (t.token ~ '^gemeinde(zentrum|haus)\M'::text) THEN 'Gemeindezentrum'::text
                    WHEN (t.token ~ '(gleichstellung|diversity)'::text) THEN 'Gleichstellungs-/Diversity-Stelle'::text
                    WHEN (t.token ~ 'basketballplatz'::text) THEN 'Basketballplatz'::text
                    WHEN (t.token ~ 'warenannahme'::text) THEN 'Warenannahme'::text
                    WHEN (t.token ~ 'druckzentrum'::text) THEN 'Druckzentrum'::text
                    WHEN (t.token ~ 'senats?\s*saal'::text) THEN 'Senatssaal'::text
                    WHEN (t.token ~ 'verwaltung'::text) THEN 'Verwaltung'::text
                    WHEN (t.token ~ '\mrri\M'::text) THEN 'RRI-Büro'::text
                    WHEN (t.token ~ '^(ash|alice[- ]salomon[- ]haus|(gebäude\s+)?d)$'::text) THEN 'Alice-Salomon-Haus'::text
                    WHEN (t.token ~ '^(gebäude\s+)?[0-9]{1,2}$'::text) THEN ('Gebäude '::text || "substring"(t.token, '[0-9]{1,2}$'::text))
                    ELSE 'Offen'::text
                END AS label
           FROM tokens t
        ), locations AS (
         SELECT c_1.person_id,
            c_1.question_key,
            c_1.ord,
            c_1.label,
            COALESCE(r.bld,
                CASE
                    WHEN (c_1.label ~~ 'Gebäude %'::text) THEN split_part(c_1.label, ' '::text, 2)
                    WHEN (c_1.building ~ '^[0-9]{1,2}$'::text) THEN c_1.building
                    ELSE 'Offen'::text
                END) AS bld,
            COALESCE(r.flr,
                CASE
                    WHEN (c_1.label ~~ 'Gebäude %'::text) THEN 'Offen'::text
                    WHEN (c_1.floor_basis = 'reported_or_room_number'::text) THEN c_1.floor
                    WHEN ((c_1.label = 'Gebäude 21'::text) OR (c_1.building = '21'::text)) THEN 'OG1'::text
                    WHEN ((c_1.label ~~ 'Gebäude %'::text) OR (c_1.building ~ '^[0-9]{1,2}$'::text)) THEN c_1.office_floor
                    ELSE 'Offen'::text
                END) AS flr
           FROM (classified c_1
             LEFT JOIN ( VALUES ('Warenannahme'::text,'1'::text,'EG'::text), ('Druckzentrum'::text,'5'::text,'UG'::text), ('Verwaltung'::text,'3'::text,'EG'::text), ('Senatssaal'::text,'5'::text,'OG1'::text), ('Gleichstellungs-/Diversity-Stelle'::text,'6'::text,'UG'::text), ('Alice-Salomon-Haus'::text,'D'::text,'UG1'::text), ('Basketballplatz'::text,'Außenbereich'::text,'–'::text)) r(label, bld, flr) ON ((r.label = c_1.label)))
        ), unique_sites AS (
         SELECT DISTINCT ON (locations.person_id, locations.label, locations.bld, locations.flr) locations.person_id,
            locations.question_key,
            locations.ord,
            locations.label,
            locations.bld,
            locations.flr
           FROM locations
          ORDER BY locations.person_id, locations.label, locations.bld, locations.flr, locations.question_key, locations.ord
        ), others AS (
         SELECT unique_sites.person_id,
            bool_or((unique_sites.label = 'Gemeindezentrum'::text)) AS community,
            bool_or((unique_sites.label = 'Gleichstellungs-/Diversity-Stelle'::text)) AS diversity_at_aula,
            string_agg(unique_sites.label, ', '::text ORDER BY unique_sites.question_key, unique_sites.ord) FILTER (WHERE (unique_sites.label <> 'Gemeindezentrum'::text)) AS labels,
            string_agg(unique_sites.bld, ', '::text ORDER BY unique_sites.question_key, unique_sites.ord) FILTER (WHERE (unique_sites.label <> 'Gemeindezentrum'::text)) AS buildings,
            string_agg(unique_sites.flr, ', '::text ORDER BY unique_sites.question_key, unique_sites.ord) FILTER (WHERE (unique_sites.label <> 'Gemeindezentrum'::text)) AS floors
           FROM unique_sites
          GROUP BY unique_sites.person_id
        )
 SELECT p.person_code,
    p.office_building,
    p.office_room,
    p.office_floor,
    COALESCE(d.buildings, ''::text) AS printer_buildings,
    COALESCE(d.floors, ''::text) AS printer_floors,
    COALESCE(k.buildings, ''::text) AS kitchen_buildings,
    COALESCE(k.floors, ''::text) AS kitchen_floors,
    COALESCE(m.buildings, ''::text) AS meeting_buildings,
    COALESCE(m.floors, ''::text) AS meeting_floors,
        CASE
            WHEN (c.aula OR x.diversity_at_aula) THEN 'Ja'::text
            ELSE 'Nein'::text
        END AS aula,
        CASE
            WHEN c.learning THEN '3'::text
            ELSE ''::text
        END AS learning_building,
        CASE
            WHEN c.learning THEN 'EG'::text
            ELSE ''::text
        END AS learning_floor,
        CASE
            WHEN c.mensa THEN '11'::text
            ELSE ''::text
        END AS mensa_building,
        CASE
            WHEN c.mensa THEN 'EG'::text
            ELSE ''::text
        END AS mensa_floor,
        CASE
            WHEN c.computing THEN '8'::text
            ELSE ''::text
        END AS rz_building,
        CASE
            WHEN c.computing THEN 'UG'::text
            ELSE ''::text
        END AS rz_floor,
        CASE
            WHEN x.community THEN 'Ja'::text
            ELSE 'Nein'::text
        END AS community_center,
    COALESCE(x.labels, ''::text) AS other_places,
    COALESCE(x.buildings, ''::text) AS other_buildings,
    COALESCE(x.floors, ''::text) AS other_floors
   FROM (((((offices p
     LEFT JOIN grouped d ON (((d.person_id = p.person_id) AND (d.category = 'Drucker'::text))))
     LEFT JOIN grouped k ON (((k.person_id = p.person_id) AND (k.category = 'Kueche'::text))))
     LEFT JOIN grouped m ON (((m.person_id = p.person_id) AND (m.category = 'Meeting'::text))))
     LEFT JOIN campus c ON ((c.person_id = p.person_id)))
     LEFT JOIN others x ON ((x.person_id = p.person_id)));

CREATE OR REPLACE VIEW public.analytics_v2_places WITH (security_invoker = true) AS
 WITH eligible AS (
         SELECT p.person_id,
            p.person_code,
            p.building AS office_building,
            p.arrival_place,
            i.id AS interview_id
           FROM (analytics_v2_persons p
             JOIN interviews i ON (((i.person_id = p.person_id) AND (i.status = 'completed'::text))))
        ), c2_raw AS (
         SELECT p.person_id,
            p.person_code,
            a.question_key,
            (x.ord)::integer AS occurrence,
            split_part(a.question_key, '_'::text, 2) AS category,
                CASE
                    WHEN ((x.v ->> 'building'::text) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text, 'D (Alice-Salomon-Haus)'::text, 'anderes Gebäude'::text])) THEN (x.v ->> 'building'::text)
                    ELSE NULL::text
                END AS building,
            NULLIF(btrim((x.v ->> 'floor'::text)), ''::text) AS label
           FROM (((eligible p
             JOIN answers a ON ((a.interview_id = p.interview_id)))
             JOIN answers selected ON (((selected.interview_id = a.interview_id) AND (selected.question_key = replace(a.question_key, '_Standorte'::text, ''::text)) AND (selected.answer = 'true'::jsonb))))
             CROSS JOIN LATERAL jsonb_array_elements(
                CASE
                    WHEN (jsonb_typeof(a.answer) = 'array'::text) THEN a.answer
                    ELSE '[]'::jsonb
                END) WITH ORDINALITY x(v, ord))
          WHERE (a.question_key = ANY (ARRAY['C2_Drucker_Standorte'::text, 'C2_Kueche_Standorte'::text, 'C2_Meeting_Standorte'::text, 'C2_Sanitaer_Standorte'::text, 'C2_Sekretariat_Standorte'::text]))
        ), c2 AS (
         SELECT c2_raw.person_id,
            c2_raw.person_code,
            'C2'::text AS source_question,
            c2_raw.question_key,
            c2_raw.occurrence,
            c2_raw.category,
            c2_raw.building,
                CASE
                    WHEN (c2_raw.label = ANY (ARRAY['UG'::text, 'UG1'::text, 'EG'::text, 'OG1'::text, 'OG2'::text])) THEN c2_raw.label
                    WHEN (c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2) \('::text) THEN split_part(c2_raw.label, ' '::text, 1)
                    WHEN ((c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND (c2_raw.label ~ '^0[0-9]{2}$'::text)) THEN 'EG'::text
                    WHEN ((c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND (c2_raw.label ~ '^1[0-9]{2}$'::text)) THEN 'OG1'::text
                    WHEN ((c2_raw.building = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) AND (c2_raw.label ~ '^2[0-9]{2}$'::text)) THEN 'OG2'::text
                    ELSE NULL::text
                END AS floor,
                CASE
                    WHEN (c2_raw.label ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text) THEN c2_raw.label
                    WHEN (c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2) \((UG[0-9]{2}|[0-9]{3,4})\)$'::text) THEN "substring"(c2_raw.label, '\(([^)]+)\)'::text)
                    ELSE NULL::text
                END AS room,
                CASE
                    WHEN ((c2_raw.label ~ '^(UG|UG1|EG|OG1|OG2)( \((UG[0-9]{2}|[0-9]{3,4})\))?$|^[0-9]{3,4}$|^UG[0-9]{2}$'::text) OR (c2_raw.label = ANY (ARRAY['Dekanat'::text, 'Seminarraum'::text, 'Stufenhörsaal (Fakultätsraum)'::text, 'EG, Leere Vorlesungsräume'::text, 'jedes Stockwerk'::text]))) THEN c2_raw.label
                    ELSE NULL::text
                END AS place_label
           FROM c2_raw
        ), c6 AS (
         SELECT p.person_id,
            p.person_code,
            'C6'::text AS source_question,
            a.question_key,
            (split_part(a.question_key, '_'::text, 3))::integer AS occurrence,
            'NXT_Raum'::text AS category,
                CASE
                    WHEN ((b.answer #>> '{}'::text[]) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text, 'D (Alice-Salomon-Haus)'::text, 'anderes Gebäude'::text])) THEN (b.answer #>> '{}'::text[])
                    ELSE NULL::text
                END AS building,
                CASE
                    WHEN ((b.answer #>> '{}'::text[]) = ANY (ARRAY['5'::text, '16'::text, '17'::text, '21'::text])) THEN
                    CASE
                        WHEN ((a.answer #>> '{}'::text[]) ~ '^UG[0-9]{2}$'::text) THEN 'UG'::text
                        WHEN ((a.answer #>> '{}'::text[]) ~ '^0[0-9]{2}$'::text) THEN 'EG'::text
                        WHEN ((a.answer #>> '{}'::text[]) ~ '^1[0-9]{2}$'::text) THEN 'OG1'::text
                        WHEN ((a.answer #>> '{}'::text[]) ~ '^2[0-9]{2}$'::text) THEN 'OG2'::text
                        ELSE NULL::text
                    END
                    ELSE NULL::text
                END AS floor,
                CASE
                    WHEN ((a.answer #>> '{}'::text[]) ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text) THEN (a.answer #>> '{}'::text[])
                    ELSE NULL::text
                END AS room,
                CASE
                    WHEN (((a.answer #>> '{}'::text[]) ~ '^[0-9]{3,4}$|^UG[0-9]{2}$'::text) OR ((a.answer #>> '{}'::text[]) = ANY (ARRAY['Postraum EG'::text, 'Kaffeeküche'::text, 'Seminarraum'::text, 'Shopfloor'::text, 'alle Räume'::text, 'EG'::text, 'Gemeindezentrum Hohbuch'::text, 'GZ EG, GZ UG'::text, '20-115'::text, 'Gebäude 2 RRI'::text, 'Real-Labor sozialer Raum'::text, '11'::text]))) THEN (a.answer #>> '{}'::text[])
                    ELSE NULL::text
                END AS place_label
           FROM ((eligible p
             JOIN answers a ON ((a.interview_id = p.interview_id)))
             JOIN answers b ON (((b.interview_id = a.interview_id) AND (b.question_key = replace(a.question_key, 'Raum'::text, 'Gebaeude'::text)))))
          WHERE ((a.question_key ~ '^C6_Raum_[1-6]$'::text) AND (NULLIF(btrim((b.answer #>> '{}'::text[])), ''::text) IS NOT NULL))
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
           FROM (eligible p
             JOIN answers a ON ((a.interview_id = p.interview_id)))
          WHERE ((a.question_key = ANY (ARRAY['C7_Aula'::text, 'C7_Lernzentrum'::text, 'C7_Mensa'::text, 'C7_RZ'::text, 'C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (a.answer = 'true'::jsonb))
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
           FROM (eligible p
             JOIN answers a ON ((a.interview_id = p.interview_id)))
          WHERE ((a.question_key = ANY (ARRAY['C8_Buero'::text, 'C8_Digital'::text, 'C8_Flure'::text, 'C8_Kueche'::text, 'C8_Lernzentrum'::text, 'C8_Meeting'::text, 'C8_Mensa'::text, 'C8_Parkplatz'::text, 'C8_Sekretariat'::text, 'C8_Wege'::text, 'C8_Sonstige'::text])) AND (a.answer = 'true'::jsonb))
        ), arrivals AS (
         SELECT eligible.person_id,
            eligible.person_code,
            'C5'::text AS source_question,
            'C5_Ankunft'::text AS question_key,
            1 AS occurrence,
            'Startpunkt'::text AS category,
                CASE
                    WHEN (eligible.arrival_place = 'direkt an meinem Gebäude'::text) THEN eligible.office_building
                    ELSE NULL::text
                END AS building,
            NULL::text AS floor,
            NULL::text AS room,
                CASE
                    WHEN (eligible.arrival_place <> 'anderer Ort'::text) THEN eligible.arrival_place
                    ELSE NULL::text
                END AS place_label
           FROM eligible
          WHERE (eligible.arrival_place IS NOT NULL)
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
         SELECT ap.person_id,
            ap.person_code,
            ap.source_question,
            ap.question_key,
            ap.occurrence,
            ap.category,
            ap.building,
            ap.floor,
            ap.room,
            ap.place_label,
            p.floor AS office_floor,
            p.building AS office_building,
                CASE
                    WHEN (ap.source_question = 'C2'::text) THEN NULLIF(btrim(((a.answer -> (ap.occurrence - 1)) ->> 'floor'::text)), ''::text)
                    WHEN ((ap.source_question = 'C6'::text) OR (ap.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text]))) THEN NULLIF(btrim((a.answer #>> '{}'::text[])), ''::text)
                    ELSE NULL::text
                END AS source_label
           FROM (((all_places ap
             JOIN analytics_v2_persons p USING (person_id))
             JOIN eligible e ON ((e.person_id = ap.person_id)))
             LEFT JOIN answers a ON (((a.interview_id = e.interview_id) AND (a.question_key =
                CASE
                    WHEN (ap.source_question = ANY (ARRAY['C2'::text, 'C6'::text])) THEN ap.question_key
                    WHEN (ap.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text])) THEN (ap.question_key || '_Text'::text)
                    ELSE NULL::text
                END))))
        ), located AS (
         SELECT li.person_id,
            li.person_code,
            li.source_question,
            li.question_key,
            li.occurrence,
            li.category,
            li.building,
            li.floor,
            li.room,
            li.place_label,
            li.office_floor,
            li.office_building,
            li.source_label,
                CASE
                    WHEN (li.question_key = 'C8_Buero'::text) THEN li.office_building
                    WHEN (li.question_key = ANY (ARRAY['C7_Mensa'::text, 'C8_Mensa'::text])) THEN '11'::text
                    WHEN (li.question_key = ANY (ARRAY['C7_Lernzentrum'::text, 'C8_Lernzentrum'::text])) THEN '3'::text
                    WHEN (li.question_key = ANY (ARRAY['C7_RZ'::text, 'C8_RZ'::text])) THEN '8'::text
                    WHEN (li.question_key = ANY (ARRAY['C7_Aula'::text, 'C8_Aula'::text])) THEN '6'::text
                    WHEN ((li.building IS NOT NULL) AND (li.building <> 'anderes Gebäude'::text)) THEN li.building
                    WHEN (li.source_label ~* 'Basketballplatz'::text) THEN NULL::text
                    WHEN ((li.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text])) AND (li.source_label ~* '^(ASH|Alice-Salomon-Haus|D)$'::text)) THEN 'D (Alice-Salomon-Haus)'::text
                    WHEN ((li.source_question = ANY (ARRAY['C6'::text, 'C7'::text, 'C8'::text])) AND (li.source_label ~* '\mGebäude\s+[0-9]{1,2}\M'::text)) THEN "substring"(li.source_label, '(?i)\mGebäude\s+([0-9]{1,2})\M'::text)
                    WHEN ((li.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text])) AND (li.source_label ~* '^Halle\s+[0-9]{1,2}\M'::text)) THEN "substring"(li.source_label, '(?i)^Halle\s+([0-9]{1,2})\M'::text)
                    WHEN ((li.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text])) AND (li.source_label ~ '^[0-9]{1,2}$'::text)) THEN li.source_label
                    WHEN ((li.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text, 'C8_Sonstige'::text])) AND (li.source_label ~* '\mAula\M'::text)) THEN '6'::text
                    ELSE li.building
                END AS resolved_building,
                CASE
                    WHEN (li.question_key = 'C8_Buero'::text) THEN li.office_floor
                    WHEN ((li.source_question = 'C7'::text) AND (li.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (li.source_label ~* '^Verwaltung\M'::text) AND (NOT (li.source_label ~ '[,;]'::text))) THEN 'EG'::text
                    WHEN (li.floor IS NOT NULL) THEN li.floor
                    WHEN (li.source_label ~* '^UG[0-9]{2}$'::text) THEN 'UG'::text
                    WHEN (cardinality(tokens.floors) = 1) THEN tokens.floors[1]
                    ELSE NULL::text
                END AS reported_floor,
            ((cardinality(tokens.floors) > 1) OR COALESCE((li.source_label ~* '(jedes|alle)\s+Stockwerk|alle\s+Etagen'::text), false)) AS multiple_floors
           FROM (location_inputs li
             CROSS JOIN LATERAL ( SELECT COALESCE(array_agg(DISTINCT upper(m.m[1])), ARRAY[]::text[]) AS floors
                   FROM regexp_matches(COALESCE(li.source_label, ''::text), '\m(UG1?|EG|OG[1-9])\M'::text, 'gi'::text) m(m)) tokens)
        ), final_places AS (
         SELECT located.person_id,
            located.person_code,
            located.source_question,
            located.question_key,
            located.occurrence,
            located.category,
            located.building,
            located.floor,
            located.room,
            located.place_label,
            located.office_floor,
            located.office_building,
            located.source_label,
            located.resolved_building,
            located.reported_floor,
            located.multiple_floors,
                CASE
                    WHEN (located.source_question = 'C5'::text) THEN
                    CASE
                        WHEN (located.resolved_building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'EG'::text
                        ELSE located.floor
                    END
                    WHEN ((located.source_question = 'C7'::text) AND (located.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (located.source_label ~* '^(Gebäude[[:space:]]+)?[0-9]{1,2}$'::text)) THEN NULL::text
                    WHEN located.multiple_floors THEN NULL::text
                    WHEN (located.reported_floor IS NOT NULL) THEN located.reported_floor
                    WHEN (located.resolved_building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'EG'::text
                    WHEN (located.resolved_building = '21'::text) THEN 'OG1'::text
                    WHEN (located.resolved_building ~ '^[0-9]+$'::text) THEN located.office_floor
                    ELSE NULL::text
                END AS assigned_floor,
                CASE
                    WHEN (located.source_question = 'C5'::text) THEN 'unchanged_arrival'::text
                    WHEN ((located.source_question = 'C7'::text) AND (located.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (located.source_label ~* '^(Gebäude[[:space:]]+)?[0-9]{1,2}$'::text)) THEN 'building_only'::text
                    WHEN located.multiple_floors THEN 'multiple_floors_reported'::text
                    WHEN ((located.question_key = 'C8_Buero'::text) AND (located.reported_floor IS NOT NULL)) THEN 'own_office'::text
                    WHEN ((located.source_question = 'C7'::text) AND (located.question_key = ANY (ARRAY['C7_Sonstige'::text, 'C7_Sonstige2'::text])) AND (located.source_label ~* '^Verwaltung\M'::text) AND (NOT (located.source_label ~ '[,;]'::text))) THEN 'reviewed_location_rule'::text
                    WHEN (located.reported_floor IS NOT NULL) THEN 'reported_or_room_number'::text
                    WHEN (located.resolved_building = ANY (ARRAY['D'::text, 'D (Alice-Salomon-Haus)'::text])) THEN 'house_rule_d'::text
                    WHEN (located.resolved_building = '21'::text) THEN 'house_rule_21'::text
                    WHEN ((located.resolved_building ~ '^[0-9]+$'::text) AND (located.office_floor IS NOT NULL)) THEN 'house_rule_office_floor'::text
                    ELSE 'unresolved'::text
                END AS assigned_basis
           FROM located
        )
 SELECT person_id,
    person_code,
    source_question,
    question_key,
    occurrence,
    category,
    resolved_building AS building,
        CASE
            WHEN ((source_question = 'C2'::text) AND (category = 'Sekretariat'::text)) THEN 'OG1'::text
            ELSE assigned_floor
        END AS floor,
    room,
    place_label,
        CASE
            WHEN (place_label IS NULL) THEN NULL::text
            WHEN ((room IS NOT NULL) AND (building IS NOT NULL)) THEN ((('room:'::text || building) || ':'::text) || room)
            WHEN ((source_question = ANY (ARRAY['C2'::text, 'C6'::text])) AND (building IS NOT NULL)) THEN ((((((source_question || ':'::text) || category) || ':'::text) || building) || ':'::text) || place_label)
            WHEN (source_question = 'C5'::text) THEN (('arrival:'::text || COALESCE((building || ':'::text), ''::text)) || place_label)
            WHEN (source_question = ANY (ARRAY['C7'::text, 'C8'::text])) THEN ((source_question || ':'::text) || place_label)
            ELSE NULL::text
        END AS place_key,
    (source_question = ANY (ARRAY['C2'::text, 'C5'::text, 'C6'::text, 'C7'::text])) AS is_route_target,
    ((place_label IS NULL) OR ((source_question = ANY (ARRAY['C2'::text, 'C6'::text])) AND (building IS NULL))) AS label_unresolved,
        CASE
            WHEN ((source_question = 'C2'::text) AND (category = 'Sekretariat'::text)) THEN 'project_rule_nxt_stop_og1'::text
            ELSE assigned_basis
        END AS floor_basis
   FROM final_places;
