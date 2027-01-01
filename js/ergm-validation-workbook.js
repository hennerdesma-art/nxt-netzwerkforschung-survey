/* Private scientific validation workbook, separate from the standard exports. */
(function(root){
  'use strict';
  const render=typeof module==='object'?require('./analysis-xlsx.js'):root.NXTAnalysisXLSX;
  const list=x=>Array.isArray(x)?x:[];
  const text=x=>Array.isArray(x)?x.join(' | '):String(x??'');
  function tabs(p){
    const t=(name,title,headers,widths,note='Interne Forschungsdaten · berechnet bedeutet nicht wissenschaftlich freigegeben.')=>({name,title,headers,widths,note,rows:[]});
    const meta=t('Prüfplan','NXT · Wissenschaftliche Validierung',['Merkmal','Wert'],[36,92]);
    meta.rows.push(['Datenstand',p.input],['Quelldaten-Hash',p.sourceHash],['Manifest',p.version],['Generator',p.generator],['Umfang',p.quick?'Teilprüfung':'Vollprüfung'],['Modellauswahl',p.selection.join(', ')],['M07/M08',p.complement?'Ja':'Nein'],...Object.entries(p.baseline),...Object.entries(p.settings),['Hinweis','Szenarien getrennt; abweichende Zielmatrix/Formel oder Maske nicht direkt über AIC/BIC vergleichen. Keine kausale Interpretation.'],['GOF','Projektionsbasierte Simulationsbereiche, nicht Koeffizienten-KI.'],['Kontraste','Bedingt auf übrige Kanten; +0,10 J; fehlende Kanten 0/1; Delta-Methode.'],['M07','Explorativ, Austauschbarkeit nicht bestätigt, kein inferenzieller p-Wert.'],['M08','Beides zählt in beide Sammelgruppen; Mittelwerte unter n = 3 nicht ausgewiesen.']);
    const references=t('Referenzen','Referenzmodelle · ausgewählter Haupteffekt',['Modell','Term','β','SE','KI tief','KI hoch','+ Fehler','− Fehler','Status'],[20,26,15,15,15,15,15,15,24]);
    for(const j of p.jobs.filter(j=>j.key==='reference')){
      const target=j.model==='M01'?'edges':j.model==='M03'?'edgecov.B':j.model==='M06'?'edgecov.JF':'edgecov.J';
      const x=j.result?.terms?.find(t=>t.term===target);
      references.rows.push([j.model,target,x?.beta,x?.se,x?.low,x?.high,x?x.high-x.beta:null,x?x.beta-x.low:null,j.status]);
    }
    const variants=t('Varianten','Manifest und Status',['ID','Variante','Status','Verknüpfung','Grund','Seed','Start','Beobachtet','Unbekannt','Kanten','Matrix-Hash','Formel','Herkunft'],[24,42,19,24,55,14,16,14,14,12,70,62,24]);
    const terms=t('Koeffizienten','Alle Modelle und Varianten',['ID','Term','β','SE','KI tief','KI hoch','p','OR je Einheit','OR +0,10 J','Δ β zur Referenz','Δ SE zur Referenz'],[23,26,15,15,15,15,15,16,16,18,18]);
    const diagnostics=t('Diagnostik','Schätzdiagnostik und Güte',['ID','Rank','Spalten','Kondition','Iterationen','Min ESS','AIC','BIC','LogLik','R','Pakete','Warnungen','Diagnosefehler','Startwerte'],[24,12,12,16,12,14,15,15,15,45,65,70,70,45]);
    const gof=t('GOF','Modellgüte · beobachtet und 100 Simulationen',['ID','Merkmal','Beobachtet','Mittel','2,5 %','97,5 %','Maske','Extrem leer','Extrem voll'],[24,26,16,16,16,16,32,14,14]);
    const cov=t('Kovarianz','Volle benannte Kovarianzmatrix · Langform',['ID','Term i','Term j','Kovarianz','PSD','Min Eigenwert'],[24,27,27,18,12,18]);
    const chain=t('MCMC','Ketten je Term · ESS, Streuung und ACF',['ID','Stichprobe','Kette','Termposition','Term','ESS','SD','Lag','ACF','Status'],[24,18,12,14,26,16,16,12,16,20]);
    const trace=t('MCMC Verlauf','Vollständige verfügbare Modellstatistik-Ketten',['ID','Stichprobe','Kette','Iteration',...Array.from({length:12},(_,i)=>'Term '+(i+1))],[24,18,12,16,...Array(12).fill(15)]);
    const contrasts=t('Kontraste','Bedingte standardisierte Wahrscheinlichkeitsdifferenz',['ID','NA →','Gruppe F','Dyaden','p₀','p₁','Δ p','SE','KI tief','KI hoch'],[24,12,14,12,15,15,15,15,15,15]);
    const supplementary=t('M07-M08','Ergänzende Prüfungen · explorativ / deskriptiv',['ID','Auswertung','Gruppe/Kontrollen','n','Δ Rang je 0,10 J','t','Permutationen','Gültig','2,5 %','97,5 %','Ø J','Hinweis'],[26,22,32,12,18,15,16,15,15,15,15,55]);
    const attempts=t('Laufprotokoll','Alle ausgeführten Versuche',['ID','Start UTC','Laufzeit ms','Status','Fehler'],[26,28,18,18,80]);
    for(const j of [...p.jobs,...p.supplemental]){
      variants.rows.push([j.id,j.label,j.status,j.alias,j.reason,j.seed,j.start,j.stats?.observed,j.stats?.missing,j.stats?.edges,j.matrixHash,j.formula,j.origin]);
      for(const a of list(j.attempts))attempts.rows.push([j.id,a.started,a.durationMs,a.status,a.error]);
      const a=j.result;if(!a)continue;
      if(j.model){
        const reference=p.jobs.find(z=>z.model===j.model&&z.key==='reference')?.result;
        for(const z of a.terms){
          const ref=reference?.terms.find(q=>q.term===z.term),isJ=['edgecov.J','edgecov.JF','edgecov.JB'].includes(z.term);
          terms.rows.push([j.id,z.term,z.beta,z.se,z.low,z.high,z.p,Math.exp(z.beta),isJ?Math.exp(.1*z.beta):null,ref?z.beta-ref.beta:null,ref?z.se-ref.se:null]);
        }
        diagnostics.rows.push([j.id,a.design?.rank,a.design?.columns,a.design?.kappa,a.iterations,a.ess,a.AIC,a.BIC,a.logLik,a.R,Object.entries(a.packages||{}).map(([k,v])=>k+' '+v).join(' | '),text(a.warnings),text(a.diagnostic_errors),text(a.start_values)]);
        for(const g of [...list(a.gof),...list(a.gof_full?.summary)])gof.rows.push([j.id,g.measure,g.observed,g.mean,g.low,g.high,a.gof_full?.mask,a.gof_full?.near_empty,a.gof_full?.near_full]);
        const c=a.covariance;if(c)list(c.terms).forEach((x,i)=>list(c.terms).forEach((y,k)=>cov.rows.push([j.id,x,y,c.matrix?.[i]?.[k],String(c.psd),c.minEigen])));
        for(const [sample,x] of Object.entries(a.chains_full||{})){
          if(!list(x?.chains).length)chain.rows.push([j.id,sample,null,null,null,null,null,null,null,x?.status||'unavailable']);
          list(x?.chains).forEach((ch,k)=>{
            list(ch.terms).forEach((name,i)=>list(ch.lag).forEach((lag,l)=>chain.rows.push([j.id,sample,k+1,i+1,name,ch.ess?.[i],ch.sd?.[i],lag,ch.acf?.[i]?.[l],x.status])));
            list(ch.values).forEach((row,i)=>trace.rows.push([j.id,sample,k+1,ch.time?.[i]??i+1,...row]));
          });
        }
        for(const z of list(a.contrast))contrasts.rows.push([j.id,z.fill,z.group,z.n,z.p0,z.p1,z.delta,z.se,z.low,z.high]);
      }else{
        list(a.ordinal).forEach((z,i)=>supplementary.rows.push([j.id,'M07',i?'F,G,P,B,L':'Keine',z.n,Number.isFinite(z.slope)?z.slope*.1:null,z.t,z.count,z.valid,z.range?.[0],z.range?.[1],null,z.error||'Kein inferenzieller p-Wert']));
        for(const [key,items] of [['B4 exklusiv',a.modes],['B4 inkl. Beides',a.combined]])for(const z of list(items))supplementary.rows.push([j.id,'M08 '+key,z.mode||'Unbekannt',z.n,null,null,null,null,null,null,z.mean,z.mean===null?'Mittelwert nicht ausgewiesen':'Deskriptiv']);
      }
    }
    const result=[meta,references,variants,terms,diagnostics,gof,cov,chain,contrasts,supplementary,attempts];
    // Sheets split well below the Excel row limit.
    const size=120000;
    for(let i=0;i<Math.max(1,Math.ceil(trace.rows.length/size));i++)result.push({...trace,name:'MCMC Verlauf '+(i+1),rows:trace.rows.slice(i*size,(i+1)*size)});
    return result;
  }
  function exportWorkbook(p){const a=tabs(p);return render(a,[{tab:a[1],title:'Referenzkoeffizienten · verschiedene Terme',cat:0,series:[[2,'β']],errors:[6,7]}]);}
  if(typeof module==='object')module.exports={tabs,exportWorkbook};else root.NXTValidationWorkbook=Object.freeze({tabs,exportWorkbook});
})(globalThis);
