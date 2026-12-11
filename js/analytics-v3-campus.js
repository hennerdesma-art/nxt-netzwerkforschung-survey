/* V3 AP05 | protected campus exploration. Diagram coordinates are never meters.
   A route may be drawn only from a reviewed, calibrated graph and verified assignments. */
(function(root){
function createExplorer(){
"use strict";
const MIN=3,esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const building=x=>String(x??"").startsWith("D")?"D":String(x??"");
const safe=(n,d)=>d>=MIN&&(n===0||n>=MIN)&&(d-n===0||d-n>=MIN);
const count=(n,d)=>safe(n,d)?String(n):"–";
const days=[["Mo","Montag"],["Di","Dienstag"],["Mi","Mittwoch"],["Do","Donnerstag"],["Fr","Freitag"]];
const src={C2:"Infrastruktur",C5:"Ankunftsort",C6:"NXT-Raum",C7:"Campusort",C8:"Begegnungsort"};
function arrivalSite(p,sites){
 const v=String(p.arrival_place??"").trim();
 const m=v.match(/^(1[0-6])(?:\b|\s|[.:–-])/);
 return m?sites.find(s=>s.kind==="arrival"&&s.number===m[1])||null:null;
}
function personPlaces(data,p,sites){
 const rows=(data.places||[]).filter(r=>r.person_id===p.person_id);
 return {arrival:arrivalSite(p,sites),rows};
}
function atSite(data,people,site,sites){
 const ids=new Set(people.map(p=>p.person_id)),records=(data.places||[]).filter(r=>ids.has(r.person_id)&&!r.label_unresolved&&r.place_key);
 const c7=new Set(records.filter(r=>r.source_question==="C7"&&site.questionKeys.includes(r.question_key)).map(r=>r.person_id));
 // A generic C8 parking/stop response is NOT a named stop.
 const c8=new Set(site.kind==="social"?records.filter(r=>r.source_question==="C8"&&site.questionKeys.includes(r.question_key)).map(r=>r.person_id):[]);
 const arrival=new Set(site.kind==="arrival"?people.filter(p=>arrivalSite(p,sites)?.id===site.id).map(p=>p.person_id):[]);
 const selected=site.kind==="arrival"?arrival:c7;
 return {c7,c8,arrival,selected};
}
function selectPeople(a,p){
 if(p.mode==="person")return a.persons.filter(x=>x.person_id===p.person);
 if(p.mode==="group"&&p.groupField&&p.groupValue)return a.persons.filter(x=>p.groupField==="building"?building(x.building)===p.groupValue:p.groupField==="day"?Array.isArray(x.presence_days)&&x.presence_days.includes(p.groupValue):x[p.groupField]===p.groupValue);
 return a.persons;
}
function certifiedRoutes(data,campus,people,site,router){
 // Exact geometry and assignments must be reviewed together. Legacy draft gateway
 // models have neither and cannot turn an association into a route.
 for(const model of data.routing?.models||[]){
  const g=model.graph;
  if(!g||g.geometry_reviewed!==true||g.campus_version!==campus.version||g.coordinate_system!==campus.coordinateSystem||!Array.isArray(g.explorer_assignments))continue;
  let r;try{r=router(model);}catch(_){continue;}if(!r.certified)continue;
  const assignments=new Map(g.explorer_assignments.map(x=>[x.person_id,x]));
  if(assignments.size!==g.explorer_assignments.length)continue;
  const routes=[];
  for(const p of people){
   const a=assignments.get(p.person_id);
   if(!a||a.verified!==true||a.office_verified!==true||!Array.isArray(a.targets))continue;
   const office=r.nodes.get(a.office_node_id);
   if(!office||office.kind!=="office"||building(office.building)!==building(p.building))continue;
   const targets=a.targets.filter(t=>t.verified===true&&(!site||t.site_id===site.id)&&["C2","C5","C6","C7"].includes(t.source_question));
   const seen=new Set();
   for(const t of targets){
    if(seen.has(t.node_id)||!r.nodes.has(t.node_id))continue;seen.add(t.node_id);
    const path=r.shortest(a.office_node_id,t.node_id);if(!path||!path.edge_ids.length)continue;
    const polylines=[];let valid=true;
    for(let i=0;i<path.edge_ids.length;i++){
     const e=r.edges.get(path.edge_ids[i]),poly=e?.polyline;
     if(!Array.isArray(poly)||poly.length<2||e.geometry_verified!==true||!poly.every(pt=>Array.isArray(pt)&&pt.length===2&&Number.isFinite(pt[0])&&Number.isFinite(pt[1])&&pt[0]>=0&&pt[0]<=campus.width&&pt[1]>=0&&pt[1]<=campus.height)){valid=false;break;}
     const xy=e.a===path.node_ids[i]?poly:poly.slice().reverse();
     if(polylines.length){const prior=polylines[polylines.length-1].points.at(-1),first=xy[0];if(Math.hypot(prior[0]-first[0],prior[1]-first[1])>.001){valid=false;break;}}
     polylines.push({id:e.id,points:xy});
    }
    if(valid)routes.push({person_id:p.person_id,building:building(p.building),site_id:t.site_id||null,source:t.source_question,distance_m:path.distance_m,segments:polylines});
   }
  }
  return {version:model.version,routes,certified:true};
 }
 return {version:null,routes:[],certified:false};
}
function segmentUsage(routes){
 const m=new Map();for(const r of routes)for(const e of r.segments){if(!m.has(e.id))m.set(e.id,{...e,persons:new Set(),buildings:new Set()});const x=m.get(e.id);x.persons.add(r.person_id);x.buildings.add(r.building);}return [...m.values()];
}
function mount(host,a,data,campus,prefs,router){
 if(!campus?.meetingCandidates?.length){host.innerHTML="<p>Campuskarte nicht verfügbar.</p>";return;}
 const visual=root.NXTVisualSystem,doc=host.ownerDocument,win=doc.defaultView,sites=campus.meetingCandidates;
 const p=Object.assign(prefs,{mode:"site",site:"site-6",person:"",groupField:"building",groupValue:"",showRoutes:true,showOverlap:false,motion:false,zoom:1,expanded:false,...prefs});
 const select=(key,label,opts,val)=>`<label class="v2-field"><span>${esc(label)}</span><select data-campus-control="${key}">${opts.map(([k,l])=>`<option value="${esc(k)}"${k===val?" selected":""}>${esc(l)}</option>`).join("")}</select></label>`;
 const checkbox=(key,label)=>`<label class="v3-campus-check"><input type="checkbox" data-campus-control="${key}" ${p[key]?"checked":""}> ${esc(label)}</label>`;
 const row=(k,v)=>`<div class="v2-metric-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
 const groupOptions=()=>{
   const pairs=p.groupField==="building"?campus.buildings.map(b=>[b.id,b.label]):p.groupField==="day"?days:[...new Set(a.persons.map(x=>x[p.groupField]).filter(Boolean))].sort().map(v=>[v,v]);
   return pairs.filter(([v])=>{const n=selectPeople(a,{mode:"group",groupField:p.groupField,groupValue:v}).length;return n>=MIN&&safe(n,a.persons.length);});
 };
 function render(){
  const people=selectPeople(a,p),n=people.length,total=a.persons.length,site=sites.find(s=>s.id===p.site)||sites[0],person=people[0];
  const allowed=p.mode==="person"?n===1:safe(n,total)&&n>=MIN;
  const target=p.mode==="site"?atSite(data,people,site,sites):null;
  const groupOK=allowed&&p.mode!=="person";
  const cohort=target?people.filter(x=>target.selected.has(x.person_id)):people;
  const route=allowed?certifiedRoutes(data,campus,cohort,p.mode==="site"?site:null,router):{certified:false,routes:[]};
  const userCount=new Set(route.routes.map(x=>x.person_id)).size;
  const usage=segmentUsage(route.routes).filter(s=>p.mode==="person"||safe(s.persons.size,cohort.length)&&s.persons.size>=MIN);
  const routes=p.showRoutes&&route.certified&&allowed?usage.filter(s=>!p.showOverlap||s.persons.size>=2):[];
  const reduced=win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const pathMarkup=routes.map((s,i)=>{
   const style=s.buildings.size===1?visual.building([...s.buildings][0]):{color:"#334155"};
   const points=s.points.map(v=>v.join(",")).join(" "),d="M"+s.points.map(v=>v.join(" ")).join(" L");
   return `<polyline data-campus-route="${esc(s.id)}" points="${points}" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/><polyline points="${points}" fill="none" stroke="${style.color}" stroke-width="${Math.min(7,3+s.persons.size)}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"><title>Geprüfter Modellweg, keine beobachtete Bewegung</title></polyline>${p.motion&&!reduced?`<circle r="4" fill="${style.color}" stroke="#fff" stroke-width="1.5"><animateMotion path="${d}" dur="4s" begin="${(i%4)*.3}s" repeatCount="indefinite"/></circle>`:""}`;
  }).join("");
  const origin=campus.buildings.map(b=>{const k=cohort.filter(x=>building(x.building)===b.id).length;return {...b,n:k,show:groupOK&&safe(k,cohort.length)&&safe(k,n)};});
  const map=`<div class="v3-campus-canvas"><svg viewBox="${500-500/p.zoom} ${281.5-281.5/p.zoom} ${1000/p.zoom} ${563/p.zoom}" role="group" aria-label="Campusillustration, anklickbare öffentliche Orte; keine maßstäbliche Karte"><image href="../assets/nxt-campus-2_5d.webp" width="1000" height="563"/><rect width="1000" height="563" fill="white" opacity=".14" pointer-events="none"/>${pathMarkup}${origin.map(b=>{const s=visual.building(b.id),active=p.mode==="person"&&person&&building(person.building)===b.id||b.show&&b.n>=MIN;return `<g transform="translate(${b.x} ${b.y})" opacity="${active?1:.6}"><path d="${visual.path(s.shape)}" transform="scale(${active?20:14})" fill="${s.color}" stroke="#fff" stroke-width="2.5" vector-effect="non-scaling-stroke"/><text y="4" text-anchor="middle" fill="${s.ink}" font-weight="800" font-size="12">${esc(b.id)}</text><title>${esc(b.label)}${b.show?" · "+b.n+" Personen":""}</title></g>`;}).join("")}${sites.map(s=>{const active=p.mode==="site"&&s.id===site.id,mark=s.kind==="arrival"?"A":"T",personActive=p.mode==="person"&&person&&(arrivalSite(person,sites)?.id===s.id||atSite(data,[person],s,sites).selected.has(person.person_id));return `<g data-campus-site="${esc(s.id)}" role="button" tabindex="0" aria-label="${esc(s.label)} auswählen" aria-pressed="${active}" class="v3-campus-pin" transform="translate(${s.x} ${s.y})"><rect x="-12" y="-12" width="24" height="24" rx="${s.kind==="arrival"?2:12}" fill="${active||personActive?"#0f172a":"#fff"}" stroke="#0f172a" stroke-width="${active?3:1.8}"/><text text-anchor="middle" y="4" font-size="11" font-weight="800" fill="${active||personActive?"#fff":"#0f172a"}">${mark}</text><text x="0" y="-17" text-anchor="middle" class="v3-campus-number">${esc(s.number)}</text><title>${esc(s.label)} · illustrative Position</title></g>`;}).join("")}</svg><div class="social-zoom"><button class="btn btn-light" data-campus-action="zoom-in" aria-label="Vergrößern">+</button><button class="btn btn-light" data-campus-action="zoom-out" aria-label="Verkleinern">−</button><button class="btn btn-light" data-campus-action="reset">Reset</button></div></div>`;
  let details="";
  if(p.mode==="person"){
   if(!person)details='<p>Eine pseudonymisierte Person auswählen.</p>';
   else{
    const d=personPlaces(data,person,sites);
    details=`<h3>${esc(person.person_code)} · berichtete Angaben</h3>${row("Bürogebäude",building(person.building)||"Unbekannt")}${row("Ankunft (C5)",d.arrival?.label||(person.arrival_place?"Nicht punktgenau zugeordnet":"Unbekannt"))}${row("NXT-Räume (C6)",d.rows.filter(x=>x.source_question==="C6").length)}${row("Infrastruktur (C2)",d.rows.filter(x=>x.source_question==="C2").length)}<ul class="v3-campus-person-places">${d.rows.filter(x=>["C2","C6","C7","C8"].includes(x.source_question)).map(x=>`<li>${esc(src[x.source_question])} · ${esc(x.label_unresolved||!x.place_key?"Zuordnung offen":x.place_label||x.place_key)}</li>`).join("")}</ul><p class="v2-note">Interne pseudonymisierte Einzelansicht; keine Veröffentlichung oder Rückschlüsse auf beobachtete Anwesenheit.</p>`;
   }
  }else if(!groupOK)details='<p class="v2-note">Auswahl zu klein. Keine Gruppenauswertung.</p>';
  else if(target){
   const isArrival=site.kind==="arrival";
   details=`<h3>${esc(site.label)}</h3>${row(isArrival?"Ankunftsnennende (C5)":"Nutzende (C7)",count(target.selected.size,n))}${isArrival?row("C8 Parkplatz / Haltestelle","Nicht punktgenau zuordenbar"):row("Begegnungsnennende (C8)",count(target.c8.size,n))}<h4>Herkunftsgebäude der ${isArrival?"Ankunftsnennenden":"Nutzenden"}</h4>${origin.map(b=>row(b.label,b.show?String(b.n):"–")).join("")}<h4>Berichtete Präsenztage der Nutzenden</h4>${days.map(([d,label])=>row(label,count(cohort.filter(x=>Array.isArray(x.presence_days)&&x.presence_days.includes(d)).length,cohort.length))).join("")}<p class="v2-note">C7-Nutzung, C8-Begegnungsnennung und C3-Präsenz sind verschiedene Angaben. Gemeinsame Angaben belegen keine tatsächliche Begegnung.</p>`;
  }else{
   details=`<h3>Gruppe · ${esc(p.groupValue||"Gesamtauswahl")}</h3>${row("Personen",String(n))}<h4>Ankunftsorte (C5)</h4>${sites.filter(s=>s.kind==="arrival").map(s=>row(s.label,count(atSite(data,people,s,sites).arrival.size,n))).join("")}<h4>Campusnutzung (C7)</h4>${sites.filter(s=>s.kind==="social").map(s=>row(s.label,count(atSite(data,people,s,sites).c7.size,n))).join("")}<h4>Geteilte Infrastruktur / Räume</h4>${["C2","C6"].map(q=>row(src[q],count(new Set((data.places||[]).filter(r=>r.source_question===q&&r.place_key&&!r.label_unresolved&&people.some(x=>x.person_id===r.person_id)).map(r=>r.person_id)).size,n))).join("")}`;
  }
  const routeNote=route.certified?row("Geprüfte Modellzuordnung",p.mode==="person"?String(route.routes.length):count(userCount,cohort.length)):'<p class="v2-note warn">Wege gesperrt: Segmentgeometrien und Büro-/Zielzuordnungen sind noch nicht gemeinsam validiert. Es werden keine Luftlinien als Laufwege oder geschätzte Überlappungen angezeigt.</p>';
  host.innerHTML=`<section class="panel v2-panel v3-campus-explorer ${p.expanded?"v3-campus-expanded":""}" ${p.expanded?'role="dialog" aria-modal="true" aria-label="Campus Explorer Vollbild"':""}><div class="social-heading"><div><h2>Campus Route & Encounter Explorer</h2><p class="v2-panel-desc">Öffentliche Campusorte · pseudonymisierte Forschung · schematische Bildkoordinaten</p></div><button class="btn btn-light" data-campus-action="fullscreen">${p.expanded?"Vollbild schließen":"Vollbild"}</button></div><div class="v3-campus-controls">${select("mode","Explorer-Modus",[["site","Treffpunkt / Ankunft"],["group","Gruppe"],["person","Person"]],p.mode)}${p.mode==="site"?select("site","Ort",sites.map(s=>[s.id,s.label]),site.id):p.mode==="person"?select("person","Person",[["","Bitte auswählen"],...a.persons.map(x=>[x.person_id,x.person_code])],p.person):select("groupField","Gruppieren nach",[["building","Gebäude"],["discipline","Fachgruppe"],["status_group","Statusgruppe"],["day","Präsenztag"]],p.groupField)+select("groupValue","Gruppe",[["","Alle"],...groupOptions()],p.groupValue)}</div><div class="v3-campus-grid">${map}<aside class="v3-campus-detail">${details}${routeNote}<div class="v3-campus-layer-controls">${checkbox("showRoutes","Modellwege anzeigen")}${checkbox("showOverlap","Nur gemeinsame Segmente")}${checkbox("motion","Bewegungsanimation")}</div></aside></div><p class="v2-note">T = öffentlicher Treffpunkt / A = Ankunftsort. Gebäudesymbole entsprechen dem gemeinsamen V3-Farbsystem. – = nicht ausgewiesen. Vorläufige Mindestgröße 3 einschließlich Restgruppen; keine Beobachtungs- oder Bewegungsdaten.</p></section>`;
 }
 function chooseSite(id){if(!sites.some(s=>s.id===id))return;p.mode="site";p.site=id;render();host.querySelector('[data-campus-site="'+id+'"]')?.focus();}
 host.addEventListener("click",e=>{const pin=e.target.closest("[data-campus-site]");if(pin){chooseSite(pin.dataset.campusSite);return;}const action=e.target.closest("[data-campus-action]")?.dataset.campusAction;if(!action)return;if(action==="zoom-in")p.zoom=Math.min(4,p.zoom*1.25);if(action==="zoom-out")p.zoom=Math.max(1,p.zoom*.8);if(action==="reset")p.zoom=1;if(action==="fullscreen")p.expanded=!p.expanded;render();host.querySelector('[data-campus-action="'+action+'"]')?.focus();});
 host.addEventListener("change",e=>{const k=e.target.dataset.campusControl;if(!Object.hasOwn(p,k))return;p[k]=e.target.type==="checkbox"?e.target.checked:e.target.value;if(k==="groupField")p.groupValue="";render();host.querySelector('[data-campus-control="'+k+'"]')?.focus();});
 host.addEventListener("keydown",e=>{const pin=e.target.closest("[data-campus-site]");if(pin&&(e.key==="Enter"||e.key===" ")){e.preventDefault();chooseSite(pin.dataset.campusSite);}else if(e.key==="Escape"&&p.expanded){p.expanded=false;render();host.querySelector('[data-campus-action="fullscreen"]')?.focus();}else if(e.key==="Tab"&&p.expanded){const controls=[...host.querySelectorAll("button,select,input,[tabindex='0']")];if(e.shiftKey&&doc.activeElement===controls[0]){e.preventDefault();controls.at(-1)?.focus();}else if(!e.shiftKey&&doc.activeElement===controls.at(-1)){e.preventDefault();controls[0]?.focus();}}});
 render();
}
return Object.freeze({arrivalSite,personPlaces,atSite,selectPeople,certifiedRoutes,segmentUsage,mount});
}
const api=createExplorer();if(typeof module==="object"&&module.exports)module.exports=api;else root.NXTAnalyticsCampus=api;
})(typeof globalThis!=="undefined"?globalThis:this);
