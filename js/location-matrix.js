/* NXT V1 admin export. Consolidated, consent-filtered data from Supabase. */
(function(root){
  'use strict';
  const columns=Object.freeze([
    ['person_code','Personen-ID'],['office_building','Büro Gebäude'],['office_room','Büro Raum'],['office_floor','Büro Etage'],
    ['printer_buildings','Drucker Gebäude'],['printer_floors','Drucker Etage'],
    ['kitchen_buildings','Küche Gebäude'],['kitchen_floors','Küche Etage'],
    ['meeting_buildings','Meeting Gebäude'],['meeting_floors','Meeting Etage'],
    ['aula','Aula'],
    ['learning_building','Lernzentrum Gebäude'],['learning_floor','Lernzentrum Etage'],
    ['mensa_building','Mensa Gebäude'],['mensa_floor','Mensa Etage'],
    ['rz_building','RZ Gebäude'],['rz_floor','RZ Etage'],
    ['community_center','Gemeindezentrum'],
    ['other_places','Sonstige Orte'],['other_buildings','Sonstige Gebäude'],['other_floors','Sonstige Etage']
  ]);
  const keys=columns.map(([key])=>key).join(',');
  function checkLists(...fields){
    const lists=fields.map(v=>v?v.split(', '):[]);
    if(lists.some(list=>list.length!==lists[0].length||list.some(value=>!value.trim())))
      throw Error('Mismatched location lists');
    const tuples=lists[0].map((_,i)=>JSON.stringify(lists.map(list=>list[i])));
    if(new Set(tuples).size!==tuples.length)throw Error('Duplicate location');
    const buildings=lists.at(-2),floors=lists.at(-1);
    if(buildings.some((v,i)=>v==='D'&&floors[i]!=='UG1'))throw Error('Building D floor mismatch');
  }
  function create(records){
    if(!Array.isArray(records)||!records.length)throw Error('No eligible interviews');
    const seen=new Set();
    const rows=records.map(record=>{
      if(!/^P\d{1,10}$/.test(record.person_code)||seen.has(record.person_code))throw Error('Invalid person code');
      seen.add(record.person_code);
      const row=columns.map(([key])=>{
        if(typeof record[key]!=='string')throw Error('Missing matrix column');
        return record[key];
      });
      if(record.office_building==='D'&&record.office_floor!=='UG1')throw Error('Building D office floor mismatch');
      for(const field of ['aula','community_center']){
        if(!['Ja','Nein'].includes(record[field]))throw Error('Missing C7 flag');
      }
      for(const key of ['printer','kitchen','meeting'])checkLists(record[key+'_buildings'],record[key+'_floors']);
      for(const [key,building,floor] of [['learning','3','EG'],['mensa','11','EG'],['rz','8','UG']]){
        const b=record[key+'_building'],f=record[key+'_floor'];
        if((b||f)&&(b!==building||f!==floor))throw Error('Inconsistent C7 campus site');
      }
      checkLists(record.other_places,record.other_buildings,record.other_floors);
      return row;
    }).sort((a,b)=>a[0].localeCompare(b[0],'de',{numeric:true}));
    return {header:columns.map(([,label])=>label),rows};
  }
  function tsv({header,rows}){
    function field(x){
      const s=String(x).replace(/[\u0000-\u001f\u007f]/g,' ');
      return /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s)?"'"+s:s;
    }
    return '\uFEFF'+[header,...rows].map(row=>row.map(field).join('\t')).join('\r\n')+'\r\n';
  }
  function excel(writeWorkbook,{header,rows}){
    // Retain room identifiers as text and use the shared local XLSX writer
    // for filtering, wrapping and a frozen header and first column.
    const widths=header.map((h,i)=>Math.min(46,Math.max(16,h.length+6,...rows.map(r=>r[i].length+3))));
    return writeWorkbook([{name:'Gebäude und Treffpunkte',headers:header,rows,widths}]);
  }
  const api=Object.freeze({create,excel,tsv,keys});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTLocationMatrix=api;
})(globalThis);
