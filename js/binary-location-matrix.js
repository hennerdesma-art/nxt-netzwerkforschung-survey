/* NXT V1: pseudonymised binary person-by-location incidence matrix. */
(function(root){
  'use strict';
  // Fixed, scoped categories from the approved V1 matrix and C5 questionnaire.
  const floorSeeds=['1 EG','2 EG','3 EG','3 OG1','5 UG','5 OG1','6 UG','8 UG','11 EG',
    '16 UG1','16 EG','16 OG1','17 EG','17 OG1','21 EG','21 OG1','D UG1'];
  const campus=['Aula','Gemeindezentrum Hohbuch','Basketballplatz'];
  const arrivalLabels={
    '10':'Großer Parkplatz (Südwest)','11':'Parkplatz Mitte','12':'Parkplatz Ost',
    '13':'Fahrradparkplatz','14':'Bushaltestelle Ost','15':'Bushaltestelle Südost',
    '16':'Bushaltestelle Süd','BUILDING_21':'Gebäudeumfeld 21','BUILDING_D':'Gebäudeumfeld D',
    'ASH_BIKE':'Gebäudeumfeld D' // compatibility with cached pre-correction view
  };
  const arrival=[...new Set(Object.values(arrivalLabels))];
  const c2=[['printer','C2_Drucker'],['kitchen','C2_Kueche'],['meeting','C2_Meeting']];
  const c7=[['learning','3 EG','C7_Lernzentrum'],['mensa','11 EG','C7_Mensa'],['rz','8 UG','C7_RZ']];
  // Reviewed building-only C7 inputs. These are assumptions, not reported floors.
  const bareC7Floors={'5':['UG'],'16':['EG','OG1'],'17':['EG','OG1'],'21':['EG','OG1']};
  const extraKeys='answer_flags,arrival_codes,arrival_known';
  function validBuilding(v){return typeof v==='string'&&/^(?:[1-9]\d?|D)$/.test(v);}
  function validFloor(v){return typeof v==='string'&&/^(?:UG\d*|EG|OG[1-9]\d*)$/.test(v);}
  function normalizedBuilding(b){return b==='D (Alice-Salomon-Haus)'?'D':b;}
  function buildKey(b,f){
    b=normalizedBuilding(b);
    if(b==='D'||(b==='16'&&f==='UG'))f='UG1'; // approved V1 floor conventions
    if(b==='21'&&f==='OG2')f='OG1';
    return validBuilding(b)&&validFloor(f)?b+' '+f:null;
  }
  function pairs(record,prefix,other=false){
    const fields=other?['other_places','other_buildings','other_floors']:[prefix+'_buildings',prefix+'_floors'];
    const lists=fields.map(k=>{
      if(typeof record[k]!=='string')throw Error('Missing location field');
      return record[k]?record[k].split(', '):[];
    });
    if(lists.some(l=>l.length!==lists[0].length||l.some(s=>!s.trim())))throw Error('Mismatched paired locations');
    return lists[0].map((_,i)=>lists.map(l=>l[i]));
  }
  function floorOrder(s){const [b,f]=s.split(' ');const n=b==='D'?100:parseInt(b,10);
    const level=f.startsWith('UG')?-(Number(f.slice(2))||1):f==='EG'?0:Number(f.slice(2));
    return [n,level,f];}
  function compareFloors(a,b){const x=floorOrder(a),y=floorOrder(b);
    return x[0]-y[0]||x[1]-y[1]||x[2].localeCompare(y[2],'de',{numeric:true});}
  // One snapshot, shared across V1 exports, the V3 laboratory and the hypothesis view.
  function normalize(records){
    const places=[];
    for(const r of records){
      const s=r.site_sources;
      if(!Array.isArray(s?.visits)||typeof s.direct!=='boolean')throw Error('Ortsquellen fehlen.');
      for(const v of s.visits)places.push({...v,person_code:r.person_code});
    }
    return enrich(records,places).map(r=>{
      const s=r.site_sources;
      r.omissions=[];
      const codes=new Set(r.arrival_codes);
      if(s.direct&&['D','21'].includes(r.office_building))codes.add('BUILDING_'+r.office_building);
      if(s.extra==='21'){codes.add('BUILDING_21');r.arrival_known=true;}
      if(s.extra==='conflict'){codes.clear();codes.add('14');r.arrival_known=true;}
      if(['16','walk'].includes(s.extra)){
        codes.clear();r.arrival_known=true;
        r.omissions.push(['C5','Ankunft','Kein zusätzlicher Ankunftsort']);
      }
      r.visits=r.visits.filter(v=>{
        if(!v.excluded)return true;
        r.omissions.push([v.source,v.label,'Nach Prüfung ausgenommen']);
        return false;
      });
      r.arrival_codes=Array.from(codes);
      // Rebuild V1's legacy paired columns from the same visits used by the index.
      for(const [prefix,key] of c2){
        const selected=r.visits.filter(v=>v.category===key.slice(3));
        if(!selected.length&&r.answer_flags[key]===true)throw Error('C2-Standorte fehlen.');
        const unique=new Map(selected.map(v=>[v.key||v.b,v.key?v.key.split(' '):[v.b||'Offen','Offen']]));
        r[prefix+'_buildings']=Array.from(unique.values(),x=>x[0]).join(', ');
        r[prefix+'_floors']=Array.from(unique.values(),x=>x[1]).join(', ');
      }
      r.c7Assumed=[];
      const other=pairs(r,'other',true).flatMap(([label,b,f])=>{
        if(label==='Gleichstellungs-/Diversity-Stelle')return [[label,'6','UG']];
        if(label==='Verwaltung')return [[label,'3','EG']];
        if(label==='Senatssaal')return [[label,'5','OG2']];
        if(label==='RRI-Büro')return [[label,'2','EG']];
        const bare=label.match(/^Gebäude ([0-9]+)$/);
        if(bare){
          const building=bare[1],floors=bareC7Floors[building];
          if(!floors)return [[label,building,'Offen']];
          r.c7Assumed.push(...floors.map(f=>buildKey(building,f)));
          return floors.map(f=>[label,building,f]);
        }
        return [[label,b,f]];
      });
      // One tuple per source site, including both reviewed assumed floors.
      const uniqueOther=[...new Map(other.map(x=>[JSON.stringify(x),x])).values()];
      ['other_places','other_buildings','other_floors'].forEach((k,i)=>{r[k]=uniqueOther.map(x=>x[i]).join(', ');});
      if(other.some(([label])=>label==='Gleichstellungs-/Diversity-Stelle'))r.aula='Ja';
      return r;
    });
  }
  function enrich(records,places){
    if(!Array.isArray(places)||!places.length)throw Error('Ortsquellen fehlen. Daten aktualisieren.');
    const buckets=new Map(records.map(r=>[r.person_code,{r,visits:[]}]));
    const seen=new Set();
    for(const p of places){
      if(!['C2','C6'].includes(p.source_question))continue;
      const bucket=buckets.get(p.person_code);
      if(!bucket)throw Error('Ortsquellen und Personen stimmen nicht überein.');
      const id=JSON.stringify([p.person_code,p.question_key,p.occurrence]);
      if(seen.has(id))throw Error('Doppelte Quellzeile. Ortsdaten neu laden.');
      seen.add(id);
      const b=normalizedBuilding(String(p.building||'').trim());
      const group=p.source_question==='C6'?'C6':p.category==='Sanitaer'?'Sanitär':
        p.category==='Sekretariat'?'Sekretariat':'C2';
      const assumed=p.source_question==='C6'&&p.kind==='empty'&&['5','16','21'].includes(b);
      let f=p.floor,reason='Etage oder Raumzuordnung';
      if(assumed)reason='Annahme bei reiner Gebäudenennung';
      if(assumed&&b==='5')f='UG';
      if(!f&&p.source_question==='C2'&&p.kind!=='reported'){
        if(b==='16'&&p.category==='Sekretariat')f='OG1';
        else if(b==='21'&&['Kueche','Sanitaer'].includes(p.category))f='OG1';
        else if(b===bucket.r.office_building)f=bucket.r.office_floor;
        if(f)reason='Hausregel C2';
      }
      const keys=p.kind==='community'?['Gemeindezentrum Hohbuch']:
        assumed&&b!=='5'?[b+' EG',b+' OG1']:p.kind==='all16'?['16 UG1','16 EG','16 OG1']:p.kind==='all21'?['21 EG','21 OG1']:[buildKey(b,f)];
      if(!assumed&&keys.length>1)reason='Alle erfassten Etagen';
      for(const key of keys)bucket.visits.push({group,assumed,excluded:p.kind==='excluded',category:p.category,b:validBuilding(b)?b:'',key,
        source:p.source_question,label:p.question_key.replace('_Standorte','')+' · '+p.occurrence,reason});
    }
    if(!seen.size)throw Error('Keine C2- oder C6-Quellen geladen.');
    return records.map(r=>{
      const visits=buckets.get(r.person_code).visits;
      // Use independently reported visits, before adding reviewed office service points.
      const levels=new Set(places.filter(p=>p.person_code===r.person_code&&p.building==='16'&&p.floor).map(p=>buildKey('16',p.floor)).filter(Boolean));
      if(r.office_building==='16')levels.add(buildKey('16',r.office_floor));
      if(levels.size===1)for(const v of visits)if(!v.excluded&&v.source==='C2'&&v.b==='16'&&!v.key&&['Kueche','Sanitaer'].includes(v.category)){
        v.key=[...levels][0];v.reason='Belegte Aufenthaltsetage im selben Gebäude';
      }
      return {...r,visits};
    });
  }
  function evidence(r){
    const rows=[];
    function add(source,label,key,reason,b=''){
      rows.push([r.person_code,source,label,key||'',key?reason:b?'Etage prüfen':'Ort prüfen',b]);
    }
    add('C1','Büro',buildKey(r.office_building,r.office_floor),'Büroetage',r.office_building);
    for(const v of r.visits||[])add(v.source,v.label,v.key,v.reason,v.b);
    for(const [prefix,k,q] of c7)if(r.answer_flags[q]===true||r[prefix+'_building'])add('C7',q,k,'Campusort');
    if(r.answer_flags.C7_Aula===true||r.aula==='Ja')add('C7','Aula','Aula','Campusort');
    if(r.community_center==='Ja')add('C7','Gemeindezentrum','Gemeindezentrum Hohbuch','Campusort');
    for(const [label,b,f] of pairs(r,'other',true)){
      const key=label==='Gleichstellungs-/Diversity-Stelle'?'Aula':label==='Basketballplatz'?label:buildKey(b,f);
      const assumed=/^Gebäude [0-9]+$/.test(label)&&r.c7Assumed?.includes(key);
      add('C7',label,r.strictC7&&assumed?null:key,assumed?'Etagenannahme C7 (reine Gebäudenennung)':'Ortsregel C7',validBuilding(b)?b:'');
    }
    for(const c of r.arrival_codes)add('C5','Ankunft',arrivalLabels[c],'Ankunftsort');
    if(!r.arrival_known)add('C5','Ankunft',null);
    return rows;
  }
  function visitSummary(r){
    const sites=group=>[...new Set((r.visits||[]).filter(v=>v.group===group&&v.key).map(v=>v.key))].sort((a,b)=>a.localeCompare(b,'de',{numeric:true})).join(', ');
    const review=evidence(r).filter(row=>!row[3]).map(x=>x[2]+' '+(x[5]?x[5]+' Etage offen':'Gebäude offen'));
    return [sites('Sanitär'),sites('Sekretariat'),sites('C6'),[...new Set(r.arrival_codes.map(c=>arrivalLabels[c]))].join(', '),review.join(' · ')];
  }
  function create(records){
    if(!Array.isArray(records)||!records.length)throw Error('No eligible interviews');
    const floors=new Set(floorSeeds),seen=new Set();
    function collect(b,f){const key=buildKey(b,f);if(key)floors.add(key);}
    for(const r of records){
      if(!/^P\d{1,10}$/.test(r.person_code)||seen.has(r.person_code))throw Error('Invalid person code');
      seen.add(r.person_code);
      if(!r.answer_flags||typeof r.answer_flags!=='object'||Array.isArray(r.answer_flags)||
         !Array.isArray(r.arrival_codes)||typeof r.arrival_known!=='boolean')throw Error('Missing response metadata');
      for(const v of r.visits||[])if(v.key&&!campus.includes(v.key))floors.add(v.key);
      collect(r.office_building,r.office_floor);
      for(const [p] of c2)for(const [b,f] of pairs(r,p))collect(b,f);
      for(const [,b,f] of pairs(r,'other',true))collect(b,f);
    }
    const orderedFloors=[...floors].sort(compareFloors),categories=[...orderedFloors,...campus,...arrival];
    const rows=records.map(r=>{
      const positives=new Set(),unknown=new Set(),flags=r.answer_flags;
      function uncertainBuilding(b){
        b=normalizedBuilding(b);
        for(const key of orderedFloors)if(!validBuilding(b)||key.startsWith(b+' '))unknown.add(key);
      }
      function recordBuilding(b,f){
        const k=buildKey(b,f);
        if(k)positives.add(k);else uncertainBuilding(b);
      }
      const uncertainOther=()=>{uncertainBuilding(null);unknown.add('Gemeindezentrum Hohbuch');unknown.add('Basketballplatz');};
      for(const v of r.visits||[]){
        if(v.key)positives.add(v.key);
        else if(v.b)uncertainBuilding(v.b);
        // Unlocatable free text is flagged separately, never pooled as a shared site.
      }
      recordBuilding(r.office_building,r.office_floor);
      for(const [prefix,key] of c2){
        const sites=pairs(r,prefix);
        if(!r.visits)for(const [b,f] of sites)recordBuilding(b,f);
        if(typeof flags[key]!=='boolean'||(flags[key]===true&&!sites.length))uncertainBuilding(null);
      }
      for(const [prefix,location,key] of c7){
        if(flags[key]===true)positives.add(location);
        else if(typeof flags[key]!=='boolean')unknown.add(location);
        // Keep a positive normalized C7 mention even if the answer metadata is incomplete.
        if(r[prefix+'_building']&&r[prefix+'_floor'])positives.add(location);
      }
      if(flags.C7_Aula===true||r.aula==='Ja')positives.add('Aula');
      else if(typeof flags.C7_Aula!=='boolean')unknown.add('Aula');
      if(r.community_center==='Ja')positives.add('Gemeindezentrum Hohbuch');
      const other=pairs(r,'other',true);
      for(const [label,b,f] of other){
        if(label==='Gleichstellungs-/Diversity-Stelle'){positives.add('Aula');continue;}
        if(label==='Basketballplatz'){positives.add(label);continue;}
        if(label==='Offen'&&!validBuilding(normalizedBuilding(b))){uncertainOther();continue;}
        if(r.strictC7&&/^Gebäude [0-9]+$/.test(label)&&r.c7Assumed?.includes(buildKey(b,f))){
          uncertainBuilding(b);continue;
        }
        recordBuilding(b,f);
      }
      if(typeof flags.C7_Sonstige!=='boolean'||typeof flags.C7_Sonstige2!=='boolean'||
         ((flags.C7_Sonstige===true||flags.C7_Sonstige2===true)&&!other.length&&r.community_center!=='Ja'&&!r.omissions?.some(x=>x[0]==='C7')))uncertainOther();
      for(const code of r.arrival_codes){
        if(!Object.hasOwn(arrivalLabels,code))throw Error('Unknown arrival code');
        positives.add(arrivalLabels[code]);
      }
      if(!r.arrival_known)for(const key of arrival)unknown.add(key);
      return [r.person_code,...categories.map(k=>positives.has(k)?1:unknown.has(k)?'NA':0)];
    }).sort((a,b)=>a[0].localeCompare(b[0],'de',{numeric:true}));
    const result={header:['Personen-ID',...categories],rows};
    if(records.some(r=>r.visits))result.review=records.map(r=>[r.person_code,visitSummary(r).at(-1)]).filter(row=>row[1]);
    return result;
  }
  function csv({header,rows}){
    function field(x){
      const s=String(x).replace(/[\u0000-\u001f\u007f]/g,' ');
      const safe=/^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s)?"'"+s:s;
      return '"'+safe.replace(/"/g,'""')+'"';
    }
    return '\uFEFF'+[header,...rows].map(row=>row.map(field).join(',')).join('\r\n')+'\r\n';
  }
  function excel(writeWorkbook,{header,rows,review}){
    return writeWorkbook([{name:'Binäre Personen-Orte-Matrix',headers:header,rows,
      widths:header.map(h=>Math.min(33,Math.max(14,h.length+3)))},...(review?.length?[{name:"Prüfbedarf",headers:["Personen-ID","Offene Angaben"],rows:review,widths:[17,75]}]:[])]);
  }
  function conservative(records){
    // Retain independently known positives; only C6/C7 assumed floors become unknown.
    return records.map(r=>({...r,strictC7:true,visits:(r.visits||[]).map(v=>v.assumed?{...v,key:null}:v)}));
  }
  const api=Object.freeze({conservative,create,csv,excel,extraKeys,enrich,normalize,evidence,visitSummary});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTBinaryLocationMatrix=api;
})(globalThis);
