/* NXT · AP06–07 · Browser ERGM workspace for the fixed, consented model population. */
(function(root){
  'use strict';
  const lib=root.NXTERGM, J=root.NXTJaccard;
  const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,k=3)=>Number.isFinite(v)?v.toLocaleString('de-DE',{minimumFractionDigits:k,maximumFractionDigits:k}):'–';
  const prob=p=>Number.isFinite(p)&&p<.001?'&lt; 0,001':fmt(p);
  const title=t=>({'edges':'Kanten','edgecov.L':'Beide vor NXT','edgecov.J':'Jaccard A','edgecov.F':'Fachunterschied',
    'edgecov.B':'Gleiches Gebäude','edgecov.P':'Gemeinsame Präsenztage','edgecov.G':'Gleiche Gruppe',
    'edgecov.JF':'Jaccard × Fachunterschied'}[t]||t);
  const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),x=>x.toString(16).padStart(2,'0')).join('');
  const method=`<details class="er-info"><summary>Datengrundlage und Modellannahmen</summary>
    <p>Alle sechs Modelle verwenden dieselben Personen mit Angaben zu Fach, Gruppe, Präsenz und Bürogebäude. Globale Filter ändern diese Stichprobe nicht. Für M01–M06 gilt mindestens eine B1-Nennung und ein ungerundetes B3-Mittel ab 3. Eine einzelne gültige Angabe genügt. Ohne B3 bleibt eine genannte Beziehung unbekannt (NA). Selbstbeziehungen sind ausgeschlossen.</p>
    <p>Jaccard A umfasst das Büro, alle fünf C2-Raumarten, C5-Ankunftsorte, C6-Räume und Campusorte aus C7. Jede Gebäudeetage oder eigenständige Ortskategorie zählt einmal. Von den beidseitig bekannten Orten zählen gemeinsame Nennungen im Verhältnis zu allen Nennungen des Paares. Der Wert misst mögliche räumliche Überschneidungen. Der Zeitpunkt eines Aufenthalts ist unbekannt.</p>
    <p>F = unterschiedliches Fach (1), G = gleiche Mitarbeitergruppe (1), P = gemeinsame Präsenztage (0–5), B = gleiches Bürogebäude (1), J = Jaccard A (0–1), L = beide bereits vor Gründung der NXT an der Hochschule (A6), JF = J × F. Die Fachzuordnung folgt den hinterlegten Fachschlüsseln. GWDegree berücksichtigt Gradunterschiede, GWESP den Zusammenhang mit gemeinsamen Kontakten.</p>
    <p>H01a erwartet einen positiven Zusammenhang. H01b prüft in M05 einen Zusammenhang in beide Richtungen. H02 bezieht sich auf den Interaktionsterm in M06; ein positiver Jaccard-Haupteffekt wird dafür nicht vorausgesetzt. M07 untersucht Häufigkeit und M08 die Austauschform explorativ.</p>
    <p>Wald-Tests, zweiseitig, α = 0,05, 95-%-Konfidenzintervalle. Die Ergebnisse sind vorläufig. Konvergenz, Modellgüte und Sensitivität müssen vor der Interpretation beurteilt werden.</p></details>`;
  function download(name,text){
    const url=URL.createObjectURL(text instanceof Blob?text:new Blob([text],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
  }
  function chart(items,odds){
    if(!items.length)return '<p>Für diesen Term liegt noch keine Schätzung vor.</p>';
    const min=Math.min(0,...items.map(x=>x.low)),max=Math.max(0,...items.map(x=>x.high));
    const span=max-min||1,pos=x=>3+94*(x-min)/span,at=x=>fmt(odds?Math.exp(x):x);
    return `<div class="er-plot" role="group" aria-label="Effekte mit 95-Prozent-Konfidenzintervallen">
      ${items.map(x=>`<div class="er-row"><span>${esc(x.label)}</span><div class="er-track" aria-hidden="true">
        <i style="left:${pos(0)}%"></i><b style="left:${pos(x.low)}%;width:${pos(x.high)-pos(x.low)}%"></b><em style="left:${pos(x.beta)}%"></em>
        </div><span>${at(x.beta)} <small>[${at(x.low)} · ${at(x.high)}]</small></span></div>`).join('')}
      <p>${odds?'Odds Ratio · logarithmische Achse · Referenz 1':'Koeffizient β · Referenz 0'} · 95-%-KI</p></div>`;
  }
  function diagnostics(a){
    const gof=a.gof||[],deviates=g=>g.observed<g.low||g.observed>g.high,chain=Array.isArray(a.chain)?a.chain:[];
    return `<h3>Modellgüte</h3><p>Beobachtetes Netzwerk im Vergleich zu 100 simulierten Netzwerken. Der mittlere 95-%-Bereich bezieht sich auf dieselben beobachteten Paare. Unbekannte Kanten tragen zu den Zählungen auf beiden Seiten nichts bei.</p>
      ${gof.length?`<div class="er-scroll"><table><thead><tr><th>Merkmal</th><th>Beobachtet</th><th>Simuliertes Mittel</th><th>95-%-Bereich</th><th>Einordnung</th></tr></thead><tbody>
      ${gof.map(g=>`<tr><th>${esc(g.measure)}</th><td>${fmt(g.observed,2)}</td><td>${fmt(g.mean,2)}</td><td>${fmt(g.low,2)} – ${fmt(g.high,2)}</td><td class="${deviates(g)?'er-alert':''}">${deviates(g)?'Außerhalb':'Innerhalb'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="er-alert">Keine Simulationsdiagnostik verfügbar.</p>'}
      <p>Iterationen ${fmt(a.iterations,0)} · Kleinste effektive Stichprobe der Markov-Kette ${fmt(a.ess,1)}. Bei dyadenunabhängigen Modellen entfällt die MCMC-Diagnostik.</p>
      ${a.design?`<p>Dyadisches Design: Rang ${fmt(a.design.rank,0)} / ${fmt(a.design.columns,0)} · Konditionszahl ${fmt(a.design.kappa,2)} · Initialisierung ${esc(a.initialization)}</p>`:''}
      ${chain.length?`<details class="er-info"><summary>Streuung und effektive Stichprobe je Modellterm</summary><div class="er-scroll"><table><thead><tr><th>Term</th><th>SD</th><th>ESS</th><th>Minimum</th><th>Maximum</th></tr></thead><tbody>${chain.map(t=>`<tr><th>${esc(title(t.term))}</th><td>${fmt(t.sd)}</td><td>${fmt(t.ess,1)}</td><td>${fmt(t.min)}</td><td>${fmt(t.max)}</td></tr>`).join('')}</tbody></table></div></details>`:''}
      ${chain.length?`<p class="${chain.some(c=>!(c.sd>0&&c.ess>=128))?'er-alert':'er-reading'}">${chain.some(c=>!(c.sd>0&&c.ess>=128))?'Mindestens ein Term ohne Streuung oder mit ESS unter 128.':'Alle Terme mit Streuung und ESS ab 128.'} Dies allein belegt keine Konvergenz.</p>`:a.formula?.includes('gw')?'<p class="er-alert">Keine auswertbare Kettendiagnostik.</p>':''}
      ${a.trace_blocks?.length&&chain.length?`<details class="er-info"><summary>Kettenverlauf · Mittelwerte je Zeitblock</summary><div class="er-scroll" tabindex="0"><table><thead><tr><th>Block</th>${chain.map(c=>'<th>'+esc(title(c.term))+'</th>').join('')}</tr></thead><tbody>${a.trace_blocks.map((v,i)=>`<tr><th>${i+1}</th>${[v].flat().map(x=>'<td>'+fmt(x)+'</td>').join('')}</tr>`).join('')}</tbody></table></div></details>`:''}
      ${a.messages?.length?`<details class="er-info"><summary>R-Verlauf</summary><pre>${esc([a.messages].flat().join('\n'))}</pre></details>`:''}
      ${(a.warnings||[]).map(x=>'<p class="er-alert">'+esc(x)+'</p>').join('')}`;
  }
  function results(a,odds){
    const items=a.terms.map(x=>({...x,label:title(x.term)}));
    const effect=items.find(t=>t.term===(a.id==='M06'?'edgecov.JF':'edgecov.J'));
    const formulaNote=a.custom?'Eigenes Modell':a.id==='M06'?'Interaktion · H02':a.id==='M05'?'Hauptmodell · H01b':a.id;
    return `<div class="er-line"><h3>${formulaNote} · vorläufig</h3><label>Darstellung <select data-er-scale><option value="beta">Koeffizienten</option><option value="odds" ${odds?'selected':''}>Odds Ratios</option></select></label></div>
      ${effect&&!a.custom?`<p class="er-reading">Bei einem Anstieg des Jaccard-Index um 0,10 beträgt ${a.id==='M06'?'das Verhältnis der Odds Ratios zwischen fachverschiedenen und fachgleichen Paaren':'das bedingte Odds Ratio für fachlichen Austausch'} <strong>${fmt(Math.exp(effect.beta*.1))}</strong> (95-%-KI ${fmt(Math.exp(effect.low*.1))} bis ${fmt(Math.exp(effect.high*.1))}).</p>`:''}
      ${chart(items,odds)}
      <div class="er-scroll" tabindex="0" role="region" aria-label="Koeffiziententabelle"><table><thead><tr><th>Term</th><th>β</th><th>Standardfehler</th><th>95-%-KI für β</th><th>p</th><th>Odds Ratio</th></tr></thead><tbody>
      ${items.map(t=>`<tr><th>${esc(t.label)}</th><td>${fmt(t.beta)}</td><td>${fmt(t.se)}</td><td>[${fmt(t.low)} · ${fmt(t.high)}]</td><td>${prob(t.p)}</td><td>${fmt(t.odds)}</td></tr>`).join('')}</tbody></table></div>
      <p>Odds Ratios in der Tabelle gelten je Einheit. In M06 gilt der Jaccard-Haupteffekt für fachgleiche Paare.</p>
      ${diagnostics(a)}
      <details class="er-info"><summary>Laufprotokoll und verwendete Formel</summary><pre>${esc(a.formula)}</pre>
      <p>${esc(a.version)} · Seed ${a.seed} · WebR 0.6.0 · ${esc(a.R)} · ${esc(Object.entries(a.packages).map(([k,v])=>k+' '+v).join(' · '))}</p>
      <p>Lauf ${esc(a.time)} · Eingabe SHA-256 ${esc(a.hash)}</p></details>`;
  }
  function comparison(runs,term){
    const terms=[...new Set(runs.flatMap(r=>r.terms.map(x=>x.term)))];
    if(!terms.includes(term))term=terms[0];
    const items=runs.flatMap(a=>a.terms.filter(x=>x.term===term).map(x=>({...x,label:a.id+(a.custom?' *':'')})));
    return `<h3>Modellvergleich</h3><label>Term <select data-er-term>${terms.map(t=>`<option value="${esc(t)}" ${t===term?'selected':''}>${esc(title(t))}</option>`).join('')}</select></label>
      ${chart(items,false)}
      <div class="er-scroll" tabindex="0" role="region" aria-label="Gütemaße"><table><thead><tr><th>Modell</th><th>AIC</th><th>BIC</th><th>Log-Likelihood</th><th>R-Warnungen</th></tr></thead><tbody>
      ${runs.map(a=>`<tr><th>${a.id}${a.custom?' *':''}</th><td>${fmt(a.AIC,2)}</td><td>${fmt(a.BIC,2)}</td><td>${fmt(a.logLik,2)}</td><td>${a.warnings.length}</td></tr>`).join('')}</tbody></table></div>
      <p>Je Modell erscheint der letzte erfolgreiche Lauf auf demselben Datenstand. * kennzeichnet eigene Formeln. Kleinere AIC- und BIC-Werte sprechen bei vergleichbaren, stabil geschätzten Modellen für eine bessere relative Anpassung.</p>`;
  }
  function calibrationView(plan,entries){
    const status=e=>!e?'Offen':e.status==='error'?'Fehler':e.status==='running'?'Läuft':'Berechnet · prüfen';
    const gof=e=>e?.result?.gof?.length?e.result.gof.filter(g=>g.observed>=g.low&&g.observed<=g.high).length+' / '+e.result.gof.length:'–';
    return `<h3>Stufenprüfung · keine Hypothesenentscheidung</h3>
      <p>Die vorab festgelegten Formeln werden nacheinander getestet. Gemeinsame Varianten sowie die Referenz werden mit zwei Seeds geschätzt. Die Standardmodelle und ihre Ergebnisse bleiben unverändert. Kein Modell wird anhand seiner p-Werte ausgewählt.</p>
      <div class="er-scroll" tabindex="0" role="region" aria-label="Stufenprüfung"><table><thead><tr><th>Variante</th><th>Status</th><th>Seed</th><th>Min. ESS</th><th>GOF im Bereich</th></tr></thead><tbody>
      ${plan.map(p=>{const e=entries?.[p.key];return `<tr><th>${esc(p.label)}</th><td>${esc(status(e))}</td><td>${p.seed}</td><td>${fmt(e?.result?.ess,1)}</td><td>${gof(e)}</td></tr>`;}).join('')}</tbody></table></div>
      ${plan.filter(p=>entries?.[p.key]?.result).map(p=>{
        const a=entries[p.key].result,b=entries[p.key+'-repeat']?.result;
        return `<details class="er-info"><summary>${esc(p.label)} · Diagnostik</summary>
          ${b?`<p>Abweichungen der Koeffizienten zwischen beiden Seeds (Betrag)</p>${a.terms.map(t=>`<p>${esc(title(t.term))} · ${fmt(Math.abs(t.beta-b.terms.find(x=>x.term===t.term)?.beta))}</p>`).join('')}`:''}
          ${diagnostics({...a,formula:p.formula})}</details>`;
      }).join('')}
      ${plan.filter(p=>entries?.[p.key]?.status==='error').map(p=>`<details class="er-info"><summary>${esc(p.label)} · R-Fehler</summary><pre>${esc(entries[p.key].error)}</pre></details>`).join('')}
      <p>„Berechnet“ ist keine Konvergenzfreigabe. Die Gütemaße, Kettenstreuung und Übereinstimmung beider Seeds müssen beurteilt werden. Detaillierte Resultate und Formeln stehen im Laufprotokoll.</p>`;
  }
  const label=k=>({L:'Beide vor NXT',J:'Jaccard A',JF:'Jaccard × Fachunterschied',G:'Gleiche Gruppe',P:'Gemeinsame Präsenztage',F:'Fachunterschied',B:'Gleiches Gebäude',one:'Konstante'}[k]||'Konstante');
  function report(a){
    const rows=a.rows,failed=rows.flatMap(r=>[r.base,r.adjusted,r.test].filter(x=>x?.error).map(x=>r.id+' · '+x.error));
    const cell=(fit,k)=>fmt(fit?.beta?.[k]);
    for(const x of [...a.ordinal,...Object.values(a.sensitivity)])if(x.error)failed.push(x.error);
    const scale=Math.max(.001,...rows.filter(r=>r.target==='J').flatMap(r=>[r.base,r.adjusted].map(f=>Math.abs(f?.beta?.J||0))));
    const plot=(f,kind)=>{
      const v=f?.beta?.J;
      return `<div class="na-effect"><span>${kind}</span><div aria-hidden="true"><i style="left:${50+Math.min(0,v||0)*48/scale}%;width:${Math.abs(v||0)*48/scale}%"></i></div><b>${fmt(v)}</b></div>`;
    };
    return `<div class="na-report">
      <div class="er-line"><h3>Räumliche Überschneidung und Austausch</h3><span class="er-badge">Vorläufig · ${failed.length?'Teilresultate':'Vergleichsrechnung'}</span></div>
      <p>Gradspanne ${a.degreeRange.join('–')} Kontakte. ${fmt(a.contrasts,0)} vergleichbare Kantenanordnungen aus Vierergruppen mit ${a.contributors} von ${a.n} Personen. Das Logit-Modell verwendet alle ${a.known} beobachteten Paare. Unbekannte Kanten sind vom Tetradenvergleich ausgeschlossen.</p>
      ${failed.length?`<details class="er-alert"><summary>${failed.length} Teilrechnungen ohne Ergebnis</summary>${failed.map(x=>'<p>'+esc(x)+'</p>').join('')}</details>`:''}
      <div class="na-grid"><section><h3>Jaccard-Koeffizient β</h3><p>Gemeinsame Skala · Mitte bei 0 · je 1,0 Jaccard</p>
        ${rows.filter(r=>r.target==='J').map(r=>`<div class="na-pair"><strong>${r.id} · ${r.id==='M02'?'ohne Kontrollen':r.id==='M04'?'mit F, G, P und L':'zusätzlich mit Gebäude'}</strong>${plot(r.base,'Logit')}${plot(r.adjusted,'Tetraden')}</div>`).join('')}
        <p>Logit behandelt Paare als unabhängig. Tetraden-Logit vergleicht Anordnungen mit derselben Kontaktzahl je Person. Balken zeigen Punktschätzungen ohne Unsicherheitsintervalle.</p></section>
        <section><h3>M07 · Häufigkeit des Austauschs</h3>
        <p>Rangbasierte MRQAP · ${a.frequencyCounts.reduce((s,n)=>s+n,0)} Beziehungen mit B3, einschließlich seltener Kontakte.</p>
        <div class="er-scroll" tabindex="0" role="region" aria-label="MRQAP-Ergebnisse"><table><thead><tr><th>Kontrollen</th><th>Δ Rang je +0,10 J</th><th>t</th></tr></thead><tbody>
        ${a.ordinal.map((x,i)=>`<tr><th>${i?'F, G, P, B, L':'Keine'}</th><td>${fmt(x.slope*.1,2)}</td><td>${fmt(x.t,2)}</td></tr>`).join('')}</tbody></table></div>
        <p>Der Rang zeigt die Reihenfolge der B3-Mittelwerte. Der Unterschied gibt keine Zahl von Gesprächen an.</p>
        <details class="er-info"><summary>Permutationsdiagnostik</summary>
          ${a.ordinal.map((x,i)=>`<p>${i?'Kontrolliert':'Einfach'} · ${x.error?esc(x.error):fmt(x.valid,0)+' von '+fmt(x.count,0)+' gültig · zentraler t-Bereich '+(x.range?'['+x.range.map(v=>fmt(v,2)).join(' / ')+']':'nicht verfügbar')}</p>`).join('')}
          <p>Die Auswertung hält die beobachteten B3-Paare fest und vertauscht die Personenlabels der kontrollbereinigten Jaccard-Matrix. Die Austauschbarkeit unter dieser Auswahl ist nicht belegt. Deshalb kein inferenzieller p-Wert.</p>
        </details></section></div>
      <div class="na-grid"><section><h3>M08 · Spontaner Austausch</h3>
        <p>H03 · Alle B1-Beziehungen nach Austauschform, unabhängig von B3. Rein beschreibend.</p>
        <div class="er-scroll"><table><thead><tr><th>B4</th><th>Paare</th><th>Ø Jaccard A</th></tr></thead><tbody>${a.modes.map((x,i)=>`<tr><th>${['Spontan','Geplant','Beides','Ohne Angabe'][i]}</th><td>${x.n}</td><td>${x.mode&&x.n>=3?fmt(x.mean):'–'}</td></tr>`).join('')}</tbody></table></div>
        <p>Unter drei Paaren wird kein Mittelwert angezeigt. „Beides“ bleibt eine eigene Kategorie.</p></section>
        <section><h3>Robustheit · M05 ohne Strukturterme</h3>
        <p>Jaccard-Koeffizient im einfachen Logit. Je Zeile ändert sich eine Annahme. Ohne pauschale C6-/C7-Etagen werden nur die angenommenen Ortswerte als unbekannt behandelt.</p>
        <div class="er-scroll"><table><thead><tr><th>Vergleich</th><th>β</th></tr></thead><tbody>
        ${Object.entries({main:rows[4].base,...a.sensitivity}).map(([k,x])=>`<tr><th>${({main:'Beobachtete Paare',missing0:'Unbekannte alle 0',missing1:'Unbekannte alle 1',withoutPresence:'Ohne Präsenz',team:'Etagenmodell',strict:'Ohne pauschale C6-/C7-Etagen'})[k]}</th><td>${cell(x,'J')}</td></tr>`).join('')}</tbody></table></div>
        ${Object.values(a.sensitivity).filter(x=>x.error).map(x=>'<p>'+esc(x.error)+'</p>').join('')}
        <p>${a.sensitivity.team?'Etagenmodell mit Büro, Küche, Drucker, Sanitär, Sekretariat und vier Campusorten. '+a.imputed+' Etagen ergänzt, '+a.unresolved+' Angaben ungeklärt.':'Etagenmodell ohne vollständige Ortsquelle nicht verfügbar.'}</p>
        </section></div>
      <h3>Modellgüte der einfachen Logit-Modelle</h3>
      <p>Beobachtete Teilstruktur und zentraler 95-%-Bereich aus 200 Simulationen mit identischer Beobachtungsmaske. Abweichungen zeigen, welche Netzwerkmerkmale das Modell unzureichend abbildet.</p>
      <div class="er-scroll" tabindex="0" role="region" aria-label="Simulationsvergleich"><table><thead><tr><th>Modell</th><th>Kanten</th><th>Streuung der Grade</th><th>Dreiecke</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><th>${r.id}</th>${r.base.gof?.map(g=>`<td>${fmt(g.observed,2)} · ${fmt(g.low,2)} – ${fmt(g.high,2)}${g.observed<g.low||g.observed>g.high?'<strong class="na-out">Außerhalb</strong>':'<span class="na-in">Innerhalb</span>'}</td>`).join('')||'<td colspan="3">Keine Schätzung</td>'}</tr>`).join('')}</tbody></table></div>
      <details class="er-info"><summary>Alle Koeffizienten und Prüfwerte</summary>
      ${rows.map(r=>`<h3>${r.id} · ${lib.models.find(m=>m.id===r.id).name}</h3>
        <div class="er-scroll" tabindex="0"><table><thead><tr><th>Term</th><th>Logit β</th><th>Tetraden β</th></tr></thead><tbody>
        ${['one',...r.keys].map(k=>`<tr><th>${label(k)}</th><td>${cell(r.base,k)}</td><td>${cell(r.adjusted,k)}</td></tr>`).join('')}</tbody></table></div>
        `).join('')}</details>
      <details class="er-info"><summary>Verfahren und Grenzen</summary><p>F, G, P, B, L und J folgen den Definitionen unten. M01 schätzt nur die Konstante. Für M03–M06 entfallen GWDegree und GWESP in den Vergleichsrechnungen. Im Tetradenvergleich entfällt auch die Konstante. Gemeinsame Kontakte werden dadurch nicht direkt modelliert. Die Vierergruppen überlappen sich.</p>
      <p>M07 nutzt mittlere Ränge bei Bindungen und permutiert Zeilen und Spalten des Jaccard-Residuums synchron. Für die beobachteten Paare werden die Kontrollen erneut herausgerechnet. Explorative Anpassung für unvollständige Zielmatrizen. Seed ${a.seed} · Datenstand ${a.hash.slice(0,12)}.</p>
      <p>Methoden nach Graham (2017), DOI 10.3982/ECTA12679, und Dekker et al. (2007), DOI 10.1007/s11336-007-9016-1.</p></details>
    </div>`;
  }
  function csv(a){
    const lines=[['Modell','Term','Logit_Beta','Tetraden_Beta','Rang_Steigung','MRQAP_t','MRQAP_p','Permutationen','Seed','N','Paare','Tetraden_Personen','Datenstand','Version','Beobachtet','B4_N','B4_Mittel_J']];
    for(const r of a.rows)for(const k of ['one',...r.keys]){
      const t=k===r.target?r.test:null;
      lines.push([r.id,k,r.base.beta?.[k],r.adjusted?.beta?.[k],t?.slope,t?.t,t?.p,t?.count,a.seed,a.n,a.dyads,a.contributors,a.hash,lib.version,a.known,null,null]);
    }
    a.ordinal.forEach((x,i)=>lines.push(['M07',i?'J_F_G_P_B_L':'J',null,null,x.slope,x.t,null,x.valid,a.seed,a.n,a.dyads,null,a.hash,lib.version,x.n,null,null]));
    a.modes.forEach(x=>lines.push(['M08',x.mode||'NA',null,null,null,null,null,null,a.seed,a.n,a.dyads,null,a.hash,lib.version,null,x.n,x.mode&&x.n>=3?x.mean:null]));
    return '\ufeff'+lines.map(row=>row.map(x=>typeof x==='number'?String(x).replace('.',','):x??'').join(';')).join('\r\n');
  }
  async function prepareInput(ctx,records,withValidation=false){
    const d=J.create(records,ctx.persons);
    const open=records.flatMap(root.NXTBinaryLocationMatrix.evidence).filter(row=>!row[3]);
    // Use the same corrected C2 floors for the narrower team sensitivity measure.
    const places=ctx.places.filter(p=>p.source_question!=='C2').concat(records.flatMap(r=>
      r.visits.filter(v=>v.source==='C2').map(v=>({person_code:r.person_code,source_question:'C2',
        category:v.category,building:v.b,floor:v.key?.split(' ')[1],reviewed:true}))));
    const s=root.NXTB3.prepare(J,d,{...ctx,places});
    let strictIssue='';
    if(d.strict){
      try{s.data.strict=J.prepare(d.strict,ctx.pairs).data.J;}
      catch(e){if(!withValidation)throw e;strictIssue='Jaccard B nicht verfügbar: '+e.message;}
      s.assumedLocations=records.reduce((n,r)=>n+(r.visits||[]).filter(v=>v.assumed).length+(r.c7Assumed||[]).length,0);
    }
    s.openLocations=open.length;
    s.affectedPersons=new Set(open.map(row=>row[0])).size;
    return {s,h:await fingerprint([lib.version,d.eligible,s.data]),...(withValidation?{validation:root.NXTValidation.capture(s,ctx,d.eligible,strictIssue)}:{})};
  }
  // No invented Jaccard values. The shared B3 population and control coding
  // are identical to the full input path; the optional site source is separate.
  async function prepareWithoutLocations(ctx,locationIssue=''){
    const d=J.population(ctx.persons),s=root.NXTB3.prepare(J,d,ctx);
    return {s,h:await fingerprint([lib.version,d.eligible,s.data]),validation:root.NXTValidation.capture(s,ctx,d.eligible,'',locationIssue)};
  }
  async function prepareValidation(ctx,read,verify,spatial){
    if(spatial){
      let records;
      try{records=await read();}
      catch(e){if(!e.locationUnavailable)throw e;await verify();return prepareWithoutLocations(ctx,e.message);}
      try{return await prepareInput(ctx,records,true);}
      catch(e){
        if(!/^(Personen- und Ortsdaten stimmen nicht überein|Jaccard ist für mindestens ein Modellpaar undefiniert)/.test(e.message))throw e;
        await verify();return prepareWithoutLocations(ctx,e.message);
      }
    }
    await verify();return prepareWithoutLocations(ctx);
  }
  function createSession(){
    const drafts=Object.fromEntries(lib.models.map(m=>[m.id,m.formula]));
    const runs={},errors={},errorDetails={},calibrations={};
    let el,source,authorize,read,verify,active='M05',view='editor',mode='standard',notice='',phase='',job='',epoch=0;
    let dataset=null,hash='',runtime=null,odds=false,term='edgecov.J',started=0,clock;
    const validation=root.NXTValidationUI?.create({
      load:async spatial=>{const ctx=source;const current=await prepareValidation(ctx,read,verify,spatial);if(ctx!==source)throw Error('Sitzung geändert.');return current;},
      authorize:()=>authorize(),changed:()=>render()
    });
    const model=id=>lib.models.find(m=>m.id===id);
    const list=()=>lib.models.flatMap(m=>runs[m.id]?[runs[m.id]]:[]);
    const btn=(action,label,primary=false,disabled=false)=>`<button type="button" class="btn btn-${primary?'primary':'light'}" data-er="${action}" ${disabled?'disabled':''}>${label}</button>`;
    let comparisonRun=null,stopWorker=null,step=0,current=null;
    const attempts=[];
    function finish(status,error){
      if(!current)return;
      Object.assign(current,{status,durationMs:Date.now()-current.start,error});
      current=null;
    }
    function begin(id,formula,seed,key){
      current={id,formula,seed,key,hash,start:Date.now(),status:'running'};
      attempts.push(current);
    }
    async function estimate(id,formula,seed,key){
      begin(id,formula,seed,key);
      let timer;
      // Actual 36-person MCMLE runs may take several minutes; cap each attempt
      // independently so one slow fit cannot exhaust a whole series.
      const limit=600000;
      try{
        runtime??=root.NXTRuntime.create(setPhase);
        const answer=await Promise.race([runtime.run(lib.inputs(dataset.data)+'\n'+lib.script(formula,seed)),
          new Promise((_,reject)=>{timer=setTimeout(()=>{
            const message='Zeitlimit von 10 Minuten für diesen Modelllauf erreicht. R wurde beendet. Bisherige Ergebnisse bleiben verfügbar.';
            const previous=runtime;runtime=null;reject(Error(message));previous?.close(message);
          },limit);})]);
        return answer;
      }finally{clearTimeout(timer);}
    }
    function compareLocal(data){
      return new Promise((resolve,reject)=>{
        const worker=new Worker('../js/nxt-analysis.js?v=places162');
        const timer=setTimeout(()=>stopWorker?.('Zeitlimit für die Vergleichsrechnung erreicht.'),120000);
        function done(error,result){
          clearTimeout(timer);worker.terminate();stopWorker=null;
          if(error)reject(Error(error));else resolve(result);
        }
        stopWorker=message=>done(message);
        worker.onerror=()=>done('Lokale Berechnung konnte nicht ausgeführt werden. Seite neu laden.');
        worker.onmessage=({data:d})=>{
          if(d.result||d.error)return done(d.error,d.result);
          step=d.step;phase=d.phase;
          const bar=el?.querySelector('.na-progress progress'),info=el?.querySelector('.na-progress span');
          if(bar)bar.value=step;if(info)info.textContent=phase;
        };
        worker.postMessage(data);
      });
    }
    const book=root.NXTERGMWorkbook;
    let excelScope='all',excelNotice='';
    function snapshot(){
      return {input:hash,version:lib.version,webr:'0.6.0',n:dataset.n,dyads:dataset.dyads,edges:dataset.edges,b1:dataset.b1,
        observed:dataset.observed,missing:dataset.missing,rule:'B1 OR & B3 mean >= 3; missing = NA',
        runs:list(),calibrations,errors,errorDetails,attempts,comparisonRun};
    }
    function excelPanel(locked){
      const disabled=locked?'disabled':'';
      const options=book.models.map(m=>'<option value="'+m.id+'" '+(excelScope===m.id?'selected':'')+'>'+m.id+' · '+esc(m.name)+'</option>').join('');
      const ready=dataset&&book.available(snapshot(),excelScope);
      return `<section class="er-excel" aria-label="Excel-Export">
        <h3>Excel-Export <span class="er-badge">.xlsx</span></h3>
        <p>Ergebnisse, Diagramme und Diagnostik für alle Modelle oder ein einzelnes Modell. Ausstehende und abgebrochene Läufe sind gekennzeichnet.</p>
        <div class="er-actions"><label>Umfang<select data-er-scope ${disabled}><option value="all">Gesamtbericht · M01–M08</option>${options}</select></label>
        ${btn('xlsx','Excel herunterladen',true,locked||!ready)}
        ${btn('archive','JSON-Protokoll in Excel umwandeln',false,locked)}
        <input hidden type="file" accept=".json,application/json" data-er-archive aria-label="Gespeichertes Laufprotokoll"></div>
        <small>Die Auswahl gilt auch für gespeicherte Protokolle derselben Version und desselben Datenstands. Die Umwandlung erfolgt lokal und verändert die Sitzung nicht.</small>
        <div role="status" data-er-feedback>${esc(excelNotice||(!ready&&!locked?'Für den direkten Download zuerst die gewählte Analyse berechnen.':''))}</div>
      </section>`;
    }
    function overview(locked){
      return `<section class="na-start" aria-label="Analyse starten">
        <div class="er-line"><div><h3>Schnellanalyse · M01–M08</h3>
        <p>Logit und Tetraden-Logit für regelmäßige Kontakte, Häufigkeitsanalyse und spontane Gespräche. Der Komplettlauf startet anschließend die sechs Standard-ERGMs in R. Eigene Entwürfe gelten nur im R-Bereich unten.</p></div>
        <div class="er-actions">${validation?.busy?'<p>Wissenschaftliche Validierung läuft.</p>':locked?btn('stop','Berechnung abbrechen'):btn('full','Komplettlauf starten',true)+btn('analysis','Nur Schnellanalyse')+btn('inspect','Daten prüfen')}</div></div>
        ${job?`<div role="status" class="na-progress"><span>${esc(job+' · '+phase)}</span> · <time data-er-time>${elapsed()}</time>${job==='Vergleich'?`<progress max="19" value="${step}" aria-label="Fortschritt"></progress>`:''}</div>`:`<div class="na-notice" role="status">${esc(/Vergleich|Teilresultate|Schnellanalyse|Zeitlimit|Gesamtlimit/.test(notice)?notice:"")}</div>`}
        ${comparisonRun||attempts.length?`<div class="er-actions">${comparisonRun?btn('csv','Koeffizienten (.csv)',false,locked):''}${btn('save','Laufprotokoll (.json)',false,locked)}</div>`:''}
        ${excelPanel(locked)}
        ${comparisonRun?report(comparisonRun):''}</section>`;
    }
    function elapsed(){
      const seconds=Math.floor((Date.now()-started)/1000);
      return Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
    }
    function render(focus){
      if(!el?.isConnected)return;
      const m=model(active),a=runs[active],locked=!!job||!!validation?.busy,history=list(),diff=drafts[active]!==m.formula;
      const plan=m.formula.includes('gwdegree')?lib.calibrationPlan(active):[];
      const stats=dataset?[[dataset.n+' / '+dataset.total,'Personen'],[dataset.observed+' / '+dataset.dyads,'Paare mit bekanntem Status'],[dataset.edges,'Regelmäßige Kontakte'],[dataset.missing,'B3 unbekannt']]:[];
      const status=job?[job,phase].filter(Boolean).join(' · '):notice;
      el.innerHTML=`<div class="er-line"><div><div class="eyebrow">Jaccard A · B3 ≥ 3</div><h2>Regelmäßiger fachlicher Austausch</h2></div>
        <span class="er-badge">${lib.version} · OR-Regel</span></div>
        <p>Mindestens eine Nennung und im Mittel mehrmals monatlich oder häufiger. Eine fehlende Häufigkeit bleibt unbekannt.</p>
        ${mode==='standard'?'':'<p class="er-alert">Die aktuelle Filterauswahl hat keinen Einfluss auf die feste Modellpopulation.</p>'}
        ${dataset?`<div class="er-stats">${stats.map(([v,k])=>`<div><strong>${v}</strong><span>${k}</span></div>`).join('')}</div>
          <p>B1 insgesamt ${dataset.b1} · Dichte ${fmt(100*dataset.edges/dataset.observed,2)} % der beobachteten Paare · Ø Jaccard A ${fmt(dataset.meanJ)}. Je Modellpaar sind mindestens ${dataset.minKnown} von ${dataset.sites} Orten beidseitig bekannt. Datenstand ${hash.slice(0,12)}.</p>
          ${dataset.openLocations?'<p class="er-alert">Vorläufig · '+dataset.openLocations+' offene Ortsangaben bei '+dataset.affectedPersons+' Personen. Details im V1-Export unter „Prüfbedarf“. Nach Klärung die räumlichen Modelle neu berechnen.</p>':''}`:''}
        <a class="text-link" href="#hypotheses">Zur Hypothesenanalyse mit diesen Ergebnissen →</a>
        ${overview(locked)}
        <h3>ERGM in R · Referenzmodelle und Diagnostik</h3>
        <p>Für die geplanten Strukturmodelle separat starten. WebR lädt beim ersten Mal Statistikpakete. Jeder R-Lauf hat ein eigenes Zeitlimit von 10 Minuten einschließlich Laden. Komplexe Modelle können mehrere Minuten dauern. Bei einem Modellzeitlimit wird die Serie mit dem nächsten Modell fortgesetzt. Die Vergleichsrechnung und bereits berechnete Ergebnisse bleiben erhalten.</p>
        <div class="er-space"><div role="group" aria-label="Modellbibliothek" class="er-library">
        ${lib.models.map(o=>`<button type="button" data-er="select" data-id="${o.id}" aria-pressed="${o.id===active}" ${validation?.busy?'disabled':''}>
          <strong>${o.id}</strong><span>${esc(o.name)}<small>${o.id===job?'Berechnung läuft':errors[o.id]?'Schätzung prüfen':runs[o.id]?'Berechnet':o.tag}</small></span></button>`).join('')}</div>
        <div class="er-detail"><div class="er-tabs" role="group" aria-label="ERGM-Ansicht">
        ${[['editor','R-Formel'],['result','Ergebnis'],['compare','Vergleich'],...(plan.length?[['calibration','Stufenprüfung']]:[]),...(validation?[['validation','Wissenschaftliche Validierung']]:[])].map(([key,label])=>`<button type="button" data-er="${key}" aria-pressed="${view===key}" ${validation?.busy&&key!=='validation'?'disabled':''}>${label}</button>`).join('')}</div>
        <div class="er-line"><h3>${active} · ${esc(m.name)}</h3><span class="er-badge">${diff?'Eigene Formel':m.tag}</span></div><p>${esc(m.question)}</p>
        ${a&&a.formula!==drafts[active]?'<p class="er-alert">Die aktuelle Formel weicht vom letzten Lauf ab. Ergebnisse und R-Download beziehen sich auf die zuletzt berechnete Formel.</p>':''}
        ${errors[active]?`<p role="alert" class="er-alert">Keine freigegebene Schätzung. ${esc(errors[active])}</p><details class="er-info"><summary>R-Fehlerdetails</summary><pre>${esc(errorDetails[active]||errors[active])}</pre></details>`:''}
        ${view==='validation'?'<div data-validation-host></div>':view==='editor'?`<label class="sr-only" for="er-code">R-Modellformel</label>
          <textarea id="er-code" spellcheck="false" autocapitalize="off" maxlength="1600" rows="9" ${locked?'readonly':''}>${esc(drafts[active])}</textarea>
          <div class="er-line"><small data-er-edit>${diff?'Bearbeiteter Entwurf':'Standardformel'} · Seed ${lib.seed}</small>
          ${btn('reset','Zurücksetzen',false,locked)}</div>
          ${m.formula.includes('gwdegree')?`<details class="er-info"><summary>Schätzprobleme eingrenzen</summary>
          <p>Diese Abweichungen sind ausschließlich Vergleichsmodelle zur Kalibrierung und Ursachenanalyse. Die ursprüngliche Formel bleibt über Zurücksetzen verfügbar. Ergebnisse werden als eigene Formeln ausgewiesen.</p>
          <div class="er-actions">
            ${btn('dyadic','Nur Kontrollvariablen',false,locked)} ${btn('degree','+ GWDegree',false,locked)}
            ${btn('shared','+ GWESP',false,locked)} ${btn('calibrated','Beide Strukturterme (1,5 / 0,75)',false,locked)}
            ${btn('combined-low','Beide Strukturterme (0,5 / 0,25)',false,locked)}
            ${btn('calibrate','Stufenprüfung für '+active+' starten',true,locked)}
          </div></details>`:''}
          <details class="er-info"><summary>Terme und vollständiges R-Skript</summary>
          <p>Bearbeitbar sind die Modellterme nach net ~ edges. Zulässig sind edgecov(J), edgecov(F), edgecov(G), edgecov(P), edgecov(L), edgecov(B), edgecov(JF), gwdegree und gwesp mit festem Decay. Der R-Code wird daraus erzeugt.</p>
          <pre data-er-script>${esc(scriptPreview())}</pre></details>`:
        view==='result'?(a?results(a,odds):'<p>Für dieses Modell liegt noch kein erfolgreicher Lauf vor.</p>'):
        view==='calibration'&&plan.length?calibrationView(plan,calibrations[active]):
        history.length?comparison(history,term):'<p>Hier erscheinen die Effekte und Gütemaße der berechneten Modelle.</p>'}
        </div></div>
        <div class="er-actions">${validation?.busy?'':locked?btn('stop','Berechnung abbrechen'):btn('run',active+' in R berechnen')+btn('all','Alle sechs in R berechnen')}
        ${dataset&&book.available(snapshot(),active)?btn('single',active+' als Excel (.xlsx)',false,locked):''}
        ${dataset?btn('script',a?'R-Skript mit Daten':'R-Entwurf mit Daten',false,locked):''}</div>
        <div class="er-status">${job?'<span class="spinner" aria-hidden="true"></span>':''}<span>${esc(job?status:/Vergleich|Teilresultate|Schnellanalyse|Zeitlimit|Gesamtlimit/.test(notice)?"":notice)}</span> ${job?'<span data-er-time>'+elapsed()+'</span>':''}</div>
        <p>Entwürfe und Ergebnisse bleiben bis zur Aktualisierung oder Abmeldung in dieser Sitzung. Gespeicherte Dateien gehören in die geschützte Forschungsablage.</p>
        ${method}`;
      if(view==='validation')validation?.mount(el.querySelector('[data-validation-host]'),active,!!job);
      if(focus)el.querySelector(focus)?.focus({preventScroll:true});
    }
    function scriptPreview(){try{return lib.script(drafts[active]);}catch(e){return e.message;}}
    function setPhase(message){phase=message;render();}
    async function check(ticket){
      const ctx=source;
      const records=await read();
      if(ticket!==epoch||ctx!==source)throw Error('Sitzung abgelaufen.');
      const {s,h}=await prepareInput(ctx,records);
      if(ticket!==epoch)throw Error('Sitzung abgelaufen.');
      if(hash&&h!==hash){
        for(const group of [runs,errors,errorDetails,calibrations])for(const k of Object.keys(group))delete group[k];
        dataset=null;hash='';comparisonRun=null;attempts.length=0;
        throw Error('Die Forschungsdaten haben sich geändert. Bitte die Seite aktualisieren.');
      }
      dataset=s;hash=h;
    }
    function cancel(){
      ++epoch;finish('cancelled','Manuell beendet');stopWorker?.('Abgebrochen');runtime?.close();runtime=null;clearInterval(clock);job='';phase='';
    }
    function failure(e){
      const message=String(e?.message||e);
      if(/did not mix/i.test(message))return 'Die Markov-Kette hat sich nicht ausreichend durchmischt. Keine belastbare Schätzung. Überprüfe die R-Fehlerdetails.';
      if(/converg|degenera|stabile, vollständige Schätzung/i.test(message))return 'Konvergenz oder Modellstabilität konnte nicht bestätigt werden. Überprüfe die R-Fehlerdetails.';
      if(/membership|export|snapshot|context|session|rolle|zugriff|access/i.test(message))return 'Berechtigung oder Datenstand geändert. Bitte aktualisieren.';
      return message.slice(0,600);
    }
    async function execute(action,file){
      if(job||validation?.busy)return;
      const ticket=++epoch,selected=active;
      const excel=['xlsx','single','archive'].includes(action),scope=action==='single'?active:excelScope;
      excelNotice='';
      const queue=action==='all'||action==='full'?lib.models.map(m=>m.id):[active];
      started=Date.now();job='Prüfung';notice='';phase='Daten und Zugriff werden geprüft';render();
      clock=setInterval(()=>{el?.querySelectorAll('[data-er-time]').forEach(t=>t.textContent=elapsed());},1000);
      try{
        const formulas={};
        if(['run','all'].includes(action))for(const id of queue)formulas[id]=lib.compile(drafts[id]);
        await check(ticket);if(ticket!==epoch)return;
        if(action==='analysis'||action==='full'){
          step=0;job='Vergleich';phase='Vergleichsrechnung wird vorbereitet';render();
          begin('Vergleich','B3 Logit / Tetraden-Logit / Rang-MRQAP / B4',20261221,'analysis');
          const result=await compareLocal(dataset.data);
          if(ticket!==epoch)return;
          await authorize();if(ticket!==epoch)return;
          comparisonRun={...result,hash,imputed:dataset.imputed,unresolved:dataset.unresolved,n:dataset.n,dyads:dataset.dyads,time:new Date().toISOString()};
          const incomplete=[...result.ordinal,...Object.values(result.sensitivity)].some(x=>x.error)||result.rows.some(r=>r.base.error||r.test?.error||r.adjusted?.error);
          finish(incomplete?'partial':'computed');
          notice=(incomplete?'Teilresultate · Hinweise prüfen':'Vergleich abgeschlossen')+' · '+elapsed();
          if(action==='analysis')return;
          for(const id of queue)formulas[id]=model(id).formula;
        }
        if(excel){
          let data={...snapshot(),locations:{open:dataset.openLocations,affected:dataset.affectedPersons,meanJ:dataset.meanJ,sites:dataset.sites,minKnown:dataset.minKnown}};
          if(file){
            if(file.size>8*1024*1024)throw Error('Das Protokoll ist größer als 8 MB.');
            try{data=book.validate(JSON.parse(await file.text()));}
            catch{throw Error('Bitte ein vollständiges JSON-Laufprotokoll aus '+lib.version+' auswählen.');}
            if(ticket!==epoch)return;
            if(data.input!==hash||['n','dyads','observed','missing','edges','b1'].some(k=>data[k]!==dataset[k]))
              throw Error('Das Protokoll gehört zu einem anderen Datenstand.');
          }
          if(!book.available(data,scope))throw Error('Für diese Auswahl liegen keine Ergebnisse vor.');
          const blob=book.export(data,scope,!!file);
          await authorize();if(ticket!==epoch)return;
          download('NXT_'+(scope==='all'?'Gesamtbericht':scope)+'_'+hash.slice(0,12)+'.xlsx',blob);
          excelNotice=notice='Excel-Datei für '+(scope==='all'?'alle Modelle':scope)+' vorbereitet.';
          return;
        }
        if(action==='csv'&&comparisonRun){download('NXT_Vergleich_'+hash.slice(0,12)+'.csv',csv(comparisonRun));notice='CSV vorbereitet.';return;}
        if(action==='inspect'){notice='Daten geprüft. '+dataset.observed+' beobachtete Paare, '+dataset.missing+' unbekannt.';return;}
        if(action==='save'||action==='script'){
          const a=runs[selected];
          if(action==='save')download('NXT_ERGM_'+hash.slice(0,12)+'.json',JSON.stringify({...snapshot(),runs:list().map(a=>({...a,script:lib.script(a.formula,a.seed)}))},null,2));
          else download('NXT_'+selected+'_'+hash.slice(0,12)+'.R','# Interne Forschungsdaten · '+hash+'\n'+lib.inputs(dataset.data)+'\n'+lib.script(a?.formula||drafts[selected],a?.seed||lib.seed)+'\n');
          notice='Download vorbereitet.';return;
        }
        if(action==='calibrate'){
          const plan=lib.calibrationPlan(selected),entries={};
          calibrations[selected]=entries;view='calibration';active=selected;
          let count=0;
          for(const p of plan){
            if(ticket!==epoch)return;
            job=selected+' · '+p.label;phase='Berechnung wird vorbereitet';
            entries[p.key]={status:'running',formula:p.formula,seed:p.seed,hash};
            render();
            try{
              const answer=await estimate(selected,p.formula,p.seed,p.key);
              if(ticket!==epoch)return;
              if(!Array.isArray(answer.terms)||!answer.terms.length||answer.terms.some(t=>![t.beta,t.se,t.p,t.low,t.high].every(Number.isFinite)))throw Error('Ungültige Koeffizienten.');
              await authorize();if(ticket!==epoch)return;
              entries[p.key]={...entries[p.key],status:'computed',result:answer,time:new Date().toISOString()};
              finish('computed');count++;
            }catch(e){
              if(ticket!==epoch)return;
              entries[p.key]={...entries[p.key],status:'error',error:String(e?.message||e).slice(0,2000),time:new Date().toISOString()};
              finish(/Zeitlimit|Gesamtlimit/.test(e.message)?'timeout':'error',String(e.message).slice(0,2000));
              if(/Zeitlimit von 10 Minuten/.test(e.message)&&phase.startsWith('Modell wird')){runtime?.close();runtime=null;continue;}
              if(/Zeitlimit|Gesamtlimit/.test(e.message)||!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
                runtime?.close();runtime=null;throw e;
              }
            }
          }
          notice=count+' von '+plan.length+' Stufen berechnet · '+elapsed()+'. Fachliche Prüfung ausstehend.';
          return;
        }
        let success=0;
        if(queue.length>1)for(const id of queue){delete runs[id];delete errors[id];delete errorDetails[id];}
        for(const id of queue){
          if(ticket!==epoch)return;
          job=id;phase='Berechnung wird vorbereitet';delete errors[id];delete errorDetails[id];delete runs[id];render();
          try{
            const answer=await estimate(id,formulas[id],lib.seed,action);
            if(ticket!==epoch)return;
            if(!Array.isArray(answer.terms)||!answer.terms.length||answer.terms.some(t=>![t.beta,t.se,t.p,t.low,t.high].every(Number.isFinite)))throw Error('Ungültige Koeffizienten.');
            await authorize();if(ticket!==epoch)return;
            runs[id]={...answer,id,formula:formulas[id],custom:formulas[id]!==model(id).formula,hash,time:new Date().toISOString()};
            finish('computed');success++;
          }catch(e){
            if(ticket!==epoch)return;
            errors[id]=failure(e);errorDetails[id]=String(e?.message||e).slice(0,2000);
            finish(/Zeitlimit|Gesamtlimit/.test(e.message)?'timeout':'error',String(e.message).slice(0,2000));
              if(/Zeitlimit von 10 Minuten/.test(e.message)&&phase.startsWith('Modell wird')){runtime?.close();runtime=null;continue;}
              if(/Zeitlimit|Gesamtlimit/.test(e.message)||!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
              runtime?.close();runtime=null;throw e;
            }
          }
        }
        notice=(action==='full'?'Schnellanalyse beendet. R · ':'')+success+' von '+queue.length+' Modellen berechnet · '+elapsed()+'. '+(success<queue.length?'Fehlgeschlagene Läufe sind markiert.':'Ergebnisse vorläufig.');
        if(success){view=queue.length>1?'compare':'result';if(!runs[active])active=queue.find(id=>runs[id]);}
      }catch(e){if(ticket===epoch){finish(/Zeitlimit/.test(e.message)?'timeout':'error',failure(e));notice=failure(e);if(excel)excelNotice=notice;}}
      finally{if(ticket===epoch){job='';phase='';clearInterval(clock);render(action==='analysis'?'[data-er="analysis"]':action==='inspect'?'[data-er="inspect"]':'[data-er="'+action+'"]');}}
    }
    function click(event){
      const b=event.target.closest('button[data-er]');if(!b)return;
      const action=b.dataset.er;
      if(action==='archive'){el.querySelector('[data-er-archive]').click();return;}
      if(action==='stop'){if(validation?.busy)return;cancel();for(const entries of Object.values(calibrations))for(const e of Object.values(entries))if(e.status==='running'){e.status='error';e.error='Berechnung abgebrochen.';}notice='Berechnung abgebrochen.';}
      else if(action==='select'){active=b.dataset.id;view=runs[active]?'result':calibrations[active]?'calibration':'editor';}
      else if(action==='reset'){drafts[active]=model(active).formula;notice='Ursprüngliche Modellformel wiederhergestellt.';}
      else if(['calibrated','degree','shared','dyadic','combined-low'].includes(action)){drafts[active]=lib.variantFormula(active,action);notice='Testvariante geladen. Ergebnisse benötigen eine separate Prüfung.';}
      else if(['editor','result','compare','calibration','validation'].includes(action))view=action;
      else {execute(action);return;}
      render('[data-er="'+(action==='stop'?'run':action)+'"]'+(action==='select'?'[data-id="'+active+'"]':''));
    }
    return {
      resultsFor(h){return !job&&dataset&&hash===h&&book.available(snapshot(),'all')?snapshot():null;},
      focusModel(id){if(!job&&!validation?.busy&&model(id)){active=id;view=runs[id]?'result':'editor';}},
      destroy(){validation?.destroy();cancel();comparisonRun=null;attempts.length=0;el=null;source=null;read=null;authorize=null;verify=null;dataset=null;},
      mount(host,ctx,access,load,analysisMode,verifySnapshot){
        el=document.createElement('section');el.className='panel er-lab';el.setAttribute('aria-label','ERGM mit WebR');
        host.prepend(el);source=ctx;authorize=access;read=load;verify=verifySnapshot;mode=analysisMode;
        el.addEventListener('click',click);
        el.addEventListener('input',e=>{
          if(e.target.id!=='er-code'||job)return;
          drafts[active]=e.target.value;
          el.querySelector('.er-detail .er-badge').textContent=drafts[active]===model(active).formula?model(active).tag:'Eigene Formel';
          el.querySelector('[data-er-edit]').textContent=(drafts[active]===model(active).formula?'Standardformel':'Bearbeiteter Entwurf')+' · Seed '+lib.seed;
          el.querySelector('[data-er-script]').textContent=scriptPreview();
        });
        el.addEventListener('change',e=>{
          if(e.target.matches('[data-er-scope]')){
            excelScope=e.target.value;excelNotice='';
            const ready=dataset&&book.available(snapshot(),excelScope);
            el.querySelector('[data-er="xlsx"]').disabled=!ready||!!job;
            el.querySelector('[data-er-feedback]').textContent=ready?'':'Für den direkten Download zuerst die gewählte Analyse berechnen.';
          }
          if(e.target.matches('[data-er-archive]')&&e.target.files[0])execute('archive',e.target.files[0]);
          if(e.target.matches('[data-er-scale]')){odds=e.target.value==='odds';render('[data-er-scale]');}
          if(e.target.matches('[data-er-term]')){term=e.target.value;render('[data-er-term]');}
        });
        render();
      }
    };
  }
  root.NXTERGMLab=Object.freeze({createSession,prepareInput,prepareValidation});
})(globalThis);
