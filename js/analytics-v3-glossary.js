/* V3 AP06 | Scientific reading guide, consistent with the V2 engine. */
(function(root){
"use strict";
const entries={
 N:["Population","Abgeschlossene, eingewilligte Interviews in der aktiven Personenauswahl.","Wer geht in die Berechnung ein?","Personenfilter verändern die Population."],
 P:["Zulässige Paare","Ungeordnete verschiedene Personenpaare nach Paarfiltern; ohne Filter n(n−1)/2.","Nenner für Dichte und Austauschquoten.","Ausgeschlossene Paare sind nicht fehlende Kanten."],
 K2:["Ungerichtete Kanten","Anzahl aktiver Beziehungen nach Oder- bzw. Und-Regel und Kantenfiltern.","Umfang des fachlichen Austauschs.","Jedes ungeordnete Paar höchstens einmal."],
 K3:["Dichte","K2 / Anzahl zulässiger möglicher Paare.","Wie viel des möglichen Netzwerks ist verbunden?","0–100 %, ohne zulässige Paare nicht definiert."],
 K4:["Bestätigungsquote","Gegenseitig genannte Beziehungen / mindestens einseitig genannte Beziehungen bei gleichen Filtern.","Übereinstimmung der beiden Nennungsrichtungen.","Nenner bleibt Oder-Netz auch im Und-Modus."],
 K6:["Degree","Anzahl aktiver ungerichteter Nachbarn je Person.","Direkte Einbindung, nicht Einfluss oder Leistung.","Verteilung einschließlich Isolierter; abhängig vom Teilnetz."],
 K7:["Austauschhäufigkeit","B3 je Kante, Mittelwert der gültigen Nennungen (Robustheit: Maximum).","Stärke der beobachteten Kontakte.","Skala 1–5; fehlend ≠ 0, nur gültige Gewichte."],
 K8:["Fachübergreifender Anteil","Fachfremde Kanten / Kanten mit bekanntem Fach an beiden Enden.","Deskriptive fachliche Durchmischung.","Sonstiges rechnerisch je Person eine eigene Kategorie; kein Vergleich zur Zufallserwartung."],
 K9:["Newman-Assortativität","r=(Spur(e)−Σaᵢ²)/(1−Σaᵢ²), wobei e die normierte symmetrische Mischungsmatrix ist.","Homophilie relativ zur erwarteten Verteilung der Kantenenden.","r>0 gleichartige Kontakte häufiger als erwartet; r<0 häufiger gemischt; r≈0 keine assortative Abweichung. Bei nur einer Kategorie nicht definiert."],
 K10:["E-I-Index","(Fachfremde−fachgleiche Kanten) / alle fachlich klassifizierbaren Kanten.","Richtung der fachlichen Mischung; Vergleich mit 1.000 festen Label-Permutationen.","−1 nur intern, +1 nur extern; keine kausale Aussage."],
 K11:["Gebäude × Fach","Personenzahl je Kombination von Gebäude und angezeigter Fachgruppe.","Räumliche Konzentration von Fachgruppen.","Kleine Zellen und Restgruppen schützen; keine Identifizierung."],
 K12:["Transitivität","3 × Dreiecke / verbundene Zweierketten.","Tendenz zur Schließung von Dreiecken.","0–100 %; kein Nenner bei fehlenden Zweierketten."],
 K13:["Degree-Zentralisierung","Σ(max Degree−Degreeᵢ) / ((n−1)(n−2)).","Konzentration direkter Kontakte im Gesamtnetz.","1 entspricht idealisiertem Sternnetz; keine einzelne Zentralität."],
 K14:["Komponenten","Anzahl verbundener Teilnetze einschließlich isolierter Knoten.","Zusammenhang und Fragmentierung.","Ein isolierter Knoten hat keine aktive Kante."],
 K15:["Pfadlänge","Mittlere ungewichtete kürzeste Pfadlänge erreichbarer Paare; Durchmesser in größter Komponente.","Erreichbarkeit über soziale Kontakte.","Einheit Schritte, nicht Meter; nicht erreichbare Paare separat."],
 K16:["Betweenness","Normierter Anteil kürzester sozialer Pfade zwischen anderen Knoten, die durch einen Knoten verlaufen.","Potenzielle Vermittlungspositionen.","Nur Verteilung, keine personenbezogene Rangliste; kein Nachweis realer Vermittlung."],
 K17:["Stärke","Summe beobachteter B3-Kantengewichte je Knoten.","Gewichtete Einbindung.","Unvollständige Gewichtsabdeckung beachten; fehlendes B3 nicht nullsetzen."],
 K18:["Louvain-Cluster","Gewichtete ungerichtete Communities und Modularität; ARI und gradtreue Zufallsnetze in R.","Prüfung möglicher Gruppenstruktur.","Nur importiertes, zum Datenstand passendes R-Ergebnis; fehlende Gewichte nur im gewichteten Modell ausgeschlossen."],
 K19:["Broker","Gould-Fernandez-Rollen benötigen gerichtete Definitionen.","Potenzielle Vermittlung zwischen Gruppen.","Methodenentscheidung ausstehend; keine Kennzahl vortäuschen."],
 R1:["Büro-Modelldistanz","Importierte Distanzmatrix; Verteilung aller zulässigen Paare und aktiver Kanten.","Deskriptive räumliche Trennung.","Meter aus der Matrix, nicht neu gemessene Fußwege; 0 nur bei bekanntem gemeinsamen Büro."],
 R2:["Gleicher Ort","Anteil gleicher Gebäude, Büros bzw. physischer Etagen unter Paaren mit bekannter Zuordnung.","Räumliche Ko-Lokation.","Gleiche Etage erfordert dasselbe Gebäude; unbekannt bleibt unbekannt."],
 R3:["Wegeüberschneidung","Summe eindeutiger gemeinsamer Wegabschnitte der beiden definierten Zonen (E9).","Gemeinsame potenzielle Bewegungsräume.","Nur validiertes vollständiges segmentiertes Wegenetz und geprüfte Zuordnungen; unbekannt ≠ 0 m."],
 R4:["Austausch je Distanzklasse","Aktive Kanten / alle zulässigen Paare der festen Distanzklasse, getrennt fachgleich/fachfremd; gültige B3 separat.","Deskriptiver Vergleich räumlicher und fachlicher Nähe.","Feste Quartilgrenzen des Vollbestands; keine Kausalwirkung."],
 R5:["Austausch je Überschneidungsklasse","Aktive Kanten / zulässige Paare mit 0 bzw. niedriger, mittlerer, hoher Überschneidung (Tertile positiver Werte).","Deskriptiver Vergleich nach gemeinsamer Wegstrecke.","Bis zur Wegevalidierung gesperrt."],
 R6:["Spontane Kontakte","B4 spontan oder beides / aktive Kanten mit gültigem B4.","Vergleich berichteter Entstehungsweisen nach Distanz/Überschneidung.","Beides zählt für spontan; fehlendes B4 nicht im Nenner."],
 R7:["Genutzte Orte","Nennungen aus C2, C6, C7, C8 je Ort; unterschiedliche Nennende gesondert.","Geteilte Infrastruktur und berichtete Begegnungsorte.","Mehrfachnennungen möglich; kein Nachweis tatsächlicher Treffen."],
 R8:["Präsenztage","Angegebene C3-Tage je Person und Schnittmenge der Wochentage je Paar.","Potenziell zeitliche Ko-Präsenz.","Keine Anwesenheitsmessung oder Uhrzeit; fehlende Angaben nicht 0."]
};
const filterHelp={
 buildings:"Population · Beide Personen müssen zu ausgewählten Gebäuden gehören.",
 disciplines:"Population · Kodierte Fachgruppen. Sonstige Fachzuordnungen bleiben rechnerisch individuell.",
 statusGroups:"Population · Kodierte Mitarbeiter-/Statusgruppen; beide Personen müssen zur Auswahl gehören.",
 ageGroups:"Population · Altersgruppen 1–5 statt konkreter Altersangaben.",
 floors:"Population · Bekannte physische Etage. Fehlende Angaben bleiben unbekannt.",
 presenceDay:"Population · Berichteter C3-Präsenztag, keine Echtzeit-Anwesenheit.",
 encounterPlaces:"Population · Nur aufgelöste C8-Orte mit ausreichend vielen unterschiedlichen Nennenden; keine tatsächliche Begegnung.",
 sameRoom:"Paare · Nur Paare mit bekannter Bürogleichheit oder -verschiedenheit; ändert den Nenner.",
 sameBuilding:"Paare · Beide Bürogebäude müssen bekannt sein.",
 sameFloor:"Paare · Gleiche physische Etage erfordert dasselbe Gebäude; unbekannte Fälle ausgeschlossen.",
 sameDiscipline:"Paare · Fachgleich/fachfremd gemäß methodischer E2-Kodierung; fehlendes Fach ausgeschlossen.",
 distanceClasses:"Paare · Feste Quartilgrenzen der importierten Matrix; keine Neuberechnung durch Filter.",
 distanceMin:"Paare · Untere inklusive Grenze bekannter Büro-Modelldistanzen in Metern.",
 distanceMax:"Paare · Obere inklusive Grenze bekannter Büro-Modelldistanzen in Metern.",
 commonPresenceDays:"Paare · Schnittmenge berichteter Wochentage 0–5; unbekannt ist nicht 0.",
 overlapClasses:"Paare · 0 m und feste Tertile positiver Überschneidungen; erst nach Wegevalidierung verfügbar.",
 topics:"Kanten · B2 Forschung, Lehre, Selbstverwaltung; mögliche Paare bleiben unverändert.",
 topicMatch:"Kanten · Mindestens ein oder alle ausgewählten B2-Themen müssen enthalten sein.",
 frequencyMin:"Kanten · Untergrenze des gültigen B3-Gewichts; fehlende Werte ausgeschlossen.",
 frequencyMax:"Kanten · Obergrenze des gültigen B3-Gewichts; fehlende Werte ausgeschlossen.",
 exchangeModes:"Kanten · Berichtetes spontanes, geplantes oder gemischtes Zustandekommen (B4).",
 media:"Kanten · Persönlicher, digitaler oder gemischter Austausch (B5).",
 knownBefore:"Kanten · B6 vor NXT bekannt; widersprüchliche Nennungen bleiben eigene Kategorie.",
 tieStrengths:"Kanten · Schwach/stark nach B3-Schwelle; unbekannte Häufigkeit separat.",
 strongThreshold:"Kanten · B3 ≥ Schwelle gilt als stark; darunter schwach. Keine Aussage über Beziehungsqualität.",
 rule:"Kanten · Oder: mindestens eine Nennung. Und: gegenseitige Nennung. Nenner bleibt gleich."
};
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function detail(id){const e=entries[id];if(!e)return "";return `<details class="v3-metric-definition" data-metric-definition="${esc(id)}"><summary>Definition & Interpretation</summary><dl><dt>Berechnung</dt><dd>${esc(e[1])}</dd><dt>Nutzen</dt><dd>${esc(e[2])}</dd><dt>Beachten</dt><dd>${esc(e[3])}</dd></dl></details>`;}
function glossary(ids=Object.keys(entries)){return `<div class="v3-glossary">${ids.filter(id=>entries[id]).map(id=>`<article><h3>${esc(id)} · ${esc(entries[id][0])}</h3>${detail(id)}</article>`).join("")}</div>`;}
function subgroup(data,a,engine,status){
 if(!status)return a;
 const ids=a.persons.filter(p=>p.status_group===status).map(p=>p.person_id),n=a.persons.length;
 // An empty ID array means 'all' to the core engine: never pass an empty subgroup.
 if(ids.length<3||(n-ids.length>0&&n-ids.length<3))return null;
 const sub=engine.analyze(data,{...a.settings,personIds:ids,permutations:true});
 if(sub.population.persons!==ids.length)return null;
 return sub;
}
const api=Object.freeze({entries:Object.freeze(entries),filterHelp:Object.freeze(filterHelp),detail,glossary,subgroup});
if(typeof module==="object"&&module.exports)module.exports=api;else root.NXTAnalyticsGlossary=api;
})(typeof globalThis!=="undefined"?globalThis:this);
