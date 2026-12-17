/* NXT | AP04 spatial analytics and metric routing. No participant records in source. */
(function(root){
function createSpatialAnalytics(){
  "use strict";
  const visual=typeof module==="object"&&module.exports?require("./analytics-v3-visual.js"):root.NXTVisualSystem;
  const VERSION="v3-ap05-1",MIN=3,finite=v=>typeof v==="number"&&Number.isFinite(v);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num=(v,d=0)=>finite(v)?v.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}):"–";
  const pct=v=>finite(v)?num(v*100,2)+" %":"–",pairKey=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  const building=v=>String(v??"").startsWith("D")?"D":String(v??"");

  const days=[["Mo","Montag"],["Di","Dienstag"],["Mi","Mittwoch"],["Do","Donnerstag"],["Fr","Freitag"]];
  const sourceNames={C2:"Geteilte Infrastruktur",C5:"Ankunftsorte",C6:"NXT-Räume",C7:"Campusorte",C8:"Begegnungsorte"};
  const categoryNames={Drucker:"Drucker / Kopierer",Kueche:"Kaffeeküche",Meeting:"Meetingräume",Sanitaer:"Sanitärbereiche",Sekretariat:"Dekanat / Sekretariat / NXT Stop / Postraum",NXT_Raum:"NXT-Raum"};
  const knownRate=(n,d)=>Number.isInteger(n)&&Number.isInteger(d)&&d>=MIN&&n>=0&&n<=d&&(n===0||n>=MIN)&&(d-n===0||d-n>=MIN);
  const enough=(n,d)=>n>=MIN&&knownRate(n,d);
  const support=rows=>new Set(rows.flatMap(r=>[r.person_a_id,r.person_b_id])).size;
  const unique=a=>[...new Set(a)];
  const stats=a=>{const x=a.filter(finite).sort((a,b)=>a-b),n=x.length;return {n,missing:a.length-n,min:n?x[0]:null,max:n?x[n-1]:null,median:n?(x[Math.floor((n-1)/2)]+x[Math.floor(n/2)])/2:null,mean:n?x.reduce((s,v)=>s+v,0)/n:null};};
  const quantile=(a,p)=>{const x=a.filter(finite).sort((a,b)=>a-b);if(!x.length)return null;const t=(x.length-1)*p,i=Math.floor(t);return x[i]+(x[Math.min(i+1,x.length-1)]-x[i])*(t-i);};
  async function loadModels(db){
    try{
      const {data,error}=await db.from("analytics_v2_routing_models").select("version,status,source_ref,source_date,graph,limitations,review_note").order("source_date",{ascending:false}).order("version",{ascending:true}).range(0,49);
      if(error||!Array.isArray(data))throw Error("Routing reference inaccessible");
      return {models:data,error:false};
    }catch(_err){return {models:[],error:true};}
  }
  // Path lengths are represented by integer micrometers for stable tie-breaking,
  // not as a claim about survey precision. One link in a validated model must
  // correspond to one unique physical, non-overlapping walkable segment.
  function router(model){
    const g=model?.graph;if(!g||g.unit!=="m"||!Array.isArray(g.nodes)||!Array.isArray(g.edges))throw Error("Invalid routing model");
    const idOK=s=>typeof s==="string"&&/^[A-Za-z0-9._:-]+$/.test(s);
    const nodes=new Map(),edges=new Map(),adj=new Map(),pairs=new Set();
    for(const n of g.nodes){
      if(!idOK(n.id)||nodes.has(n.id)||typeof n.label!=="string")throw Error("Invalid or duplicate routing node");
      nodes.set(n.id,n);adj.set(n.id,[]);
    }
    for(const e of g.edges){
      const um=Math.round(e.length_m*1e6),key=pairKey(e.a,e.b);
      if(!idOK(e.id)||edges.has(e.id)||!nodes.has(e.a)||!nodes.has(e.b)||e.a===e.b||pairs.has(key)||!finite(e.length_m)||e.length_m<=0||!Number.isSafeInteger(um)||um<=0||um>1e12)throw Error("Invalid metric segment");
      const segment={...e,um};edges.set(e.id,segment);pairs.add(key);
      adj.get(e.a).push({to:e.b,edge:segment});adj.get(e.b).push({to:e.a,edge:segment});
    }
    for(const list of adj.values())list.sort((a,b)=>a.to<b.to?-1:a.to>b.to?1:0);
    const cache=new Map();
    function canonical(start,end){
      if(start===end)return {distance_m:0,node_ids:[start],edge_ids:[]};
      const best=new Map([[start,{um:0,key:start,node_ids:[start],edge_ids:[]}]]),seen=new Set();
      for(;;){
        let u=null,record=null;
        for(const [id,value] of best){
          if(seen.has(id))continue;
          if(!record||value.um<record.um||value.um===record.um&&value.key<record.key){u=id;record=value;}
        }
        if(u===null)return null;
        if(u===end)return {distance_m:record.um/1e6,node_ids:record.node_ids,edge_ids:record.edge_ids};
        seen.add(u);
        for(const {to,edge} of adj.get(u)){
          if(seen.has(to))continue;
          const um=record.um+edge.um;if(!Number.isSafeInteger(um))throw Error("Metric path overflow");
          const key=record.key+"|"+to,prev=best.get(to);
          if(!prev||um<prev.um||um===prev.um&&key<prev.key)best.set(to,{um,key,node_ids:[...record.node_ids,to],edge_ids:[...record.edge_ids,edge.id]});
        }
      }
    }
    function shortest(start,end){
      if(!nodes.has(start)||!nodes.has(end))return null;
      const flip=start>end,a=flip?end:start,b=flip?start:end,key=pairKey(a,b);
      if(!cache.has(key))cache.set(key,canonical(a,b));
      const p=cache.get(key);if(!p)return null;
      return {distance_m:p.distance_m,node_ids:flip?p.node_ids.slice().reverse():p.node_ids.slice(),edge_ids:flip?p.edge_ids.slice().reverse():p.edge_ids.slice()};
    }
    const certified=model.status==="validated"&&typeof model.review_note==="string"&&model.review_note.trim().length>0&&g.complete===true&&g.atomic_segments===true&&edges.size>0&&[...edges.values()].every(e=>e.atomic===true);
    return {nodes,edges,shortest,certified};
  }
  function zoneFor(r,assignment){
    // No implicit zero or entrance proxy. An approved assignment explicitly
    // attests that all E9 target categories and office reference were checked.
    if(!r.certified||assignment?.office_verified!==true||assignment.targets_complete!==true||!Array.isArray(assignment.target_node_ids))return null;
    const office=r.nodes.get(assignment.office_node_id);
    if(!office||office.kind!=="office"||!office.building)return null;
    const entrances=[...r.nodes.values()].filter(n=>n.kind==="entrance"&&n.building===office.building)
      .map(n=>({id:n.id,path:r.shortest(office.id,n.id)})).filter(x=>x.path)
      .sort((a,b)=>a.path.distance_m-b.path.distance_m||(a.id<b.id?-1:a.id>b.id?1:0));
    if(!entrances.length)return null;
    const routes=new Set();
    for(const target of unique([...assignment.target_node_ids,entrances[0].id])){
      const p=r.shortest(office.id,target);if(!p)return null;
      p.edge_ids.forEach(id=>routes.add(id));
    }
    return routes;
  }
  function deriveValidatedRoutes(model,persons,assignments){
    // Future approved, complete population only. No draft can enter AP01.
    const r=router(model),byId=new Map(assignments.map(x=>[x.person_id,x]));
    if(new Set(persons.map(p=>p.person_id)).size!==persons.length||byId.size!==assignments.length)throw Error("Duplicate population or route assignment");
    const zones=new Map(persons.map(p=>[p.person_id,zoneFor(r,byId.get(p.person_id))]));
    const out=[];
    for(let i=0;i<persons.length;i++)for(let j=i+1;j<persons.length;j++){
      const a=persons[i].person_id,b=persons[j].person_id,x=byId.get(a),y=byId.get(b),za=zones.get(a),zb=zones.get(b);
      const walking=r.certified&&x?.office_verified===true&&y?.office_verified===true&&r.nodes.get(x.office_node_id)?.kind==="office"&&r.nodes.get(y.office_node_id)?.kind==="office"?r.shortest(x.office_node_id,y.office_node_id)?.distance_m??null:null;
      const overlap=za&&zb?[...za].filter(id=>zb.has(id)).reduce((s,id)=>s+r.edges.get(id).um,0)/1e6:null;
      out.push({person_a_id:a<b?a:b,person_b_id:a<b?b:a,walking_distance_m:walking,path_overlap_m:overlap,path_overlap_per_100m:overlap===null?null:overlap/100,path_overlap_class:null});
    }
    // D09 fixed boundaries require complete full-population measurements.
    const complete=out.length>0&&out.every(p=>finite(p.path_overlap_m)),positive=out.map(p=>p.path_overlap_m).filter(v=>finite(v)&&v>0);
    const thresholds=complete?{q1:quantile(positive,1/3),q2:quantile(positive,2/3),positiveCount:positive.length}:null;
    if(complete)out.forEach(p=>{const v=p.path_overlap_m;p.path_overlap_class=v===0?0:v<=thresholds.q1?1:v<=thresholds.q2?2:3;});
    return {model_version:model.version,certified:r.certified,complete,thresholds,pairs:out,completeZones:[...zones.values()].filter(z=>z!==null).length};
  }
  function matrixData(a,sort="code"){
    const people=a.persons.slice().sort((x,y)=>{
      if(sort==="building"||sort==="floor"){
        const b=building(x.building).localeCompare(building(y.building),"de",{numeric:true});if(b)return b;
        if(sort==="floor"){const f=String(x.floor??"").localeCompare(String(y.floor??""),"de",{numeric:true});if(f)return f;}
      }
      return String(x.person_code).localeCompare(String(y.person_code),"de",{numeric:true});
    });
    const map=new Map(a.eligiblePairs.map(p=>[pairKey(p.person_a_id,p.person_b_id),p]));
    return {people,cells:people.map(p=>people.map(q=>{
      if(p.person_id===q.person_id)return {state:"diagonal",value:null};
      const k=pairKey(p.person_id,q.person_id);
      if(!map.has(k))return {state:"excluded",value:null};
      const d=map.get(k);
      return finite(d.distance_m)?{state:"known",value:d.distance_m,classification:d.distance_class}:{state:"unknown",value:null};
    }))};
  }
  function buildingRows(a,campus){
    const n=a.persons.length;
    return (campus?.buildings||[]).map(b=>{
      const people=a.persons.filter(p=>building(p.building)===b.id),count=people.length;
      return {...b,count,show:knownRate(count,n),people};
    });
  }
  function aggregatePlaces(data,a,question){
    const ids=new Set(a.persons.map(p=>p.person_id)),rows=(data.places||[]).filter(p=>ids.has(p.person_id)&&p.source_question===question);
    const group=new Map(),unresolved=rows.filter(p=>!p.place_key||p.label_unresolved);
    for(const p of rows){
      if(!p.place_key||p.label_unresolved)continue;
      if(!group.has(p.place_key))group.set(p.place_key,[]);
      group.get(p.place_key).push(p);
    }
    const n=a.persons.length;
    return {total:rows.length,unresolved:unresolved.length,unresolvedPeople:new Set(unresolved.map(p=>p.person_id)).size,people:new Set(rows.map(p=>p.person_id)).size,
      groups:[...group].map(([key,list])=>({key,personCount:new Set(list.map(p=>p.person_id)).size,mentions:list.length,row:list[0]})).filter(x=>enough(x.personCount,n)).sort((x,y)=>y.personCount-x.personCount||String(x.key).localeCompare(String(y.key),"de"))};
  }
  function presenceData(a){
    const rows=a.persons,n=rows.length,known=rows.filter(p=>Array.isArray(p.presence_days)),remote=rows.filter(p=>Array.isArray(p.remote_days));
    const perDay=days.map(([day,label])=>({day,label,onCampus:known.filter(p=>p.presence_days.includes(day)).length,knownCampus:known.length,remote:remote.filter(p=>p.remote_days.includes(day)).length,knownRemote:remote.length}));
    return {n,known:known.length,knownRemote:remote.length,perDay,personCounts:rows.map(p=>Array.isArray(p.presence_days)?p.presence_days.length:null),common:a.eligiblePairs.map(p=>p.common_presence_days)};
  }
  const row=(label,value)=>`<div class="v2-metric-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  const panel=(title,desc,body)=>`<section class="panel v2-panel spatial-section"><h2>${esc(title)}</h2><p class="v2-panel-desc">${esc(desc)}</p>${body}</section>`;
  const note=(s,warn=false)=>`<p class="v2-note${warn?" warn":""}">${esc(s)}</p>`;
  const privacyNote=()=>note("„–“ = nicht verfügbar oder wegen kleiner Zellen bzw. Restgruppen nicht ausgewiesen. Nur für den internen Forschungskontext.");
  const field=(key,label,options,value)=>`<label class="v2-field"><span>${esc(label)}</span><select data-spatial-control="${esc(key)}">${options.map(([k,l])=>`<option value="${esc(k)}" ${k===value?"selected":""}>${esc(l)}</option>`).join("")}</select></label>`;
  const check=(key,label,v)=>`<label><input type="checkbox" data-spatial-control="${key}" ${v?"checked":""}> ${esc(label)}</label>`;
  const countText=(n,d)=>knownRate(n,d)?num(n):"–";
  const safeStats=(s,total,subjects)=>enough(s.n,total)&&subjects>=MIN;
  function statTable(all,ties,allTotal,tieTotal,allSubjects,tieSubjects){
    const a=safeStats(all,allTotal,allSubjects),b=safeStats(ties,tieTotal,tieSubjects);
    const metrics=[["Gültige Distanzen","n",0],["Minimum (m)","min",0],["Median (m)","median",1],["Mittelwert (m)","mean",2],["Maximum (m)","max",0]];
    return `<div class="v2-table-wrap" role="region" aria-label="Distanzstatistik" tabindex="0"><table class="v2-table"><thead><tr><th scope="col">Kennzahl</th><th scope="col">Alle zulässigen Paare</th><th scope="col">Paare mit Kante</th></tr></thead><tbody>${metrics.map(([label,k,d])=>`<tr><th scope="row">${label}</th><td>${a?num(all[k],d):"–"}</td><td>${b?num(ties[k],d):"–"}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function bar(label,n,d,visible,color="#008B92"){
    return `<div><div class="v2-bar-label"><span>${esc(label)}</span><strong>${visible?num(n)+(d>0?" · "+pct(n/d):""):"–"}</strong></div><div class="v2-track" aria-hidden="true">${visible&&d?`<span class="v2-fill" style="width:${Math.min(100,n/d*100)}%;background:${color}"></span>`:""}</div></div>`;
  }
  function distancesHtml(a,data,prefs){
    const all=a.eligiblePairs,edges=a.edges,m=a.metrics,dist=a.metrics.R1,cuts=data.distanceClasses?.[0],n=all.length;
    const labels=cuts?["Q1 · bis "+num(cuts.q1_upper_m,2)+" m","Q2 · über "+num(cuts.q1_upper_m,2)+" bis "+num(cuts.q2_upper_m)+" m","Q3 · über "+num(cuts.q2_upper_m)+" bis "+num(cuts.q3_upper_m)+" m","Q4 · über "+num(cuts.q3_upper_m)+" m"]:["Q1","Q2","Q3","Q4"];
    const cls=[1,2,3,4].map((c,i)=>{const rows=all.filter(p=>p.distance_class===c);return bar(labels[i],rows.length,n,knownRate(rows.length,n)&&(!rows.length||support(rows)>=MIN));}).join("");
    const missing=all.filter(p=>!finite(p.distance_m));
    const r2=m.R2;
    const same=(s)=>knownRate(s.count,s.known)&&knownRate(s.known,n)?pct(s.share):"–";
    const matrix=matrixData(a,prefs.matrixSort);
    const title=(c,p,q)=>`${p.person_code} / ${q.person_code}: ${c.state==="known"?num(c.value)+" m":c.state==="unknown"?"Entfernung unbekannt":c.state==="excluded"?"Paar nicht Teil der Auswahl":"keine Selbstbeziehung"}`;
    const html=`<div class="social-controls">${field("matrixSort","Sortierung",[["code","Personen-ID"],["building","Gebäude"],["floor","Gebäude / Etage"]],prefs.matrixSort)}${field("matrixSize","Zellgröße",[["compact","Kompakt"],["normal","Normal"],["large","Groß"]],prefs.matrixSize)}</div><div class="v2-table-wrap social-matrix-wrap spatial-matrix-wrap ${esc(prefs.matrixSize)}" tabindex="0" role="region" aria-label="Symmetrische Distanzmatrix"><table class="social-matrix spatial-matrix" data-spatial-matrix="true"><caption class="sr-only">Büro-Modelldistanzen in Metern, 0 bedeutet gleiches Büro, Fragezeichen fehlender Wert, Punkt ausgeschlossen, Strich Diagonale.</caption><thead><tr><th scope="col">ID</th>${matrix.people.map(p=>`<th scope="col">${esc(p.person_code)}</th>`).join("")}</tr></thead><tbody>${matrix.people.map((p,i)=>`<tr><th scope="row">${esc(p.person_code)}</th>${matrix.cells[i].map((c,j)=>`<td class="${esc(c.state)}" ${c.state==="known"?`data-distance-class="${c.classification??""}"`:""} title="${esc(title(c,p,matrix.people[j]))}">${c.state==="known"?num(c.value):c.state==="unknown"?"?":c.state==="excluded"?"·":"–"}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="social-legend"><span>0 m · gemeinsames Büro</span><span>? · unbekannt</span><span>· · außerhalb Auswahl</span><span>– · Diagonale</span></div>`;
    return `<div class="v2-grid">${panel("R1 · Distanzstatistik","Importierte Büro-Modelldistanzen; nicht als neu validierte Fußwege ausgeben.",statTable(dist.all,dist.ties,n,edges.length,support(all),support(edges)))}
    ${panel("R2 · Räumliche Nähe","Anteile unter Paaren mit bekannter räumlicher Zuordnung.",`<div class="v2-metric-list">${row("Gleiches Büro",same(r2.sameRoom))}${row("Gleiches Gebäude",same(r2.sameBuilding))}${row("Gleiche physische Etage",same(r2.sameFloor))}${row("Etage unbekannt",countText(r2.sameFloor.missing,n))}</div>${note("D03: gleiche Etage setzt dasselbe Gebäude voraus. Büros in Gebäude D sind EG; bei Treffpunkten haben ausdrücklich genannte Etagen Vorrang.")}`)}
    ${panel("Feste Entfernungsklassen · D09","Quartilgrenzen des gesamten importierten Datenstands. Globale Filter ändern die Grenzen nicht.",`<div class="v2-bars">${cls}${bar("Distanz unbekannt",missing.length,n,knownRate(missing.length,n))}</div>`)}
    ${panel("Datenstand","Bestehende 630er-Matrix als eigene Referenz.",`<div class="v2-metric-list">${row("Quelle",cuts?.distance_version||"Importierte Matrix")}${row("Stand",cuts?.dataset_date||"–")}${row("Einheit","Meter")}${row("Wegenetz","Nicht validiert")}</div>${note("Die Originalmatrix wird nicht durch kürzeste Wege des vorläufigen Eingangsmodells ersetzt.",true)}`)}</div>${panel("Distanzmatrix","Interne symmetrische Personenmatrix; Sortierung und Zellgröße sind reine Darstellungseinstellungen.",html)}${privacyNote()}`;
  }
  function campusHtml(a,data,campus,prefs){
    if(!campus?.buildings?.length)return panel("Campusmodell","Die Campusillustration ist nicht verfügbar.",note("Die Distanz-, Präsenz- und Standortanalysen sind weiterhin nutzbar."));
    const rows=buildingRows(a,campus),n=a.persons.length,visible=rows.filter(b=>b.show&&b.count>=MIN),visibleIds=new Set(visible.map(b=>b.id));
    const byId=new Map(a.persons.map(p=>[p.person_id,p])),byBuilding=new Map(rows.map(b=>[b.id,b])),pairs=new Map();
    for(const e of a.edges){
      const x=building(byId.get(e.person_a_id)?.building),y=building(byId.get(e.person_b_id)?.building);
      if(x===y||!visibleIds.has(x)||!visibleIds.has(y))continue;
      const k=pairKey(x,y);if(!pairs.has(k))pairs.set(k,[]);pairs.get(k).push(e);
    }
    const links=[...pairs].filter(([,e])=>enough(e.length,a.edges.length)&&support(e)>=MIN);
    const selected=rows.find(b=>b.id===prefs.focusBuilding);
    const x=500-500/prefs.zoom+prefs.panX,y=281.5-281.5/prefs.zoom+prefs.panY;
    const map=`<div class="spatial-map-frame"><svg data-spatial-map viewBox="${x} ${y} ${1000/prefs.zoom} ${563/prefs.zoom}" tabindex="0" role="group" aria-label="Schematische Campuskarte. Keine metrischen Koordinaten. Pfeiltasten verschieben; Plus und Minus zoomen."><image href="../assets/nxt-campus-2_5d.webp" width="1000" height="563" preserveAspectRatio="xMidYMid meet"/><rect width="1000" height="563" fill="white" opacity=".14" pointer-events="none"/>${prefs.showLinks?links.map(([k,e])=>{const [a,b]=k.split("|").map(id=>byBuilding.get(id));return `<g class="spatial-link"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#00777E" stroke-width="${Math.min(8,2+Math.sqrt(e.length))}" stroke-dasharray="6 5" opacity=".78" vector-effect="non-scaling-stroke"/><title>${esc(a.label+" / "+b.label)}: ${num(e.length)} ungerichtete Beziehungen, keine Laufwege</title></g>`}).join(""):""}${prefs.showPlaces?(campus.meetingCandidates||[]).map(p=>{
      // C7 identifies actual named campus destinations. C8 generic place labels
      // (parking, hallways, digital) must not be assigned to arbitrary pins.
      const ids=new Set((data.places||[]).filter(r=>byId.has(r.person_id)&&r.source_question==="C7"&&p.questionKeys.includes(r.question_key)&&r.place_key&&!r.label_unresolved).map(r=>r.person_id));
      return `<g class="spatial-place-pin v3-campus-pin" data-spatial-site="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.label)} im Explorer öffnen" transform="translate(${p.x} ${p.y})"><rect x="-9" y="-9" width="18" height="18" rx="${p.kind==="arrival"?2:9}" fill="#355B6D" stroke="white" stroke-width="2"/><text y="-14" text-anchor="middle">${esc(p.number)} · ${esc(p.label)}</text><title>${esc(p.label)}${p.kind==="social"&&enough(ids.size,n)?" · "+num(ids.size)+" Nennende (C7)":""}; schematische Bildposition; Explorer öffnen</title></g>`;
    }).join(""):""}${rows.map(b=>{
      const active=b.id===prefs.focusBuilding,style=visual.building(b.id),c=style.color;
      return `<g class="spatial-building-pin" data-spatial-building="${esc(b.id)}" tabindex="0" role="button" aria-label="${esc(b.label)} auswählen" aria-pressed="${active}" transform="translate(${b.x} ${b.y})"><path class="spatial-building-symbol" data-shape="${style.shape}" d="${visual.path(style.shape)}" transform="scale(${active?21:17})" fill="${c}" stroke="#182D35" stroke-width="${active?3:1.6}" vector-effect="non-scaling-stroke"/><text y="4.5" text-anchor="middle" fill="${style.ink}" font-size="12" font-weight="750">${esc(b.id)}</text><rect x="-32" y="23" width="64" height="23" rx="6" fill="#fff" stroke="${c}"/><text y="38" text-anchor="middle" fill="#28434B" font-size="11" font-weight="700">${b.show?num(b.count)+" Pers.":"–"}</text></g>`;
    }).join("")}</svg><div class="social-zoom"><button type="button" class="btn btn-light" data-spatial-action="zoom-in" aria-label="Campuskarte vergrößern">+</button><button type="button" class="btn btn-light" data-spatial-action="zoom-out" aria-label="Campuskarte verkleinern">−</button><button type="button" class="btn btn-light" data-spatial-action="reset-map">Reset</button></div></div>`;
    const floors=selected&&selected.show&&selected.count>=MIN?unique(selected.people.map(p=>p.floor??null)).sort().map(f=>({floor:f,count:selected.people.filter(p=>(p.floor??null)===f).length})).filter(f=>enough(f.count,selected.count)).map(f=>row(f.floor??"Etage unbekannt",num(f.count))).join(""):"";
    const overview=rows.map(b=>row(b.label,b.show?num(b.count)+" Personen":"–")).join("");
    const focus=selected?panel("Gebäudedetails · "+selected.id,"Bürostandort, nicht aktuelle Anwesenheit.",`<div class="v2-metric-list">${row("Personen",selected.show?num(selected.count):"–")}${row("Etagen",floors?"Gruppiert":"Nicht ausgewiesen")}${floors}</div>`):panel("Gebäudedetails","Gebäude auf der Karte auswählen.",note("Auswahl dient der Darstellung. Für eine neue Analysepopulation die globalen Gebäudefilter verwenden."));
    return `${panel("Campus · 2,5D Übersicht","Vorhandene NXT-Illustration mit schematischen Positionen, keine Entfernungs- oder Wegekarte.",`<div class="social-checks">${check("showLinks","Gebäudeübergreifende Austauschbeziehungen",prefs.showLinks)}${check("showPlaces","Öffentliche Campus- und Ankunftsorte",prefs.showPlaces)}</div>${map}<div class="social-legend"><span><i class="social-line weak"></i> Austauschbeziehung (kein Laufweg)</span><span>● Bürogebäude</span><span>▪ Campusort · illustrative Position</span></div>${note("Die Bildkoordinaten und Gebäudehöhen sind nicht metrisch kalibriert. Eine gestrichelte Linie zeigt eine aggregierte soziale Beziehung, niemals einen Fußweg.")}`)}<div class="v2-grid">${panel("Bürostandorte","Personen nach konsolidierter Gebäudezuordnung.",`<div class="v2-metric-list">${overview}</div>`)}${focus}</div>${privacyNote()}`;
  }
  function placesHtml(a,data,prefs){
    const n=a.persons.length,q=prefs.placeQuestion,p=aggregatePlaces(data,a,q);
    const select=field("placeQuestion","Fragebogenbereich",Object.entries(sourceNames).map(([k,l])=>[k,k+" · "+l]),q);
    const table=p.groups.length?`<div class="v2-table-wrap" tabindex="0" role="region" aria-label="Genutzte Orte"><table class="v2-table"><thead><tr><th scope="col">Ort / Kategorie</th><th scope="col">Gebäude</th><th scope="col">Nennende</th><th scope="col">Nennungen</th><th scope="col">Anteil</th></tr></thead><tbody>${p.groups.map(g=>`<tr><th scope="row">${esc(g.row.category&&categoryNames[g.row.category]?categoryNames[g.row.category]+" · "+(g.row.place_label||""):g.row.place_label||g.row.category||"Ort")}</th><td>${esc(g.row.building?"Geb. "+building(g.row.building):"–")}</td><td>${num(g.personCount)}</td><td>${num(g.mentions)}</td><td>${pct(g.personCount/n)}</td></tr>`).join("")}</tbody></table></div>`:note("Keine ausreichend großen, eindeutig zugeordneten Ortsgruppen in dieser Auswahl.");
    const unresolved=knownRate(p.unresolvedPeople,n)&&p.unresolved>=MIN?num(p.unresolved):p.unresolved===0?"0":"–";
    const summary=`<div class="v2-metric-list">${row("Ausgewählte Personen",num(n))}${row("Personen mit Nennungen",countText(p.people,n))}${row("Ungeklärte Ortsnennungen",unresolved)}</div>`;
    return `<div class="v2-grid">${panel("R7 · Ortsangaben","Mehrfachnennungen sind möglich. Eine Ortsnennung ist keine gemessene Nutzung oder beobachtete Begegnung.",summary)}${panel("Datenbasis · "+q,sourceNames[q],note(q==="C8"?"C8 beschreibt berichtete Begegnungsorte. Es ist kein Routenziel gemäß E9.":"Die Nennungen sind potenzielle Routenziele gemäß E9. Für die Zonen fehlen die validierten physischen Anschlusspunkte."))}</div>${panel("Genutzte Orte und Infrastruktur","Ausweisung nur für Gruppen mit mindestens drei unterschiedlichen Nennenden und ausreichend großer Restgruppe.",`<div class="social-controls">${select}</div>${table}${privacyNote()}`)}`;
  }
  function presenceHtml(a){
    const p=presenceData(a),n=p.n,total=a.eligiblePairs.length;
    const table=`<div class="v2-table-wrap" tabindex="0" role="region" aria-label="Wochentagsübersicht"><table class="v2-table"><thead><tr><th scope="col">Wochentag</th><th scope="col">Präsenz</th><th scope="col">Remote-Arbeit</th></tr></thead><tbody>${p.perDay.map(d=>`<tr><th scope="row">${d.label}</th><td>${knownRate(d.knownCampus,n)&&knownRate(d.onCampus,d.knownCampus)?num(d.onCampus)+" · "+pct(d.onCampus/d.knownCampus):"–"}</td><td>${knownRate(d.knownRemote,n)&&knownRate(d.remote,d.knownRemote)?num(d.remote)+" · "+pct(d.remote/d.knownRemote):"–"}</td></tr>`).join("")}</tbody></table></div>`;
    const plot=(vals,denom,rows=null)=>[0,1,2,3,4,5,null].map(v=>{const c=vals.filter(x=>x===v).length;const subjects=rows?support(rows.filter(x=>x.common_presence_days===v)):c;return bar(v===null?"Unbekannt":num(v)+" Tage",c,denom,knownRate(c,denom)&&(!c||subjects>=MIN));}).join("");
    return `<div class="v2-grid">${panel("R8 · Präsenztage pro Person","C3 · Angegebene Wochentage, keine tatsächliche Anwesenheitsmessung.",`<div class="v2-bars">${plot(p.personCounts,n)}</div>`)}${panel("R8 · Gemeinsame Präsenztage","Schnittmenge der C3-Wochentage je zulässigem Personenpaar. Fehlende Angaben bleiben unbekannt.",`<div class="v2-bars">${plot(p.common,total,a.eligiblePairs)}</div>`)}</div>${panel("Präsenz und Remote-Arbeit nach Wochentag","C3 und C4 sind getrennte Angaben und können sich am selben Tag überschneiden. Prozentwerte beziehen sich auf die jeweils bekannten Antworten.",table)}${note("Gemeinsame Präsenztage zeigen ein Begegnungspotenzial, nicht einen nachgewiesenen gleichzeitigen Aufenthalt. E10 wird später mit den validierten Wegeüberschneidungen geprüft.")}${privacyNote()}`;
  }
  function routingHtml(a,data,prefs){
    const models=data.routing?.models||[],model=models.find(m=>m.version===prefs.modelVersion)||models[0];
    const ids=new Set(a.persons.map(p=>p.person_id)),targets=(data.places||[]).filter(p=>ids.has(p.person_id)&&["C2","C5","C6","C7"].includes(p.source_question));
    const unresolved=targets.filter(p=>!p.place_key||p.label_unresolved),unknownPeople=new Set(unresolved.map(p=>p.person_id)).size;
    const n=a.persons.length;
    const readiness=panel("R3 · Wegeüberschneidung","Gemeinsame eindeutige Wegabschnitte der Zonen aus E9: Büro → C5, C2, C6, C7 und nächster Eingang.",`<div class="v2-metric-list">${row("Bürostandorte bekannt",countText(a.persons.filter(p=>p.building&&p.room).length,n))}${row("Ortsnennungen mit ungeklärter Zuordnung",knownRate(unknownPeople,n)&&unresolved.length>=MIN?num(unresolved.length):unresolved.length===0?"0":"–")}${row("Aktuell freigegebene R3-Paarwerte",a.eligiblePairs.some(p=>finite(p.path_overlap_m))?"Vorhanden":"Keine")}${row("Wissenschaftliche R3-Berechnung","Nicht aktiviert")}</div>${note("Ein unbekanntes Ziel oder ein unbekannter Weg ergibt nicht 0 Meter. Erst ein vollständig geprüftes, segmentiertes Wegenetz und geprüfte Zielzuordnungen können R3 liefern.",true)}`);
    if(!model)return readiness+panel("Wegenetz · Referenzmodell","Die importierte Distanzmatrix ist weiterhin verfügbar.",note(data.routing?.error?"Die geschützte Wegereferenz konnte nicht geladen werden. Bitte Daten aktualisieren.":"Noch kein Wegereferenzmodell verfügbar.",true));
    let r;try{r=router(model);}catch(_err){return readiness+panel("Wegenetz","Die gespeicherte Wegereferenz ist ungültig.",note("Keine Berechnung möglich. Bitte Datenmodell prüfen.",true));}
    const nodes=[...r.nodes.values()],nodeOpts=nodes.map(n=>[n.id,n.label]);
    if(!r.nodes.has(prefs.routeFrom))prefs.routeFrom=nodes[0]?.id||"";
    if(!r.nodes.has(prefs.routeTo))prefs.routeTo=nodes[1]?.id||nodes[0]?.id||"";
    prefs.modelVersion=model.version;
    const path=r.shortest(prefs.routeFrom,prefs.routeTo),active=new Set(path?.edge_ids||[]),segmentNames={outdoor:"Außenweg",bridge:"Brücke",access:"Innen-/Zugangsweg",corridor:"Flur",stairs:"Treppe"};
    const controls=`<div class="social-controls">${field("modelVersion","Modellversion",models.map(m=>[m.version,m.version]),model.version)}${field("routeFrom","Von",nodeOpts,prefs.routeFrom)}${field("routeTo","Nach",nodeOpts,prefs.routeTo)}</div>`;
    const result=path?`<div class="spatial-route-result" data-spatial-route-result><span>Modellweg im ${r.certified?"geprüften":"vorläufigen"} Teilnetz</span><strong>${num(path.distance_m,2)} m</strong><small>${esc(path.node_ids.map(id=>r.nodes.get(id).label).join(" → "))}</small></div>`:note("Keine Verbindung im geladenen Modell.");
    const table=`<div class="v2-table-wrap" tabindex="0" role="region" aria-label="Dokumentierte Wegverbindungen"><table class="v2-table"><thead><tr><th scope="col">Verbindung</th><th scope="col">Abschnittstyp</th><th scope="col">Länge (m)</th><th scope="col">Im Modellweg</th></tr></thead><tbody>${[...r.edges.values()].map(e=>`<tr class="${active.has(e.id)?"spatial-route-active":""}"><th scope="row">${esc(r.nodes.get(e.a).label+" ↔ "+r.nodes.get(e.b).label)}</th><td>${esc(segmentNames[e.kind]||e.kind)}</td><td>${num(e.length_m,2)}</td><td>${active.has(e.id)?"Ja":"–"}</td></tr>`).join("")}</tbody></table></div>`;
    const limits=(Array.isArray(model.limitations)?model.limitations:[]).map(x=>`<li>${esc(x)}</li>`).join("");
    return `${readiness}${panel("Metrisches Wegenetz · Referenz","Separater, versionierter Entwurf. Keine Büro-zu-Büro-Distanz oder Wegeüberschneidung wird damit ersetzt.",`<div class="v2-metric-list">${row("Status",r.certified?"Geprüft – Forschungsaktivierung gesondert":"Entwurf · nicht validiert")}${row("Messpunkte / Verbindungen",num(r.nodes.size)+" / "+num(r.edges.size))}${row("Quelle",model.source_ref)}${row("Stand",model.source_date)}</div>${controls}${result}${table}${note("Kürzester Weg im gespeicherten Teilnetz. Bei gleich langen Wegen: lexikografisch kleinster Knotenpfad vom kleineren Endpunkt; umgekehrte Richtung nutzt denselben Weg. Dies sind Modellstrecken, keine Vor-Ort-Messungen.",true)}${limits?`<ul class="spatial-limitations">${limits}</ul>`:""}`)}`;
  }
  function mount(host,a,data,campus,prefs={}){
    const doc=host.ownerDocument,win=doc.defaultView;
    const local=Object.assign(prefs,{tab:"campus",matrixSort:"code",matrixSize:"normal",placeQuestion:"C2",focusBuilding:"",showLinks:true,showPlaces:true,zoom:1,panX:0,panY:0,modelVersion:"",routeFrom:"E16",routeTo:"E17",...prefs});
    const tabs=[["campus","Campus & Gebäude"],["explorer","Routen & Treffpunkte"],["distance","Distanzmatrix"],["places","Infrastruktur & Orte"],["presence","Präsenz"],["routing","Wegenetz & R3"]];
    host.innerHTML=`<div data-spatial="true"><p class="v2-scope">Aktiver Analysekontext: ${num(a.population.persons)} Personen · ${num(a.population.eligiblePairs)} zulässige Paare · importierte Modelldistanzen. Darstellungsfilter verändern keine Kennzahlen.</p><div class="panel social-tabbar" role="group" aria-label="Räumliche Analysebereiche">${tabs.map(([k,l])=>`<button type="button" class="btn" data-spatial-tab="${k}" aria-pressed="${local.tab===k}">${l}</button>`).join("")}</div><div data-spatial-content></div></div>`;
    const scope=host.querySelector("[data-spatial]"),content=scope.querySelector("[data-spatial-content]");
    let drag=null;
    function setView(){
      const svg=content.querySelector("[data-spatial-map]");if(!svg)return;
      svg.classList.toggle("spatial-pannable",local.zoom>1);
      svg.setAttribute("viewBox",`${500-500/local.zoom+local.panX} ${281.5-281.5/local.zoom+local.panY} ${1000/local.zoom} ${563/local.zoom}`);
    }
    function zoom(f){local.zoom=Math.max(1,Math.min(4,local.zoom*f));if(local.zoom===1){local.panX=0;local.panY=0;}setView();}
    function render(){
      scope.querySelectorAll("[data-spatial-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.spatialTab===local.tab)));
      if(local.tab==="explorer"){content.innerHTML="<div data-campus-host></div>";root.NXTAnalyticsCampus.mount(content.firstElementChild,a,data,campus,local.explorer??={},router);return;}
      if(local.explorer)local.explorer.expanded=false;
      content.innerHTML=local.tab==="campus"?campusHtml(a,data,campus,local):local.tab==="distance"?distancesHtml(a,data,local):local.tab==="places"?placesHtml(a,data,local):local.tab==="presence"?presenceHtml(a):routingHtml(a,data,local);
      const svg=content.querySelector("[data-spatial-map]");
      if(svg){
        setView();
        svg.addEventListener("pointerdown",e=>{if(local.zoom<=1||e.target.closest("[data-spatial-building],[data-spatial-site]")||e.button!==0&&e.pointerType==="mouse")return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:local.panX,py:local.panY};svg.setPointerCapture?.(e.pointerId);});
        svg.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const s=1000/local.zoom/Math.max(1,svg.getBoundingClientRect().width);local.panX=Math.max(-500,Math.min(500,drag.px-(e.clientX-drag.x)*s));local.panY=Math.max(-281.5,Math.min(281.5,drag.py-(e.clientY-drag.y)*s));setView();});
        for(const event of ["pointerup","pointercancel"])svg.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
      }
    }
    function selectBuilding(id){local.focusBuilding=local.focusBuilding===id?"":id;render();content.querySelector('[data-spatial-building="'+id+'"]')?.focus();}
    function openSite(id){local.explorer={...(local.explorer||{}),mode:"site",site:id,expanded:false};local.tab="explorer";render();content.querySelector('[data-campus-site="'+id+'"]')?.focus();}
    scope.addEventListener("click",e=>{
      const site=e.target.closest("[data-spatial-site]");if(site){openSite(site.dataset.spatialSite);return;}
      const tab=e.target.closest("[data-spatial-tab]");if(tab){local.tab=tab.dataset.spatialTab;render();return;}
      const b=e.target.closest("[data-spatial-building]");if(b){selectBuilding(b.dataset.spatialBuilding);return;}
      const c=e.target.closest("[data-spatial-action]");if(!c)return;
      if(c.dataset.spatialAction==="zoom-in")zoom(1.25);
      else if(c.dataset.spatialAction==="zoom-out")zoom(.8);
      else if(c.dataset.spatialAction==="reset-map"){local.zoom=1;local.panX=0;local.panY=0;setView();}
    });
    scope.addEventListener("keydown",e=>{
      const site=e.target.closest("[data-spatial-site]");if(site&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openSite(site.dataset.spatialSite);return;}
      const b=e.target.closest("[data-spatial-building]");
      if(b&&(e.key==="Enter"||e.key===" ")){e.preventDefault();selectBuilding(b.dataset.spatialBuilding);return;}
      if(!e.target.matches("[data-spatial-map]"))return;
      if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.25);}
      else if(e.key==="-"){e.preventDefault();zoom(.8);}
      else if(local.zoom>1&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();local.panX+=e.key==="ArrowLeft"?-25:e.key==="ArrowRight"?25:0;local.panY+=e.key==="ArrowUp"?-25:e.key==="ArrowDown"?25:0;local.panX=Math.max(-500,Math.min(500,local.panX));local.panY=Math.max(-281.5,Math.min(281.5,local.panY));setView();}
    });
    scope.addEventListener("change",e=>{const el=e.target,k=el.dataset.spatialControl;if(!Object.prototype.hasOwnProperty.call(local,k))return;local[k]=el.type==="checkbox"?el.checked:el.value;render();content.querySelector('[data-spatial-control="'+k+'"]')?.focus();});
    render();
  }
  return Object.freeze({VERSION,loadModels,router,zoneFor,deriveValidatedRoutes,matrixData,aggregatePlaces,presenceData,mount});
}
const api=createSpatialAnalytics();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsSpatial=api;
})(typeof globalThis!=='undefined'?globalThis:this);
