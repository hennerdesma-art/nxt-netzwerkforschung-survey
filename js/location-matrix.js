/* NXT V1 admin export. Consolidated, consent-filtered data from Supabase. */
(function(root){
  'use strict';
  const columns=Object.freeze([
    ['person_code','Personen-ID'],['office_building','Büro Gebäude'],['office_room','Büro Raum'],['office_floor','Büro Etage'],
    ['printer_buildings','Drucker Gebäude'],['printer_floors','Drucker Etage'],
    ['kitchen_buildings','Küche Gebäude'],['kitchen_floors','Küche Etage'],
    ['meeting_buildings','Meeting Gebäude'],['meeting_floors','Meeting Etage']
  ]);
  const keys=columns.map(([key])=>key).join(',');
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
      for(let i=4;i<row.length;i+=2){
        const buildings=row[i]?row[i].split(', '):[],floors=row[i+1]?row[i+1].split(', '):[];
        if(buildings.length!==floors.length||new Set(buildings.map((b,j)=>JSON.stringify([b,floors[j]]))).size!==buildings.length)
          throw Error('Inconsistent location pairs');
      }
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
  function excel(XLSX,{header,rows}){
    const book=XLSX.utils.book_new();
    const sheet=XLSX.utils.aoa_to_sheet([header,...rows]);
    sheet['!cols']=header.map((h,i)=>({wch:Math.min(56,Math.max(14,h.length+4,...rows.map(r=>r[i].length+2)))}));
    sheet['!autofilter']={ref:sheet['!ref']};
    XLSX.utils.book_append_sheet(book,sheet,'Gebäude und Treffpunkte');
    return book;
  }
  const api=Object.freeze({create,excel,tsv,keys});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTLocationMatrix=api;
})(globalThis);
