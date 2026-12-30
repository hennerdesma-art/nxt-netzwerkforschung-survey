/* V3 · research path. No network calls, persistence or external AI service here. */
(function(root){
  'use strict';
  const H=root.NXTHypotheses;
  const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const f=(x,n=3)=>Number.isFinite(x)?x.toLocaleString('de-DE',{minimumFractionDigits:n,maximumFractionDigits:n}):'–';
  const pct=x=>x==null?'–':f(100*x,2)+' %';
  const prob=x=>x<.001?'&lt; 0,001':f(x);
  const title=(n,t)=>`<h3><span class="hp-step">${n}</span>${t}</h3>`;
  const table=(caption,cols,rows)=>`<div class="hp-scroll" tabindex="0" role="region" aria-label="${caption}"><table><caption>${caption}</caption><thead><tr>${cols.map(c=>'<th scope="col">'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(a=>'<tr>'+a.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const bar=(label,value,info,k=0)=>`<div class="hp-bar"><span>${label}</span><div aria-hidden="true"><i class="hp-c${k}" style="width:${100*(value||0)}%"></i></div><b>${info}</b></div>`;
  const term=e=>({'edgecov.J':'Jaccard A','edgecov.B':'Gleiches Gebäude','edgecov.JF':'J × Fachunterschied',edges:'Kanten'}[e.key]);
  const band=b=>f(b.lo,2)+(b.end?' bis ':' bis unter ')+f(b.hi,2);
  const button=(key,text,extra='')=>`<button type="button" class="btn btn-light" data-hp-action="${key}" ${extra}>${text}</button>`;
  const interval=e=>e.interval?f(e.interval[0])+' ['+f(e.interval[1])+' – '+f(e.interval[2])+']':'–';
  const fields=[['model','Modellbefund und Tabellenverweis'],['visual','Visueller Befund, Gruppierung und Abbildung'],['ai','KI-Befund, Fallzahl, Gegenbeispiel und alternative Erklärung'],['source','KI-Modell, Eingabe und Prüfung an der Ausgangsmatrix'],['team','Gemeinsame Einordnung und Unsicherheit']];
  const finals=[['author','Bearbeitet von und Datum'],['answer','Gemeinsame Antwort auf die Forschungsfrage'],['open','Offene Punkte und Zuständigkeit']];
  const note=(id,label,state)=>`<label>${label}<textarea maxlength="1600" rows="3" data-hp-note="${id}">${esc(state.notes[id])}</textarea></label>`;
  function basis(s,a){
    const cards=[[s.n,'Beschäftigte'],[s.dyads,'Mögliche Paare'],[s.b1,'B1 · Austausch'],[s.edges+' / '+s.observed,'B3 · regelmäßig'],[s.missing,'B3 · unbekannt'],[pct(H.ratio(s.edges,s.observed)),'Dichte bei bekanntem Status']];
    return `<div class="hp-stats">${cards.map(([n,t])=>`<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>
      <details class="hp-method"><summary>Rechenweg und Netzwerke vergleichen</summary>
      <div class="hp-grid"><div><h4>Welche Paare zählen?</h4>
      <p>${s.n} × ${s.n-1} ÷ 2 = ${s.dyads} ungerichtete Paare. Wir zählen jede Beziehung einmal. Bei B1 genügt eine Nennung. Selbstbeziehungen entfallen.</p>
      <p>Ab einem ungerundeten Mittel von 3 gilt der Austausch als regelmäßig. Eine gültige Antwort genügt. Beispiel mit zwei Antworten: (2 + 3) ÷ 2 = 2,5. Dieses Paar bleibt nur im B1-Netz.</p>
      <p>${s.observed-s.edges} Paare haben Status 0. Bei Nennung ohne Häufigkeit bleibt B3 unbekannt. Dichte = ${s.edges} ÷ ${s.observed} = ${pct(H.ratio(s.edges,s.observed))}.</p></div>
      <div><h4>Wie messen wir Überschneidung?</h4><p>Jaccard A = gemeinsame Orte ÷ alle von mindestens einer Person genutzten Orte. Jede Kategorie einschließlich Büro zählt einmal. Nur beidseitig bekannte Kategorien gehen ein. Eine leere Vereinigung ist undefiniert.</p>
      <p>Teilen zwei Personen Büroetage und Mensa, nutzen aber jeweils einen anderen dritten Ort, ergibt sich 2 ÷ 4 = 0,50. Die Messung erfasst weder zeitgleiche Anwesenheit noch die Richtung eines Einflusses.</p>
      <p>Die Stichprobe umfasst teilnehmende wissenschaftliche Mitarbeitende, Professor:innen und Fakultätsmitarbeitende. Nichtteilnehmende liegen außerhalb des Netzwerks.</p></div></div>
      <div class="hp-grid">${['B1 · jede Nennung','B3 · regelmäßiger Austausch'].map((t,i)=>network(t,i,s.n,a.rows)).join('')}</div>
      <p>Identische Positionen für beide Netzwerke, jeder Punkt steht für eine Person. Linien zeigen bekannte Beziehungen. Unbekannte B3-Paare sind im rechten Netz ausgelassen. Die Position bildet keine räumliche Distanz ab.</p></details>`;
  }
  function network(name,index,n,rows){
    const p=Array.from({length:n},(_,i)=>[160+125*Math.cos(i*2*Math.PI/n),145+125*Math.sin(i*2*Math.PI/n)]);
    const edges=rows.filter(r=>index?r.Y===1:r.Y1);
    const lines=edges.map(r=>'M'+p[r.i].join(' ')+'L'+p[r.j].join(' ')).join('');
    return `<figure><figcaption>${name} · ${edges.length} Kanten</figcaption><svg viewBox="0 0 320 290" role="img" aria-label="${name} · ${n} Knoten, ${edges.length} Kanten"><path d="${lines}" stroke="#367283" stroke-width=".75" stroke-opacity=".35" fill="none"/>${p.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.3" fill="#00686d"/>`).join('')}</svg></figure>`;
  }
  function distribution(m,a,parts){
    const form=m.id==='H3',groups=H.bands(a,m.id,parts);
    const info=form?'Spontan oder beides ÷ alle Beziehungen mit bekannter Austauschform.':'Regelmäßige Beziehungen ÷ Paare mit bekanntem B3-Status.';
    return `<div class="hp-line"><h4>${form?'Anteil mit spontanem Austausch':'Anteil regelmäßiger Beziehungen'} nach Jaccard A</h4>
      <label>Bereiche <select data-hp-parts>${[3,4,5].map(i=>`<option ${i===parts?'selected':''}>${i}</option>`).join('')}</select></label></div>
      <p>${info} Die Balken reichen von 0 bis 100 %.</p>
      ${groups.map(b=>`<div class="hp-band"><strong>${band(b)}</strong><div>${b.groups.map((g,i)=>bar(g.name,g.value,g.empty?'Keine Paare':g.value==null?'Geschützt':g.yes+' / '+g.n+' · '+pct(g.value),i)).join('')}</div></div>`).join('')}
      <small>Gleich breite Bereiche über 0 bis 1, Beschriftung gerundet. Zellen mit weniger als drei Paaren oder kleinen Teilgruppen bleiben geschützt. Die Einteilung verändert keine Modellschätzung.</small>`;
  }
  function modes(a){
    return `<h4>M08 · Mittlere Ortsüberschneidung nach Austauschform</h4>
      <p>Alle ${a.b1.length} B1-Beziehungen gehen ein. Ø J = Summe der Jaccard-Werte einer Kategorie ÷ Zahl ihrer Paare.</p>
      ${a.modes.map((x,i)=>bar(x.name,x.value,x.n+' Paare · Ø '+f(x.value),i%2)).join('')}
      <p>Skala von 0 bis 1. Für fehlende B4-Angaben und unter drei Paaren bleibt der Mittelwert leer.</p>`;
  }
  function rank(a,d){
    const v=d?.comparisonRun?.ordinal||[];
    return `<details><summary>M07 · Austauschhäufigkeit über die gesamte B3-Skala</summary>
      <p>${a.rated.length} genannte Paare mit bekannter Häufigkeit, einschließlich der Werte unter 3. Die Balken zeigen die Zahl der Paare je ungerundetem Mittelwert.</p>
      ${a.frequencies.map((n,i)=>bar(f(i/2+1,1),H.ok(n)?n/Math.max(...a.frequencies,1):null,H.ok(n)?String(n):'Geschützt',i>=4?0:1)).join('')}
      ${v.length?table('Rangbasierte MRQAP · explorativ',['Kontrollen','Paare','Δ Rang je +0,10 J','t','t-Bereich','Gültige Permutationen'],v.map((r,i)=>[i?'F, G, P, B, L':'Keine',f(r.n,0),f(.1*r.slope),f(r.t),r.range?f(r.range[0])+' bis '+f(r.range[1]):'–',r.error?'Prüfen':f(r.valid,0)+' / '+f(r.count,0)])):'<p>Für die Rangdiagnostik die Schnellanalyse in Statistical Models starten oder ein passendes Protokoll laden.</p>'}
      <p>Bei gleichem B3 erhalten die Paare mittlere Ränge. Die beobachteten Paare bleiben fest, die Personenlabels der kontrollbereinigten Jaccard-Matrix werden gemeinsam vertauscht. Für diese Auswahl ist die Austauschbarkeit ungeklärt. Deshalb bleibt der p-Wert offen.</p></details>`;
  }
  function effectPlot(items){
    const valid=items.filter(e=>e.interval);
    if(!valid.length)return '';
    const log=x=>Math.log(x);
    const span=Math.max(.08,...valid.flatMap(e=>e.interval.map(x=>Math.abs(log(x)))))*1.1;
    const pos=x=>50+50*log(x)/span;
    return `<div class="hp-forest"><h4>Bedingte Chancenverhältnisse mit 95-%-Konfidenzintervall</h4>
      ${valid.map(e=>`<div><span>${e.id} · ${term(e)}</span><div class="hp-axis" aria-hidden="true"><i style="left:${pos(e.interval[1])}%;width:${pos(e.interval[2])-pos(e.interval[1])}%"></i><b style="left:${pos(e.interval[0])}%"></b></div><strong>${interval(e)}</strong></div>`).join('')}
      <small>Logarithmische Achse mit Mitte bei 1. Links sind die Chancen geringer, rechts höher. Bei J gilt +0,10, beim Gebäude der Wechsel von verschieden zu gleich. Bei J × F ist der Wert ein Verhältnis zweier Odds Ratios.</small></div>`;
  }
  function message(m,e){
    if(!e?.interval)return 'Die statistische Einordnung bleibt offen. '+esc(e?.reason)+'.';
    const [v,lo,hi]=e.interval;
    const uncertain=lo<=1&&hi>=1;
    const what=m.id==='H2'?'Verhältnis der Odds Ratios zwischen fachverschiedenen und fachgleichen Paaren':'Bedingtes Odds Ratio je +0,10 Jaccard';
    const direction=uncertain?'Das Intervall schließt 1 ein. Die Daten lassen mehrere Richtungen zu. Ein Nulleffekt ist damit nicht belegt.':
      m.id==='H1b'?'Das Intervall liegt vollständig '+(v>1?'über':'unter')+' 1. Die Hypothese ist zweiseitig formuliert.':
      v>1?'Die Schätzung weist in die erwartete Richtung.':'Die Schätzung weist entgegen der erwarteten Richtung.';
    return what+' = exp(0,10 × '+f(e.beta)+') = '+f(v)+'. '+direction+(e.cautions.length?' Vor einer Bewertung die Diagnostik prüfen.':'');
  }
  function stats(m,d){
    const items=H.estimates(d,m.id),e=items.at(-1),unique=items.filter((x,i)=>x.interval&&items.findIndex(y=>y.id===x.id&&y.interval)===i);
    const base=m.id==='H1a'?H.evidence(d,'M01','edges'):null;
    const sens=m.id==='H1b'?d?.comparisonRun?.sensitivity:null;
    return `<div class="hp-line"><h4>${m.model} · ${m.id==='H1b'?'Hauptmodell und Vergleiche':m.id==='H2'?'Interaktion':'Einfaches Jaccard-Modell'}</h4>
      ${button('model',m.model+' im Modellbereich öffnen','data-target="'+m.model+'"')}</div>
      <p>${m.test}</p>
      ${base?.interval?'<p>M01 · Grunddichte aus dem geschätzten Kantenparameter = 1 ÷ (1 + exp(−β)) = '+pct(1/(1+Math.exp(-base.beta)))+'.</p>':''}
      ${effectPlot(items)}
      ${table('ERGM · Modellvergleich',['Modell','Term','β','SE','p, zweiseitig','Prüfhinweis'],items.map(x=>[x.id,term(x),f(x.beta),f(x.se),x.interval?prob(x.p):'–',esc(x.reason||x.cautions.join(' · ')||'Vorläufig')]))}
      <div class="hp-conclusion"><b>Lesart für ${m.id}</b><p>${message(m,e)}</p>
      ${m.id==='H2'&&items.every(x=>x.interval)?'<p>Geschätzte Steigung je Einheit J für fachgleiche Paare '+f(items[0].beta)+', für fachverschiedene Paare '+f(items[0].beta+items[1].beta)+'. Für die Unsicherheit der Summe wäre die Kovarianz erforderlich.</p>':''}</div>
      ${unique.length?`<details><summary>Modellgüte, Konvergenz und Warnungen</summary>
        ${table('Diagnostik der geladenen Läufe',['Modell','MCMLE','ESS min.','Güte im Bereich','AIC','BIC','Seed'],unique.map(x=>[x.id,x.structural?(x.ended?'Konvergenz gemeldet':'Offen'):'Entfällt',f(x.ess,0),x.good+' / '+x.fit.length,f(x.aic,1),f(x.bic,1),esc(x.seed)]))}
        ${table('Vergleich mit 100 Simulationen',['Modell','Merkmal','Beobachtet','Simuliertes Mittel','95-%-Bereich'],unique.flatMap(x=>x.fit.map(g=>[x.id,esc(g.measure),f(g.observed,2),f(g.mean,2),f(g.low,2)+' bis '+f(g.high,2)])))}
        ${unique.flatMap(x=>x.warnings.map(w=>'<p>'+x.id+' · '+esc(w)+'</p>')).join('')}
        <p>Die Kettenprüfung verlangt Streuung und mindestens 128 effektive Ziehungen je Term. Kontrolliert zusätzlich die Kettenverläufe, alternative Zufallsstarts und weitere Netzwerkmerkmale. Eine erfolgreiche Schätzung allein reicht für die Freigabe nicht aus.</p></details>`:''}
      ${sens?`<details><summary>Robustheit · M05 im einfachen Logit</summary>
      ${table('Jaccard-Koeffizient ohne Strukturterme',['Variante','Paare','β J'],[['Beobachtete Paare',d.comparisonRun.rows.find(r=>r.id==='M05')?.base],['Unbekannte als 0',sens.missing0],['Unbekannte als 1',sens.missing1],['Ohne Präsenz',sens.withoutPresence],['Alternatives Etagenmaß',sens.team],['Ohne pauschale C6-/C7-Etagen',sens.strict]].map(([k,v])=>[k,f(v?.pairs,0),f(v?.beta?.J)]))}
      <p>Ungeklärte Angaben im Etagenmodell: ${f(d.comparisonRun.unresolved,0)}. Diese Vergleiche sind explorativ. Ein eigener ERGM-Robustheitslauf steht separat aus.</p></details>`:''}`;
  }
  function brief(a,m){
    const high=a.obs.filter(r=>r.J>=.5),low=a.obs.filter(r=>r.J<.25);
    const example=(group,test)=>{
      const count=group.filter(test).length;
      return H.ratio(count,group.length)==null?'Keine ausweisbare Gruppe':count+' von '+group.length+' Paaren';
    };
    return `<details><summary>Prüfauftrag für die KI- und Visualisierungsgruppe</summary>
      <p>${m.probe}</p>
      ${m.id==='H1a'?`<p>Bei J ≥ 0,50 ohne regelmäßigen Austausch · ${example(high,r=>!r.Y)}<br>Unter J &lt; 0,25 mit regelmäßigem Austausch · ${example(low,r=>r.Y)}</p><small>Die Grenzwerte dienen der explorativen Suche nach Gegenbeispielen.</small>`:''}
      <p>Erfasst Muster, Bezugsgröße, Gegenbeispiel, alternative Erklärung und Quelle. Prüft jede Auffälligkeit an der Ausgangsmatrix. Es werden keine Daten an einen KI-Dienst gesendet.</p></details>`;
  }
  function synthesis(state,d){
    return `<section class="panel hp-card">${title('04','Befunde zusammenführen')}
      <p>Vergleicht zuerst die verwendeten Paare und Zielgrößen. Begründet abweichende Ergebnisse oder dokumentiert den offenen Punkt. Die Bewertung trifft das Team nach der Modellprüfung.</p>
      ${H.paths.map(m=>{
        const e=H.estimates(d,m.id).at(-1);
        return `<details><summary>${m.id} · ${m.title} · ${m.model}</summary>
          <p>${esc(m.claim)}</p>
          ${e?'<p>'+message(m,e)+'</p>':'<p>Nur das beobachtete Muster in B4 beschreiben.</p>'}
          <div class="hp-grid">${fields.map(([k,t])=>note(m.id+k,t,state)).join('')}
          ${e?`<label>Gemeinsame Bewertung<select data-hp-note="${m.id}decision" ${!e.interval||!e.ended||!e.chain?'disabled':''}>${['Offen','Gestützt','Nicht gestützt'].map(v=>`<option ${state.notes[m.id+'decision']===v?'selected':''}>${v}</option>`).join('')}</select><small>Ohne auswertbare Standardschätzung bleibt die Hypothese offen.</small></label>`:'<p>H3 wird ausschließlich beschreibend eingeordnet.</p>'}
          </div></details>`;
      }).join('')}
      <h4>Gesamtaussage und offene Fragen</h4>
      ${finals.map(([k,t])=>note(k,t,state)).join('')}
      <p>Nur in dieser Sitzung. Die Notizen bleiben beim Reiterwechsel erhalten. Vor Aktualisierung oder Abmeldung als Excel sichern. Bitte keine Namen oder Einzelfalldaten eintragen.</p>
      ${button('export','Auswertungsbogen als Excel sichern')}</section>`;
  }
  function workbook(state,s,h,a,d){
    const tabs=[];
    function add(name,note,headers,widths,rows){
      tabs.push({name,title:'NXT    /    '+name,note,headers:headers.split('|'),widths,rows});
    }
    const n=state.notes;
    add('Gemeinsame Auswertung',H.question,'Hypothese|Modell|Modellbefund|Visueller Befund|KI-Befund|KI-Modell und Eingabe|Einordnung|Bewertung',[15,12,35,35,35,35,35,19],
      H.paths.map(m=>[m.id,m.model,...fields.map(([k])=>n[m.id+k]),m.id==='H3'?'Deskriptiv':n[m.id+'decision']||'Offen']));
    add('Forschungsfrage','Interne Arbeitsfassung · Die Bewertungen stammen vom Team.','Feld|Inhalt',[31,100],
      [['Forschungsfrage',H.question],...finals.map(([k,t])=>[t,n[k]]),['Ausgabe',new Date().toISOString()],['Version',root.NXTERGM.version],['Datenstand',h],
        ['Quelle',d?(state.archive?'Gespeichertes Protokoll':'Aktuelle Sitzung'):'Nur deskriptive Daten'],['Stichprobe','Gesamtbestand · Oder-Regel · B3-Mittel ≥ 3 · Jaccard A'],
        ['Personen',s.n],['Paare',s.dyads],['B1',s.b1],['Regelmäßig',s.edges],['Bekannt',s.observed],['Unbekannt',s.missing],['B3 gültig unter B1',a.rated.length]]);
    add('Analyseweg','Forschungs- und Analysekonzept vom 22.12.2026','ID|Hypothese|Annahme|Berechnung|Grenze|Prüfauftrag',[12,50,45,62,54,49],
      H.paths.map(m=>[m.id,m.claim,m.idea,m.test,m.limit,m.probe]));
    add('Modellbefunde','OR je +0,10 J, beim Gebäude je Wechsel. J × F ist ein Verhältnis der Odds Ratios.','ID|Modell|Term|β|SE|p|OR|95 % unten|95 % oben|Prüfbedarf|Seed|Zeitpunkt',[10,12,25,15,14,14,15,15,15,40,16,30],
      H.paths.flatMap(m=>H.estimates(d,m.id).map(e=>[m.id,e.id,term(e),e.beta,e.se,e.p,...(e.interval||[null,null,null]),e.reason||e.cautions.join(', ')||'Vorläufig',e.seed,e.time])));
    add('Visuelle Vergleiche','Anteile unter bekannten Paaren. H3 zählt spontan und beides unter bekannten B4-Angaben. Kleine Gruppen bleiben geschützt.',
      'ID|J von|J bis|Obere Grenze|Gruppe|Zähler|Nenner|Anteil',[12,14,14,20,30,15,15,15],
      H.paths.flatMap(m=>H.bands(a,m.id,state.parts).flatMap(b=>b.groups.map(g=>[m.id,b.lo,b.hi,b.end?'Inklusive':'Exklusive',g.name,g.yes,g.n,g.value]))));
    add('Austauschform','M08 · B1 ohne Schwelle. Mittelwert ab drei Paaren mit bekannter Form.','Form|Paare|Ø Jaccard A',[30,22,28],a.modes.map(v=>[v.name,v.n,v.value]));
    if(d?.comparisonRun?.ordinal?.length)add('Häufigkeit','M07 · Explorative Zusatzdiagnostik ohne inferenziellen p-Wert.','Kontrollen|Paare|Steigung|Δ Rang je 0,10|t|Gültig|Seed',[32,15,18,19,17,14,15],
      d.comparisonRun.ordinal.map((x,i)=>[i?'F, G, P, B, L':'Keine',x.n,x.slope,x.slope*.1,x.t,x.valid,x.seed]));
    return root.NXTAnalysisXLSX(tabs,[]);
  }
  function mount(host,state,api){
    const el=document.createElement('section');el.className='hp';host.replaceChildren(el);
    state.current??='H1a';state.parts??=4;state.notes??={};
    let s,h,a,d,feedback='',busy=false;
    const active=()=>el.isConnected&&host.contains(el);
    function draw(){
      if(!active())return;
      const m=H.paths.find(x=>x.id===state.current),review=!m;
      const summary=state.archive?'Gespeichertes Protokoll · Zuordnung geprüft, Inhalt ungeprüft':d?'Aktuelle Modellsitzung':'Deskriptive Analyse · Modellbefunde offen';
      const nav=[...H.paths,{id:'team',model:'Team',title:'Gemeinsame Auswertung'}];
      const next=nav[nav.findIndex(x=>x.id===state.current)+1];
      el.innerHTML=`<header class="hp-hero"><div class="hp-kicker">Forschungsfrage · NXT</div><h2>${H.question}</h2>
        <p>Gesamte Modellstichprobe · Jaccard A · Oder-Regel · B3 ≥ 3 · Vorläufig</p></header>
        ${a?basis(s,a):''}
        <nav class="hp-nav" aria-label="Hypothese auswählen">${nav.map(t=>`<button type="button" data-hp-id="${t.id}" aria-pressed="${t.id===state.current}"><b>${t.id==='team'?'Synthese':t.id+' · '+t.model}</b>${t.title}</button>`).join('')}</nav>
        <div class="hp-source" role="status"><div><b>${api.admin?(a?summary:busy?'Daten werden geprüft …':'Datengrundlage prüfen'):'Methodenansicht'}</b>
        <small>${a?esc(root.NXTERGM.version)+' · '+esc(h.slice(0,12))+' · Globale Filter sind hier ausgesetzt.':api.admin?'Modellstichprobe und Ortsmatrix werden gemeinsam geprüft.':'Für die geschützte Ortsmatrix und die Auswertung ist ein Administratorkonto erforderlich.'}</small></div>
        ${a?`<div class="hp-actions">${button('file','Laufprotokoll laden')}<input hidden type="file" accept=".json,application/json" data-hp-file aria-label="Laufprotokoll auswählen">
          ${state.archive?button('live','Zur Sitzung'):button('reload','Neu prüfen')}${button('export','Excel')}</div>`:api.admin&&!busy?button('reload','Erneut prüfen'):''}
        ${feedback?'<p data-hp-feedback>'+esc(feedback)+'</p>':''}</div>
        ${review?(a?synthesis(state,d):'<p>Die Zusammenführung benötigt eine geprüfte Datengrundlage.</p>'):`
        <section class="panel hp-card">${title('01',m.id+' · '+m.title)}
          <div class="hp-line"><span class="hp-tag">${m.code} · ${m.model} · ${m.id==='H3'?'Explorativ':m.id==='H1b'?'Zweiseitig':'Positive Richtung erwartet'}</span></div>
          <p class="hp-claim">${m.claim}</p><p>${m.idea}</p>${!a?'<p>'+m.test+'</p><p>'+m.limit+'</p><p>'+m.probe+'</p>':''}</section>
        ${a?`<section class="panel hp-card">${title('02','Muster im beobachteten Netzwerk')}
          ${m.id==='H3'?modes(a):''}${distribution(m,a,state.parts)}${brief(a,m)}</section>
        <section class="panel hp-card">${title('03',m.id==='H3'?'Austauschform einordnen':'Modellbefund und Unsicherheit')}
          ${m.id==='H3'?'<p>'+m.test+'</p>':stats(m,d)}
          <p class="hp-limit"><strong>Grenze der Aussage</strong> · ${m.limit}</p>
          ${m.id==='H1a'?rank(a,d):''}</section>`:''}
        <div class="hp-foot">${button('next','Weiter zu '+(next.id==='team'?'der gemeinsamen Auswertung':next.id))}<a class="text-link" href="#models">Statistical Models →</a></div>`}`;
      if(busy)el.querySelectorAll('button,select,textarea').forEach(x=>x.disabled=true);
    }
    function bind(log){
      if(log&&!H.compatible(log,s,h))throw Error('mismatch');
      const rev=JSON.stringify(log?.runs.map(r=>[r.id,r.time,r.formula,r.terms,r.gof,r.warnings]));
      if(state.revision!==rev){
        for(const m of H.paths)delete state.notes[m.id+'decision'];
        if(state.revision)feedback='Modellstand geändert. Notizen gegenprüfen und Bewertung neu auswählen.';
        state.revision=rev;
      }
      d=log;
    }
    async function perform(action,file){
      if(!api.admin||busy)return;
      busy=true;feedback='';draw();
      try{
        const check=await api.load();
        if(!active())return;
        if(h&&check.h!==h||state.hash&&state.hash!==check.h){
          state.archive=null;state.hash=null;state.notes={};throw Error('changed');
        }
        await api.authorize();if(!active())return;
        s=check.s;state.hash=h=check.h;a=H.summarize(s);
        if(action==='file'){
          if(file.size>8*1024*1024)throw Error('invalid');
          let parsed;
          try{
            parsed=root.NXTERGMWorkbook.validate(JSON.parse(await file.text()));
            if(!H.compatible(parsed,s,h))throw Error('mismatch');
            for(const m of H.paths)H.estimates(parsed,m.id);
          }catch{throw Error('invalid');}
          if(!active())return;
          await api.authorize();if(!active())return;
          bind(parsed);state.archive=parsed;
        }else if(action==='export'){
          const blob=workbook(state,s,h,a,d),link=document.createElement('a');
          link.href=URL.createObjectURL(blob);link.download='NXT_Hypothesen_'+h.slice(0,12)+'.xlsx';
          document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
          feedback='Auswertungsbogen vorbereitet.';
        }else{
          if(action==='live')state.archive=null;
          bind(state.archive||api.session(h)||null);
        }
      }catch(err){
        if(!active())return;
        if(action==='file'&&a&&/mismatch|invalid|JSON|Protokoll|Unexpected/.test(err.message)){
          feedback='Import abgelehnt. Bitte das JSON-Laufprotokoll der passenden Version und desselben Datenstands auswählen.';
        }else{
          a=null;d=null;state.archive=null;
          feedback='Daten oder Zugang konnten nicht bestätigt werden. Bitte aktualisieren und die Ortsmatrix prüfen.';
        }
      }finally{busy=false;draw();}
    }
    el.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||busy)return;
      const action=b.dataset.hpAction;
      if(b.dataset.hpId||action==='next'){
        state.current=b.dataset.hpId||H.paths[H.paths.findIndex(x=>x.id===state.current)+1]?.id||'team';
        draw();const current=el.querySelector('[aria-pressed="true"]');current?.focus({preventScroll:true});
        if(action==='next')current?.scrollIntoView({block:'center'});
      }else if(action==='model')api.focus(b.dataset.target);
      else if(action==='file')el.querySelector('[data-hp-file]').click();
      else if(['reload','live','export'].includes(action))perform(action);
    });
    el.addEventListener('input',e=>{if(e.target.dataset.hpNote)state.notes[e.target.dataset.hpNote]=e.target.value;});
    el.addEventListener('change',e=>{
      if(e.target.matches('[data-hp-file]')&&e.target.files[0])perform('file',e.target.files[0]);
      if(e.target.matches('[data-hp-parts]')){state.parts=+e.target.value;draw();el.querySelector('[data-hp-parts]').focus({preventScroll:true});}
    });
    if(api.admin)perform('reload');else draw();
  }
  root.NXTHypothesisUI=Object.freeze({mount});
})(globalThis);
