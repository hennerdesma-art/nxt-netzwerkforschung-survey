/* NXT AP06 | model results remain in authenticated memory. */
(function(root){
function createModelWorkspace(){
 "use strict";
 const VERSION="ap06-v1",SCHEMA="nxt-ap06-result-v1",SEED=20261209,VARIANTS=["main","and","no-sv"];
 const finite=v=>typeof v==="number"&&Number.isFinite(v);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const num=(v,d=0)=>finite(v)?v.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}):"–";
 const modelNames={main:"Standard · Oder-Regel",and:"Robustheit · Und-Regel","no-sv":"Robustheit · ohne reine SV-Kontakte"};
 const termNames={edges:"Kanten / Grundneigung",gwdegree:"Degree-Verteilung (GW)",gwesp:"Gemeinsame Nachbarn (GWESP)",distance:"log(1 + Distanz in m)",same_building:"Gleiches Gebäude",different_discipline:"Verschiedenes Fach",same_status:"Gleicher Status",presence:"Gemeinsame Präsenztage",overlap:"Wegeüberschneidung je 100 m",building_x_discipline:"Gebäude × verschiedenes Fach",overlap_x_discipline:"Wege × verschiedenes Fach"};
 const metrics={density:"Dichte",degree_0:"Isolierte · Anteil",degree_mean:"Degree · Mittelwert",degree_sd:"Degree · Streuung",transitivity:"Transitivität",mean_path:"Mittlere erreichbare Pfadlänge",unreachable:"Nicht erreichbare Paare · Anteil"};
 // Category codes preserve equality, never labels or internal discipline UUIDs.
 // Codes are deterministic within a data snapshot, not longitudinal category IDs.
 function codeMap(values,prefix){
   const keys=[...new Set(values.filter(v=>typeof v==="string"&&v.trim()))].sort();
   return new Map(keys.map((v,i)=>[v,prefix+String(i+1).padStart(2,"0")]));
 }
 function codedAttributes(attributes){
   const d=codeMap(attributes.map(a=>a.discipline_key),"F"),s=codeMap(attributes.map(a=>a.status_group),"S"),b=codeMap(attributes.map(a=>a.building),"B");
   return attributes.map(a=>({person_code:a.person_code,discipline_key:d.get(a.discipline_key)??null,status_group:s.get(a.status_group)??null,building:b.get(a.building)??null,presence_day_count:Number.isInteger(a.presence_day_count)&&a.presence_day_count>=0&&a.presence_day_count<=5?a.presence_day_count:null}));
 }
 function clusterInput(data,engine){
   const base=engine.buildMatrices(data,{rule:"or",weight:"mean"});
   return {version:base.version,settings:base.settings,person_codes:base.person_codes,attributes:codedAttributes(base.attributes).map(a=>({person_code:a.person_code,building:a.building,discipline_key:a.discipline_key})),adjacency:base.adjacency,frequency:base.frequency};
 }
 function input(data,engine){
   const base=engine.buildMatrices(data,{rule:"or",weight:"mean"});
   const and=engine.buildMatrices(data,{rule:"and",weight:"mean"});
   const noSv=engine.buildMatrices(data,{rule:"or",weight:"mean",excludePureSv:true});
   const byCode=new Map(data.persons.map(p=>[p.person_code,p.person_id]));
   const pairKey=(a,b)=>a<b?a+"|"+b:b+"|"+a;
   const byPair=new Map(data.pairs.map(p=>[pairKey(p.person_a_id,p.person_b_id),p]));
   const ready=globalThis.NXTAnalyticsSocio?.overlapReadiness(data);
   const full=!!ready?.ready&&data.pairs.every(p=>finite(p.walking_distance_m)&&p.walking_distance_m>=0&&p.path_overlap_model_version===ready.modelVersion);
   const dist=full?base.person_codes.map(a=>base.person_codes.map(b=>a===b?0:byPair.get(pairKey(byCode.get(a),byCode.get(b))).walking_distance_m)):base.distance_m;
   return {schema_version:"nxt-ap06-input-v1",method_version:VERSION,seed:SEED,source_version:base.version,distance_basis:full?"validated_walk":"imported_office_matrix",routing_version:full?ready.modelVersion:null,person_codes:base.person_codes,attributes:codedAttributes(base.attributes),adjacency:{main:base.adjacency,and:and.adjacency,"no-sv":noSv.adjacency},distance_m:dist,same_building:base.same_building,same_discipline:base.same_discipline,common_presence_days:base.common_presence_days,path_overlap_per_100m:full?base.path_overlap_per_100m:null};
 }
 async function fingerprint(source,crypto=globalThis.crypto){
   if(!crypto?.subtle)throw Error("Sicherer Browser-Kontext erforderlich");
   const bytes=new TextEncoder().encode(JSON.stringify(source));
   return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
 }
 const completeIndices=source=>source.attributes.flatMap((a,i)=>["discipline_key","status_group","building"].every(k=>typeof a[k]==="string"&&a[k].trim())&&Number.isInteger(a.presence_day_count)&&a.presence_day_count>=0&&a.presence_day_count<=5?[i]:[]);
 function supportContext(source,variant,indices=completeIndices(source)){
   let edges=0;const cells=Array.from({length:4},()=>({edges:0,nonedges:0,people:new Set()}));
   let known=true;
   for(let i=0;i<indices.length;i++)for(let j=i+1;j<indices.length;j++){
     const a=indices[i],b=indices[j],y=source.adjacency[variant][a][b],building=source.same_building[a][b],discipline=source.same_discipline[a][b];
     if(![0,1].includes(y)||![0,1].includes(building)||![0,1].includes(discipline)){known=false;continue;}
     const cell=cells[2*building+(1-discipline)];cell.people.add(a);cell.people.add(b);
     if(y){edges++;cell.edges++;}else cell.nonedges++;
   }
   return {edges,known,h02Support:known&&cells.every(c=>c.edges>=3&&c.nonedges>=3&&c.people.size>=3)};
 }
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const exact=(v,allowed)=>obj(v)&&Object.keys(v).length===allowed.length&&Object.keys(v).every(k=>allowed.includes(k));
 function validateResult(r,expected,source){
   const fail=()=>{throw Error("Ergebnisdatei ist nicht kompatibel oder gehört nicht zum aktuellen Forschungsdatenstand.");};
   if(!exact(r,["schema_version","method_version","input_sha256","scope","seed","persons","source_persons","excluded_persons","distance_basis","presence_policy","presence_correlation","runs","packages","review_required"])||r.schema_version!==SCHEMA||r.method_version!==VERSION||r.input_sha256!==expected||r.seed!==SEED||r.review_required!==true)fail();
   if(!["full","distance_only"].includes(r.scope)||r.distance_basis!==source.distance_basis||r.scope==="full"&&source.distance_basis!=="validated_walk"||r.source_persons!==source.person_codes.length||!Number.isInteger(r.persons)||r.persons<3||r.persons>r.source_persons||r.excluded_persons!==r.source_persons-r.persons)fail();
   if(r.persons!==completeIndices(source).length||r.persons<6)fail();
   if(!["included","omitted_correlation"].includes(r.presence_policy)||!(r.presence_correlation===null||finite(r.presence_correlation)&&Math.abs(r.presence_correlation)<=1)||r.scope==="full"&&(!finite(r.presence_correlation)||((r.presence_correlation>.7)!==(r.presence_policy==="omitted_correlation")))||r.scope==="distance_only"&&(r.presence_correlation!==null||r.presence_policy!=="included"))fail();
   if(!exact(r.packages,["R","ergm","sna","network","igraph","coda"])||Object.values(r.packages).some(v=>typeof v!=="string"||v.length>60)||!Array.isArray(r.runs)||r.runs.length!==3||new Set(r.runs.map(x=>x.variant)).size!==3)fail();
   const terms=Object.keys(termNames),diagKeys=Object.keys(metrics);
   for(const run of r.runs){
     if(!exact(run,["variant","status","edges","possible_pairs","ergm","mrqap","gof","conditional_effects","diagnostics"])||!VARIANTS.includes(run.variant)||!["estimated","blocked","failed"].includes(run.status)||run.possible_pairs!==r.persons*(r.persons-1)/2||!Number.isInteger(run.edges)||run.edges<0||run.edges>run.possible_pairs)fail();
     if(!exact(run.diagnostics,["code","min_ess","warnings","aic","bic","h02_support"])||!["review_required","insufficient_support","rank_deficient","fit_failed","gof_failed","mrqap_failed"].includes(run.diagnostics.code)||!(run.diagnostics.min_ess===null||finite(run.diagnostics.min_ess)&&run.diagnostics.min_ess>=0)||!Number.isInteger(run.diagnostics.warnings)||run.diagnostics.warnings<0||typeof run.diagnostics.h02_support!=="boolean")fail();
     for(const k of ["aic","bic"])if(!(run.diagnostics[k]===null||finite(run.diagnostics[k])))fail();
     const ctx=supportContext(source,run.variant);if(!ctx.known||run.edges!==ctx.edges||run.diagnostics.h02_support!==ctx.h02Support)fail();
     if(run.status!=="estimated"){if(run.ergm!==null||run.mrqap!==null||run.gof!==null||run.conditional_effects!==null)fail();continue;}
     if(run.diagnostics.code!=="review_required"||!run.diagnostics.h02_support)fail();
     if(!Array.isArray(run.ergm)||!Array.isArray(run.mrqap)||!run.ergm.length||!run.mrqap.length)fail();
     const allowed=terms.filter(t=>r.scope==="full"||!["overlap","overlap_x_discipline"].includes(t)).filter(t=>r.presence_policy==="included"||t!=="presence");
     const qapAllowed=allowed.filter(t=>!["gwdegree","gwesp"].includes(t));
     for(const [rows,names,isErgm] of [[run.ergm,allowed,true],[run.mrqap,qapAllowed,false]]){
       if(rows.length!==names.length||new Set(rows.map(x=>x.term)).size!==names.length||rows.some(x=>!exact(x,isErgm?["term","estimate","se","low","high","p"]:["term","estimate","p","permutations"])||!names.includes(x.term)||!finite(x.estimate)||!finite(x.p)||x.p<0||x.p>1||(isErgm?(!finite(x.se)||x.se<=0||!finite(x.low)||!finite(x.high)||x.low>x.estimate||x.high<x.estimate):x.permutations!==1000)))fail();
     }
     if(!Array.isArray(run.gof)||run.gof.length!==diagKeys.length||new Set(run.gof.map(x=>x.metric)).size!==diagKeys.length||run.gof.some(x=>!exact(x,["metric","observed","median","low","high","simulations"])||!diagKeys.includes(x.metric)||![x.observed,x.median,x.low,x.high].every(finite)||x.low>x.median||x.high<x.median||x.simulations!==100))fail();
     const effectKeys=r.scope==="full"?["building_internal","building_external","building_second","overlap_internal","overlap_external","overlap_second"]:["building_internal","building_external","building_second"];
     if(!exact(run.conditional_effects,effectKeys)||Object.keys(run.conditional_effects).length!==effectKeys.length||effectKeys.some(k=>!finite(run.conditional_effects[k])||Math.abs(run.conditional_effects[k])>(k.endsWith("_second")?2:1)))fail();
   }
   return r;
 }
 function validateCluster(r,expected,base){
   const fail=()=>{throw Error("K18-Datei unpassend oder ungültig");};
   const allowed=["schema_version","method_version","settings","model","seed","igraph_version","r_version","persons","unweighted_edges","weighted_edges","missing_weight_edges","weighted_isolates","modularity","null_model","ari_building","ari_discipline","ari_building_n","ari_discipline_n","cluster_count","cluster_sizes_at_least_three","small_clusters_suppressed","confidentiality","input_sha256"];
   if(!exact(r,allowed)||r.schema_version!=="nxt-k18-v1"||r.method_version!==base.version||r.input_sha256!==expected||r.seed!==SEED||r.model!=="weighted undirected Louvain, resolution 1"||r.persons!==base.person_codes.length||r.confidentiality!=="Internal research result only; not anonymous or approved for publication.")fail();
   if(!exact(r.settings,Object.keys(base.settings))||Object.keys(base.settings).some(k=>JSON.stringify(base.settings[k])!==JSON.stringify(r.settings[k])))fail();
   let edges=0,weighted=0;const degree=Array(r.persons).fill(0);
   for(let i=0;i<r.persons;i++)for(let j=i+1;j<r.persons;j++)if(base.adjacency[i][j]===1){edges++;if(finite(base.frequency[i][j])){weighted++;degree[i]++;degree[j]++;}}
   if(r.unweighted_edges!==edges||r.weighted_edges!==weighted||r.missing_weight_edges!==edges-weighted||r.weighted_isolates!==degree.filter(x=>x===0).length||!weighted)fail();
   const q=r.null_model;if(!exact(q,["iterations","swaps_attempted_per_graph","degree_sequence_preserved","weight_distribution_preserved","strength_sequence_preserved","mean_q","share_at_least_observed"])||q.iterations!==1000||q.swaps_attempted_per_graph!==Math.max(100,20*weighted)||q.degree_sequence_preserved!==true||q.weight_distribution_preserved!==true||q.strength_sequence_preserved!==false||!finite(q.mean_q)||Math.abs(q.mean_q)>1||!finite(q.share_at_least_observed)||q.share_at_least_observed<0||q.share_at_least_observed>1||!finite(r.modularity)||Math.abs(r.modularity)>1)fail();
   for(const [k,attr] of [["ari_building","building"],["ari_discipline","discipline_key"]]){
     if(r[k+"_n"]!==base.attributes.filter(p=>typeof p[attr]==="string"&&p[attr].length>0).length||!(r[k]===null||finite(r[k])&&Math.abs(r[k])<=1))fail();
   }
   if(!Number.isInteger(r.cluster_count)||r.cluster_count<1||r.cluster_count>r.persons||typeof r.small_clusters_suppressed!=="boolean"||!Array.isArray(r.cluster_sizes_at_least_three)||r.cluster_sizes_at_least_three.some(x=>!Number.isInteger(x)||x<3||x>r.persons))fail();
   const shown=r.cluster_sizes_at_least_three.reduce((s,x)=>s+x,0),missingClusters=r.cluster_count-r.cluster_sizes_at_least_three.length;
   if(shown>r.persons||missingClusters<0||r.small_clusters_suppressed!==(missingClusters>0)||r.persons-shown<missingClusters||r.persons-shown>2*missingClusters||[r.igraph_version,r.r_version].some(v=>typeof v!=="string"||v.length>60))fail();
   return r;
 }
 const note=(s,warn=false)=>`<p class="v2-note${warn?" warn":""}">${esc(s)}</p>`;
 const panel=(t,d,b)=>`<section class="panel v2-panel socio-panel"><h2>${esc(t)}</h2><p class="v2-panel-desc">${esc(d)}</p>${b}</section>`;
 const row=(l,v)=>`<div class="v2-metric-row"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`;
 const table=(title,heads,rows)=>`<div class="v2-table-wrap" role="region" tabindex="0" aria-label="${esc(title)}"><table class="v2-table socio-table"><thead><tr>${heads.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
 function mount(host,data,engine,prefs={},mode="standard"){
   const source=input(data,engine),base=clusterInput(data,engine),n=source.person_codes.length;
   const full=source.distance_basis==="validated_walk",p=n*(n-1)/2;
   const local=Object.assign(prefs,{tab:"readiness",variant:"main",result:null,hash:null,clusterResult:null,clusterHash:null,...prefs});
   let hash=null,clusterHash=null;
   const tabs=[["readiness","Modellgrundlage"],["ergm","ERGM"],["mrqap","MRQAP"],["gof","Modellgüte"],["robust","Robustheit"],["cluster","Louvain · K18"],["import","Ergebnisimport"]];
   host.innerHTML=`<div data-models="true"><p class="v2-scope">Feste Modellpopulation · ${num(n)} Personen · ${num(p)} mögliche Paare vor Missing-Data-Prüfung.</p>${mode!=="standard"?note("Globale explorative Filter verändern keine importierten R-Modelle. Hier werden nur die festgelegten Gesamtpopulations- und Robustheitsläufe angezeigt.",true):""}<div class="panel social-tabbar" role="group" aria-label="Statistische Modelle">${tabs.map(([k,l])=>`<button class="btn" type="button" data-model-tab="${k}" aria-pressed="${local.tab===k}">${l}</button>`).join("")}</div><div data-model-content></div></div>`;
   const scope=host.querySelector("[data-models]"),content=scope.querySelector("[data-model-content]");
   const status=()=>note("Keine zum aktuellen Datenstand passende R-Ergebnisdatei geladen. Es werden keine Koeffizienten simuliert.",true);
   const variantControl=()=>`<div class="socio-controls"><label class="v2-field"><span>Modellvariante</span><select data-model-variant>${VARIANTS.map(k=>`<option value="${k}" ${local.variant===k?"selected":""}>${modelNames[k]}</option>`).join("")}</select></label></div>`;
   function render(){
     if(!scope.isConnected)return;
     scope.querySelectorAll("[data-model-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.modelTab===local.tab)));
     const result=local.hash===hash&&hash?local.result:null,run=result?.runs.find(r=>r.variant===local.variant),available=run?.status==="estimated";
     let html="";
     if(local.tab==="readiness"){
       const eligible=completeIndices(source).length;
       html=panel("Modellgrundlage","Binäre ungerichtete Beziehungen; H01 und H02. H03 bleibt deskriptiv.",`<div class="v2-metric-list">${row("Vollständiges Netz",num(n)+" Personen / "+num(p)+" Paare")}${row("Personenattribute vollständig",eligible>=3&&(n-eligible===0||n-eligible>=3)?num(eligible):"–")}${row("Distanzbasis",full?"Validierte Fußwege":"Importierte Büro-Modelldistanzen")}${row("Wegeüberschneidung",full?"Freigegeben":"Nicht aktiviert")}${row("Vollständiges H01-Modell",full?"Datengrundlage vorhanden; R-Prüfung erforderlich":"Gesperrt")}${row("R-Ergebnis",result?"Datei geladen · fachliche Prüfung erforderlich":"Nicht geladen")}</div>${note("Fehlende Personenattribute: vorgeschlagene vollständige Teilpopulation als induziertes Netz, keine Nullsetzung unbekannter Dyaden. R prüft Rang und Zellbesetzung vor der Schätzung. Keine automatische Auswahl nach Signifikanz.")}${note("Bis zur Freigabe der Wege kann nur ein ausdrücklich vorläufiges Distanzmodell ohne Überschneidung gerechnet werden.",!full)}`)+panel("Festgelegte Methodik","E8–E14",`<div class="v2-metric-list">${row("Hauptmodell","ERGM · edges + gwdegree + gwesp")}${row("Dämpfung","0,5 fest")}${row("Kontrollmodell","MRQAP · OLS / QAP-SPP")}${row("Permutationen / Seed","1.000 / "+SEED)}${row("Modellgüte","100 simulierte Netze")}${row("Robustheit","Und-Regel und ohne reine SV")}</div>${note("MRQAP als lineares Kontrollmodell für die binäre Zielgröße; keine Odds-Ratios für OLS. Ergebnisse beider Modelle getrennt berichten. Abweichungen prüfen, nicht das günstigere Modell auswählen.")}`);
     }else if(local.tab==="cluster"){
       const k=clusterHash&&local.clusterHash===clusterHash?local.clusterResult:null;
       const ari=(v,n,total)=>n>=3&&(total-n===0||total-n>=3)?num(v,3):"–";
       html=panel("K18 · Gewichtetes Louvain","Standardnetz, B3-Mittelwert. R-Ergebnis, nicht im Browser geschätzt.",k?`<div class="v2-metric-list">${row("Modularität Q",num(k.modularity,3))}${row("Zufallsnetze · Q ≥ beobachtet",num(100*k.null_model.share_at_least_observed,2)+" %")}${row("ARI Gebäude",ari(k.ari_building,k.ari_building_n,k.persons))}${row("ARI Fach",ari(k.ari_discipline,k.ari_discipline_n,k.persons))}${row("Gültig gewichtete Kanten",num(k.weighted_edges))}${row("Clustergrößen",k.small_clusters_suppressed?"Kleine Gruppen nicht ausgewiesen":k.cluster_sizes_at_least_three.join(" / "))}</div>${note("Gradfolge und Gewichtsverteilung erhalten; Stärke nicht erhalten. K18-Methode vor Veröffentlichung bestätigen.",true)}`:note("Kein passendes K18-Ergebnis geladen."))+panel("K18-Ergebnisimport","Nur aggregierte R-JSON-Datei zum vollständigen Standardnetz.",`<label class="v2-field"><span>K18-Ergebnisdatei</span><input type="file" data-cluster-file accept=".json,application/json" ${clusterHash?"":"disabled"}></label><div class="v2-filter-actions" style="margin-top:12px"><button type="button" class="btn btn-light" data-cluster-clear ${k?"":"disabled"}>Clusterergebnis entfernen</button></div><p data-cluster-feedback class="v2-note" role="status">${esc(local.clusterFeedback||"Nur im Speicher der angemeldeten Sitzung.")}</p>`);
     }else if(local.tab==="import"){
       html=panel("Geschützter R-Ergebnisimport","Nur aggregierte JSON-Ergebnisse. Keine Rohdatenübertragung.",`<div class="v2-metric-list">${row("Datenfingerabdruck",hash?"SHA-256 berechnet":"Wird berechnet / nicht verfügbar")}${row("Ergebnisstatus",result?"Passende Datei geladen":"Keine Datei geladen")}</div><label class="v2-field"><span>R-Ergebnisdatei (.json, maximal 1 MB)</span><input type="file" data-model-file accept=".json,application/json" ${hash?"":"disabled"}></label><div class="v2-filter-actions" style="margin-top:12px"><button class="btn btn-light" type="button" data-model-clear ${result?"":"disabled"}>Ergebnis entfernen</button></div><p data-model-feedback role="status" class="v2-note">${esc(local.feedback||"Ergebnis wird ausschließlich im Speicher der angemeldeten Sitzung gehalten.")}</p>${note("Die Datei muss den exakten SHA-256-Fingerabdruck des aktuellen AP06-Eingabestands und die Methodenversion enthalten. Keine Speicherung in Browser-Storage, kein Upload zu GitHub oder Supabase. Der Forschungsdatenexport wird separat in AP07 freigegeben.")}`);
     }else if(local.tab==="robust"){
       html=panel("Robustheitsvergleich","E14 · fest vorab definierte Läufe, keine Auswahl nach Ergebnis.",result?table("Robustheitsvarianten",["Variante","Status","H02 Gebäude × Fach (ERGM β)","H02 Gebäude × Fach (MRQAP β)"],VARIANTS.map(k=>{const x=result.runs.find(r=>r.variant===k);return [modelNames[k],x.status==="estimated"?"Prüfung erforderlich":x.status,num(x.ergm?.find(t=>t.term==="building_x_discipline")?.estimate,3),num(x.mrqap?.find(t=>t.term==="building_x_discipline")?.estimate,3)];})):status())+panel("Weitere Varianten","Optional gemäß E14",note("Lineare Distanz, Dämpfung 0,25, Zonen nur innerhalb des Gebäudes und B3 ≥ 2 sind als spätere Sensitivitätsläufe zu dokumentieren; nicht automatisch als bestätigte Modellvarianten ausgeben."));
     }else if(local.tab==="gof"){
       html=panel("Modellgüte · ERGM","Beobachtete Netzwerkstruktur gegenüber 100 simulierten Netzen. Intervalle sind Simulationsquantile, keine Konfidenzintervalle.",variantControl()+(available?table("Modellgüte",["Kennzahl","Beobachtet","Median Simulation","2,5 %","97,5 %"],run.gof.map(x=>[metrics[x.metric],num(x.observed,3),num(x.median,3),num(x.low,3),num(x.high,3)]))+`<div class="v2-metric-list">${row("Min. effektive MCMC-Stichprobe",num(run.diagnostics.min_ess,1))}${row("Warnungen",num(run.diagnostics.warnings))}${row("AIC",num(run.diagnostics.aic,2))}${row("BIC",num(run.diagnostics.bic,2))}</div>${note("Auch bei plausiblen Simulationsintervallen sind Konvergenz, Degeneration, MCMC-Diagnostik und vollständige Verteilungen fachlich zu prüfen.",true)}`:status()));
     }else{
       const isErgm=local.tab==="ergm";
       html=panel(isErgm?"ERGM · Hauptmodell":"MRQAP · Kontrollmodell",isErgm?"Log-Odds-Koeffizienten, Wald-Intervalle; nicht kausal.":"OLS-Koeffizienten mit QAP-SPP-Permutationstest, binäre Zielgröße als lineares Kontrollmodell.",variantControl()+(available?table(isErgm?"ERGM-Koeffizienten":"MRQAP-Koeffizienten",isErgm?["Term","β","SE","95 % unten","95 % oben","p"]:["Term","β","p (Permutation)","Permutationen"],(isErgm?run.ergm:run.mrqap).map(x=>[termNames[x.term],num(x.estimate,3),...(isErgm?[num(x.se,3),num(x.low,3),num(x.high,3),num(x.p,4)]:[num(x.p,4),num(x.permutations)])])):status()));
       if(isErgm&&available)html+=panel("H02 / H01 · Bedingte marginale Effekte","Durchschnittliche Kontraste bedingter Kantenwahrscheinlichkeiten bei festgehaltenen übrigen Kanten; keine unbedingten Netzwerkwahrscheinlichkeiten.",table("Bedingte Effekte",["Kontrast","Prozentpunkte"],Object.entries(run.conditional_effects).map(([k,v])=>[{building_internal:"Gebäude · fachgleich",building_external:"Gebäude · fachfremd",building_second:"Gebäude · zweite Differenz",overlap_internal:"100 m zusätzlich · fachgleich",overlap_external:"100 m zusätzlich · fachfremd",overlap_second:"Wege · zweite Differenz"}[k],num(100*v,2)]))+note("Punktschätzungen; Unsicherheitsprüfung und beobachteter Wertebereich separat im R-Arbeitsprotokoll prüfen."));
     }
     if(result)html=note((result.scope==="distance_only"?"Vorläufiges Distanzmodell ohne Wegeüberschneidung. ":"")+"Importierte Ergebnisdatei: "+(result.excluded_persons===0||result.excluded_persons>=3?num(result.persons)+" Personen; ":"Populationsgröße nicht separat ausgewiesen; ")+"keine automatische Hypothesenentscheidung. Fachliche Prüfung erforderlich.",true)+html;
     if(run&&!available&&["ergm","mrqap","gof"].includes(local.tab))html+=note("Laufstatus: "+({blocked:"Fachliche / statistische Voraussetzungen nicht erfüllt",failed:"Schätzung oder Diagnostik fehlgeschlagen"}[run.status]||"Nicht verfügbar")+".",true);
     content.innerHTML=html;
   }
   scope.addEventListener("click",e=>{const tab=e.target.closest("[data-model-tab]");if(tab){local.tab=tab.dataset.modelTab;render();}if(e.target.closest("[data-model-clear]")){local.result=null;local.feedback="Ergebnis entfernt.";render();}if(e.target.closest("[data-cluster-clear]")){local.clusterResult=null;local.clusterFeedback="Clusterergebnis entfernt.";render();}});
   scope.addEventListener("change",async e=>{
     if(e.target.matches("[data-model-variant]")){local.variant=e.target.value;render();content.querySelector("[data-model-variant]")?.focus();return;}
     if(e.target.matches("[data-cluster-file]")){
       const file=e.target.files?.[0];if(!file||!clusterHash)return;
       try{if(file.size>1048576)throw Error("Datei zu groß");const parsed=JSON.parse(await file.text());if(!scope.isConnected)return;local.clusterResult=validateCluster(parsed,clusterHash,base);local.clusterHash=clusterHash;local.clusterFeedback="Passendes K18-Ergebnis geladen.";}catch(_err){if(!scope.isConnected)return;local.clusterFeedback="K18-Import abgelehnt: Format oder Datenstand abweichend.";}render();return;
     }
     if(!e.target.matches("[data-model-file]"))return;
     const file=e.target.files?.[0];if(!file||!hash)return;
     try{
       if(file.size>1048576)throw Error("Datei zu groß");
       const parsed=JSON.parse(await file.text());
       if(!scope.isConnected)return;
       local.result=validateResult(parsed,hash,source);local.hash=hash;local.feedback="Passender Ergebnisstand geladen. Fachliche Prüfung erforderlich.";
     }catch(_err){if(!scope.isConnected)return;local.feedback="Import abgelehnt: ungültiges Format oder abweichender Datenstand. Ein zuvor gültiges Ergebnis bleibt unverändert.";}
     render();
   });
   render();
   fingerprint(base).then(v=>{if(!scope.isConnected)return;clusterHash=v;if(local.clusterHash!==v){local.clusterResult=null;local.clusterHash=v;local.clusterFeedback="";}render();}).catch(()=>{});
   fingerprint(source).then(v=>{if(!scope.isConnected)return;hash=v;if(local.hash!==v){local.result=null;local.hash=v;local.feedback="";}render();}).catch(()=>{if(scope.isConnected){local.feedback="Datenfingerabdruck nicht verfügbar; Import gesperrt.";render();}});
 }
 return Object.freeze({VERSION,input,clusterInput,codedAttributes,codeMap,fingerprint,validateResult,validateCluster,completeIndices,supportContext,mount});
}
const api=createModelWorkspace();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsModels=api;
})(typeof globalThis!=='undefined'?globalThis:this);
