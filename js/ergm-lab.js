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
      ${plan.filter(p=>entries?.[p.key]?.status==='error').map(p=>`<details class="er-info"><summary>${esc(p.label)} · R-Fehler</summary><pre>${esc(entries[p.key].error)}</pre></details>`).join('')}
      <p>„Berechnet“ ist keine Konvergenzfreigabe. Die Gütemaße, Kettenstreuung und Übereinstimmung beider Seeds müssen beurteilt werden. Detaillierte Resultate und Formeln stehen im Laufprotokoll.</p>`;
  }
  function createSession(){
    const drafts=Object.fromEntries(lib.models.map(m=>[m.id,m.formula]));
    const runs={},errors={},errorDetails={},calibrations={};
    let el,source,authorize,read,active='M05',view='editor',mode='standard',notice='',phase='',job='',epoch=0;
    let dataset=null,hash='',runtime=null,odds=false,term='edgecov.J',started=0,clock;
    const model=id=>lib.models.find(m=>m.id===id);
    const list=()=>lib.models.flatMap(m=>runs[m.id]?[runs[m.id]]:[]);
    const btn=(action,label,primary=false,disabled=false)=>`<button type="button" class="btn btn-${primary?'primary':'light'}" data-er="${action}" ${disabled?'disabled':''}>${label}</button>`;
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
      el.innerHTML=`<div class="er-line"><div><div class="eyebrow">Jaccard A · WebR</div><h2>ERGM-Analyse</h2></div>
        <span class="er-badge">${lib.version} · OR-Regel</span></div>
        <p>Wähle ein Modell oder berechne die gesamte Reihe. WebR lädt die Pakete beim ersten Start. M03–M06 können bei diesem dichten Netzwerk an der Konvergenz scheitern. Im Formeleditor stehen getrennte Testvarianten zur Ursachenanalyse bereit. Die Berechnung läuft lokal und kann mehrere Minuten dauern.</p>
        ${mode==='standard'?'':'<p class="er-alert">Die aktuelle Filterauswahl hat keinen Einfluss auf die feste Modellpopulation.</p>'}
        ${dataset?`<div class="er-stats">${stats.map(([v,k])=>`<div><strong>${v}</strong><span>${k}</span></div>`).join('')}</div>
          <p>Je Modellpaar sind mindestens ${dataset.minKnown} von ${dataset.sites} Orten beidseitig bekannt. Datenstand ${hash.slice(0,12)}.</p>`:''}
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
        <div class="er-actions">${locked?btn('stop','Berechnung abbrechen'):btn('run',active+' berechnen',true)+btn('all','Alle sechs berechnen')+btn('inspect','Daten prüfen')}
        ${history.length||Object.keys(errors).length||Object.keys(calibrations).length?btn('save','Laufprotokoll (.json)',false,locked):''}${dataset?btn('script',a?'R-Skript mit Daten':'R-Entwurf mit Daten',false,locked):''}</div>
        <div class="er-status" role="status">${locked?'<span class="spinner" aria-hidden="true"></span>':''}<span>${esc(status)}</span> ${locked?'<span data-er-time>'+elapsed()+'</span>':''}</div>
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
        dataset=null;hash='';
        throw Error('Die Forschungsdaten haben sich geändert. Bitte die Seite aktualisieren.');
      }
      dataset=s;hash=h;
    }
    function cancel(){
      ++epoch;runtime?.close();runtime=null;clearInterval(clock);job='';phase='';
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
      clock=setInterval(()=>{const t=el?.querySelector('[data-er-time]');if(t)t.textContent=elapsed();},1000);
      try{
        const formulas={};
        if(['run','all'].includes(action))for(const id of queue)formulas[id]=lib.compile(drafts[id]);
        await check(ticket);if(ticket!==epoch)return;
        if(action==='inspect'){notice='Daten geprüft. Alle Modellpaare sind vollständig.';return;}
        if(action==='save'||action==='script'){
          const a=runs[selected];
          if(action==='save')download('NXT_ERGM_'+hash.slice(0,12)+'.json',JSON.stringify({input:hash,version:lib.version,webr:'0.6.0',n:dataset.n,dyads:dataset.dyads,edges:dataset.edges,runs:list().map(a=>({...a,script:lib.script(a.formula,a.seed)})),calibrations,errors,errorDetails},null,2));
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
              runtime??=root.NXTRuntime.create(setPhase);
              const answer=await runtime.run(lib.inputs(dataset.data)+'\n'+lib.script(p.formula,p.seed));
              if(ticket!==epoch)return;
              if(!Array.isArray(answer.terms)||!answer.terms.length||answer.terms.some(t=>![t.beta,t.se,t.p,t.low,t.high].every(Number.isFinite)))throw Error('Ungültige Koeffizienten.');
              await authorize();if(ticket!==epoch)return;
              entries[p.key]={...entries[p.key],status:'computed',result:answer,time:new Date().toISOString()};
              count++;
            }catch(e){
              if(ticket!==epoch)return;
              entries[p.key]={...entries[p.key],status:'error',error:String(e?.message||e).slice(0,2000),time:new Date().toISOString()};
              if(!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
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
            runtime??=root.NXTRuntime.create(setPhase);
            const answer=await runtime.run(lib.inputs(dataset.data)+'\n'+lib.script(formulas[id]));
            if(ticket!==epoch)return;
            if(!Array.isArray(answer.terms)||!answer.terms.length||answer.terms.some(t=>![t.beta,t.se,t.p,t.low,t.high].every(Number.isFinite)))throw Error('Ungültige Koeffizienten.');
            await authorize();if(ticket!==epoch)return;
            runs[id]={...answer,id,formula:formulas[id],custom:formulas[id]!==model(id).formula,hash,time:new Date().toISOString()};
            success++;
          }catch(e){
            if(ticket!==epoch)return;
            errors[id]=failure(e);errorDetails[id]=String(e?.message||e).slice(0,2000);
            if(!phase.startsWith('Modell wird')||/membership|export|access|context|session/i.test(e.message)){
              runtime?.close();runtime=null;throw e;
            }
          }
        }
        notice=success+' von '+queue.length+' Modellen berechnet · '+elapsed()+'. '+(success<queue.length?'Fehlgeschlagene Läufe sind markiert.':'Ergebnisse vorläufig.');
        if(success){view=queue.length>1?'compare':'result';if(!runs[active])active=queue.find(id=>runs[id]);}
      }catch(e){if(ticket===epoch)notice=failure(e);}
      finally{if(ticket===epoch){job='';phase='';clearInterval(clock);render('[data-er="run"]');}}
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
      destroy(){cancel();el=null;source=null;read=null;authorize=null;dataset=null;},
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
