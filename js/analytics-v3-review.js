/* V3 AP08 | Live structural validation; does not replace human source review. */
(function(root){
"use strict";
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const safe=(n,total)=>total>=3&&(n===0||n>=3)&&(total-n===0||total-n>=3)?String(n):"–";
const key=(a,b)=>[a,b].sort().join("|");
function inspect(data){
 const p=data.persons||[],q=data.pairs||[],loc=data.places||[],ids=new Set(p.map(x=>x.person_id)),pairs=new Set(q.map(x=>key(x.person_a_id,x.person_b_id))),expected=p.length*(p.length-1)/2;
 const checks=[
 ["Pseudonyme eindeutig",ids.size===p.length&&p.every(x=>x.person_id===x.person_code&&/^P[0-9]{1,10}$/.test(x.person_id))],
 ["Alle ungeordneten Personenpaare",q.length===expected&&pairs.size===expected&&q.every(x=>x.person_a_id!==x.person_b_id&&ids.has(x.person_a_id)&&ids.has(x.person_b_id))],
 ["Distanzwerte vollständig und nicht negativ",q.every(x=>finite(x.distance_m)&&x.distance_m>=0)],
 ["Gleiches Büro hat 0 m",q.every(x=>x.same_room!==true||x.distance_m===0)],
 ["Gleiche Etage nur im selben Gebäude",q.every(x=>x.same_floor!==true||x.same_building===true)],
 ["Und-Netz ist Teilmenge des Oder-Netzes",q.every(x=>x.tie_and!==true||x.tie_or===true)]
 ];
 const targets=loc.filter(x=>["C2","C5","C6","C7"].includes(x.source_question));
 const gaps=[
 ["Fehlende Fachzuordnung",p.filter(x=>x.discipline_key==null).length,p.length],
 ["Fehlende Etagenzuordnung",p.filter(x=>x.floor==null).length,p.length],
 ["Fehlende Präsenztage",p.filter(x=>!Array.isArray(x.presence_days)).length,p.length],
 ["Fehlender Ankunftsort",p.filter(x=>x.arrival_place==null).length,p.length],
 ["Widersprüchliche B6-Angaben",q.filter(x=>x.known_before_nxt==="conflict").length,q.length],
 ["Ungeklärte Routenzielnennungen",targets.filter(x=>x.label_unresolved||!x.place_key).length,targets.length]
 ];
 return {checks,gaps,allPassed:checks.every(([,ok])=>ok)};
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function html(data){
 const r=inspect(data),row=(k,v)=>`<div class="v2-metric-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
 return `<section class="panel v2-panel v3-review" data-v3-review><h2>AP 08 · Abnahme & Datenvalidierung</h2><p class="v2-panel-desc">Automatische Strukturprüfung am aktuell geladenen Gesamtbestand. Kein Ersatz für die Kontrolle der Interviewquellen.</p><div class="v2-grid"><div><h3>Technische Konsistenz</h3>${r.checks.map(([k,ok])=>row(k,ok?"Bestanden":"Prüfbedarf")).join("")}</div><div><h3>Offene Zuordnungen</h3>${r.gaps.map(([k,n,t])=>row(k,safe(n,t))).join("")}</div></div><h3>Fachliche Abnahme · Henner + Geo</h3><div class="v2-metric-list">${row("Interviews und ursprüngliche Zuordnungen","Manuell bestätigen")}${row("Raum-, Etagen- und Distanzmodell","Manuell bestätigen")}${row("Wegsegmente und Routenziele","Geprüften Stand freigeben")}${row("Modellannahmen und Ergebnisinterpretation","Fachlich bestätigen")}${row("Anonymität / Veröffentlichungsfreigabe","Separat prüfen")}</div><p class="v2-note">– = nicht ausgewiesen (Mindestgröße und Restgruppen). Prüfstatus bezieht sich nur auf die angezeigten automatischen Regeln; kein automatisches Gütesiegel, keine Änderung an den Rohdaten.</p></section>`;
}
const api=Object.freeze({inspect,html});if(typeof module==="object"&&module.exports)module.exports=api;else root.NXTAnalyticsReview=api;
})(typeof globalThis!=="undefined"?globalThis:this);
