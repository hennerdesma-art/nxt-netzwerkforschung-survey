/* V3 AP07 | Scientific release gates. No synthetic results, no real records. */
(function(root){
"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function gateOverlap(data,socio){
 const ready=socio.overlapReadiness(data);
 if(!ready.ready){
   // Even partially populated or unversioned future values may not leak into
   // R3, R5, filters or a research export. The source tables are not modified.
   for(const p of data.pairs){p.path_overlap_m=null;p.path_overlap_per_100m=null;p.path_overlap_class=null;}
 }
 return ready;
}
function interactionSupport(data,engine,settings={}){
 const ids=data.persons.filter(p=>typeof p.discipline_key==="string"&&p.discipline_key.trim()&&typeof p.status_group==="string"&&p.status_group.trim()&&typeof p.building==="string"&&p.building.trim()&&Number.isInteger(p.presence_day_count)&&p.presence_day_count>=0&&p.presence_day_count<=5).map(p=>p.person_id);
 if(ids.length<6)return {ready:false,reason:"population"};
 const s=engine.select(data,{...settings,personIds:ids}),total=ids.length*(ids.length-1)/2;
 if(s.eligiblePairs.length!==total||s.eligiblePairs.some(p=>!finite(p.distance_m)||p.distance_m<0||typeof p.same_building!=="boolean"||typeof p.same_discipline!=="boolean"||!Number.isInteger(p.common_presence_days)||p.common_presence_days<0||p.common_presence_days>5))return {ready:false,reason:"covariates"};
 const edgeSet=new Set(s.edges.map(p=>[p.person_a_id,p.person_b_id].sort().join("|")));
 for(const b of [true,false])for(const f of [true,false]){
   const ps=s.eligiblePairs.filter(p=>p.same_building===b&&p.same_discipline===f),subjects=new Set(ps.flatMap(p=>[p.person_a_id,p.person_b_id])),e=ps.filter(p=>edgeSet.has([p.person_a_id,p.person_b_id].sort().join("|"))).length;
   if(ps.length<6||subjects.size<3||e<3||ps.length-e<3)return {ready:false,reason:"insufficient_support"};
 }
 return {ready:true,reason:"r_review_required"};
}
function statusHtml(data,engine,socio){
 const overlap=socio.overlapReadiness(data),variants=[["Standard · Oder-Regel",{rule:"or"}],["Und-Regel",{rule:"and"}],["Ohne reine Selbstverwaltung",{rule:"or",excludePureSv:true}]],rows=variants.map(([label,opts])=>[label,interactionSupport(data,engine,opts)]);
 const row=(k,v)=>`<div class="v2-metric-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
 return `<section class="panel v2-panel v3-science-gates" data-science-gates><h2>Wissenschaftliche Auswertungsfreigabe</h2><p class="v2-panel-desc">Gesamtbestand · Vorprüfung der Modellvoraussetzungen, keine Schätzung und keine Hypothesenentscheidung.</p><div class="v2-grid"><div><h3>H01 · Wegeüberschneidung</h3>${row("Vollständig validierte R3-Paarwerte",overlap.ready?"Vorhanden · Modellprüfung nötig":"Ausstehend")}</div><div><h3>H02 · Interaktion Gebäude × Fach</h3>${rows.map(([k,v])=>row(k,v.ready?"Zellbesetzung ausreichend · R-Prüfung nötig":v.reason==="insufficient_support"?"Nicht ausreichend besetzt":"Datengrundlage nicht ausreichend")).join("")}</div></div><p class="v2-note">Die Vorprüfung entspricht der geplanten vollständigen Teilpopulation und der Mindestbesetzung aus dem R-Skript. Rang, Konvergenz, Modellgüte und fachliche Methodenfreigabe sind zusätzlich erforderlich. H03 bleibt deskriptiv. Keine Auswahl des günstigsten Robustheitslaufs nach Ergebnis.</p></section>`;
}
const api=Object.freeze({gateOverlap,interactionSupport,statusHtml});
if(typeof module==="object"&&module.exports)module.exports=api;else root.NXTAnalyticsScience=api;
})(typeof globalThis!=="undefined"?globalThis:this);
