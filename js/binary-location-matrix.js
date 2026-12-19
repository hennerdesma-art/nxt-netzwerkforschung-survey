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
  function create(records){
    if(!Array.isArray(records)||!records.length)throw Error('No eligible interviews');
    const floors=new Set(floorSeeds),seen=new Set();
    function collect(b,f){const key=buildKey(b,f);if(key)floors.add(key);}
    for(const r of records){
      if(!/^P\d{1,10}$/.test(r.person_code)||seen.has(r.person_code))throw Error('Invalid person code');
      seen.add(r.person_code);
      if(!r.answer_flags||typeof r.answer_flags!=='object'||Array.isArray(r.answer_flags)||
         !Array.isArray(r.arrival_codes)||typeof r.arrival_known!=='boolean')throw Error('Missing response metadata');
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
      recordBuilding(r.office_building,r.office_floor);
      for(const [prefix,key] of c2){
        const sites=pairs(r,prefix);
        for(const [b,f] of sites)recordBuilding(b,f);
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
        if(label==='Basketballplatz'){positives.add(label);continue;}
        if(label==='Offen'&&!validBuilding(normalizedBuilding(b))){uncertainOther();continue;}
        recordBuilding(b,f);
      }
      if(typeof flags.C7_Sonstige!=='boolean'||typeof flags.C7_Sonstige2!=='boolean'||
         ((flags.C7_Sonstige===true||flags.C7_Sonstige2===true)&&!other.length&&r.community_center!=='Ja'))uncertainOther();
      for(const code of r.arrival_codes){
        if(!Object.hasOwn(arrivalLabels,code))throw Error('Unknown arrival code');
        positives.add(arrivalLabels[code]);
      }
      if(!r.arrival_known)for(const key of arrival)unknown.add(key);
      return [r.person_code,...categories.map(k=>positives.has(k)?1:unknown.has(k)?'NA':0)];
    }).sort((a,b)=>a[0].localeCompare(b[0],'de',{numeric:true}));
    return {header:['Personen-ID',...categories],rows};
  }
  function csv({header,rows}){
    function field(x){
      const s=String(x).replace(/[\u0000-\u001f\u007f]/g,' ');
      const safe=/^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s)?"'"+s:s;
      return '"'+safe.replace(/"/g,'""')+'"';
    }
    return '\uFEFF'+[header,...rows].map(row=>row.map(field).join(',')).join('\r\n')+'\r\n';
  }
  function excel(writeWorkbook,{header,rows}){
    return writeWorkbook([{name:'Binäre Personen-Orte-Matrix',headers:header,rows,
      widths:header.map(h=>Math.min(33,Math.max(14,h.length+3)))}]);
  }
  const api=Object.freeze({create,csv,excel,extraKeys});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTBinaryLocationMatrix=api;
})(globalThis);
