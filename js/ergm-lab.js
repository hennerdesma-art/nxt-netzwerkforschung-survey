/* NXT · AP06–07 · Browser ERGM workspace for the fixed, consented model population. */
(function(root){
  'use strict';
  const lib=root.NXTERGM, J=root.NXTJaccard;
  const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,k=3)=>Number.isFinite(v)?v.toLocaleString('de-DE',{minimumFractionDigits:k,maximumFractionDigits:k}):'–';
  const prob=p=>Number.isFinite(p)&&p<.001?'&lt; 0,001':fmt(p);
  const title=t=>({'edges':'Kanten','edgecov.J':'Jaccard A','edgecov.F':'Fachunterschied',
    'edgecov.B':'Gleiches Gebäude','edgecov.P':'Gemeinsame Präsenztage','edgecov.G':'Gleiche Gruppe',
    'edgecov.JF':'Jaccard × Fachunterschied'}[t]||t);
  const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),x=>x.toString(16).padStart(2,'0')).join('');
  const method=`<details class="er-info"><summary>Datengrundlage und Modellannahmen</summary>
    <p>Alle sechs Modelle verwenden dieselben Personen mit Angaben zu Fach, Gruppe, Präsenz und Bürogebäude. Globale Filter ändern diese Stichprobe nicht. B1 bildet eine ungerichtete Kante, sobald eine Person die andere nennt. Selbstbeziehungen sind ausgeschlossen.</p>
    <p>Jaccard A berücksichtigt das Büro, weitere Gebäudeetagen, eigenständige Orte und Ankunftsorte. Von den beidseitig bekannten Orten zählen gemeinsame Nennungen im Verhältnis zu allen Nennungen des Paares. Der Wert misst mögliche räumliche Überschneidungen. Der Zeitpunkt eines Aufenthalts ist unbekannt.</p>
    <p>F = unterschiedliches Fach (1), G = gleiche Mitarbeitergruppe (1), P = gemeinsame Präsenztage (0–5), B = gleiches Bürogebäude (1), J = Jaccard A (0–1), JF = J × F. Die Fachzuordnung folgt den hinterlegten Fachschlüsseln. GWDegree berücksichtigt Gradunterschiede, GWESP den Zusammenhang mit gemeinsamen Kontakten.</p>
    <p>H01a erwartet einen positiven Zusammenhang. H01b prüft in M05 einen Zusammenhang in beide Richtungen. H02 bezieht sich auf den Interaktionsterm in M06; ein positiver Jaccard-Haupteffekt wird dafür nicht vorausgesetzt. H03 und die Robustheitsvarianten einschließlich Jaccard B bleiben getrennt.</p>
    <p>Wald-Tests, zweiseitig, α = 0,05, 95-%-Konfidenzintervalle. Die Ergebnisse sind vorläufig. Konvergenz, Modellgüte und Sensitivität müssen vor der Interpretation beurteilt werden.</p></details>`;
  function download(name,text){
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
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
    return `<h3>Modellgüte</h3><p>Beobachtetes Netzwerk im Vergleich zu 100 simulierten Netzwerken. Der Bereich umfasst die mittleren 95 % der simulierten Werte.</p>
      ${gof.length?`<div class="er-scroll"><table><thead><tr><th>Merkmal</th><th>Beobachtet</th><th>Simuliertes Mittel</th><th>95-%-Bereich</th><th>Einordnung</th></tr></thead><tbody>
      ${gof.map(g=>`<tr><th>${esc(g.measure)}</th><td>${fmt(g.observed,2)}</td><td>${fmt(g.mean,2)}</td><td>${fmt(g.low,2)} – ${fmt(g.high,2)}</td><td class="${deviates(g)?'er-alert':''}">${deviates(g)?'Außerhalb':'Innerhalb'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="er-alert">Keine Simulationsdiagnostik verfügbar.</p>'}
      <p>Iterationen ${fmt(a.iterations,0)} · Kleinste effektive Stichprobe der Markov-Kette ${fmt(a.ess,1)}. Bei dyadenunabhängigen Modellen entfällt die MCMC-Diagnostik.</p>
      ${a.design?`<p>Dyadisches Design: Rang ${fmt(a.design.rank,0)} / ${fmt(a.design.columns,0)} · Konditionszahl ${fmt(a.design.kappa,2)} · Initialisierung ${esc(a.initialization)}</p>`:''}
      ${chain.length?`<details class="er-info"><summary>Streuung und effektive Stichprobe je Modellterm</summary><div class="er-scroll"><table><thead><tr><th>Term</th><th>SD</th><th>ESS</th><th>Minimum</th><th>Maximum</th></tr></thead><tbody>${chain.map(t=>`<tr><th>${esc(title(t.term))}</th><td>${fmt(t.sd)}</td><td>${fmt(t.ess,1)}</td><td>${fmt(t.min)}</td><td>${fmt(t.max)}</td></tr>`).join('')}</tbody></table></div></details>`:''}
      ${chain.length?`<p class="${chain.some(c=>!(c.sd>0&&c.ess>=128))?'er-alert':'er-reading'}">${chain.some(c=>!(c.sd>0&&c.ess>=128))?'Mindestens ein Term ohne Streuung oder mit ESS unter 128.':'Alle Terme mit Streuung und ESS ab 128.'} Dies allein belegt keine Konvergenz.</p>`:a.formula?.includes('gw')?'<p class="er-alert">Keine auswertbare Kettendiagnostik.</p>':''}
      ${a.trace_blocks?.length&&chain.length?`<details class="er-info"><summary>Kettenverlauf · Mittelwerte je Zeitblock</summary><div class="er-scroll" tabindex="0"><table><thead><tr><th>Block</th>${chain.map(c=>'<th>'+esc(title(c.term))+'</th>').join('')}</tr></thead><tbody>${a.trace_blocks.map((v,i)=>`<tr><th>${i+1}</th>${[v].flat().map(x=>'<td>'+fmt(x)+'</td>').join('')}</tr>`).join('')}</tbody></table></div></details>`:''}
      ${a.messages?.length?`<details class="er-info"><summary>R-Verlauf</summary><pre>${esc([a.messages].flat().join('\n'))}</pre></details>`:''}
      ${a.warnings.map(x=>'<p class="er-alert">'+esc(x)+'</p>').join('')}`;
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
  const label=k=>({J:'Jaccard A',JF:'Jaccard × Fachunterschied',G:'Gleiche Gruppe',P:'Gemeinsame Präsenztage',F:'Fachunterschied',B:'Gleiches Gebäude',one:'Konstante'}[k]||'Konstante');
  function report(a){
    const rows=a.rows,failed=rows.flatMap(r=>[r.base,r.adjusted,r.test].filter(x=>x?.error).map(x=>r.id+' · '+x.error));
    const cell=(fit,k)=>fmt(fit?.beta?.[k]);
    const qap=r=>fmt(r.test?.p,4);
    const scale=Math.max(.001,...rows.filter(r=>r.target==='J').flatMap(r=>[r.base,r.adjusted].map(f=>Math.abs(f?.beta?.J||0))));
    const plot=(f,kind)=>{
      const v=f?.beta?.J;
      return `<div class="na-effect"><span>${kind}</span><div aria-hidden="true"><i style="left:${50+Math.min(0,v||0)*48/scale}%;width:${Math.abs(v||0)*48/scale}%"></i></div><b>${fmt(v)}</b></div>`;
    };
    return `<div class="na-report">
      <div class="er-line"><h3>Räumliche Überschneidung und Austausch</h3><span class="er-badge">Vorläufig · ${failed.length?'Teilresultate':'Vergleichsrechnung'}</span></div>
      <p>Gradspanne ${a.degreeRange.join('–')} Kontakte. ${fmt(a.contrasts,0)} vergleichbare Kantenanordnungen aus Vierergruppen mit ${a.contributors} von ${a.n} Personen. Die übrigen Personen bleiben in Logit und MRQAP enthalten.</p>
      ${failed.length?`<details class="er-alert"><summary>${failed.length} Teilrechnungen ohne Ergebnis</summary>${failed.map(x=>'<p>'+esc(x)+'</p>').join('')}</details>`:''}
      <div class="na-grid"><section><h3>Jaccard-Koeffizient β</h3><p>Gemeinsame Skala · Mitte bei 0 · je 1,0 Jaccard</p>
        ${rows.filter(r=>r.target==='J').map(r=>`<div class="na-pair"><strong>${r.id} · ${r.id==='M02'?'ohne Kontrollen':r.id==='M04'?'mit F, G und P':'zusätzlich mit Gebäude'}</strong>${plot(r.base,'Logit')}${plot(r.adjusted,'Tetraden')}</div>`).join('')}
        <p>Logit behandelt Paare als unabhängig. Tetraden-Logit vergleicht Anordnungen mit derselben Kontaktzahl je Person. Balken zeigen Punktschätzungen ohne Unsicherheitsintervalle.</p></section>
        <section><h3>Robustheit · MRQAP</h3><p>4.999 Permutationen · zweiseitig · lineares Modell</p>
          <div class="er-scroll" tabindex="0" role="region" aria-label="MRQAP-Ergebnisse"><table><thead><tr><th>Modell</th><th>Term</th><th>Steigung</th><th>p</th></tr></thead><tbody>
          ${rows.slice(1).map(r=>`<tr><th>${r.id}</th><td>${r.target}</td><td>${fmt(r.test.slope)}</td><td>${qap(r)}</td></tr>`).join('')}</tbody></table></div>
          <p>H01a · M02 prüft J ohne Kontrollen. H01b · M05 prüft J bei gleichem Gebäudestatus und gleichen Kontrollen. H02 · M06 prüft den Unterschied der Steigungen (JF).</p>
          <p>Die p-Werte gelten nur für MRQAP. Bei binären Beziehungen ist dies eine ergänzende Prüfung. Die Tests setzen austauschbare Personenlabels unter der jeweiligen Nullhypothese voraus.</p>
        </section></div>
      <h3>Modellgüte der einfachen Logit-Modelle</h3>
      <p>Beobachtung und zentraler 95-%-Bereich aus 200 Simulationen. Abweichungen zeigen, welche Netzwerkmerkmale das Modell unzureichend abbildet.</p>
      <div class="er-scroll" tabindex="0" role="region" aria-label="Simulationsvergleich"><table><thead><tr><th>Modell</th><th>Kanten</th><th>Streuung der Grade</th><th>Dreiecke</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><th>${r.id}</th>${r.base.gof?.map(g=>`<td>${fmt(g.observed,2)} · ${fmt(g.low,2)} – ${fmt(g.high,2)}${g.observed<g.low||g.observed>g.high?'<strong class="na-out">Außerhalb</strong>':'<span class="na-in">Innerhalb</span>'}</td>`).join('')||'<td colspan="3">Keine Schätzung</td>'}</tr>`).join('')}</tbody></table></div>
      <details class="er-info"><summary>Alle Koeffizienten und Prüfwerte</summary>
      ${rows.map(r=>`<h3>${r.id} · ${lib.models.find(m=>m.id===r.id).name}</h3>
        <div class="er-scroll" tabindex="0"><table><thead><tr><th>Term</th><th>Logit β</th><th>Tetraden β</th></tr></thead><tbody>
        ${['one',...r.keys].map(k=>`<tr><th>${label(k)}</th><td>${cell(r.base,k)}</td><td>${cell(r.adjusted,k)}</td></tr>`).join('')}</tbody></table></div>
        ${r.test?.count?`<p>MRQAP · ${label(r.target)} · t = ${fmt(r.test.t)} · 95-%-Bereich der Nullverteilung [${r.test.null95.map(v=>fmt(v)).join(' / ')}] · ${r.test.extreme} mindestens so extreme Werte.</p>`:''}`).join('')}</details>
      <details class="er-info"><summary>Verfahren und Grenzen</summary><p>F, G, P, B und J folgen den Definitionen unten. M01 schätzt nur die Konstante. Für M03–M06 entfallen GWDegree und GWESP in den Vergleichsrechnungen. Im Tetradenvergleich entfällt auch die Konstante. Gemeinsame Kontakte werden dadurch nicht direkt modelliert. Die Vierergruppen überlappen sich.</p>
      <p>MRQAP nach Freedman–Lane permutiert die Residuen des reduzierten Modells mit derselben Vertauschung der Zeilen und Spalten. Je Modell wird ein Term geprüft. p = (extreme Werte + 1) / 5.000, ohne Mehrfachtestkorrektur. Die linearen Steigungen sind keine Logit-Koeffizienten. Seed ${a.seed} · Datenstand ${a.hash.slice(0,12)}.</p>
      <p>Methoden nach Graham (2017), DOI 10.3982/ECTA12679, und Dekker et al. (2007), DOI 10.1007/s11336-007-9016-1.</p></details>
    </div>`;
  }
  function csv(a){
    const lines=[['Modell','Term','Logit_Beta','Tetraden_Beta','MRQAP_Steigung','MRQAP_t','MRQAP_p','Permutationen','Seed','N','Paare','Tetraden_Personen','Datenstand','Version']];
    for(const r of a.rows)for(const k of ['one',...r.keys]){
      const t=k===r.target?r.test:null;
      lines.push([r.id,k,r.base.beta?.[k],r.adjusted?.beta?.[k],t?.slope,t?.t,t?.p,t?.count,a.seed,a.n,a.dyads,a.contributors,a.hash,lib.version]);
    }
    return '\ufeff'+lines.map(row=>row.map(x=>typeof x==='number'?String(x).replace('.',','):x??'').join(';')).join('\r\n');
  }
  function createSession(){
    const drafts=Object.fromEntries(lib.models.map(m=>[m.id,m.formula]));
    const runs={},errors={},errorDetails={},calibrations={};
    let el,source,authorize,read,active='M05',view='editor',mode='standard',notice='',phase='',job='',epoch=0;
    let dataset=null,hash='',runtime=null,odds=false,term='edgecov.J',started=0,clock;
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
      const limit=Math.min(120000,360000-(Date.now()-started));
      if(limit<1){finish('timeout','Gesamtlimit');throw Error('Gesamtlimit von sechs Minuten erreicht.');}
      try{
        runtime??=root.NXTRuntime.create(setPhase);
        const answer=await Promise.race([runtime.run(lib.inputs(dataset.data)+'\n'+lib.script(formula,seed)),
          new Promise((_,reject)=>{timer=setTimeout(()=>{
            const message='Zeitlimit erreicht. R wurde beendet. Bisherige Ergebnisse bleiben verfügbar.';
            const previous=runtime;runtime=null;reject(Error(message));previous?.close(message);
          },limit);})]);
        return answer;
      }finally{clearTimeout(timer);}
    }
    function compareLocal(data){
      return new Promise((resolve,reject)=>{
        const worker=new Worker('../js/nxt-analysis.js?v=ja13');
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
    function overview(locked){
      return `<section class="na-start" aria-label="Analyse starten">
        <div class="er-line"><div><h3>Vergleichsrechnung für M01–M06</h3>
        <p>Daten prüfen, Logit-Modelle schätzen und mit Tetraden-Logit sowie MRQAP vergleichen. Verwendet die festgelegten Variablen unabhängig vom R-Editor.</p></div>
        <div class="er-actions">${locked?btn('stop','Berechnung abbrechen'):btn('analysis',comparisonRun?'Vergleich neu berechnen':'Analyse starten',true)+btn('inspect','Daten prüfen')}</div></div>
        ${locked?`<div role="status" class="na-progress"><span>${esc(phase)}</span> · <time data-er-time>${elapsed()}</time>${job==='Vergleich'?`<progress max="19" value="${step}" aria-label="Fortschritt"></progress>`:''}</div>`:`<div class="na-notice" role="status">${esc(/Vergleich|Teilresultate/.test(notice)?notice:"")}</div>`}
        ${comparisonRun||attempts.length?`<div class="er-actions">${comparisonRun?btn('csv','Koeffizienten (.csv)',false,locked):''}${btn('save','Laufprotokoll (.json)',false,locked)}</div>`:''}
        ${comparisonRun?report(comparisonRun):''}</section>`;
    }
    function elapsed(){
      const seconds=Math.floor((Date.now()-started)/1000);
      return Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
    }
    function render(focus){
      if(!el?.isConnected)return;
      const m=model(active),a=runs[active],locked=!!job,history=list(),diff=drafts[active]!==m.formula;
      const plan=m.formula.includes('gwdegree')?lib.calibrationPlan(active):[];
      const stats=dataset?[[dataset.n+' / '+dataset.total,'Personen'],[dataset.dyads,'Paare'],[dataset.edges,'B1-Kanten'],[fmt(dataset.meanJ),'Ø Jaccard A']]:[];
      const status=job?[job,phase].filter(Boolean).join(' · '):notice;
      el.innerHTML=`<div class="er-line"><div><div class="eyebrow">Jaccard A · B1</div><h2>Netzwerkanalyse</h2></div>
        <span class="er-badge">${lib.version} · OR-Regel</span></div>
        ${overview(locked)}
        ${mode==='standard'?'':'<p class="er-alert">Die aktuelle Filterauswahl hat keinen Einfluss auf die feste Modellpopulation.</p>'}
        ${dataset?`<div class="er-stats">${stats.map(([v,k])=>`<div><strong>${v}</strong><span>${k}</span></div>`).join('')}</div>
          <p>Je Modellpaar sind mindestens ${dataset.minKnown} von ${dataset.sites} Orten beidseitig bekannt. Datenstand ${hash.slice(0,12)}.</p>`:''}
        <h3>ERGM in R · Referenzmodelle und Diagnostik</h3>
        <p>Für die geplanten Strukturmodelle separat starten. WebR lädt beim ersten Mal Statistikpakete. Zeitlimit inklusive Laden je Lauf 2 Minuten, pro Serie 6 Minuten. Die Vergleichsrechnung bleibt erhalten.</p>
        <div class="er-space"><div role="group" aria-label="Modellbibliothek" class="er-library">
        ${lib.models.map(o=>`<button type="button" data-er="select" data-id="${o.id}" aria-pressed="${o.id===active}">
          <strong>${o.id}</strong><span>${esc(o.name)}<small>${o.id===job?'Berechnung läuft':errors[o.id]?'Schätzung prüfen':runs[o.id]?'Berechnet':o.tag}</small></span></button>`).join('')}</div>
        <div class="er-detail"><div class="er-tabs" role="group" aria-label="ERGM-Ansicht">
        ${[['editor','R-Formel'],['result','Ergebnis'],['compare','Vergleich'],...(plan.length?[['calibration','Stufenprüfung']]:[])].map(([key,label])=>`<button type="button" data-er="${key}" aria-pressed="${view===key}">${label}</button>`).join('')}</div>
        <div class="er-line"><h3>${active} · ${esc(m.name)}</h3><span class="er-badge">${diff?'Eigene Formel':m.tag}</span></div><p>${esc(m.question)}</p>
        ${a&&a.formula!==drafts[active]?'<p class="er-alert">Die aktuelle Formel weicht vom letzten Lauf ab. Ergebnisse und R-Download beziehen sich auf die zuletzt berechnete Formel.</p>':''}
        ${errors[active]?`<p role="alert" class="er-alert">Keine freigegebene Schätzung. ${esc(errors[active])}</p><details class="er-info"><summary>R-Fehlerdetails</summary><pre>${esc(errorDetails[active]||errors[active])}</pre></details>`:''}
        ${view==='editor'?`<label class="sr-only" for="er-code">R-Modellformel</label>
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
          <p>Bearbeitbar sind die Modellterme nach net ~ edges. Zulässig sind edgecov(J), edgecov(F), edgecov(G), edgecov(P), edgecov(B), edgecov(JF), gwdegree und gwesp mit festem Decay. Der R-Code wird daraus erzeugt.</p>
          <pre data-er-script>${esc(scriptPreview())}</pre></details>`:
        view==='result'?(a?results(a,odds):'<p>Für dieses Modell liegt noch kein erfolgreicher Lauf vor.</p>'):
        view==='calibration'&&plan.length?calibrationView(plan,calibrations[active]):
        history.length?comparison(history,term):'<p>Hier erscheinen die Effekte und Gütemaße der berechneten Modelle.</p>'}
        </div></div>
        <div class="er-actions">${locked?btn('stop','Berechnung abbrechen'):btn('run',active+' in R berechnen')+btn('all','Alle sechs in R berechnen')}
        ${dataset?btn('script',a?'R-Skript mit Daten':'R-Entwurf mit Daten',false,locked):''}</div>
        <div class="er-status">${locked?'<span class="spinner" aria-hidden="true"></span>':''}<span>${esc(job?status:/Vergleich|Teilresultate/.test(notice)?"":notice)}</span> ${locked?'<span data-er-time>'+elapsed()+'</span>':''}</div>
        <p>Entwürfe und Ergebnisse bleiben bis zur Aktualisierung oder Abmeldung in dieser Sitzung. Gespeicherte Dateien gehören in die geschützte Forschungsablage.</p>
        ${method}`;
      if(focus)el.querySelector(focus)?.focus({preventScroll:true});
    }
    function scriptPreview(){try{return lib.script(drafts[active]);}catch(e){return e.message;}}
    function setPhase(message){phase=message;render();}
    async function check(ticket){
      const ctx=source;
      const records=await read();
      if(ticket!==epoch||ctx!==source)throw Error('Sitzung abgelaufen.');
      const d=J.create(records,ctx.persons),s=J.prepare(d,ctx.pairs);
      const h=await fingerprint([d.eligible,s.data]);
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
    async function execute(action){
      if(job)return;
      const ticket=++epoch,selected=active;
      const queue=action==='all'?lib.models.map(m=>m.id):[active];
      started=Date.now();job='Prüfung';notice='';phase='Daten und Zugriff werden geprüft';render();
      clock=setInterval(()=>{el?.querySelectorAll('[data-er-time]').forEach(t=>t.textContent=elapsed());},1000);
      try{
        const formulas={};
        if(['run','all'].includes(action))for(const id of queue)formulas[id]=lib.compile(drafts[id]);
        await check(ticket);if(ticket!==epoch)return;
        if(action==='analysis'){
          step=0;job='Vergleich';phase='Vergleichsrechnung wird vorbereitet';render();
          begin('Vergleich','Logit / Tetraden-Logit / MRQAP',20261221,'analysis');
          const result=await compareLocal(dataset.data);
          if(ticket!==epoch)return;
          await authorize();if(ticket!==epoch)return;
          comparisonRun={...result,hash,n:dataset.n,dyads:dataset.dyads,time:new Date().toISOString()};
          const incomplete=result.rows.some(r=>r.base.error||r.test?.error||r.adjusted?.error);
          finish(incomplete?'partial':'computed');
          notice=(incomplete?'Teilresultate · Hinweise prüfen':'Vergleich abgeschlossen')+' · '+elapsed();
          return;
        }
        if(action==='csv'&&comparisonRun){download('NXT_Vergleich_'+hash.slice(0,12)+'.csv',csv(comparisonRun));notice='CSV vorbereitet.';return;}
        if(action==='inspect'){notice='Daten geprüft. Alle Modellpaare sind vollständig.';return;}
        if(action==='save'||action==='script'){
          const a=runs[selected];
          if(action==='save')download('NXT_ERGM_'+hash.slice(0,12)+'.json',JSON.stringify({input:hash,version:lib.version,webr:'0.6.0',n:dataset.n,dyads:dataset.dyads,edges:dataset.edges,runs:list().map(a=>({...a,script:lib.script(a.formula,a.seed)})),calibrations,errors,errorDetails,attempts,comparisonRun},null,2));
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
              if(/Zeitlimit|Gesamtlimit/.test(e.message)||!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
                runtime?.close();runtime=null;throw e;
              }
            }
          }
          notice=count+' von '+plan.length+' Stufen berechnet · '+elapsed()+'. Fachliche Prüfung ausstehend.';
          return;
        }
        let success=0;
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
              if(/Zeitlimit|Gesamtlimit/.test(e.message)||!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
              runtime?.close();runtime=null;throw e;
            }
          }
        }
        notice=success+' von '+queue.length+' Modellen berechnet · '+elapsed()+'. '+(success<queue.length?'Fehlgeschlagene Läufe sind markiert.':'Ergebnisse vorläufig.');
        if(success){view=queue.length>1?'compare':'result';if(!runs[active])active=queue.find(id=>runs[id]);}
      }catch(e){if(ticket===epoch){finish(/Zeitlimit/.test(e.message)?'timeout':'error',failure(e));notice=failure(e);}}
      finally{if(ticket===epoch){job='';phase='';clearInterval(clock);render(action==='analysis'?'[data-er="analysis"]':action==='inspect'?'[data-er="inspect"]':'[data-er="'+action+'"]');}}
    }
    function click(event){
      const b=event.target.closest('button[data-er]');if(!b)return;
      const action=b.dataset.er;
      if(action==='stop'){cancel();for(const entries of Object.values(calibrations))for(const e of Object.values(entries))if(e.status==='running'){e.status='error';e.error='Berechnung abgebrochen.';}notice='Berechnung abgebrochen.';}
      else if(action==='select'){active=b.dataset.id;view=runs[active]?'result':calibrations[active]?'calibration':'editor';}
      else if(action==='reset'){drafts[active]=model(active).formula;notice='Ursprüngliche Modellformel wiederhergestellt.';}
      else if(['calibrated','degree','shared','dyadic','combined-low'].includes(action)){drafts[active]=lib.variantFormula(active,action);notice='Testvariante geladen. Ergebnisse benötigen eine separate Prüfung.';}
      else if(['editor','result','compare','calibration'].includes(action))view=action;
      else {execute(action);return;}
      render('[data-er="'+(action==='stop'?'run':action)+'"]'+(action==='select'?'[data-id="'+active+'"]':''));
    }
    return {
      destroy(){cancel();comparisonRun=null;attempts.length=0;el=null;source=null;read=null;authorize=null;dataset=null;},
      mount(host,ctx,access,load,analysisMode){
        el=document.createElement('section');el.className='panel er-lab';el.setAttribute('aria-label','ERGM mit WebR');
        host.prepend(el);source=ctx;authorize=access;read=load;mode=analysisMode;
        el.addEventListener('click',click);
        el.addEventListener('input',e=>{
          if(e.target.id!=='er-code'||job)return;
          drafts[active]=e.target.value;
          el.querySelector('.er-detail .er-badge').textContent=drafts[active]===model(active).formula?model(active).tag:'Eigene Formel';
          el.querySelector('[data-er-edit]').textContent=(drafts[active]===model(active).formula?'Standardformel':'Bearbeiteter Entwurf')+' · Seed '+lib.seed;
          el.querySelector('[data-er-script]').textContent=scriptPreview();
        });
        el.addEventListener('change',e=>{
          if(e.target.matches('[data-er-scale]')){odds=e.target.value==='odds';render('[data-er-scale]');}
          if(e.target.matches('[data-er-term]')){term=e.target.value;render('[data-er-term]');}
        });
        render();
      }
    };
  }
  root.NXTERGMLab=Object.freeze({createSession});
})(globalThis);
