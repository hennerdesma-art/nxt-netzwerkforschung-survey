-- Additive, read-only extension. No room text or interview identifiers in site_sources.
create view public.analytics_v1_site_inputs with (security_invoker=true,security_barrier=true) as
with eligible as (
  select p.person_code, p.building, p.floor, i.id as interview_id
  from public.analytics_v2_persons p
  join lateral (
    select t.id from public.interviews t
    where t.person_id=p.person_id and t.status='completed'
      and exists (select 1 from public.answers a where a.interview_id=t.id
        and a.question_key='Einwilligung' and a.answer #>> '{}'='Ja, ich bin einverstanden.')
    order by t.completed_at desc nulls last, t.updated_at desc, t.id limit 1
  ) i on true
), raw as (
  select p.person_code, 'C2' as source_question, a.question_key, x.ord as occurrence,
         split_part(a.question_key,'_',2) as category, x.v->>'building' as b,
         nullif(trim(x.v->>'floor'),'') as label
    from eligible p join public.answers a on a.interview_id=p.interview_id
    join public.answers yes on yes.interview_id=p.interview_id
      and yes.question_key=replace(a.question_key,'_Standorte','') and yes.answer='true'::jsonb
    cross join lateral jsonb_array_elements(case when jsonb_typeof(a.answer)='array'
      then a.answer else '[]'::jsonb end) with ordinality x(v,ord)
    where a.question_key in ('C2_Drucker_Standorte','C2_Meeting_Standorte','C2_Kueche_Standorte',
      'C2_Sekretariat_Standorte','C2_Sanitaer_Standorte')
  union all
  select p.person_code, 'C6', replace(b.question_key,'Gebaeude','Raum'), 1, 'NXT_Raum',
         b.answer #>> '{}', nullif(trim(r.answer #>> '{}'),'')
    from eligible p join public.answers b on b.interview_id=p.interview_id
    left join public.answers r on r.interview_id=b.interview_id
      and r.question_key=replace(b.question_key,'Gebaeude','Raum')
    where b.question_key ~ '^C6_Gebaeude_[1-6]$' and nullif(trim(b.answer #>> '{}'),'') is not null
), sites as (
  select person_code, source_question, question_key, occurrence, category,
    case when b in ('D','D (Alice-Salomon-Haus)') then 'D'
         when label='Gebäude 2 RRI' then '2'
         when b ~ '^[1-9][0-9]?$' then b end as building,
    case when b in ('D','D (Alice-Salomon-Haus)') then 'UG1'
         when label='Gebäude 2 RRI' or label='Postraum EG' or label ~ '^0[0-9]{2}$' then 'EG'
         when label ~ '^1[0-9]{2}$' or (b='21' and label='Kaffeeküche') then 'OG1'
         when label ~ '^2[0-9]{2}$' then 'OG2'
         when label ~ '^UG[0-9]{2}$' then 'UG'
         when label ~ '^(UG[0-9]?|EG|OG[1-9])([ ,]|$)' then substring(label from '^(UG[0-9]?|EG|OG[1-9])')
    end as floor,
    case when label in ('Gemeindezentrum Hohbuch','Gemeindehaus Hohbuch') then 'community'
         when b='16' and lower(label)='jedes stockwerk' then 'all16'
         when b='21' and lower(label)='alle räume' then 'all21'
         when label is null then 'empty' else 'reported' end as kind
  from raw
), grouped as (
  select person_code, jsonb_agg(to_jsonb(s)-'person_code' order by question_key,occurrence) as visits
  from sites s group by person_code
), inputs as (
  select e.person_code, jsonb_build_object('visits',coalesce(g.visits,'[]'::jsonb),
    'direct',coalesce(a.answer #>> '{}'='direkt an meinem Gebäude',false),
    'extra',case when lower(trim(o.answer #>> '{}')) in ('gebäude 21','21','anderer ort: vor gebäude 21') then '21'
                 when lower(trim(o.answer #>> '{}'))='gebäude 16' then '16'
                 when lower(trim(o.answer #>> '{}'))='bushaltestelle süd' and a.answer #>> '{}' like '14 %' then 'conflict' end
  ) as site_sources
  from eligible e left join grouped g using(person_code)
  left join public.answers a on a.interview_id=e.interview_id and a.question_key='C5_Ankunft'
  left join public.answers o on o.interview_id=e.interview_id and o.question_key='C5_anderer_Ort'
)
select m.*, i.site_sources
from public.analytics_v1_binary_location_matrix m
join inputs i using(person_code)
where exists (select 1 from public.survey_members s where s.user_id=(select auth.uid())
  and s.active is true and s.role='admin');

revoke all on public.analytics_v1_site_inputs from public, anon, authenticated;
grant select on public.analytics_v1_site_inputs to authenticated;
