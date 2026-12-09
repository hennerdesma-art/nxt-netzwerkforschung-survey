/* NXT AP07 | data quality and privacy-limited exports. No participant records. */
(function(root){
function createQualityWorkspace(){
 "use strict";
 const VERSION="ap07-v1",MIN=3,finite=v=>typeof v==="number"&&Number.isFinite(v);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const num=v=>finite(v)?v.toLocaleString("de-DE"):"–";
 const known=v=>typeof v==="string"&&v.trim().length>0;
 const codeOK=v=>typeof v==="string"&&/^P[0-9]{1,10}$/.test(v);
 const bool=v=>typeof v==="boolean";
 const safe=(n,d)=>Number.isInteger(n)&&Number.isInteger(d)&&d>=MIN&&n>=0&&n<=d&&(n===0||n>=MIN)&&(d-n===0||d-n>=MIN);
 const show=(n,d)=>safe(n,d)?n:null;
 const labels={people:"Personen",pairs:"Paare",edges:"Kanten",places:"Ortsnennungen"};
 const daySet=new Set(["Mo","Di","Mi","Do","Fr"]);
 const validDays=v=>Array.isArray(v)&&v.every(x=>daySet.has(x))&&new Set(v).size===v.length;
 const binary=v=>bool(v)?Number(v):null;
 const number=v=>finite(v)?v:null;
 const val=(v,allowed)=>allowed.includes(v)?v:null;
 const key=(a,b)=>a<b?a+"|"+b:b+"|"+a;
 function inspect(data,engine){
   const ps=data.persons||[],ds=data.pairs||[],loc=data.places||[],edges=ds.filter(p=>p.tie_or===true),n=ps.length,expected=n*(n-1)/2;
   let structural=true;try{engine.validate(data);}catch(_){structural=false;}
   const persons=new Map(ps.map(p=>[p.person_id,p]));
   const codes=new Set(ps.map(p=>p.person_code));
   const validCode=ps.every(p=>codeOK(p.person_code))&&codes.size===n;
   const badPair=ds.filter(p=>{
     const a=persons.get(p.person_a_id),b=persons.get(p.person_b_id);
     if(!a||!b)return true;
     if(p.person_a_code!=null&&p.person_a_code!==a.person_code||p.person_b_code!=null&&p.person_b_code!==b.person_code)return true;
     if(bool(p.nomination_ab)&&bool(p.nomination_ba)&&(p.tie_or!==(p.nomination_ab||p.nomination_ba)||p.tie_and!==(p.nomination_ab&&p.nomination_ba)))return true;
     if(p.same_room===true&&p.same_building!==true||p.same_floor===true&&p.same_building!==true)return true;
     if(bool(p.same_discipline)&&known(a.discipline_key)&&known(b.discipline_key)&&p.same_discipline!==(a.discipline_key===b.discipline_key))return true;
     if(bool(p.same_building)&&known(a.building)&&known(b.building)&&p.same_building!==(a.building===b.building))return true;
     if(finite(p.common_presence_days)&&(p.common_presence_days<0||p.common_presence_days>5||!Number.isInteger(p.common_presence_days)))return true;
     if(validDays(a.presence_days)&&validDays(b.presence_days)&&p.common_presence_days!==a.presence_days.filter(d=>b.presence_days.includes(d)).length)return true;
     if(p.distance_m!=null&&(!finite(p.distance_m)||p.distance_m<0))return true;
     if(p.same_room===true&&finite(p.distance_m)&&p.distance_m!==0)return true;
     if(p.distance_class!=null&&![1,2,3,4].includes(p.distance_class))return true;
     return false;
   }).length;
   const badPeople=ps.filter(p=>p.age_group!=null&&![1,2,3,4,5].includes(p.age_group)||p.presence_days!=null&&!validDays(p.presence_days)||p.remote_days!=null&&!validDays(p.remote_days)||validDays(p.presence_days)&&p.presence_day_count!==p.presence_days.length||validDays(p.remote_days)&&p.remote_day_count!==p.remote_days.length).length;
   const badPlaces=loc.filter(p=>!persons.has(p.person_id)).length;
   const c=data.distanceClasses?.[0],quartiles=c&&[c.q1_upper_m,c.q2_upper_m,c.q3_upper_m];
   const classesOK=!!quartiles&&quartiles.every(finite)&&quartiles[0]>=0&&quartiles[0]<=quartiles[1]&&quartiles[1]<=quartiles[2];
   const classMismatch=classesOK?ds.filter(p=>finite(p.distance_m)&&p.distance_class!==(p.distance_m<=quartiles[0]?1:p.distance_m<=quartiles[1]?2:p.distance_m<=quartiles[2]?3:4)).length:0;
   const checks=[];
   const personSupport=(rows,group)=>new Set(rows.flatMap(r=>group==="pairs"||group==="edges"?[r.person_a_id,r.person_b_id]:[r.person_id])).size;
   function add(id,label,group,rows,valid){const yes=rows.filter(valid),no=rows.filter(p=>!valid(p));const reportable=safe(no.length,rows.length)&&(!yes.length||personSupport(yes,group)>=MIN)&&(!no.length||personSupport(no,group)>=MIN);
     checks.push({id,label,group,total:rows.length,known:yes.length,missing:no.length,reportable});}
   add("discipline","Fachzuordnung", "people",ps,p=>known(p.discipline_key));
   add("status","Statusgruppe","people",ps,p=>known(p.status_group));
   add("age","Kodierte Altersgruppe","people",ps,p=>[1,2,3,4,5].includes(p.age_group));
   add("office","Bürozuordnung","people",ps,p=>known(p.building)&&known(p.room));
   add("floor","Physische Etage","people",ps,p=>known(p.floor));
   add("presence","Präsenztage (C3)","people",ps,p=>validDays(p.presence_days));
   add("remote","Remote-Tage (C4)","people",ps,p=>validDays(p.remote_days));
   add("distance","Büro-Modelldistanz","pairs",ds,p=>finite(p.distance_m));
   add("distance_class","Feste Entfernungsklasse","pairs",ds,p=>[1,2,3,4].includes(p.distance_class));
   add("same_discipline","Fachbeziehung","pairs",ds,p=>bool(p.same_discipline));
   add("same_floor","Gleiche physische Etage","pairs",ds,p=>bool(p.same_floor));
   add("common_presence","Gemeinsame Präsenztage","pairs",ds,p=>Number.isInteger(p.common_presence_days)&&p.common_presence_days>=0&&p.common_presence_days<=5);
   add("overlap","Wegeüberschneidung R3","pairs",ds,p=>finite(p.path_overlap_m)&&p.path_overlap_m>=0&&[0,1,2,3].includes(p.path_overlap_class));
   add("b3","Häufigkeit B3","edges",edges,p=>finite(p.frequency_mean));
   add("b4","Zustandekommen B4","edges",edges,p=>["S","G","B"].includes(p.exchange_mode));
   add("b5","Medium B5","edges",edges,p=>["P","D","B"].includes(p.exchange_medium));
   add("b6","B6 eindeutig","edges",edges,p=>["yes","no"].includes(p.known_before_nxt));
   add("place","Eindeutige Ortszuordnung","places",loc,p=>!!p.place_key&&!p.label_unresolved);
   const conflicting=edges.filter(p=>p.known_before_nxt==="conflict"),conflicts=conflicting.length;
   const conflictVisible=safe(conflicts,edges.length)&&(!conflicts||personSupport(conflicting,"edges")>=MIN)&&(conflicts===edges.length||personSupport(edges.filter(p=>p.known_before_nxt!=="conflict"),"edges")>=MIN);
   const routeReady=!!globalThis.NXTAnalyticsSocio?.overlapReadiness(data)?.ready;
   const hard=[{label:"Vollständige ungerichtete Paarpopulation",ok:structural&&ds.length===expected&&n>=MIN},
    {label:"Eindeutige stabile P-IDs",ok:validCode},{label:"Konsistente Paarattribute",ok:badPair===0},
    {label:"Gültige Personen-Codierungen",ok:badPeople===0},{label:"Ortsdaten mit gültiger Personenreferenz",ok:badPlaces===0},
    {label:"Distanzklassen konsistent",ok:classesOK&&classMismatch===0}];
   const targets=loc.filter(p=>["C2","C5","C6","C7"].includes(p.source_question)),unresolved=targets.filter(p=>!p.place_key||p.label_unresolved);
   const targetVisible=safe(unresolved.length,targets.length)&&(!unresolved.length||personSupport(unresolved,"places")>=MIN)&&(unresolved.length===targets.length||personSupport(targets.filter(p=>p.place_key&&!p.label_unresolved),"places")>=MIN);
   return {n,expected,actual:ds.length,edges:edges.length,checks,hard,ok:hard.every(x=>x.ok),conflicts:conflictVisible?conflicts:null,routeReady,missingRouteTargets:targetVisible?unresolved.length:null,routeTargets:targets.length};
 }
 function exportContext(data,engine,models){
   const report=inspect(data,engine);
   if(!report.ok)throw Error("Datenkonsistenzprüfung nicht bestanden");
   const base=engine.buildMatrices(data,{rule:"or",weight:"mean"});
   const personsByCode=new Map(data.persons.map(p=>[p.person_code,p]));
   const attrs=models.codedAttributes(base.attributes);
   const displayCodes=models.codeMap(base.attributes.map(a=>a.discipline),"G");
   const people=attrs.map(a=>{
     const p=personsByCode.get(a.person_code);
     return {person_id:a.person_code,discipline_group:displayCodes.get(p.discipline)??null,discipline_code:a.discipline_key,status_code:a.status_group,age_group:val(p.age_group,[1,2,3,4,5]),building_code:a.building,before_nxt:binary(p.before_nxt),presence_day_count:a.presence_day_count,remote_day_count:Number.isInteger(p.remote_day_count)&&p.remote_day_count>=0&&p.remote_day_count<=5?p.remote_day_count:null};
   });
   const byId=new Map(data.persons.map(p=>[p.person_id,p.person_code]));
   const pairs=data.pairs.map(p=>{
     const a=byId.get(p.person_a_id),b=byId.get(p.person_b_id),flip=a>b;
     const themes=Array.isArray(p.topics)?p.topics:null;
     const row={person_a:flip?b:a,person_b:flip?a:b,nomination_ab:binary(flip?p.nomination_ba:p.nomination_ab),nomination_ba:binary(flip?p.nomination_ab:p.nomination_ba),
       tie_or:binary(p.tie_or),tie_and:binary(p.tie_and),frequency_mean:number(p.frequency_mean),frequency_max:number(p.frequency_max),
       topic_research:themes?Number(themes.includes("F")):null,topic_teaching:themes?Number(themes.includes("L")):null,topic_self_administration:themes?Number(themes.includes("SV")):null,
       pure_sv:binary(p.pure_sv),exchange_mode:val(p.exchange_mode,["S","G","B"]),exchange_medium:val(p.exchange_medium,["P","D","B"]),known_before_nxt:val(p.known_before_nxt,["yes","no","conflict"]),
       same_room:binary(p.same_room),same_building:binary(p.same_building),same_floor:binary(p.same_floor),same_discipline:binary(p.same_discipline),same_status:binary(p.same_status),common_presence_days:number(p.common_presence_days),
       distance_m:number(p.distance_m),distance_class:val(p.distance_class,[1,2,3,4]),
       path_overlap_m:report.routeReady?number(p.path_overlap_m):null,path_overlap_class:report.routeReady?val(p.path_overlap_class,[0,1,2,3]):null};
     return row;
   }).sort((a,b)=>a.person_a.localeCompare(b.person_a)||a.person_b.localeCompare(b.person_b));
   const presence=base.person_codes.flatMap(id=>{
     const p=personsByCode.get(id);
     return [...daySet].map(day=>({person_id:id,day,on_campus:validDays(p.presence_days)?Number(p.presence_days.includes(day)):null,remote_work:validDays(p.remote_days)?Number(p.remote_days.includes(day)):null}));
   });
   const matrix=(m)=>[["person_id",...base.person_codes],...base.person_codes.map((id,i)=>[id,...m[i]])];
   // No raw room, free-text, labels, place keys, UUIDs, names, credentials or email fields.
   return {report,people,pairs,presence,adjacency:matrix(base.adjacency),distance:matrix(base.distance_m),frequency:matrix(base.frequency),models:models.input(data,engine),clusters:models.clusterInput(data,engine)};
 }
 const cell=v=>{
   if(v==null)return "";
   if(typeof v==="number"){if(!Number.isFinite(v))throw Error("Invalid numeric CSV");return String(v);}
   if(typeof v!=="string")throw Error("Unexpected CSV cell type");
   // Formula-injection guard, even for unexpected text.
   const s=/^[\s]*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v)?"'"+v:v;
   return '"'+s.replace(/"/g,'""')+'"';
 };
 function csv(rows){return "\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")+"\r\n";}
 function objectsCsv(rows){if(!rows.length)throw Error("Empty export");const heads=Object.keys(rows[0]);return csv([heads,...rows.map(r=>heads.map(k=>r[k]))]);}
 function qualityCsv(report){
   return objectsCsv(report.checks.map(r=>({check:r.id,unit:r.group,total:r.total>=MIN?r.total:null,known:r.reportable?r.known:null,missing:r.reportable?r.missing:null,reporting:r.reportable?"reported":"suppressed"})));
 }
 const exportDefs=[
  ["models","ERGM & MRQAP","JSON","Drei vorab definierte Netzvarianten und modellrelevante Kovariaten. Exakter Input für ap06-models.R."],
  ["clusters","Louvain · K18","JSON","Binäre und gewichtete Standardmatrix, kodiertes Fach und Gebäude. Exakter Input für k18-clusters.R."],
  ["people","Personenmerkmale","CSV","Stabile P-IDs, Fach-/Status-/Gebäudecodes, Altersgruppen 1–5, Präsenz-/Remote-Anzahl."],
  ["pairs","Paar- und Austauschdaten","CSV","Alle zulässigen ungeordneten Paare der Gesamtpopulation, inklusive Nichtkontakte und kodierter B-Angaben."],
  ["presence","Präsenz nach Wochentag","CSV","Eine Zeile je Person und Wochentag; unbekannt bleibt leer."],
  ["adjacency","Adjazenzmatrix","CSV","Binär, Oder-Regel, symmetrische Standardmatrix."],
  ["frequency","Gewichtsmatrix","CSV","B3-Mittelwerte. Fehlende Werte und Nichtkanten bleiben leer; Adjazenzmatrix zur Unterscheidung verwenden."],
  ["distance","Distanzmatrix","CSV","Importierte Büro-Modelldistanzen in Metern, ohne zusätzliche Qualitätsmerkmale."],
  ["quality","Datenqualitätsbericht","CSV","Aggregierte Abdeckung mit vorläufiger Mindestgruppengröße und Restgruppenprüfung."],
  ["manifest","Exportmanifest & Codebuch","JSON","Dateinamen, SHA-256-Prüfsummen, Datenstand, Kodierungs- und Missing-Data-Regeln."]
 ];
 async function filesFor(data,engine,models){
   const x=exportContext(data,engine,models);
   const payloads={models:JSON.stringify(x.models),clusters:JSON.stringify(x.clusters),people:objectsCsv(x.people),pairs:objectsCsv(x.pairs),presence:objectsCsv(x.presence),adjacency:csv(x.adjacency),frequency:csv(x.frequency),distance:csv(x.distance),quality:qualityCsv(x.report)};
   const filenames={models:"NXT_AP06_models_input.json",clusters:"NXT_K18_clusters_input.json",people:"NXT_persons_coded.csv",pairs:"NXT_dyads.csv",presence:"NXT_presence.csv",adjacency:"NXT_adjacency_or.csv",frequency:"NXT_frequency_mean.csv",distance:"NXT_distance_m.csv",quality:"NXT_quality_aggregate.csv",manifest:"NXT_export_manifest.json"};
   const hashes={};
   for(const [k,v] of Object.entries(payloads)){
     const digest=await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));
     hashes[k]=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
   }
   const d=data.distanceClasses?.[0];
   payloads.manifest=JSON.stringify({schema_version:"nxt-ap07-export-v1",method_version:VERSION,analysis_version:engine.VERSION,model_version:models.VERSION,population:"full completed interviews",persons:x.report.n,pairs:x.report.actual,distance_basis:x.models.distance_basis,distance_dataset_date:typeof d?.dataset_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.dataset_date)?d.dataset_date:null,distance_quartiles:[d?.q1_upper_m??null,d?.q2_upper_m??null,d?.q3_upper_m??null],routing_ready:x.report.routeReady,classification:"CONFIDENTIAL_PSEUDONYMISED_NOT_ANONYMOUS",csv:{encoding:"UTF-8 BOM",delimiter:",",decimal:".",missing:"empty",boolean:"0/1"},codes:{person_id:"Stable survey P-code; no mapping to names.",age_group:"Existing ordinal age groups 1–5; no ages or birth dates.",discipline_group:"Gxx broad category code; Fxx preserves internal fine-category equivalence including distinct Sonstiges.",status_code:"Sxx within snapshot",building_code:"Bxx within snapshot",categories:"Deterministic codes for the current full population; not fixed across changed data snapshots. No identifying codebook included.",before_nxt:"0/1/empty",exchange_mode:"S spontaneous; G planned; B both",exchange_medium:"P personal; D digital; B both",known_before_nxt:"yes/no/conflict/empty",frequency:"Blank if absent edge or unknown B3; use adjacency to distinguish.",distance:"Office model distance in metres; zero for same office. Unknown is blank.",overlap:"Unknown until validated routing; never fill with zero."},files:Object.entries(hashes).map(([k,sha256])=>({name:filenames[k],sha256})),warning:"Internal research use only, store and process in approved environment; no external sharing or publication. No raw interviews, names, emails, room numbers, location free text or mapping of pseudonyms."},null,2);
   return Object.fromEntries(Object.entries(payloads).map(([k,content])=>[k,{name:filenames[k],content,mime:k==="models"||k==="clusters"||k==="manifest"?"application/json":"text/csv;charset=utf-8"}]));
 }
 const note=(s,warn=false)=>`<p class="v2-note${warn?" warn":""}">${esc(s)}</p>`;
 const panel=(t,d,b)=>`<section class="panel v2-panel socio-panel"><h2>${esc(t)}</h2><p class="v2-panel-desc">${esc(d)}</p>${b}</section>`;
 const row=(l,v)=>`<div class="v2-metric-row"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`;
 const table=(title,heads,rows)=>`<div class="v2-table-wrap" role="region" tabindex="0" aria-label="${esc(title)}"><table class="v2-table socio-table"><thead><tr>${heads.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
 function mount(host,data,engine,models,authorize,mode){
   const doc=host.ownerDocument,win=doc.defaultView,report=inspect(data,engine);
   let tab="quality",confirmed=false,busy=false,feedback="";
   const tabs=[["quality","Datenqualität"],["privacy","Datenschutz"],["export","Forschungsexport"]];
   host.innerHTML=`<div data-quality="true"><p class="v2-scope">Gesamtdatenstand · ${num(report.n)} Personen · ${num(report.actual)} Personenpaare. Qualität und Exporte beziehen sich auf die vollständige Population, nicht auf explorative Filter.</p><div class="panel social-tabbar" role="group" aria-label="Datenqualität und Export">${tabs.map(([k,l])=>`<button class="btn" type="button" data-quality-tab="${k}" aria-pressed="${k==="quality"}">${l}</button>`).join("")}</div><div data-quality-content></div></div>`;
   const scope=host.querySelector("[data-quality]"),content=scope.querySelector("[data-quality-content]");
   function render(){
     if(!scope.isConnected)return;
     scope.querySelectorAll("[data-quality-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.qualityTab===tab)));
     if(tab==="quality"){
       content.innerHTML=panel("Strukturelle Datenvalidierung","Nicht bestandene Konsistenzprüfungen sperren den Forschungsdatenexport; fachlich fehlende Angaben bleiben unbekannt.",`<div class="v2-metric-list">${report.hard.map(r=>row(r.label,r.ok?"Bestanden":"Prüfung erforderlich")).join("")}</div>${note(report.ok?"Strukturelle Prüfungen bestanden. Dies ist keine Freigabe zur Veröffentlichung.":"Export gesperrt: strukturelle Fehler zuerst beheben.",!report.ok)}`)+
         panel("Abdeckung der Forschungsmerkmale","Kleine Zellen und kleine Restgruppen werden gemäß vorläufiger Mindestgröße 3 nicht separat ausgewiesen.",table("Datenabdeckung",["Merkmal","Einheit","Gesamt","Bekannt","Unbekannt"],report.checks.map(r=>[r.label,labels[r.group],r.total>=MIN?num(r.total):"–",num(r.reportable?r.known:null),num(r.reportable?r.missing:null)]))+note("B6: "+num(report.conflicts)+" widersprüchliche Angaben werden als conflict erhalten, nicht als Ja oder Nein umkodiert."))+
         panel("Offene methodische Punkte","Datengrundlage für R3 und H01.",`<div class="v2-metric-list">${row("Validierte Wegeüberschneidungen",report.routeReady?"Vorhanden · Modellprüfung nötig":"Ausstehend")}${row("Ungeklärte Routenzielnennungen",num(report.missingRouteTargets))}</div>${note("Die Distanzmatrix bleibt unverändert. Qualitätsprüfungen werden separat angezeigt, nicht als zusätzliche Markierungen in die Matrix geschrieben.")}`);
     }else if(tab==="privacy"){
       content.innerHTML=panel("Datenschutz · interne Forschungsumgebung","Pseudonymisierte Daten sind keine anonymen Daten.",`<div class="v2-metric-list">${row("Anmeldung","Aktive Teammitgliedschaft erforderlich")}${row("Exportfreigabe","Aktives Administratorkonto, erneut geprüft")}${row("Personenbezug","Stabile P-ID statt Name")}${row("Altersgruppen","1–5 statt konkreter Altersangaben")}${row("Fach, Status, Gebäude","Kodierte Kategorien im Export")}${row("Raumnummern / freie Texte","Nicht exportiert")}${row("Mindestgruppengröße","3 · vorläufig (nur aggregierte Anzeige)")}${row("R-Ergebnisse","Nur im Sitzungsspeicher")}</div>${note("Einzelne Pseudonyme, Distanzen, Präsenz und Netzwerkstruktur können in Kombination re-identifizierend wirken. Keine öffentliche Freigabe oder Anonymitätsgarantie. Kleinere Gruppen können aus mehreren Filtern rekonstruierbar sein; eine Veröffentlichung braucht eine eigene Prüfung.",true)}`)+
         panel("Verantwortung nach dem Download","Exportdateien sind außerhalb der Website nicht mehr durch Supabase oder die Anmeldung geschützt.",note("Nur in der freigegebenen Forschungsumgebung speichern und verarbeiten. Keine Übertragung an öffentliche Dienste, GitHub oder nicht freigegebene Empfänger. Lösch- und Aufbewahrungsvorgaben des Forschungsprojekts gelten auch für lokale Kopien. Die Website kann heruntergeladene Kopien nicht nachträglich löschen.",true));
     }else{
       content.innerHTML=panel("Forschungsexport","Vollständiger, auf Forschungszwecke begrenzter Snapshot. CSV für R und Excel (Komma, Dezimalpunkt; UTF-8-BOM).",`<p class="v2-note warn">Vertraulich · pseudonymisiert · nicht zur Veröffentlichung. Keine unbearbeiteten Interviews oder Zuordnungsliste. JSON-Eingaben für R exakt so speichern, wie sie heruntergeladen werden, sonst stimmt der Datenfingerabdruck nicht.</p><label class="v2-field"><span><input type="checkbox" data-export-consent ${confirmed?"checked":""} ${busy?"disabled":""}> Ich verwende die Datei ausschließlich in der freigegebenen Forschungsumgebung und schütze lokale Kopien.</span></label>${!report.ok?note("Export gesperrt: Konsistenzprüfungen nicht bestanden.",true):""}<div class="v2-plans">${exportDefs.map(([id,title,format,desc])=>`<article class="v2-plan"><h3>${esc(title)} · ${format}</h3><p>${esc(desc)}</p><button class="btn btn-light" type="button" data-export-id="${id}" ${!confirmed||busy||!report.ok?"disabled":""}>Herunterladen</button></article>`).join("")}</div><p data-export-feedback role="status" class="v2-note">${esc(feedback||"Vor jedem Download werden Mitgliedschaft und aktueller Datenstand erneut geprüft.")}</p>${note("AP06: bis zum validierten Wegenetz ausschließlich ausdrücklich vorläufige Distanzmodelle. AP07 stellt die Eingabedateien bereit, schätzt aber keine Modelle.")}`);
     }
   }
   scope.addEventListener("change",e=>{if(e.target.matches("[data-export-consent]")){confirmed=e.target.checked;render();content.querySelector("[data-export-consent]")?.focus();}});
   scope.addEventListener("click",async e=>{
     const t=e.target.closest("[data-quality-tab]");if(t){tab=t.dataset.qualityTab;confirmed=false;render();return;}
     const b=e.target.closest("[data-export-id]");if(!b||busy||!confirmed||!report.ok||!exportDefs.some(d=>d[0]===b.dataset.exportId))return;
     const id=b.dataset.exportId;busy=true;feedback="Zugriff und Datenstand werden geprüft …";render();
     try{
       const fresh=await authorize(data);if(!scope.isConnected||tab!=="export"||!confirmed)return;
       const files=await filesFor(fresh,engine,models);
       // Recheck identity after asynchronous hash computation, before creating a URL.
       await authorize(fresh,true);if(!scope.isConnected||tab!=="export"||!confirmed)return;
       const f=files[id],url=win.URL.createObjectURL(new win.Blob([f.content],{type:f.mime})),a=doc.createElement("a");
       a.href=url;a.download=f.name;doc.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);
       feedback="Download ausgelöst: "+f.name;
     }catch(_err){feedback="Export abgelehnt: Zugang, Datenstand oder Konsistenz nicht bestätigt. Bitte Daten aktualisieren und erneut prüfen.";}
     finally{busy=false;render();}
   });
   render();
 }
 return Object.freeze({VERSION,inspect,exportContext,csv,filesFor,mount});
}
const api=createQualityWorkspace();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsQuality=api;
})(typeof globalThis!=='undefined'?globalThis:this);
