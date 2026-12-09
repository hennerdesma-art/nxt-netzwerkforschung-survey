/* NXT | AP05 descriptive socio-spatial and hypothesis analytics. No participant records in source. */
(function(root){
function createSocioSpatialAnalytics(){
  "use strict";
  const VERSION="ap05-v1",MIN=3;
  const finite=x=>typeof x==="number"&&Number.isFinite(x);
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num=(x,d=0)=>finite(x)?x.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}):"–";
  const pct=x=>finite(x)?num(x*100,2)+" %":"–",pp=x=>finite(x)?(x>0?"+":"")+num(x*100,2)+" Pp.":"–";
  const key=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  const pairKey=p=>key(p.person_a_id,p.person_b_id);
  const support=rows=>new Set(rows.flatMap(p=>[p.person_a_id,p.person_b_id])).size;
  const safe=(n,total)=>Number.isInteger(n)&&Number.isInteger(total)&&total>=MIN&&n>=0&&n<=total&&(n===0||n>=MIN)&&(total-n===0||total-n>=MIN);
  const enough=(n,total)=>n>=MIN&&safe(n,total);
  const weight=(a,p)=>a.settings.weight==="max"?p.frequency_max:p.frequency_mean;
  const knownB3=(a,p)=>finite(weight(a,p))&&weight(a,p)>=1&&weight(a,p)<=5;
  const validB4=p=>["S","G","B"].includes(p.exchange_mode);
  const mean=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
  const rate=(n,d)=>d?n/d:null;
  function describe(a){
    // Use AP01 eligible unordered dyads and already filtered edges. Do not
    // reconstruct nominations or treat filtered-out edges as additional rows.
    const all=a.eligiblePairs,edges=a.edges,total=all.length,edgeTotal=edges.length;
    const edgeMap=new Map(edges.map(p=>[pairKey(p),p]));
    const allPeople=new Set(a.persons.map(p=>p.person_id));
    if(allPeople.size!==a.persons.length||new Set(all.map(pairKey)).size!==all.length||edgeMap.size!==edges.length)throw Error("Invalid AP01 context");
    const allowed=new Set(all.map(pairKey));
    if(edges.some(p=>!allowed.has(pairKey(p))))throw Error("Edge not in eligible dyads");
    function cell(rows){
      const ps=rows.length,es=rows.map(p=>edgeMap.get(pairKey(p))).filter(Boolean),ne=es.length,valid=es.filter(p=>knownB3(a,p)),nv=valid.length;
      const showPairs=enough(ps,total)&&support(rows)>=MIN;
      const showEdges=showPairs&&safe(ne,ps)&&(edgeTotal===0||safe(ne,edgeTotal))&&(!ne||support(es)>=MIN);
      // A frequency row cannot reveal the count of an otherwise masked edge
      // cell; small missing-weight complements are also suppressed.
      const showB3=showEdges&&enough(nv,ne)&&support(valid)>=MIN;
      return {pairs:showPairs?ps:null,edges:showEdges?ne:null,exchangeRate:showEdges?rate(ne,ps):null,
        b3N:showB3?nv:null,b3Mean:showB3?mean(valid.map(p=>weight(a,p))):null};
    }
    function formatCell(rows){
      const ne=rows.length,valid=rows.filter(validB4),nv=valid.length,spont=valid.filter(p=>p.exchange_mode!=="G"),ns=spont.length;
      const showEdges=enough(ne,edgeTotal)&&support(rows)>=MIN;
      const showKnown=showEdges&&enough(nv,ne)&&support(valid)>=MIN;
      const showShares=showKnown&&safe(ns,nv)&&(!ns||support(spont)>=MIN)&&
        (nv-ns===0||support(valid.filter(p=>p.exchange_mode==="G"))>=MIN);
      return {edges:showEdges?ne:null,b4N:showKnown?nv:null,spontaneous:showShares?ns:null,
        spontaneousShare:showShares?rate(ns,nv):null,plannedOnlyShare:showShares?rate(nv-ns,nv):null};
    }
    const distance=[1,2,3,4].map(c=>({class:c,...cell(all.filter(p=>p.distance_class===c))}));
    const r4=[1,2,3,4].flatMap(c=>[true,false].map(same=>({class:c,same,...cell(all.filter(p=>p.distance_class===c&&p.same_discipline===same))})));
    const buildings=[true,false].flatMap(inside=>[true,false].map(same=>({inside,same,...cell(all.filter(p=>p.same_building===inside&&p.same_discipline===same))})));
    const presence=[0,1,2,3,4,5].map(c=>({class:c,...cell(all.filter(p=>p.common_presence_days===c))}));
    const r5=[0,1,2,3].map(c=>({class:c,...cell(all.filter(p=>p.path_overlap_class===c&&finite(p.path_overlap_m)&&p.path_overlap_m>=0))}));
    const r6distance=[1,2,3,4].map(c=>({class:c,...formatCell(edges.filter(p=>p.distance_class===c))}));
    const r6overlap=[0,1,2,3].map(c=>({class:c,...formatCell(edges.filter(p=>p.path_overlap_class===c&&finite(p.path_overlap_m)&&p.path_overlap_m>=0))}));
    const coverage=(rows,valid)=>{const n=rows.length,v=rows.filter(valid);return {known:enough(v.length,n)&&support(v)>=MIN?v.length:v.length===0&&n>=MIN?0:null,
      total:n>=MIN&&support(rows)>=MIN?n:null,missing:safe(n-v.length,n)&&(!(n-v.length)||support(rows.filter(p=>!valid(p)))>=MIN)?n-v.length:null};};
    const cov={
      distance:coverage(all,p=>finite(p.distance_m)&&[1,2,3,4].includes(p.distance_class)),
      discipline:coverage(all,p=>typeof p.same_discipline==="boolean"),
      presence:coverage(all,p=>Number.isInteger(p.common_presence_days)&&p.common_presence_days>=0&&p.common_presence_days<=5),
      b3:coverage(edges,p=>knownB3(a,p)),b4:coverage(edges,validB4),
      overlap:coverage(all,p=>finite(p.path_overlap_m)&&p.path_overlap_m>=0&&[0,1,2,3].includes(p.path_overlap_class))
    };
    const get=(inside,same)=>buildings.find(p=>p.inside===inside&&p.same===same)?.exchangeRate;
    const [intIn,intOut,extIn,extOut]=[get(true,true),get(false,true),get(true,false),get(false,false)];
    const contrast=[intIn,intOut,extIn,extOut].every(finite)?{internal:intIn-intOut,external:extIn-extOut,difference:(extIn-extOut)-(intIn-intOut)}:null;
    return {distance,r4,buildings,presence,r5,r6distance,r6overlap,cov,contrast,overall:cell(all),formatOverall:formatCell(edges)};
  }
  function quantile(values,p){
    if(!values.length)return null;
    const a=values.slice().sort((x,y)=>x-y),i=(a.length-1)*p,j=Math.floor(i);return a[j]+(a[Math.min(j+1,a.length-1)]-a[j])*(i-j);
  }
  function overlapReadiness(data){
    // AP04 draft model links must never be treated as physical overlaps.
    // Read only approved AP01 pair fields, not distances from the illustration
    // or provisional gateway model. A full fixed population is needed for D09.
    const pairs=data?.pairs||[],n=data?.persons?.length||0,total=n*(n-1)/2;
    const valid=p=>finite(p.path_overlap_m)&&p.path_overlap_m>=0&&[0,1,2,3].includes(p.path_overlap_class);
    const count=pairs.filter(valid).length;
    if(total<MIN||pairs.length!==total||count!==total)return {ready:false,reason:"routing_pending"};
    const positive=pairs.filter(p=>p.path_overlap_m>0).map(p=>p.path_overlap_m),q1=quantile(positive,1/3),q2=quantile(positive,2/3);
    const consistent=pairs.every(p=>p.path_overlap_class===(p.path_overlap_m===0?0:p.path_overlap_m<=q1?1:p.path_overlap_m<=q2?2:3));
    if(!consistent)return {ready:false,reason:"class_mismatch"};
    // Only an explicitly reviewed complete graph can unlock display. AP04
    // scientific activation must populate the official AP01 fields separately.
    const version=pairs[0]?.path_overlap_model_version;
    if(typeof version!=="string"||!version||pairs.some(p=>p.path_overlap_model_version!==version))return {ready:false,reason:"version_pending"};
    const model=(data.routing?.models||[]).find(m=>m.version===version&&m.status==="validated"&&typeof m.review_note==="string"&&m.review_note.trim()&&m.graph?.complete===true&&m.graph?.atomic_segments===true&&m.graph?.edges?.length>0&&m.graph.edges.every(e=>e.atomic===true));
    if(!model)return {ready:false,reason:"model_pending"};
    return {ready:true,q1,q2,modelVersion:model.version};
  }
  function k11(a){
    const persons=a.persons,n=persons.length,valid=field=>{
      const values=[...new Set(persons.map(p=>p[field]).filter(v=>v!=null&&v!==""))];
      return values.filter(v=>enough(persons.filter(p=>p[field]===v).length,n)).sort((a,b)=>String(a).localeCompare(String(b),"de",{numeric:true}));
    };
    const buildings=valid("building"),disciplines=valid("discipline");
    const cells=new Map(a.metrics.K11.map(x=>[JSON.stringify([x.building,x.discipline]),x]));
    return {buildings,disciplines,rows:buildings.map(b=>disciplines.map(d=>{const cell=cells.get(JSON.stringify([b,d]));return cell&&!cell.suppressed&&enough(cell.count,n)?cell.count:null;}))};
  }
  const buildingLabel=b=>"Gebäude "+(String(b).startsWith("D")?"D":b);
  const distanceLabels=data=>{
    const d=data.distanceClasses?.[0];if(!d||![d.q1_upper_m,d.q2_upper_m,d.q3_upper_m].every(finite))return ["Q1","Q2","Q3","Q4"];
    const fmt=v=>num(v,Number.isInteger(v)?0:2);
    return ["Q1 · ≤ "+fmt(d.q1_upper_m)+" m","Q2 · > "+fmt(d.q1_upper_m)+" bis "+fmt(d.q2_upper_m)+" m","Q3 · > "+fmt(d.q2_upper_m)+" bis "+fmt(d.q3_upper_m)+" m","Q4 · > "+fmt(d.q3_upper_m)+" m"];
  };
  const overlapLabels=r=>r.ready&&finite(r.q1)&&finite(r.q2)?["0 m","Positiv · ≤ "+num(r.q1,2)+" m","> "+num(r.q1,2)+" bis "+num(r.q2,2)+" m","> "+num(r.q2,2)+" m"]:["0 m","Positiv · Tertil 1","Positiv · Tertil 2","Positiv · Tertil 3"];
  const note=(s,warn=false)=>`<p class="v2-note${warn?" warn":""}">${esc(s)}</p>`;
  const panel=(t,d,b)=>`<section class="panel v2-panel socio-panel"><h2>${esc(t)}</h2><p class="v2-panel-desc">${esc(d)}</p>${b}</section>`;
  const row=(l,v)=>`<div class="v2-metric-row"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`;
  const privacy=()=>note("„–“ = fehlende Angaben oder unterdrückte kleine Zellen/Restgruppen. D02 ist eine vorläufige interne Ausweisungsregel, keine Anonymisierung.");
  const methods=()=>note("Deskriptive, nicht unabhängige Personenpaare. Keine p-Werte, keine Kausalaussage. ERGM und MRQAP werden separat in AP 06 ausgewertet.");
  const basis=data=>note("Distanzbasis: importierte Büro-Modelldistanzen"+(data.distanceClasses?.[0]?.dataset_date?" (Stand "+data.distanceClasses[0].dataset_date+")":"")+". Keine neu validierten Fußwege. Die Quartile sind vorab für die Gesamtpopulation festgelegt; Filter ändern ihre Grenzen nicht.",true);
  const field=(key,label,opts,v)=>`<label class="v2-field"><span>${esc(label)}</span><select data-socio-control="${key}">${opts.map(([k,l])=>`<option value="${esc(k)}" ${k===v?"selected":""}>${esc(l)}</option>`).join("")}</select></label>`;
  function table(title,heads,rows){
    return `<div class="v2-table-wrap" tabindex="0" role="region" aria-label="${esc(title)}"><table class="v2-table socio-table"><caption class="sr-only">${esc(title)}</caption><thead><tr>${heads.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function exchangeTable(rows,label,title){
    return table(title,["Gruppe","Zulässige Paare","Kanten","Austauschquote","B3 gültig","Ø B3 (1–5)"],rows.map(r=>[label(r),num(r.pairs),num(r.edges),pct(r.exchangeRate),num(r.b3N),num(r.b3Mean,2)]));
  }
  function formatTable(rows,label,title){
    return table(title,["Gruppe","Kanten","B4 gültig","Spontan inkl. beides","Nur geplant"],rows.map(r=>[label(r),num(r.edges),num(r.b4N),pct(r.spontaneousShare),pct(r.plannedOnlyShare)]));
  }
  function bar(label,value,kind,metric){
    const f=metric==="b3Mean"?num(value,2):pct(value),width=metric==="b3Mean"?value/5:value;
    const valid=finite(value);
    return `<div class="socio-bar"><div class="v2-bar-label"><span>${esc(label)}</span><strong>${f}</strong></div><div class="v2-track" aria-hidden="true">${valid?`<span class="v2-fill socio-fill-${kind}" style="width:${Math.max(0,Math.min(1,width))*100}%"></span>`:""}</div></div>`;
  }
  function groupChart(groups,metric){
    return `<div class="socio-chart" role="group" aria-label="${metric==="b3Mean"?"Mittlere B3-Häufigkeit, Skala 0 bis 5":"Anteil, Skala 0 bis 100 Prozent"}"><div class="socio-chart-axis"><span>0</span><span>${metric==="b3Mean"?"5":"100 %"}</span></div>${groups.map(g=>`<div class="socio-chart-group"><strong>${esc(g.label)}</strong>${g.series.map(s=>bar(s.label,s.value,s.kind,metric)).join("")}</div>`).join("")}</div>`;
  }
  const choice=prefs=>field("metric","Darstellung",[["exchangeRate","Austauschquote"],["b3Mean","Ø B3-Häufigkeit"]],prefs.metric);
  const metricDescription=prefs=>prefs.metric==="b3Mean"?"B3-Mittelwert nur über Kanten mit beobachteter Häufigkeit; Skala 1–5.":"Kanten nach aktiver Netzregel / alle zulässigen Paare der jeweiligen Gruppe.";
  const classGroup=(rows,labels,prefs,split=false,offset=1)=>labels.map((label,i)=>({label,series:(split?[true,false]:[null]).map(s=>({label:s===true?"Fachgleich":s===false?"Fachfremd":prefs.metric==="b3Mean"?"Ø B3":"Austauschquote",kind:s===false?"external":"internal",value:rows.find(r=>r.class===i+offset&&(s===null||r.same===s))?.[prefs.metric]}))}));
  function coverageTable(summary){
    const labels={distance:"Distanzklasse (R4)",discipline:"Fachbeziehung (E2)",presence:"Gemeinsame Präsenztage (R8)",b3:"B3-Häufigkeit (K7)",b4:"B4-Zustandekommen (R6)",overlap:"Wegeüberschneidungsklasse (R5)"};
    return table("Datenabdeckung",["Merkmal","Gültig","Grundgesamtheit","Unbekannt"],Object.entries(summary.cov).map(([k,v])=>[labels[k],num(v.known),num(v.total),num(v.missing)]));
  }
  function distanceHtml(s,data,prefs,split){
    const labels=distanceLabels(data),rows=split?s.r4:s.distance,title=split?"R4 · Austausch nach Distanz und Fach":"Nähe und Austausch · Distanzklassen";
    const label=r=>labels[r.class-1]+(split?" · "+(r.same?"Fachgleich":"Fachfremd"):"");
    return panel(title,metricDescription(prefs),`<div class="socio-controls">${choice(prefs)}</div>${groupChart(classGroup(rows,labels,prefs,split),prefs.metric)}${exchangeTable(rows,label,title)}${basis(data)}${split?note("Paare ohne bekannte Fachzuordnung bleiben im Gesamtnetz, aber nicht in R4-Fachvergleichen. „Sonstiges“ wird intern je Fachzuordnung gemäß E2 getrennt behandelt."):""}`);
  }
  function buildingHtml(s,prefs){
    const groups=[true,false].map(inside=>({label:inside?"Gleiches Gebäude":"Verschiedene Gebäude",series:[true,false].map(same=>({label:same?"Fachgleich":"Fachfremd",kind:same?"internal":"external",value:s.buildings.find(r=>r.inside===inside&&r.same===same)?.[prefs.metric]}))}));
    return panel("Räumliche Nähe × Fachbeziehung","Deskriptiver Vergleich nach Gebäude und Fach; keine kontrollierte Interaktion.",`<div class="socio-controls">${choice(prefs)}</div>${groupChart(groups,prefs.metric)}${exchangeTable(s.buildings,r=>(r.inside?"Gleiches Gebäude":"Verschiedene Gebäude")+" · "+(r.same?"Fachgleich":"Fachfremd"),"Gebäude × Fachbeziehung")}${note("Unterschiedliche Gebäude sind nicht automatisch große Laufdistanz. Die Gruppen vergleichen räumliche Zugehörigkeit, nicht validierte Wege.")}`);
  }
  function crossHtml(a){
    const k=k11(a);
    const body=k.buildings.length&&k.disciplines.length?table("K11 Gebäude × Fach",["Gebäude",...k.disciplines],k.buildings.map((b,i)=>[buildingLabel(b),...k.rows[i].map(v=>num(v))])):note("Keine ausreichend großen Fach- und Gebäudegruppen in dieser Auswahl.");
    return panel("K11 · Gebäude × Fach","Personenzahlen im internen Forschungskontext. Keine Zeilen- oder Spaltensummen.",body+privacy());
  }
  function overlapPending(r){
    const detail=r.reason==="class_mismatch"?"Die importierten Überschneidungsklassen entsprechen nicht den festen Tertilgrenzen.":r.reason==="model_pending"?"Es liegt noch kein freigegebenes, vollständig segmentiertes Wegenetz vor.":r.reason==="version_pending"?"Die Paarwerte sind noch nicht eindeutig einer validierten Modellversion zugeordnet.":"Die vollständigen, wissenschaftlich freigegebenen R3-Paarwerte fehlen.";
    return panel("R3 / R5 · Wegeüberschneidung","Noch keine wissenschaftliche Auswertung verfügbar.",`<div class="socio-pending" data-socio-overlap="pending"><strong>Datenbasis ausstehend</strong><p>${esc(detail)} Die 0-m-Klasse wird nicht mit fehlenden Werten aufgefüllt.</p><a class="text-link" href="#spatial">Zum Bereich Spatial Network / Wegenetz</a></div>${note("Das vorläufige Eingangsmodell aus AP 04 darf nicht als vollständiger Wegabschnittsgraph verwendet werden.",true)}`);
  }
  function overlapHtml(s,r,prefs){
    if(!r.ready)return overlapPending(r);
    const labels=overlapLabels(r);
    return panel("R5 · Austausch nach Wegeüberschneidung",metricDescription(prefs),`<div data-socio-overlap="available"><div class="socio-controls">${choice(prefs)}</div>${groupChart(classGroup(s.r5,labels,prefs,false,0),prefs.metric)}${exchangeTable(s.r5,x=>labels[x.class],"R5 · Überschneidungsklassen")}${note("0 m und feste Tertile der positiven Überschneidungen über die vollständige Population (D09). Modellreferenz: "+r.modelVersion+".")}</div>`);
  }
  function presenceHtml(s,prefs){
    const labels=Array.from({length:6},(_,i)=>i+" gemeinsame Tage");
    return panel("Gemeinsame Präsenztage und Austausch","Explorative Ergänzung zu R8. Berichtete Wochenpräsenz, keine beobachteten Begegnungen.",`<div class="socio-controls">${choice(prefs)}</div>${groupChart(classGroup(s.presence,labels,prefs,false,0),prefs.metric)}${exchangeTable(s.presence,r=>labels[r.class],"Austausch je gemeinsamen Präsenztagen")}${note("Unbekannte Präsenz wird ausgeschlossen, nicht als 0 Tage behandelt. Gemäß E10 ist vor der R-Modellierung der Zusammenhang mit der Wegeüberschneidung zu prüfen.")}`);
  }
  function formatHtml(s,data,r){
    const labels=distanceLabels(data),groups=rows=>rows.map((x,i)=>({label:labels[i],series:[{label:"Spontan inkl. beides (S+B)",kind:"internal",value:x.spontaneousShare},{label:"Nur geplant (G)",kind:"external",value:x.plannedOnlyShare}]}));
    const dist=panel("R6 · Spontaner Austausch nach Distanz","Anteil an vorhandenen Kontakten mit gültigem B4, nicht an allen möglichen Paaren.",`<div data-socio-r6="distance">${groupChart(groups(s.r6distance),"share")}${formatTable(s.r6distance,x=>labels[x.class-1],"R6 · Distanzklassen")}</div>${basis(data)}${note("E4: widersprüchliche spontane/geplante Nennungen werden als beides kodiert. S+B ist der vereinbarte Spontananteil; G ist ausschließlich geplant. B4 erlaubt keine Aussage über Nichtkontakte.")}`);
    const ol=overlapLabels(r);
    const overlap=r.ready?panel("R6 · Spontaner Austausch nach Wegeüberschneidung","Gültige B4-Angaben je Überschneidungsklasse.",formatTable(s.r6overlap,x=>ol[x.class],"R6 · Wegeklassen")):panel("R6 · Spontaner Austausch nach Wegeüberschneidung","Wegeklassenauswertung ausstehend.",note("R3 und R5 sind noch nicht verfügbar. Fehlende Wegedaten werden nicht als 0 m klassifiziert.",true));
    return dist+overlap;
  }
  function hypothesisHeader(id,title,text,status){
    return `<section class="panel socio-hyp-header"><div class="eyebrow">${id} | Research Hypothesis</div><h2>${esc(title)}</h2><p>${esc(text)}</p><span class="socio-hyp-status">${esc(status)}</span></section>`;
  }
  function hypothesisHtml(id,a,s,data,r,prefs){
    if(id==="h01"){
      return hypothesisHeader("H01","Funktionale Wegeüberschneidung","Je höher die Wegeüberschneidung, desto höher die Wahrscheinlichkeit und Intensität fachlichen Austauschs.",r.ready?"Deskriptiv auswertbar · Modell ausstehend":"Datengrundlage ausstehend")+
        overlapHtml(s,r,prefs)+panel("K7 · Austauschhäufigkeit als Referenz","B3 der aktuell ausgewählten Kanten, unabhängig von Wegeklassen.",`<div class="v2-metric-list">${row("Gültige B3-Werte",num(s.overall.b3N))}${row("Mittlere Häufigkeit (1–5)",num(s.overall.b3Mean,2))}</div>${note("Dies ist kein H01-Ergebnis ohne Zuordnung der Wegeüberschneidungen.")}`)+
        panel("Modellprüfung · AP 06","Vereinbarter inferenzieller Test",note("ERGM: Effekt der Wegeüberschneidung bei gleicher Gehdistanz und weiteren Modelltermen; MRQAP als Kontrollmodell. B3-Häufigkeit wird beschreibend, nicht als binäre ERGM-Zielvariable ausgewertet."));
    }
    if(id==="h02"){
      const c=s.contrast;
      return hypothesisHeader("H02","Fachübergreifende Näheeffekte","Räumliche Nähe steht bei fachfremden Personenpaaren stärker mit Austausch in Zusammenhang als bei fachgleichen Paaren.","Deskriptive Auswertung · Modell ausstehend")+
        distanceHtml(s,data,prefs,true)+buildingHtml(s,prefs)+
        panel("Deskriptiver Gebäudekontrast","Differenz der Austauschquoten im selben gegenüber verschiedenen Gebäuden. Nur ergänzende Beschreibung, kein Modellinteraktionseffekt.",`<div class="v2-metric-list">${row("Fachgleich: innen − außen",pp(c?.internal))}${row("Fachfremd: innen − außen",pp(c?.external))}${row("Differenz dieser Differenzen",pp(c?.difference))}</div>${note(c?"Alle vier Vergleichszellen sind intern ausweisbar. Der Kontrast ist unadjustiert.":"Nicht alle vier Vergleichszellen sind ausreichend besetzt oder ausweisbar. Keine Differenz aus unterdrückten Zellen berechnet.",!c)}`)+crossHtml(a)+
        panel("Modellprüfung · AP 06","Vereinbarter inferenzieller Test",note("Gebäude × Fach und Wegeüberschneidung × Fach: marginale Effekte und zweite Differenz im R-Modell. Ausreichende fachfremde Paare im selben Gebäude sind eine wichtige Voraussetzung. Ein deskriptives Muster bestätigt H02 noch nicht."));
    }
    return hypothesisHeader("H03","Spontaner gegenüber geplantem Austausch","Mit wachsender räumlicher Distanz soll spontaner Austausch stärker abnehmen als geplanter Austausch.","Ausschließlich deskriptiv gemäß Methodenbeschluss")+formatHtml(s,data,r)+panel("Interpretationsgrenze","Keine inferenzielle Hypothesenentscheidung",note("R6 beschreibt die Zusammensetzung bereits bestehender Kontakte. Ohne B4 bei Nichtkontakten kann daraus kein Unterschied in der Entstehungswahrscheinlichkeit spontaner und geplanter Beziehungen abgeleitet werden. Keine Signifikanz- oder Bestätigungsampel."));
  }
  function mount(host,a,data,page,prefs={}){
    const hypothesis=page==="hypotheses",tabKey=hypothesis?"hypothesis":"socio";
    const local=Object.assign(prefs,{metric:"exchangeRate",socio:"distance",hypothesis:"h01",...prefs});
    const tabs=hypothesis?[["h01","H01 · Wegeüberschneidung"],["h02","H02 · Fachübergreifende Nähe"],["h03","H03 · Austauschformat"]]:[["distance","Nähe & Austausch"],["building","Gebäude × Fach"],["presence","Präsenz & Austausch"],["overlap","Wegeüberschneidung"],["format","Spontan & geplant"]];
    const s=describe(a),r=overlapReadiness(data),context=a.population;
    host.innerHTML=`<div data-socio-page="${esc(page)}"><p class="v2-scope">Aktiver Analysekontext: ${num(context.persons)} Personen · ${num(context.eligiblePairs)} zulässige Paare · ${num(s.overall.edges)} Kanten (aktive Netzregel). Deskriptive Auswertung.</p><div class="panel social-tabbar" role="group" aria-label="${hypothesis?"Hypothesen":"Sozial-räumliche Analysebereiche"}">${tabs.map(([k,l])=>`<button class="btn" type="button" data-socio-tab="${k}" aria-pressed="${local[tabKey]===k}">${esc(l)}</button>`).join("")}</div><div data-socio-content></div></div>`;
    const scope=host.querySelector("[data-socio-page]"),content=scope.querySelector("[data-socio-content]");
    function render(){
      const tab=local[tabKey];
      scope.querySelectorAll("[data-socio-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.socioTab===tab)));
      let html=hypothesis?hypothesisHtml(tab,a,s,data,r,local):
        tab==="building"?buildingHtml(s,local)+crossHtml(a):tab==="presence"?presenceHtml(s,local):tab==="overlap"?overlapHtml(s,r,local):tab==="format"?formatHtml(s,data,r):distanceHtml(s,data,local,false)+distanceHtml(s,data,local,true);
      const filterNote=a.settings.exchangeModes?.length?note("Aktiver B4-Filter: R6-Anteile sind durch die Auswahl der Austauschform bedingt und für einen unverzerrten H03-Vergleich nicht geeignet.",true):"";
      const otherEdgeFilters=a.settings.topics?.length||a.settings.media?.length||a.settings.knownBefore?.length||a.settings.tieStrengths?.length||a.settings.frequencyMin!=null||a.settings.frequencyMax!=null;
      content.innerHTML=filterNote+(otherEdgeFilters?note("Aktive Austauschfilter verändern die gezählten Kanten, nicht die möglichen Paare. Die Ergebnisse beziehen sich auf die ausgewählte Beziehungsdefinition.",true):"")+html+panel("Datenabdeckung","Gültige Angaben im aktiven Kontext, soweit nach D02 ausweisbar.",coverageTable(s))+privacy()+methods();
    }
    scope.addEventListener("click",e=>{const b=e.target.closest("[data-socio-tab]");if(!b)return;local[tabKey]=b.dataset.socioTab;render();});
    scope.addEventListener("change",e=>{if(e.target.dataset.socioControl==="metric"&&["exchangeRate","b3Mean"].includes(e.target.value)){const idx=[...content.querySelectorAll('[data-socio-control="metric"]')].indexOf(e.target);local.metric=e.target.value;render();content.querySelectorAll('[data-socio-control="metric"]')[Math.max(0,idx)]?.focus();}});
    render();
  }
  return Object.freeze({VERSION,describe,overlapReadiness,k11,distanceLabels,overlapLabels,mount});
}
const api=createSocioSpatialAnalytics();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsSocio=api;
})(typeof globalThis!=='undefined'?globalThis:this);
