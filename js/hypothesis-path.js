/* V3 · Shared definitions and observable contrasts from the same matrices as the ERGM lab. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const lib=node?require('./ergm-models.js'):root.NXTERGM;
  const question='Wie hängt die räumliche Überschneidung der genutzten Orte mit dem fachlichen Austausch zwischen Beschäftigten der Fakultät NXT zusammen?';
  const paths=[
    {id:'H1a',code:'H01a',title:'Regelmäßiger Austausch',model:'M02',
      claim:'Je mehr sich die genutzten Orte zweier Personen überschneiden, desto wahrscheinlicher ist regelmäßiger fachlicher Austausch.',
      idea:'Geteilte Orte bieten Gelegenheiten für Gespräche. Wir prüfen, ob der Anteil regelmäßiger Beziehungen mit Jaccard A steigt.',
      test:'M01 beschreibt die Grunddichte. M02 ergänzt ausschließlich Jaccard A. Erwartet wird ein positiver Koeffizient für J.',
      limit:'Unterschiede in der Kontaktzahl und gemeinsame Kontakte können das Muster mitprägen. Vergleicht dazu die Modellgüte mit M04 und M05.',
      probe:'Prüft Paare mit großer Überschneidung ohne regelmäßigen Austausch und den umgekehrten Fall. Liefern Fachrichtung oder Präsenztage eine alternative Erklärung?'},
    {id:'H1b',code:'H01b',title:'Zusammenhang unter Kontrollen',model:'M05',
      claim:'Auch unter Berücksichtigung der Kontrollmerkmale hängt die Ortsüberschneidung mit regelmäßigem fachlichem Austausch zusammen.',
      idea:'Ortsprofile können über das gemeinsame Bürogebäude hinaus Informationen liefern. Die Richtung des Zusammenhangs ist offen.',
      test:'M03 enthält das Gebäude, M04 Jaccard A und M05 beide Merkmale. Alle drei berücksichtigen Fachunterschied, gleiche Beschäftigtengruppe, gemeinsame Präsenztage, beiderseitige Tätigkeit vor NXT, Kontaktzahl und gemeinsame Kontakte. In M05 zählt der zweiseitige Test für J.',
      limit:'Das Büro geht bereits in Jaccard A ein. Die beiden Maße können sich überschneiden. Eine kleinere Schätzung in M05 beweist keine Vermittlung durch das Gebäude.',
      probe:'Vergleicht innerhalb derselben Gebäudekategorie Paare mit ähnlichem Ortsprofil und unterschiedlichem Austausch. Prüft die alternative Etagenmatrix separat.'},
    {id:'H2',code:'H02',title:'Fachübergreifender Austausch',model:'M06',
      claim:'Der Zusammenhang zwischen Ortsüberschneidung und regelmäßigem fachlichem Austausch ist bei Paaren unterschiedlicher Fachrichtungen stärker als bei fachgleichen Paaren.',
      idea:'Gemeinsame Orte könnten Kontakte über Fachgrenzen hinweg erleichtern. Wir vergleichen die Veränderung des Austauschs mit zunehmender Überschneidung in beiden Gruppen.',
      test:'M06 ergänzt M05 um J × F. F = 1 steht für unterschiedliche Fachrichtungen. Erwartet wird ein positiver Interaktionsterm. Für fachgleiche Paare gilt βJ, für fachverschiedene Paare βJ + βJF.',
      limit:'Entscheidend ist der Unterschied der Steigungen auf der Log-Odds-Skala. Kleine oder kaum überlappende Gruppen erschweren den Vergleich.',
      probe:'Sucht in beiden Fachgruppen vergleichbare Bereiche des Jaccard-Index. Prüft, ob einzelne Personen mit vielen Kontakten das Muster prägen.'},
    {id:'H3',code:'H03',title:'Spontaner Austausch',model:'M08',
      claim:'Je stärker sich die genutzten Orte überschneiden, desto häufiger berichten Personen in bestehenden Beziehungen auch von spontanem Austausch.',
      idea:'Genutzte Orte können ungeplante Gespräche ermöglichen. Hier betrachten wir alle B1-Beziehungen einschließlich seltener Kontakte.',
      test:'M08 beschreibt pro B4-Kategorie die Anzahl und den mittleren Jaccard-Index. Ergänzend zeigen wir je Jaccard-Bereich den Anteil der Beziehungen mit spontanem Austausch. „Beides“ bleibt in der Tabelle separat.',
      limit:'B4 erfasst die Form des Austauschs. Die Anzahl spontaner Gespräche lässt sich daraus nicht ableiten. H3 bleibt rein beschreibend.',
      probe:'Vergleicht „spontan“ mit „geplant“ und betrachtet „beides“ gesondert. Prüft, ob sich das Muster bei einer anderen Gruppierung der Ortsüberschneidung ändert.'}
  ];
  const finite=Number.isFinite;
  const ok=n=>n===0||n>=3;
  const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
  const ratio=(n,total)=>total>=3&&ok(n)&&ok(total-n)?n/total:null;
  function summarize(s){
    const rows=[],d=s.data;
    for(let i=0;i<s.n;i++)for(let j=i+1;j<s.n;j++){
      const r={i,j};
      for(const k of ['Y','Y1','J','B','F','freq','mode'])r[k]=d[k][i][j];
      if(!finite(r.J)||r.J<0||r.J>1||![0,1,null].includes(r.Y))throw Error('Paardaten prüfen');
      rows.push(r);
    }
    const obs=rows.filter(r=>r.Y!==null),b1=rows.filter(r=>r.Y1===1),rated=b1.filter(r=>finite(r.freq));
    if(obs.length!==s.observed||s.edges!==obs.filter(r=>r.Y===1).length||rows.length!==s.dyads||
      b1.length!==s.b1||b1.length-rated.length!==s.missing||rated.filter(r=>r.freq>=3).length!==s.edges)throw Error('Abweichende Netzwerke');
    const modes=['S','G','B',null].map((key,i)=>{
      const group=b1.filter(r=>r.mode===key);
      return {key,name:['Spontan','Geplant','Beides','Ohne Angabe'][i],n:group.length,
        value:key&&group.length>=3?mean(group.map(r=>r.J)):null};
    });
    const frequencies=Array.from({length:9},(_,i)=>rated.filter(r=>r.freq===1+i/2).length);
    return {rows,obs,b1,rated,modes,frequencies};
  }
  function bands(summary,id,parts){
    if(![3,4,5].includes(parts))throw Error('Ungültige Einteilung');
    const form=id==='H3',rows=form?summary.b1.filter(r=>r.mode!==null):summary.obs;
    const series=id==='H1b'?[['Gleiches Gebäude',r=>r.B===1],['Andere Gebäude',r=>r.B===0]]:
      id==='H2'?[['Fachgleich',r=>r.F===0],['Fachverschieden',r=>r.F===1]]:[[form?'Spontan oder beides':'Regelmäßig',()=>true]];
    return Array.from({length:parts},(_,i)=>{
      const bin=rows.filter(r=>Math.min(parts-1,Math.floor(r.J*parts))===i);
      return {lo:i/parts,hi:(i+1)/parts,end:i===parts-1,groups:series.map(([name,filter])=>{
        const cells=bin.filter(filter),n=cells.length;
        const yes=cells.filter(r=>form?r.mode==='S'||r.mode==='B':r.Y===1).length;
        const value=ratio(yes,n);
        return {name,value,n:value==null?null:n,yes:value==null?null:yes,empty:!n};
      })};
    });
  }
  function compatible(d,s,hash){
    if(!d||d.version!==lib.version||d.input!==hash||['n','dyads','edges','b1','observed','missing'].some(k=>d[k]!==s[k]))return false;
    const c=d.comparisonRun;
    if(c&&(c.hash!==hash||c.known!==s.observed||c.n!==s.n||c.dyads!==s.dyads||
      !Array.isArray(c.ordinal)||!Array.isArray(c.rows)||!Array.isArray(c.frequencyCounts)||
      c.frequencyCounts.reduce((a,b)=>a+b,0)!==s.b1-s.missing||
      c.ordinal.some(x=>!x.error&&x.n!==s.b1-s.missing)))return false;
    return Array.isArray(d.runs)&&d.runs.every(r=>r.hash===hash&&['observed','missing','edges'].every(k=>r[k]===s[k])&&
      Array.isArray(r.terms)&&['warnings','messages','chain','gof'].every(k=>r[k]==null||Array.isArray(r[k])));
  }
  function evidence(d,id,key){
    const r=d?.runs.find(r=>r.id===id),spec=lib.models.find(m=>m.id===id);
    const open=reason=>({id,key,reason});
    if(!r)return open(d?.errors?.[id]?'Schätzung fehlgeschlagen':'Kein Lauf geladen');
    if(r.custom||r.formula!==spec.formula)return open('Eigene Formel · gesondert prüfen');
    const t=r.terms.find(t=>t.term===key);
    if(!t||![t.beta,t.low,t.high,t.p,t.se].every(finite)||t.p<0||t.p>1||t.se<=0||t.low>t.beta||t.high<t.beta)return open('Schätzung unvollständig');
    const step=['edgecov.J','edgecov.JF'].includes(key) ? 0.1 : 1;
    const interval=[t.beta,t.low,t.high].map(x=>Math.exp(x*step));
    if(!interval.every(v=>finite(v)&&v>0))return open('Instabile Effektgröße');
    const structural=spec.formula.includes('gwdegree');
    const ended=!structural||r.messages?.some(l=>/^Converged with/.test(l))&&r.messages.includes('Finished MCMLE.');
    const chain=!structural||r.chain?.length===r.terms.length&&r.chain.every(v=>finite(v.sd)&&v.sd>0&&finite(v.ess)&&v.ess>=128);
    const fit=(r.gof||[]).filter(g=>[g.observed,g.low,g.high,g.mean].every(finite));
    const good=fit.filter(g=>g.low<=g.observed&&g.observed<=g.high).length;
    const cautions=[];
    if(!ended)cautions.push('Konvergenz offen');
    if(!chain)cautions.push('Kettenstreuung oder ESS prüfen');
    if(r.design?.rank!==r.design?.columns||!r.design?.rank)cautions.push('Modellrang prüfen');
    if(fit.length!==3||good!==3)cautions.push('Modellgüte prüfen');
    if(r.warnings?.length)cautions.push('R-Warnung beachten');
    return {id,key,beta:t.beta,se:t.se,p:t.p,interval,good,fit,step,cautions,seed:r.seed,time:r.time,ess:r.ess,structural,ended,chain,
      warnings:r.warnings||[],aic:r.AIC,bic:r.BIC};
  }
  function estimates(d,id){
    const lookup={
      H1a:[['M02','J']],H1b:[['M03','B'],['M04','J'],['M05','B'],['M05','J']],
      H2:[['M06','J'],['M06','JF']],H3:[]
    };
    return lookup[id].map(([model,term])=>evidence(d,model,'edgecov.'+term));
  }
  const api=Object.freeze({question,paths,summarize,bands,compatible,evidence,estimates,ratio,ok});
  if(node)module.exports=api;else root.NXTHypotheses=api;
})(globalThis);
