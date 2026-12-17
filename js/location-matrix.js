/* V1 admin export. Inputs come from consent-filtered, security-invoker views. */
(function(root){
  'use strict';
  const OPEN='Offen';
  const labels={Drucker:'Druckerraum',Kueche:'Kaffeeküche',Meeting:'Meetingraum',
    Sekretariat:'Sekretariat / NXT Stop / Postraum',Sanitaer:'Sanitäranlage'};
  const campus={Mensa:'Mensa',Lernzentrum:'Lernzentrum / Verwaltung',RZ:'Rechenzentrum',Aula:'Aula'};
  const campusBuildings={Mensa:'11',Lernzentrum:'3',RZ:'8',Aula:'6'};
  const c7={...campus,Sonstige:'Sonstiger Ort 1',Sonstige2:'Sonstiger Ort 2'};
  const c8={Buero:'Eigenes Büro',Flure:'Flure / Treppenhaus',...labels,Sekretariat:'Sekretariat / Poststelle',
    ...campus,Parkplatz:'Parkplatz / Haltestelle',Wege:'Wege zwischen Gebäuden',Digital:'Digital',Sonstige:'Sonstiger Ort'};
  const extraKeys=['C7_Sonstige_Text','C7_Sonstige2_Text','C8_Sonstige_Text',
    'C8_RZ','C8_Aula','C8_Drucker'];
  const building=b=>b==='D (Alice-Salomon-Haus)'?'D':b==='anderes Gebäude'?null:b;
  const site=(b,f,detail='')=>[building(b)||OPEN,f||(building(b)==='D'?'EG':OPEN),detail];
  // Never publish arbitrary interview text. Extract recognized campus references only.
  function other(value){
    const t=typeof value==='string'?value.trim():'';
    if(/^(ASH|Alice-Salomon-Haus|D)$/i.test(t))return site('D',null,'Alice-Salomon-Haus');
    if(/Basketballplatz/i.test(t))return ['Entfällt','Entfällt','Basketballplatz'];
    const b=t.match(/(?:^Gebäude\s+|\bGebäude\s+|^Halle\s+)(\d{1,2})\b/i)?.[1] ||
      t.match(/^(\d{1,2})$/)?.[1] || (/\bAula\b/i.test(t)?campusBuildings.Aula:null);
    const names=['Warenannahme','RRI','Senatssaal','Druckzentrum','Gemeindezentrum Hohbuch',
      'Verwaltung','Diversity','Dekanat','Aula','Gleichstellung','Gemeindezentrum','Werk 150'];
    const normalized=t.replace(/Senat\s+Saal/i,'Senatssaal');
    const hits=names.filter(s=>normalized.toLowerCase().includes(s.toLowerCase()))
      .filter(s=>s!=='Gemeindezentrum'||!normalized.includes('Gemeindezentrum Hohbuch'));
    const f=t.match(/\b(UG1?|EG|OG[12])\b/i)?.[1]?.toUpperCase();
    return site(b,f,hits.join(' / ')||(b?'Gebäude '+b:OPEN));
  }
  function locate(p,office,notes){
    const key=p.question_key, kind=key.split('_')[1],label=p.place_label||'';
    const floor=p.floor_basis==='multiple_floors_reported'?'Mehrere Etagen':p.floor;
    const defaultFloor=b=>building(b)==='D'?'EG':building(b)==='21'?'OG1':/^\d+$/.test(building(b)||'')?office.floor:null;
    if(p.source_question==='C2'||p.source_question==='C6'){
      const detail=p.room||(/^(?:EG|UG1?|OG[12])$/.test(label)?'':label);
      const b=building(p.building)||label.match(/^Gebäude (\d+)\b/)?.[1];
      const f=floor||(/^(?:EG,|Postraum EG$|EG$)/.test(label)?'EG':null)||defaultFloor(b);
      return site(b,f,detail);
    }
    if(kind==='Buero')return site(office.building,office.floor,office.room);
    if(kind.startsWith('Sonstige')){
      const [b,f,detail]=other(notes?.get(key+'_Text'));
      if(b==='Entfällt')return [b,f,detail];
      const resolved=building(p.building)||(b===OPEN?null:b);
      return site(resolved,floor||(f!==OPEN?f:null)||defaultFloor(resolved),detail);
    }
    if(['Wege','Digital','Parkplatz'].includes(kind))return ['Entfällt','Entfällt',''];
    const b=campusBuildings[kind]||p.building;
    return site(b,floor||defaultFloor(b));
  }
  function create(people,places,extras=[]){
    const byCode=new Map(),byId=new Map(),slots=new Map();
    for(const person of people){
      if(!/^P\d{1,10}$/.test(person.person_code)||byCode.has(person.person_code))throw Error('Invalid person code');
      const record={person,notes:new Map(),entries:new Map()};
      byCode.set(person.person_code,record);
      if(person.person_id)byId.set(person.person_id,record);
    }
    if(!byCode.size)throw Error('No eligible interviews');
    const all=places.slice();
    const keys=new Set(places.map(p=>p.person_code+':'+p.question_key));
    for(const x of extras){
      const record=byId.get(x.person_id);
      if(!record||!extraKeys.includes(x.question_key))continue;
      if(x.question_key.endsWith('_Text'))record.notes.set(x.question_key,x.answer);
      else if(x.answer===true&&!keys.has(record.person.person_code+':'+x.question_key)){
        all.push({person_code:record.person.person_code,question_key:x.question_key,source_question:'C8',occurrence:1});
      }
    }
    function add(id,label,detail=false){slots.set(id,{label,detail});}
    for(const [key,name] of Object.entries(labels)){
      const q='C2_'+key+'_Standorte';
      const n=all.reduce((m,p)=>p.question_key===q?Math.max(m,p.occurrence):m,1);
      if(!Number.isSafeInteger(n)||n>5000)throw Error('Invalid location count');
      for(let i=1;i<=n;i++)add(q+':'+i,name+(n>1?' '+i:''));
    }
    for(let i=1;i<=6;i++)add('C6_Raum_'+i,'C6 NXT-Raum '+i,true);
    for(const [prefix,list] of [['C7',c7],['C8',c8]]){
      for(const [k,name] of Object.entries(list))add(prefix+'_'+k,prefix+' '+name,k.startsWith('Sonstige'));
    }
    let count=0;
    for(const p of all){
      const record=byCode.get(p.person_code);
      const id=p.question_key+(p.source_question==='C2'?':'+p.occurrence:'');
      if(!record||!slots.has(id)||record.entries.has(id))throw Error('Inconsistent location records');
      const value=locate(p,record.person,record.notes);
      if(value[2])slots.get(id).detail=true;
      record.entries.set(id,value);count++;
    }
    const header=['Personen-ID','Büro Gebäude','Büro Raum','Büro Etage'];
    for(const {label,detail} of slots.values()){
      header.push(label+' Gebäude',label+' Etage');
      if(detail)header.push(label+' Raum / Ort');
    }
    if(header.length>16384)throw Error('Excel column limit');
    const rows=[...byCode.entries()].sort(([a],[b])=>a.localeCompare(b,'de',{numeric:true})).map(([code,record])=>{
      const o=record.person,[b,f]=site(o.building,o.floor);
      const row=[code,b,o.room||OPEN,f];
      for(const [id,slot] of slots){
        const [building,floor,detail]=record.entries.get(id)||['','',''];
        row.push(building,floor);
        if(slot.detail)row.push(detail);
      }
      return row.map(value=>String(value??''));
    });
    return {header,rows,count};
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
  const api=Object.freeze({create,excel,tsv,extraKeys});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NXTLocationMatrix=api;
})(globalThis);
