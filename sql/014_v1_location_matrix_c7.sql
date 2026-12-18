-- Expand the existing V1 export in place. No source edits or changes to V2/V3.
-- Original ten columns stay in their previous order for cached V1 clients.
CREATE OR REPLACE VIEW public.analytics_v1_location_matrix WITH (security_invoker=true) AS
WITH offices AS (
  SELECT p.person_id, p.person_code,
    CASE WHEN p.building IN ('D','D (Alice-Salomon-Haus)') THEN 'D'
         WHEN p.building IS NULL OR btrim(p.building) IN ('','anderes Gebäude') THEN 'Offen'
         ELSE p.building END AS office_building,
    coalesce(nullif(btrim(p.room),''),'Offen') AS office_room,
    CASE WHEN p.building IN ('D','D (Alice-Salomon-Haus)') THEN 'UG1'
         ELSE coalesce(nullif(btrim(p.floor),''),'Offen') END AS office_floor
  FROM public.analytics_v2_persons p
  WHERE EXISTS (SELECT 1 FROM public.survey_members s
                WHERE s.user_id=(SELECT auth.uid()) AND s.active IS TRUE AND s.role='admin')
), selected AS (
  SELECT v.person_id,v.source_question,v.question_key,v.category,v.occurrence,
         v.building,v.floor,v.floor_basis,v.room,o.office_floor
  FROM offices o JOIN public.analytics_v2_places v USING(person_id)
  WHERE v.source_question='C7' OR
        (v.source_question='C2' AND v.category IN ('Drucker','Kueche','Meeting'))
), c2 AS (
  SELECT person_id,category,occurrence,
    CASE WHEN building IN ('D','D (Alice-Salomon-Haus)') THEN 'D'
         WHEN building IS NULL OR btrim(building) IN ('','anderes Gebäude') THEN 'Offen'
         ELSE building END AS site_building,
    CASE WHEN building IN ('D','D (Alice-Salomon-Haus)') THEN 'UG1'
         WHEN floor_basis='multiple_floors_reported' THEN 'Mehrere Etagen'
         WHEN floor_basis='house_rule_office_floor' THEN office_floor
         ELSE coalesce(nullif(btrim(floor),''),'Offen') END AS site_floor,
    CASE WHEN floor_basis IN ('reported_or_room_number','multiple_floors_reported') THEN 0
         WHEN floor_basis LIKE 'house_rule_%' THEN 1 ELSE 2 END AS priority,
    room
  FROM selected WHERE source_question='C2'
), pairs AS (
  -- Keep the best source for each pair. List shared sites with multiple
  -- recorded rooms first, then use the original order of the selected entries.
  SELECT person_id,category,site_building,site_floor,
         (array_agg(occurrence ORDER BY priority,occurrence))[1] AS occurrence,
         count(DISTINCT room)>1 AS multiple_rooms
  FROM c2 GROUP BY person_id,category,site_building,site_floor
), grouped AS (
  SELECT person_id,category,
    string_agg(site_building,', ' ORDER BY multiple_rooms DESC,occurrence,site_building,site_floor) AS buildings,
    string_agg(site_floor,', ' ORDER BY multiple_rooms DESC,occurrence,site_building,site_floor) AS floors
  FROM pairs GROUP BY person_id,category
), campus AS (
  SELECT person_id,
    bool_or(question_key='C7_Aula') AS aula,
    bool_or(question_key='C7_Lernzentrum') AS learning,
    bool_or(question_key='C7_Mensa') AS mensa,
    bool_or(question_key='C7_RZ') AS computing
  FROM selected WHERE source_question='C7' GROUP BY person_id
), free_text AS (
  -- Read only selected C7 options from completed, consented interviews.
  SELECT s.person_id,s.office_floor,s.question_key,s.floor,s.floor_basis,s.building,
         coalesce(nullif(btrim(a.answer #>> '{}'),''),'') AS raw
  FROM selected s
  JOIN public.interviews i ON i.person_id=s.person_id AND i.status='completed'
  LEFT JOIN public.answers a ON a.interview_id=i.id AND a.question_key=s.question_key||'_Text'
  WHERE s.source_question='C7' AND s.question_key IN ('C7_Sonstige','C7_Sonstige2')
    AND EXISTS (SELECT 1 FROM public.answers consent WHERE consent.interview_id=i.id
      AND consent.question_key='Einwilligung' AND consent.answer #>> '{}'='Ja, ich bin einverstanden.')
), tokens AS (
  -- Split independent destinations, keeping "Gebäude 2, RRI Büro" together.
  SELECT f.*,t.ord,lower(btrim(t.token)) AS token
  FROM free_text f CROSS JOIN LATERAL
    regexp_split_to_table(f.raw,'(?i)\s*[,;]\s*(?=(?:gemeinde|büro\s+gleichstellung|gleichstellung|diversity|gebäude\s+\d|[0-9]{1,2}\M|ash\M))')
    WITH ORDINALITY AS t(token,ord)
), classified AS (
  -- Only export standard labels, never verbatim free text.
  SELECT t.*,
    CASE WHEN token ~ '^gemeinde(zentrum|haus)\M' THEN 'Gemeindezentrum'
         WHEN token ~ '(gleichstellung|diversity)' THEN 'Gleichstellungs-/Diversity-Stelle'
         WHEN token ~ 'basketballplatz' THEN 'Basketballplatz'
         WHEN token ~ 'warenannahme' THEN 'Warenannahme'
         WHEN token ~ 'druckzentrum' THEN 'Druckzentrum'
         WHEN token ~ 'senats?\s*saal' THEN 'Senatssaal'
         WHEN token ~ 'verwaltung' THEN 'Verwaltung'
         WHEN token ~ '\mrri\M' THEN 'RRI-Büro'
         WHEN token ~ '^(ash|alice[- ]salomon[- ]haus|(gebäude\s+)?d)$' THEN 'Alice-Salomon-Haus'
         WHEN token ~ '^(gebäude\s+)?[0-9]{1,2}$' THEN 'Gebäude '||substring(token from '[0-9]{1,2}$')
         ELSE 'Offen' END AS label
  FROM tokens t
), locations AS (
  SELECT c.person_id,c.question_key,c.ord,c.label,
    coalesce(r.bld,CASE WHEN c.label LIKE 'Gebäude %' THEN split_part(c.label,' ',2)
                        WHEN c.building ~ '^[0-9]{1,2}$' THEN c.building ELSE 'Offen' END) AS bld,
    coalesce(r.flr,CASE WHEN c.floor_basis='reported_or_room_number' THEN c.floor
                        WHEN c.label='Gebäude 21' OR c.building='21' THEN 'OG1'
                        WHEN c.label LIKE 'Gebäude %' OR c.building ~ '^[0-9]{1,2}$' THEN c.office_floor
                        ELSE 'Offen' END) AS flr
  FROM classified c
  LEFT JOIN (VALUES
    ('Warenannahme','1','EG'),
    ('Druckzentrum','5','UG'),
    ('Verwaltung','3','OG1'),
    ('Senatssaal','5','OG1'),
    ('Gleichstellungs-/Diversity-Stelle','6','UG'),
    ('Alice-Salomon-Haus','D','UG1'),
    ('Basketballplatz','Außenbereich','–')
  ) AS r(label,bld,flr) ON r.label=c.label
), unique_sites AS (
  SELECT DISTINCT ON (person_id,label,bld,flr) person_id,question_key,ord,label,bld,flr
  FROM locations ORDER BY person_id,label,bld,flr,question_key,ord
), others AS (
  SELECT person_id,bool_or(label='Gemeindezentrum') AS community,
    string_agg(label,', ' ORDER BY question_key,ord) FILTER (WHERE label<>'Gemeindezentrum') AS labels,
    string_agg(bld,', ' ORDER BY question_key,ord) FILTER (WHERE label<>'Gemeindezentrum') AS buildings,
    string_agg(flr,', ' ORDER BY question_key,ord) FILTER (WHERE label<>'Gemeindezentrum') AS floors
  FROM unique_sites GROUP BY person_id
)
SELECT p.person_code,p.office_building,p.office_room,p.office_floor,
  coalesce(d.buildings,'') AS printer_buildings,coalesce(d.floors,'') AS printer_floors,
  coalesce(k.buildings,'') AS kitchen_buildings,coalesce(k.floors,'') AS kitchen_floors,
  coalesce(m.buildings,'') AS meeting_buildings,coalesce(m.floors,'') AS meeting_floors,
  CASE WHEN c.aula THEN 'Ja' ELSE 'Nein' END AS aula,
  CASE WHEN c.learning THEN '3' ELSE '' END AS learning_building,
  CASE WHEN c.learning THEN 'EG' ELSE '' END AS learning_floor,
  CASE WHEN c.mensa THEN '11' ELSE '' END AS mensa_building,
  CASE WHEN c.mensa THEN 'EG' ELSE '' END AS mensa_floor,
  CASE WHEN c.computing THEN '8' ELSE '' END AS rz_building,
  CASE WHEN c.computing THEN 'UG' ELSE '' END AS rz_floor,
  CASE WHEN x.community THEN 'Ja' ELSE 'Nein' END AS community_center,
  coalesce(x.labels,'') AS other_places,coalesce(x.buildings,'') AS other_buildings,
  coalesce(x.floors,'') AS other_floors
FROM offices p
LEFT JOIN grouped d ON d.person_id=p.person_id AND d.category='Drucker'
LEFT JOIN grouped k ON k.person_id=p.person_id AND k.category='Kueche'
LEFT JOIN grouped m ON m.person_id=p.person_id AND m.category='Meeting'
LEFT JOIN campus c ON c.person_id=p.person_id
LEFT JOIN others x ON x.person_id=p.person_id;

REVOKE ALL ON public.analytics_v1_location_matrix FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.analytics_v1_location_matrix TO authenticated;
COMMENT ON VIEW public.analytics_v1_location_matrix IS 'Admin-only V1 office, C2 and C7 matrix for completed, consented interviews. One row per person. Ordered parallel lists. D always UG1. Aula from the C7 checkbox. Community center from either selected C7 text field. Unknown free text is masked.';
COMMENT ON COLUMN public.analytics_v1_location_matrix.other_floors IS 'V1 project assignments include Senatssaal OG1 by convention. For unnamed buildings and RRI use the corrected office floor when unreported, except building 21 OG1. Outdoor destinations have no floor.';
NOTIFY pgrst, 'reload schema';
