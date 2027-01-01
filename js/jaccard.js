/* NXT · AP03. V1 and V3 use identical sites and identical pairwise deletion. */
(function(root){
  'use strict';
  const binary=typeof module==='object'?require('./binary-location-matrix.js'):root.NXTBinaryLocationMatrix;
  const fields=['person_code','office_building','office_floor','printer_buildings','printer_floors',
    'kitchen_buildings','kitchen_floors','meeting_buildings','meeting_floors','aula',
    'learning_building','learning_floor','mensa_building','mensa_floor','rz_building','rz_floor',
    'community_center','other_places','other_buildings','other_floors',binary.extraKeys].join(',');
  const attributes='person_code,discipline_key,status_group,presence_days,building';
  const assert=(test,msg)=>{if(!test)throw Error(msg);};
  function compare(a,b){
    assert(a.length===b.length,'Ungleiche Ortslisten');
    let overlap=0,union=0,known=0;
    for(let i=0;i<a.length;i++){
      const x=a[i],y=b[i];
      assert([1,0,'NA'].includes(x)&&[1,0,'NA'].includes(y),'Ungültige Ortsangabe');
      if(x==='NA'||y==='NA')continue;
      known++;overlap+=x*y;union+=x||y;
    }
    return {value:union?overlap/union:null,known,overlap,union};
  }
  // Same documented complete-control population, even without the V1 site matrix.
  function population(persons,ids=persons.map(p=>p.person_code).sort((a,b)=>a.localeCompare(b,'de',{numeric:true}))){
    const people=new Map(persons.map(p=>[p.person_code,p]));
    assert(people.size===ids.length&&persons.length===ids.length&&ids.every(id=>people.has(id)),
      'Personen- und Ortsdaten stimmen nicht überein. Bitte aktualisieren.');
    return {ids,eligible:ids.filter(id=>{const p=people.get(id);return p.discipline_key&&p.status_group&&p.building&&Array.isArray(p.presence_days);})};
  }
  function create(records,persons,includeSensitivity=true){
    const {header,rows}=binary.create(records),ids=rows.map(r=>r[0]);
    const {eligible}=population(persons,ids);
    const vectors=rows.map(r=>r.slice(1));
    const grid=vectors.map(a=>vectors.map(b=>compare(a,b)));
    const result={ids,eligible,grid,categories:header.slice(1)};
    if(includeSensitivity&&records.some(r=>r.visits?.some(v=>v.assumed)||r.c7Assumed?.length)){
      result.strict=create(binary.conservative(records),persons,false);
    }
    return result;
  }
  function table(d,key='value',ids=d.ids){
    const index=ids.map(id=>d.ids.indexOf(id));
    return {header:['Personen-ID',...ids],rows:index.map(i=>[d.ids[i],...index.map(j=>d.grid[i][j][key]??'NA')])};
  }
  function excel(writer,d){
    const tab=(name,key,ids)=>{
      const t=table(d,key,ids);
      return {name,headers:t.header,rows:t.rows,widths:[17,12],matrix:key==='value'?'jaccard':'counts'};
    };
    return writer([tab('Jaccard A','value'),tab('Modellpopulation','value',d.eligible),
      tab('Bekannte Orte','known'),tab('Schnittmenge','overlap'),tab('Vereinigungsmenge','union'),
      ...(d.strict?[{name:'J ohne C6-C7-Annahmen',headers:table(d.strict).header,rows:table(d.strict).rows,widths:[17,12],matrix:'jaccard'}]:[]),
      {name:'Methode',headers:['Merkmal','Definition'],widths:[32,85],rows:[
        ['Stand (UTC)',new Date().toISOString()],['Personen',d.ids.length],['Modellpopulation',d.eligible.length],
        ['Kategorien',d.categories.length],['Variante A','Büro, C2 einschließlich Sanitär und Sekretariat, C5, C6 und C7. Jede Gebäudeetage oder eigenständige Ortskategorie zählt pro Person einmal. C8 erfasst Gesprächsorte separat.'],
         ['C7-Ortsregel (30.12.2026)','Gleichstellungs-/Diversity-Stelle: Aula (Gebäude 6, UG), als bestehende Ortskategorie Aula einmal gezählt. Verwaltung: Gebäude 3, EG.'],
         ['C7-Regel','Reine Gebäudenennungen: 16, 17 und 21 je EG und OG1; 5 UG. Andere reine Gebäudenennungen bleiben mit offener Etage erhalten. Sensitivität: angenommene Etagen unbekannt, unabhängig belegte Orte beibehalten.'],
         ['C6-Regel','Reine Gebäudenennungen: 16 und 21 je EG und OG1; 5 UG. Sensitivität: diese Etagen als unbekannt, explizite Nennungen beibehalten.'],
        ['Jaccard A','Gemeinsam genannte Orte geteilt durch alle von mindestens einer Person genannten Orte. Nur beidseitig bekannte Kategorien zählen.'],
        ['NA','Bei leerer Vereinigungsmenge ist der Index undefiniert. Fehlende Angaben zählen nicht als 0.'],
        ['Diagonale','Selbstähnlichkeit 1 bei mindestens einer Nennung. Im Netzwerkmodell sind Selbstbeziehungen ausgeschlossen.'],
        ['Modellpopulation','Vollständige Angaben zu Fach, Mitarbeitergruppe, Präsenztagen und Bürogebäude.'],
        ['Interpretation','Räumliche Überschneidung. Eine gleichzeitige Anwesenheit lässt sich daraus nicht ableiten.'],
        ['Verwendung','Pseudonymisierte Forschungsdaten. Nur für den internen Gebrauch.']]}]);
  }
  function prepare(d,pairs){
    const ids=d.eligible,n=ids.length;
    assert(n>=3,'Zu wenige Personen mit vollständigen Kontrollvariablen.');
    const byId=new Map(ids.map((id,i)=>[id,i]));
    const spatial=!!d.grid;
    const data=Object.fromEntries(['Y',...(spatial?['J']:[]),'F','G','P','B'].map(k=>[k,ids.map(()=>Array(n).fill(0))]));
    const seen=new Set(),cols=ids.map(id=>d.ids.indexOf(id));
    let edges=0,minKnown=d.categories?.length??null,sumJ=0;
    for(const p of pairs){
      const a=p.person_a_code,b=p.person_b_code;
      assert(d.ids.includes(a)&&d.ids.includes(b)&&a!==b,'Ungültiges Personenpaar.');
      if(!byId.has(a)||!byId.has(b))continue;
      const i=byId.get(a),j=byId.get(b),key=Math.min(i,j)*n+Math.max(i,j);
      assert(!seen.has(key),'Doppeltes Personenpaar.');seen.add(key);
      const cell=spatial?d.grid[cols[i]][cols[j]]:null;
      if(spatial)assert(Number.isFinite(cell.value),'Jaccard ist für mindestens ein Modellpaar undefiniert.');
      assert([p.nomination_ab,p.nomination_ba,p.same_discipline,p.same_status,p.same_building].every(x=>typeof x==='boolean')&&
        p.tie_or===(p.nomination_ab||p.nomination_ba)&&Number.isInteger(p.common_presence_days)&&
        p.common_presence_days>=0&&p.common_presence_days<=5,'Unvollständige oder widersprüchliche Paardaten.');
      const v={Y:+p.tie_or,...(spatial?{J:cell.value}:{}),F:+!p.same_discipline,G:+p.same_status,P:p.common_presence_days,B:+p.same_building};
      for(const [k,x] of Object.entries(v))data[k][i][j]=data[k][j][i]=x;
      edges+=v.Y;if(spatial){sumJ+=v.J;minKnown=Math.min(minKnown,cell.known);}
    }
    assert(seen.size===n*(n-1)/2,'Fehlende Personenpaare. Bitte Daten aktualisieren.');
    assert(edges>0&&edges<seen.size,'Leeres oder vollständiges Netzwerk. Keine endliche Schätzung möglich.');
    return {data,n,edges,dyads:seen.size,meanJ:spatial?sumJ/seen.size:null,minKnown,sites:d.categories?.length??null,total:d.ids.length};
  }
  const api=Object.freeze({fields,attributes,create,population,compare,prepare,table,excel,csv:d=>binary.csv(table(d))});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTJaccard=api;
})(globalThis);
