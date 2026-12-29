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
    const binary=typeof module==='object'?require('./binary-location-matrix.js'):root.NXTBinaryLocationMatrix;
    const profile=binary.create(records);
    const all=new Map(profile.rows.map(([id,...v])=>[id,profile.header.slice(1).filter((_,i)=>v[i]===1).join(', ')]));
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
      return [...row,...binary.visitSummary(record),all.get(record.person_code)];
    }).sort((a,b)=>a[0].localeCompare(b[0],'de',{numeric:true}));
    const sources=records.flatMap(binary.evidence);
    return {sources,omissions:records.flatMap(r=>(r.omissions||[]).map(v=>[r.person_code,...v])),header:[...columns.map(([,label])=>label),'C2 Sanitär','C2 Dekanat / Sekretariat / Postraum','C6 NXT-Räume (Etagen)','C5 Ankunft','Prüfbedarf','Alle genutzten Orte'],rows};
  }
  function tsv({header,rows}){
    function field(x){
      const s=String(x).replace(/[\u0000-\u001f\u007f]/g,' ');
      return /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s)?"'"+s:s;
    }
    return '\uFEFF'+[header,...rows].map(row=>row.map(field).join('\t')).join('\r\n')+'\r\n';
  }
  function excel(writeWorkbook,{header,rows,sources,omissions}){
    // Retain room identifiers as text and use the shared local XLSX writer
    // for filtering, wrapping and a frozen header and first column.
    const widths=header.map((h,i)=>Math.min(46,Math.max(16,h.length+6,...rows.map(r=>r[i].length+3))));
    const sourceTab={name:'Quellennachweis',headers:['Personen-ID','Quelle','Angabe','Ort','Zuordnung','Gebäude'],rows:sources,widths:[16,12,37,35,33,16]};
    return writeWorkbook([{name:'Gebäude und Treffpunkte',headers:header,rows,widths},sourceTab,
      {...sourceTab,name:'Prüfbedarf',rows:sources.filter(row=>!row[3])},...(omissions?.length?[{name:'Ausgenommene Angaben',headers:['Personen-ID','Quelle','Angabe','Begründung'],rows:omissions,widths:[17,16,35,48]}]:[])]);
  }
  // Self-contained admin download. Only pseudonymous site codes leave the page.
  function reviewPage(data){
    const $=id=>document.getElementById(id);
    const {sources,header,rows}=data,ids=rows.map(row=>row[0]),sites=header.slice(1);
    const corrections=new Map(),table=$('result');
    let mode='matrix',exportRows=[];
    const add=(parent,tag,label)=>{const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;};
    for(const id of ids)add($('person'),'option',id);
    function render(){
      const selected=$('person').value,match=id=>!selected||selected===id;
      const evidence=sources.map((r,i)=>corrections.has(i)?[...r.slice(0,3),corrections.get(i),'Manuell geprüft',r[5]]:r);
      const pending=evidence.filter(r=>!r[3]);
      $('stats').textContent=ids.length+' Personen · '+pending.length+' offene Angaben bei '+new Set(pending.map(r=>r[0])).size+' Personen';
      table.replaceChildren();exportRows=[];
      const line=(values,heading=false)=>{
        const tr=add(table,'tr','');
        exportRows.push(values);
        return values.map((value,i)=>add(tr,heading||!i?'th':'td',value));
      };
      if(mode==='matrix'){
        line(header,true);
        for(const row of rows.filter(r=>match(r[0]))){
          const id=row[0],items=evidence.filter(r=>r[0]===id);
          const cells=line([id,...sites.map((k,j)=>{
            if(items.some(r=>r[3]===k))return 1;
            if(row[j+1]!=='NA'||!corrections.size)return row[j+1];
            const relevant=r=>r[0]===id&&!r[3]&&(r[5]?k.startsWith(r[5]+' '):r[1]==='C5'&&/parkplatz|haltestelle|umfeld/i.test(k));
            return sources.some(relevant)&&!pending.some(relevant)?0:'NA';
          })]);
          cells.slice(1).forEach((cell,j)=>{
            const key=sites[j],messages=items.filter(r=>r[3]===key).map(r=>r[1]+' '+r[2]);
            cell.className=cell.textContent==='1'?'yes':cell.textContent==='NA'?'open':'';
            if(messages.length){
              const btn=add(cell,'button','1');cell.replaceChildren(btn);
              btn.setAttribute('aria-label',id+' '+key+' · Quellen');
              btn.onclick=()=>{$('hint').textContent=id+' · '+key+' — '+messages.join(' / ');};
            }
          });
        }
      }else{
        line(['Personen-ID','Quelle','Angabe','Zuordnung','Grundlage','Gebäude'],true);
        evidence.forEach((r,i)=>{
          if(!match(r[0])||mode==='open'&&sources[i][3])return;
          const cells=line(r);
          if(!sources[i][3]){
            cells[3].replaceChildren();
            const select=add(cells[3],'select','');
            select.setAttribute('aria-label',r[0]+' '+r[2]);
            add(select,'option','Offen').value='';
            for(const k of sites)if(r[5]?k.startsWith(r[5]+' '):r[1]!=='C5'||/parkplatz|haltestelle|umfeld/i.test(k))add(select,'option',k);
            select.value=r[3];
            select.onchange=()=>{if(select.value)corrections.set(i,select.value);else corrections.delete(i);render();};
          }
        });
      }
      $('hint').textContent=mode==='matrix'?'Eine 1 zeigt per Klick alle zugehörigen Nennungen. NA steht für eine ungeklärte Zuordnung.':'Die Auswahl verändert nur diese lokale Prüffassung. Für die Rückmeldung alle Personen und den Quellennachweis als CSV speichern.';
    }
    $('view').onchange=e=>{mode=e.target.value;render();};
    $('person').onchange=render;
    $('save').onclick=()=>{
      const field=v=>'"'+String(v).replace(/^[\s\uFEFF]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
      const csv=exportRows.map(r=>r.map(field).join(';')).join('\r\n');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
      a.download='NXT_Ortspruefung_'+mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    };
    render();
  }
  function review(records){
    const binary=root.NXTBinaryLocationMatrix;
    const {header,rows}=binary.create(records),sources=records.flatMap(binary.evidence);
    const data=JSON.stringify({header,rows,sources}).replaceAll('<','\\u003c');
    return new Blob([`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline';style-src 'unsafe-inline'">
      <title>NXT · Ortsprüfung</title><style>
      body{margin:4vw;font:16px/1.5 system-ui;color:#153a43;background:#f4f9fa}
      button,select{padding:9px;background:white;border:1px solid #9bb9be;border-radius:5px;font:inherit;color:inherit;cursor:pointer}
      #save,.yes{background:#066d70;color:white}.yes button{background:transparent;color:inherit;border:0;width:100%}.open{background:#ffedc8}
      div{overflow:auto;max-height:62vh}table{border-spacing:0;background:white;font-size:14px}
      th,td{padding:7px 12px;border:1px solid #e1ecec;text-align:center}th{position:sticky;left:0;background:#e1eeee}
      tr:first-child th{top:0;left:auto;z-index:2;background:#163742;color:white}tr:first-child th:first-child{left:0;z-index:3}
      </style><strong>NXT · Interne Prüffassung · ${new Date().toISOString().slice(0,10)}</strong>
      <h1>Orte und Quellen</h1><p id="stats"></p><select id="view" aria-label="Ansicht"><option value="matrix">Ortsmatrix</option><option value="open">Offene Angaben</option><option value="sources">Quellennachweis</option></select>
      <select id="person" aria-label="Person"><option value="">Alle Personen</option></select> <button id="save">Ansicht als CSV</button>
      <p id="hint"></p><div><table id="result"></table></div>
      <p>Jede Gebäudeetage oder eigenständige Ortskategorie zählt einmal. Änderungen gelten lokal bis zum Schließen. Die Interviews bleiben unverändert.</p>
      <script>(${reviewPage.toString()})(${data})<\/script></html>`],{type:'text/html;charset=utf-8'});
  }
  const api=Object.freeze({create,excel,tsv,keys,review});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTLocationMatrix=api;
})(globalThis);
