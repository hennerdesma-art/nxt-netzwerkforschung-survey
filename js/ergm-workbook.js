/* V3 analysis reports. Deliberately exclude raw matrices, person codes, executable
   scripts and suppressed means. A saved log is read-only and never becomes a session. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const render=node?require('./analysis-xlsx.js'):root.NXTAnalysisXLSX;
  const lib=node?require('./ergm-models.js'):root.NXTERGM;
  const models=[...lib.models,
    {id:'M07',name:'Austauschhäufigkeit',tag:'Explorativ',question:'Wie hängen räumliche Überschneidung und die Häufigkeitsränge unter B1-Paaren mit gültigem B3 zusammen?'},
    {id:'M08',name:'Austauschform',tag:'H03 · Explorativ',question:'Wie unterscheiden sich die mittleren Jaccard-Werte nach Austauschform unter allen B1-Beziehungen?'}];
  const labels={one:'Konstante',edges:'Kanten',F:'Fachunterschied',G:'Gleiche Gruppe',P:'Präsenztage',L:'Beide vor NXT',B:'Gleiches Gebäude',J:'Jaccard A',JF:'J × Fachunterschied'};
  const label=t=>{const key=t.replace(/^edgecov\./,'');return Object.hasOwn(labels,key)?labels[key]:t.replace('gwdeg.fixed.','GWDegree ').replace('gwesp.fixed.','GWESP ');};
  const finite=Number.isFinite;
  const status=s=>({computed:'Berechnet',error:'Fehler',timeout:'Zeitlimit',cancelled:'Abgebrochen',partial:'Teilweise',running:'Unvollständig'}[s]||'Offen');
  const inside=g=>[g.observed,g.low,g.high].every(finite)?g.observed>=g.low&&g.observed<=g.high?'Innerhalb':'Außerhalb':'Prüfen';
  const stamp=t=>t?new Date(t).toISOString().replace('T',' ').slice(0,19):'';
  const explain='Vorläufige Ergebnisse. Leere Zahlenfelder kennzeichnen fehlende oder nicht anwendbare Werte. Keine automatische Hypothesenentscheidung.';
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const own=(d,id)=>d.runs.find(r=>r.id===id);
  function available(d,id){
    if(id==='all')return !!(d.runs.length||d.attempts.length||d.comparisonRun||Object.keys(d.calibrations).length);
    if(id==='M07')return !!d.comparisonRun?.ordinal?.length;
    if(id==='M08')return !!d.comparisonRun?.modes?.length;
    return !!(own(d,id)||d.comparisonRun?.rows.some(r=>r.id===id)||d.calibrations[id]||d.errors[id]||d.attempts.some(a=>a.id===id));
  }
  function validate(d){
    if(!d||d.version!==lib.version||!Array.isArray(d.runs)||!Array.isArray(d.attempts)||!d.calibrations||!d.errors||
      !/^[0-9a-f]{64}$/.test(d.input)||d.runs.length>6||new Set(d.runs.map(r=>r.id)).size!==d.runs.length||
      ![d.n,d.edges,d.observed,d.missing,d.dyads,d.b1].every(x=>Number.isSafeInteger(x)&&x>=0)||
      d.n*(d.n-1)/2!==d.dyads||d.observed+d.missing!==d.dyads||d.edges>d.observed||
      d.runs.some(r=>!/^M0[1-6]$/.test(r.id)||!Array.isArray(r.terms)||!r.terms.length||r.hash!==d.input)||
      d.attempts.some(a=>a.hash!==d.input)||Object.values(d.calibrations).some(group=>Object.values(group).some(c=>c.hash!==d.input))||
      (d.comparisonRun&&(d.comparisonRun.hash!==d.input||!Array.isArray(d.comparisonRun.rows))))
      throw Error('Kein konsistentes Laufprotokoll der Version '+lib.version+'.');
    return d;
  }
  function build(d,scope='all',archive=false){
    validate(d);
    const all=scope==='all',want=id=>all||scope===id,chosen=models.filter(m=>want(m.id));
    if(!chosen.length||!available(d,scope))throw Error('Für diese Auswahl liegen keine Ergebnisse vor.');
    const tabs=[],plots=[],c=d.comparisonRun,main=d.runs.filter(r=>want(r.id));
    const tab=(name,title,note,h,widths,accent)=>{
      const t={name,title,note,headers:h.split('|'),widths,rows:[],accent};
      tabs.push(t);return t;
    };
    const plot=(t,title,cat,series,type='bar',start=0,count=t.rows.length)=>plots.push({tab:t,title,cat,series,type,start,count});
    const page=all?'Gesamtbericht':scope+'   /   '+chosen[0].name;
    const context=d.n+' Personen   ·   '+d.observed+' von '+d.dyads+' Paaren beobachtet   ·   '+d.edges+' regelmäßige Kontakte   ·   '+d.missing+' unbekannt';
    const cover=tab('Übersicht','NXT    /    '+page+'     ·     Vorläufig',
      (archive?'Gespeichertes Protokoll':'Aktuelle Sitzung')+'   ·   '+d.version+'   ·   '+context+'\n'+
      'β und p beziehen sich auf den angegebenen ERGM-Term. Die Schnellanalyse steht separat. Die Linien an den β-Balken zeigen 95-%-Konfidenzintervalle.',
      'Modell|Fragestellung|Verfahren|Ergebnis|Zielterm|β|p (Wald)|Güte im Bereich',[12,28,18,18,24,14,15,17]);
    const questions=tab('Forschungsfragen','Einordnung der Ergebnisse',explain,
      'Modell|Zuordnung|Frage|Datengrundlage oder Einschränkung',[14,27,62,54]);
    for(const m of chosen){
      const id=m.id,r=own(d,id),q=c?.rows.find(x=>x.id===id),freq=id==='M07',mode=id==='M08',extra=freq||mode;
      const key={M01:'edges',M02:'edgecov.J',M03:'edgecov.B',M04:'edgecov.J',M05:'edgecov.J',M06:'edgecov.JF'}[id];
      const focus=r?.terms.find(t=>t.term===key);
      const last=d.attempts.filter(a=>a.id===id&&['full','all','run'].includes(a.key)).at(-1);
      const missing=last?.status!=='computed'&&last?status(last.status):d.errors[id]?'Fehler':d.calibrations[id]?'Nur Stufen':q?'Nur Vergleich':'Offen';
      const result=extra?(!available(d,id)?'Offen':freq&&c.ordinal.some(x=>x.error)?'Teilweise':'Berechnet'):
        r?'Berechnet':missing;
      const fit=r?.gof||[];
      cover.rows.push([id,m.name,freq?'Rang-MRQAP':mode?'Deskriptiv':r?.custom?'Eigene Formel':'ERGM',result,
        focus?label(key):null,focus?.beta,focus?.p,fit.length?fit.filter(g=>inside(g)==='Innerhalb').length+' von '+fit.length:null]);
      questions.rows.push([id,r?.custom?'Eigene Formel':m.tag,r?.custom?'Abweichung vom Standardmodell. Siehe geschätzte Formel.':m.question,
        freq?'B1 mit gültigem B3, auch unter 3. Diagnose ohne inferenziellen p-Wert.':
        mode?'Alle B1-Beziehungen. Für Gruppen unter drei Paaren und fehlende B4-Angaben bleibt der Mittelwert leer.':
        (q?.base?.error||q?.adjusted?.error||(!r?'Keine ERGM-Schätzung verfügbar.':id==='M06'?'Der J-Haupteffekt gilt für F = 0. Der Interaktionsterm misst den Unterschied.':'B1-Nennung und B3-Mittel ab 3. Modellgüte und Konvergenz separat beurteilen.'))]);
    }
    const runs=main.map(r=>({...r,variant:r.custom?'Eigene Formel':'Hauptlauf'}));
    const stages=[],deltas=[];
    for(const m of chosen){
      const entries=d.calibrations[m.id];
      if(!entries)continue;
      const plan=lib.calibrationPlan(m.id);
      for(const [key,e] of Object.entries(entries)){
        const variant=plan.find(x=>x.key===key)?.label||key;
        stages.push([m.id,variant,status(e.status),e.seed,e.formula,e.error,stamp(e.time)]);
        const other=entries[key+'-repeat'];
        if(e.result&&other?.result)for(const t of e.result.terms){
          const second=other.result.terms.find(x=>x.term===t.term);
          if(second)deltas.push([m.id,variant,t.term,e.seed,other.seed,t.beta,second.beta,Math.abs(t.beta-second.beta)]);
        }
        if(e.status==='computed'&&e.result)runs.push({...e.result,id:m.id,variant,time:e.time,formula:e.formula,seed:e.seed});
      }
    }
    if(stages.length)tab('Stufen','Stufenprüfung','Die Varianten dienen ausschließlich der Kalibrierung und sind von den Hauptläufen getrennt ausgewiesen.',
      'Modell|Variante|Status|Seed|Formel|Fehler|Zeit (UTC)',[12,32,18,14,54,55,23]).rows=stages;
    if(deltas.length)tab('Seedvergleich','Kalibrierung   /   Stabilität der Schätzung','Absoluter Unterschied der Koeffizienten bei gleicher Formel und verschiedenen Zufallsstarts.',
      'Modell|Variante|Statistik|Seed 1|Seed 2|β Lauf 1|β Lauf 2|Abstand',[13,31,26,15,15,16,16,16]).rows=deltas;
    const gof=tab('Modellgüte','Beobachtung und Simulation','Zentraler 95-%-Simulationsbereich auf denselben beobachteten Paaren. Eine Übereinstimmung bei diesen Kennzahlen allein belegt keine vollständige Modellpassung.',
      'Modell|Verfahren|Kennzahl|Beobachtet|Mittelwert|2,5 %|97,5 %|Beurteilung|Simulationen|Seed',[12,31,26,16,16,14,14,18,17,15]);
    const addGof=(id,v,fit,n,seed)=>{for(const g of fit||[])gof.rows.push([id,v,g.measure,g.observed,g.mean,g.low,g.high,inside(g),n,seed]);};
    if(runs.length){
      const fit=tab('ERGM','ERGM   /   Modellvergleich','AIC und BIC lassen sich bei gleicher Zielgröße und Beobachtungsmaske vergleichen. ESS bezeichnet die kleinste effektive Stichprobengröße. Die Hauptläufe stehen vor den Kalibrierungen.',
        'Modell|Variante|AIC|BIC|Log-Likelihood|ESS min.|Iterationen|Designrang|Spalten|Konditionszahl|Seed|Startwerte|Warnungen|Zeit (UTC)|Formel|R-Version|Pakete',[12,29,14,14,18,14,14,14,12,17,15,20,14,23,48,38,38]);
      const coeff=tab('Koeffizienten','ERGM   /   Effekte und Unsicherheit','Zweiseitige Wald-Tests und 95-%-Konfidenzintervalle. OR = exp(β) je Einheit der Statistik. Für J und J × F gilt zusätzlich die Skalierung je +0,10. Bei J × F ist das Ergebnis ein Verhältnis von Odds Ratios.',
        'Modell|Variante|Bezeichnung|Term in R|β|Standardfehler|β unten|β oben|p (Wald)|Odds Ratio|OR unten|OR oben|OR je 0,10 J|Unten je 0,10|Oben je 0,10|KI-Länge rechts|KI-Länge links',[12,28,24,23,14,17,14,14,15,14,14,14,16,17,17,18,18]);
      const chains=tab('MCMC','MCMC   /   Kettenstreuung','ESS und Streuung je Modellstatistik. Für Modelle ohne MCMC entfallen diese Werte.',
        'Modell|Variante|Statistik|Streuung|ESS|Minimum|Maximum|SD > 0 und ESS ≥ 128',[14,34,32,18,18,17,17,26]);
      const trace=tab('Kettenverlauf','MCMC   /   Blockmittelwerte','Zeitlich geordnete Blockmittel der Modellstatistiken aus dem Laufprotokoll. Die Darstellung fasst die Kette zusammen.',
        'Modell|Variante|Block|Statistik|Mittelwert',[14,36,14,34,20]);
      const messages=tab('R-Meldungen','R   /   Verlauf und Warnungen','Zwischenmeldungen sind in zeitlicher Reihenfolge aufgeführt. Warnungen und Abschlussmeldung gemeinsam beurteilen.',
        'Modell|Variante|Art|Nr.|Meldung',[12,29,18,10,99]);
      for(const [i,r] of runs.entries()){
        const {id,variant:v}=r,normal=i<main.length;
        fit.rows.push([id,v,r.AIC,r.BIC,r.logLik,r.ess,r.iterations,r.design?.rank,r.design?.columns,r.design?.kappa,r.seed,r.initialization,
          r.warnings?.length,stamp(r.time),r.formula,r.R,Object.entries(r.packages||{}).map(([k,x])=>k+' '+x).join('\n')]);
        const start=coeff.rows.length;
        for(const t of r.terms){
          const exp=(x,k=1)=>finite(x)?Math.exp(x*k):null;
          const scaled=['edgecov.J','edgecov.JF'].includes(t.term)?[t.beta,t.low,t.high].map(x=>exp(x,.1)):[null,null,null];
          coeff.rows.push([id,v,label(t.term),t.term,t.beta,t.se,t.low,t.high,t.p,t.odds??exp(t.beta),exp(t.low),exp(t.high),...scaled,t.high-t.beta,t.beta-t.low]);
        }
        if(normal)plots.push({tab:coeff,title:id+'   /   ERGM-Koeffizienten β mit 95-%-KI',cat:2,series:[[4,'β']],start,count:r.terms.length,errors:[15,16]});
        addGof(id,'ERGM · '+v,r.gof,100,r.seed+1);
        for(const [k,h] of (r.chain||[]).entries()){
          chains.rows.push([id,v,h.term,h.sd,h.ess,h.min,h.max,h.sd>0&&h.ess>=128?'Ja':'Prüfen']);
          const from=trace.rows.length;
          (r.trace_blocks||[]).forEach((a,b)=>trace.rows.push([id,v,b+1,h.term,a[k]]));
          if(!all&&normal&&k===0)plot(trace,id+'   /   '+label(h.term)+' nach MCMC-Block',2,[[4,'Blockmittel']],'line',from,trace.rows.length-from);
        }
        for(const [kind,items] of [['Warnung',r.warnings],['Verlauf',r.messages]])
          (items||[]).forEach((s,j)=>{if(s)messages.rows.push([id,v,kind,j+1,s]);});
      }
      if(main.length>1)plots.unshift({tab:fit,title:'ERGM   /   Informationskriterien',cat:0,series:[[2,'AIC'],[3,'BIC']],count:main.length,type:'col'});
      if(!main.length&&runs.length)plot(fit,'Stufenprüfung   /   AIC und BIC',1,[[2,'AIC'],[3,'BIC']]);
    }
    const qrows=c?.rows.filter(r=>want(r.id))||[];
    if(qrows.length){
      const simple=tab('Schnellanalyse','Vergleich   /   Logit und Tetraden','Logit behandelt Paare als unabhängig. Tetraden vergleichen Anordnungen mit derselben Zahl individueller Kontakte. Die Schätzungen enthalten keine ERGM-Strukturterme.',
        'Modell|Term|Kürzel|Logit β|Tetraden β|Paare|Kontraste|Schritte Logit|Schritte Tetraden|Max. Score Logit|Max. Score Tetraden|Hinweis Logit|Hinweis Tetraden',[12,25,11,15,16,12,13,16,18,18,19,45,45],'345379');
      for(const r of qrows){
        const {id,base:b,adjusted:a}=r,start=simple.rows.length;
        for(const k of ['one',...r.keys])simple.rows.push([id,label(k),k,b.beta?.[k],a?.beta?.[k],b.pairs,a?.pairs,b.steps,a?.steps,b.maxScore,a?.maxScore,b.error,a?.error]);
        addGof(id,'Logit',b.gof,c.gofSimulations,c.gofSeed);
        if(!all||!main.some(m=>m.id===id))plot(simple,id+'   /   Vergleich ohne Strukturterme',1,[[3,'Logit β'],[4,'Tetraden β']],'bar',start,1+r.keys.length);
      }
      if(all){
        const cross=tab('Jaccard','Jaccard A   /   Vergleich der Schätzverfahren','Nur Standardmodelle ohne Interaktion mit F. Die ERGM-Spalten enthalten das 95-%-Wald-Intervall für den Koeffizienten je +1,00 J. Fehlende Schätzungen bleiben leer.',
          'Modell|ERGM β|β unten|β oben|Logit β|Tetraden β',[16,18,18,18,18,18]);
        for(const r of qrows.filter(r=>r.target==='J')){
          const a=own(d,r.id),t=!a?.custom&&a?.terms.find(t=>t.term==='edgecov.J');
          cross.rows.push([r.id,t?.beta,t?.low,t?.high,r.base.beta?.J,r.adjusted?.beta?.J]);
        }
        plots.unshift({tab:cross,title:'Jaccard A   /   β nach Verfahren',cat:0,series:[[1,'ERGM'],[4,'Logit'],[5,'Tetraden']]});
      }
    }
    if(want('M05')&&c?.sensitivity){
      const cases={main:'Beobachtete Paare',missing0:'Unbekannte als 0',missing1:'Unbekannte als 1',withoutPresence:'Ohne Präsenz',team:'Etagenmodell',strict:'Ohne pauschale C6-/C7-Etagen'};
      const robust=tab('Robustheit','M05   /   Sensitivitätsanalyse','Logit ohne Strukturterme. Die Variante „Etagenmodell“ verwendet die alternative Ortsdefinition. Etagen ergänzt '+(c.imputed??'–')+' · ungeklärte Angaben '+(c.unresolved??'–')+'.',
        'Variante|Paare|β J|β B|Konstante|β F|β G|β P|β L|Schritte|Max. Score|Hinweis',[27,12,14,14,14,14,14,14,14,12,16,46],'345379');
      for(const [k,v] of Object.entries({main:qrows.find(r=>r.id==='M05')?.base,...c.sensitivity})){
        if(v)robust.rows.push([cases[k]||k,v.pairs,...['J','B','one','F','G','P','L'].map(x=>v.beta?.[x]),v.steps,v.maxScore,v.error]);
      }
      plot(robust,'M05   /   Jaccard β im einfachen Logit',0,[[2,'Jaccard β']]);
    }
    if(want('M07')&&c?.ordinal?.length){
      const ranks=tab('M07 Rangdiagnostik','M07   /   Rangbasierte MRQAP','Explorativ. Das Verfahren hält die auswertbaren Paare fest und permutiert die bereinigten Jaccard-Werte. Die Austauschbarkeit ist ungeklärt. Es wird kein inferenzieller p-Wert berichtet.',
        'Variante|Kontrollen|Paare|Steigung|Δ Rang je 0,10 J|t|t unten|t oben|Gültig|Versuche|Seed|Verfahren|Hinweis',[20,22,12,15,19,14,14,14,12,13,15,45,45],'345379');
      c.ordinal.forEach((v,i)=>ranks.rows.push([i?'Kontrolliert':'Einfach',v.controls?.join(', ')||(i?'F, G, P, B, L':'Keine'),v.n,v.slope,finite(v.slope)?v.slope*.1:null,
        v.t,v.range?.[0],v.range?.[1],v.valid,v.count,v.seed,v.method,v.error]));
      const freq=tab('B3 Häufigkeit','M07   /   Verteilung der Häufigkeit','Paare mit auswertbarem B3. Die halben Skalenwerte entstehen aus dem Mittel der Angaben. Ab 3 zählt eine Beziehung zum regelmäßigen Austausch.',
        'B3-Mittel|Anzahl Paare|Anteil|Regelmäßiger Austausch',[18,22,18,45],'345379');
      const n=sum(c.frequencyCounts);
      c.frequencyCounts.forEach((v,i)=>freq.rows.push([1+i/2,v,n?v/n:null,i>=4?'Ja':'Nein']));freq.pct=[2];
      plot(freq,'M07   /   Paare nach B3-Mittelwert',0,[[1,'Anzahl']],'col');
      plot(ranks,'M07   /   Rangänderung je +0,10 Jaccard',0,[[4,'Δ Rang']]);
    }
    if(want('M08')&&c?.modes?.length){
      const modes=tab('M08 Austauschform','M08   /   Spontaner und geplanter Austausch','Beschreibende Auswertung aller B1-Beziehungen einschließlich „Ohne Angabe“. Mittelwerte bleiben für fehlende B4-Angaben und unter drei Paaren ausgeblendet.',
        'Austauschform|Paare|Anteil an B1|Ø Jaccard A|Auswertung',[24,16,19,19,36],'345379');
      for(const v of c.modes){
        const name={S:'Spontan',G:'Geplant',B:'Beides'}[v.mode];
        const ok=name&&v.n>=3&&finite(v.mean);
        modes.rows.push([name||'Ohne Angabe',v.n,d.b1?v.n/d.b1:null,ok?v.mean:null,ok?'Vorhanden':'Kein Mittelwert']);
      }
      modes.pct=[2];plot(modes,'M08   /   Paare nach Austauschform',0,[[1,'Paare']],'col');
      plot(modes,'M08   /   Mittlere Ortsüberschneidung',0,[[3,'Jaccard A']]);
    }
    const log=tab('Laufprotokoll','Protokoll   /   Berechnungsversuche','Auch frühere Versuche und Abbrüche sind dokumentiert. Die Ergebnistabellen zeigen den zuletzt gespeicherten Stand je Modell und Stufe. Die Vergleichsrechnung läuft gemeinsam.',
      'Modell|Status|Beginn (UTC)|Sekunden|Seed|Aufruf|Formel|Fehler',[16,19,24,14,15,23,49,60],'486474');
    for(const a of d.attempts)if(want(a.id)||(a.id==='Vergleich'&&c)){
      log.rows.push([a.id,status(a.status),stamp(a.start),finite(a.durationMs)?a.durationMs/1000:null,a.seed,a.key,a.formula,a.error]);
    }
    for(const [id,error] of Object.entries(d.errors))if(want(id))log.rows.push([id,'Fehler',null,null,null,'Diagnose',error,d.errorDetails?.[id]]);
    const meta=tab('Methodik','Datenstand und Leseschlüssel','Interne Forschungsdaten der Fakultät NXT. Keine Personenlisten und keine Rohmatrizen. Für Replikationen die R-Skripte und das Laufprotokoll separat sichern.',
      'Bereich|Kennzahl|Wert oder Definition',[25,32,89],'486474');
    meta.rows=[
      ['Export','Umfang',page],['Export','Erzeugt (UTC)',stamp(Date.now())],['Export','Quelle',archive?'Lokale JSON-Datei, inhaltlich ungeprüft':'Aktuelle Sitzung'],
      ['Export','Modellversion',d.version],['Export','WebR',d.webr],['Export','Datenstand',d.input],
      ['Population','Personen',d.n],['Population','Mögliche Paare',d.dyads],['Population','B1-Nennungen, paarweise',d.b1],
      ['Population','Bekannter Status',d.observed],['Population','B3 unbekannt',d.missing],['Population','Regelmäßige Beziehungen',d.edges],
      ['Population','Dichte unter bekannten Paaren',d.observed?d.edges/d.observed:null],
      ['Definition','Regelmäßiger Austausch','Mindestens eine B1-Nennung und ungerundetes B3-Mittel ≥ 3. Eine gültige Häufigkeit genügt. Genannte Beziehung ohne B3 bleibt unbekannt. Keine Selbstbeziehungen.'],
      ['Definition','J · Jaccard A','Gemeinsame Orte geteilt durch die Vereinigungsmenge der beidseitig bekannten Ortsangaben, einschließlich Büro. Der Index misst mögliche Überschneidungen.'],
      ['Definition','F / G / B','Unterschiedliche Fachrichtung / gleiche Mitarbeitergruppe / gleiches Bürogebäude. Jeweils 1 bei Zutreffen.'],
      ['Definition','P / L / JF','Gemeinsame Präsenztage / beide vor Gründung der NXT an der Hochschule / J multipliziert mit F.'],
      ['Definition','GWDegree / GWESP','Gradunterschiede / gemeinsame Kontakte zwischen verbundenen Personen. Der feste Abklingparameter steht in der Modellformel.'],
      ['Leseschlüssel','Bedingte Odds Ratios','Die Veränderung betrifft die Chancen bei gegebenem restlichem Netzwerk. Effektgrößen unterschiedlicher Einheiten sind nur eingeschränkt vergleichbar.'],
      ['Leseschlüssel','Diagnostik',explain]];
    if(c){
      meta.rows.push(['Vergleich','Berechnet (UTC)',stamp(c.time)],['Vergleich','Seed',c.seed],['Vergleich','Verfahren',c.method]);
      if(qrows.length)meta.rows.push(['Vergleich','Gradspanne',c.degreeRange.join(' – ')],['Vergleich','Tetradenkontraste',c.contrasts],['Vergleich','Beteiligte Personen',c.contributors]);
    }
    if(!archive&&d.locations)meta.rows.push(['Orte','Ø Jaccard A',d.locations.meanJ],['Orte','Orte insgesamt',d.locations.sites],['Orte','Beidseitig bekannt, Minimum',d.locations.minKnown]);
    return {tabs:tabs.filter(t=>t.rows.length),plots};
  }
  const api={available,validate,models,build,export(d,scope,archive){const {tabs,plots}=build(d,scope,archive);return render(tabs,plots);}};
  if(node)module.exports=api;else root.NXTERGMWorkbook=api;
})(globalThis);
