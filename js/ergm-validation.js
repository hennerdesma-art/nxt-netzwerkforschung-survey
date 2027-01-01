/* NXT · scientific validation, isolated from the standard estimation workspace. */
(function(root){
  'use strict';
  const lib=typeof module==='object'?require('./ergm-models.js'):root.NXTERGM;
  const version='NXT-VALIDATION-1.0.0', generator='NXT-ERGM-DIAGNOSTICS-1.0.0';
  const controls=['Y','J','F','G','P','B','L'];
  const settings=Object.freeze({gof:100,timeoutMs:600000,interval:1024,burnin:32768,samplesize:768,effectiveSize:128,maxit:60});
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const matrix=(n,fn)=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:fn(Math.min(i,j),Math.max(i,j))));
  const upper=m=>m.flatMap((r,i)=>r.slice(i+1));
  const hash=async x=>{
    const bytes=new TextEncoder().encode(JSON.stringify(x));
    const cryptoApi=typeof module==='object'?require('node:crypto').webcrypto:root.crypto;
    return Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  };
  function validateMatrix(m,n,key,nullable=false){
    assert(Array.isArray(m)&&m.length===n&&m.every(r=>Array.isArray(r)&&r.length===n),'Matrix '+key+': Dimension');
    const max=key==='P'||key==='freq'||key==='ra'||key==='rb'?5:1;
    assert(m.every((r,i)=>r.every((v,j)=>v===m[j][i]&&(i===j?v===0:(nullable&&v===null)||Number.isFinite(v)&&v>=0&&v<=max&&
      (['J','strict','alt','freq'].includes(key)||Number.isInteger(v))))),'Matrix '+key+': Symmetrie, Werte oder Diagonale');
    return m;
  }
  function capture(s,ctx,ids,strictIssue='',locationIssue=''){
    const n=s.n,d=clone(s.data),map=new Map(ids.map((x,i)=>[x,i])),pairs=new Map();
    for(const p of ctx.pairs){
      const i=map.get(p.person_a_code),j=map.get(p.person_b_code);
      if(i===undefined||j===undefined)continue;
      const key=Math.min(i,j)*n+Math.max(i,j);
      assert(i!==j&&!pairs.has(key),'Doppelte Dyade');pairs.set(key,p);
    }
    assert(ids.length===n&&map.size===n&&pairs.size===n*(n-1)/2,'Unvollständige Modellpopulation');
    const pair=(i,j)=>pairs.get(i*n+j);
    const buildings=new Map(ctx.persons.map(p=>[p.person_code,String(p.building||'').trim().split(' ')[0]]));
    const complete=fn=>upper(matrix(n,fn)).every(v=>v!==null);
    const extra={
      both:matrix(n,(i,j)=>+(pair(i,j).nomination_ab&&pair(i,j).nomination_ba)),
      min:matrix(n,(i,j)=>{const p=pair(i,j),r=[p.frequency_ab,p.frequency_ba].filter(v=>v!=null);return r.length?Math.min(...r):null;}),
      max:matrix(n,(i,j)=>{const p=pair(i,j),r=[p.frequency_ab,p.frequency_ba].filter(v=>v!=null);return r.length?Math.max(...r):null;}),
      individual: [...pairs.values()].every(p=>!p.tie_or||p.frequency_mean==null||(('frequency_ab' in p||'frequency_ba' in p)&&[p.frequency_ab,p.frequency_ba].some(v=>v!=null))),
      S:matrix(n,(i,j)=>typeof pair(i,j).same_room==='boolean'?+pair(i,j).same_room:null),
      merged:ids.every(id=>buildings.get(id))?matrix(n,(i,j)=>{const a=buildings.get(ids[i]),b=buildings.get(ids[j]);return +(d.B[i][j]===1||(['16','17'].includes(a)&&['16','17'].includes(b)));}):null
    };
    if(!complete((i,j)=>extra.S[i][j]))extra.S=null;
    return {n,d,extra,strictIssue,...(locationIssue?{locationIssue}:{})};
  }
  function stats(Y){const v=upper(Y);return {n:Y.length,dyads:v.length,observed:v.filter(x=>x!==null).length,missing:v.filter(x=>x===null).length,edges:v.filter(x=>x===1).length};}
  function rank(rows){
    const q=[];
    for(const v of rows[0].map((_,k)=>rows.map(r=>r[k]))){
      const x=v.slice();
      for(let repeat=0;repeat<2;repeat++)for(const a of q){const dot=a.reduce((s,z,i)=>s+z*x[i],0);a.forEach((z,i)=>x[i]-=dot*z);}
      const norm=Math.sqrt(x.reduce((s,z)=>s+z*z,0));
      if(norm>1e-8*Math.max(1,Math.sqrt(v.reduce((s,z)=>s+z*z,0))))q.push(x.map(z=>z/norm));
    }
    return q.length;
  }
  function keys(formula){return [...formula.matchAll(/edgecov\((\w+)\)/g)].map(x=>x[1]);}
  const defs=[
    ['reference','Referenz'],['seed21','Seed 20261221'],['seed23','Seed 20261223'],['warm','Alternativer Warmstart +0,1'],
    ['and','UND · Mittel ≥ 3'],['min','ODER · Minimum ≥ 3'],['max','ODER · Maximum ≥ 3'],
    ['low','ODER · Mittel ≥ 2,5'],['high','ODER · Mittel ≥ 3,5'],['missing0','Unbekannte Status = 0'],['missing1','Unbekannte Status = 1'],
    ['strict','Jaccard B · ohne C6/C7-Etagenannahmen'],['alt','Team-Etagenmodell'],['noP','Ohne Präsenz P'],['mergeB','Gebäude 16/17 zusammengefasst'],
    ['office','Zusätzlich gleiches Büro S'],['JB','Zusätzlich J × Gebäude B'],
    ['d05','Decay GWD 0,5 / GWESP 1,5'],['d15','Decay GWD 1,5 / GWESP 1,5'],
    ['e025','Decay GWD 3 / GWESP 0,25'],['e075','Decay GWD 3 / GWESP 0,75'],
    ['bothLow','Decay GWD 0,5 / GWESP 0,25'],['bothHigh','Decay GWD 1,5 / GWESP 0,75']
  ];
  const decay={d05:[.5,1.5],d15:[1.5,1.5],e025:[3,.25],e075:[3,.75],bothLow:[.5,.25],bothHigh:[1.5,.75]};
  function applicable(f,key){
    const structural=f.includes('gwdegree'),ks=keys(f);
    if(['seed21','seed23','warm','noP','office',...Object.keys(decay)].includes(key))return structural;
    if(['strict','alt'].includes(key))return ks.includes('J');
    if(key==='mergeB')return ks.includes('B');
    if(key==='JB')return ks.includes('J')&&ks.includes('B');
    return true;
  }
  function requiresLocations(selection,complement){return complement||lib.models.some(m=>selection.includes(m.id)&&keys(m.formula).includes('J'));}
  function derive(snapshot,model,key){
    const {d,extra,n}=snapshot;
    let formula=model.formula,seed=lib.seed,start='default',data=Object.fromEntries(controls.filter(k=>d[k]!==undefined).map(k=>[k,d[k]]));
    let reason='';
    if(key==='seed21')seed+=2;if(key==='seed23')seed+=4;if(key==='warm')start='offset';
    if(['and','min','max','low','high','missing0','missing1'].includes(key)){
      if(['min','max'].includes(key)&&!extra.individual)reason='B3-Einzelangaben nicht vollständig verfügbar.';
      else data.Y=matrix(n,(i,j)=>{
        const y=d.Y[i][j],f=d.freq[i][j];
        if(key==='missing0'||key==='missing1')return y??Number(key.at(-1));
        if(!d.Y1[i][j])return 0;
        if(f===null)return null;
        if(key==='and'&&!extra.both[i][j])return 0;
        const value=['min','max'].includes(key)?extra[key][i][j]:f;
        return value===null?null:+(value>=(key==='low'?2.5:key==='high'?3.5:3));
      });
    }
    if(['strict','alt'].includes(key)){if(!d[key])reason=key==='strict'?(snapshot.strictIssue||'Keine C6/C7-Annahmen vorhanden; alternative Matrix nicht verfügbar.'):'Team-Etagenmatrix nicht verfügbar.';else data.J=d[key];}
    if(key==='noP')formula=formula.replace(/ \+\n  edgecov\(P\)/,'');
    if(key==='mergeB'){if(!extra.merged)reason='Gebäudeangaben fehlen.';else data.B=extra.merged;}
    if(key==='office'){if(!extra.S)reason='Bürozugehörigkeit nicht vollständig.';else{data.S=extra.S;formula+=' +\n  edgecov(S)';}}
    if(key==='JB')formula+=' +\n  edgecov(JB)';
    if(decay[key])formula=formula.replace(/gwdegree\(3,/, 'gwdegree('+decay[key][0]+',').replace(/gwesp\(1\.5,/, 'gwesp('+decay[key][1]+',');
    formula=lib.compile(formula,true);
    const ks=keys(formula);
    if(!ks.includes('J'))delete data.J;
    if(ks.includes('J')&&!data.J)reason=snapshot.locationIssue||'Jaccard A nicht verfügbar. Ortsmatrix erforderlich.';
    const cov=k=>k==='JF'?matrix(n,(i,j)=>data.J[i][j]*data.F[i][j]):k==='JB'?matrix(n,(i,j)=>data.J[i][j]*data.B[i][j]):data[k];
    if(!reason)try{
      for(const k of ['Y',...ks.filter(k=>!['JF','JB'].includes(k))])validateMatrix(data[k],n,k,k==='Y');
      const rows=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(data.Y[i][j]!==null)rows.push([1,...ks.map(k=>cov(k)[i][j])]);
      const s=stats(data.Y);
      assert(s.edges>0&&s.edges<s.observed,'Leeres oder vollständiges beobachtetes Zielnetz.');
      assert(rank(rows)===1+ks.length,'Rangdefizit / fehlende Variation im beobachteten dyadischen Design.');
    }catch(e){reason=e.message;}
    return {formula,seed,start,data,reason,stats:stats(data.Y),keys:ks};
  }
  async function plan(snapshot,selection,complement=true,quick=false,sourceHash=''){
    const {n,d,extra}=snapshot;
    assert(Number.isInteger(n)&&n>=3&&n<=250,'Unzulässige Personenzahl.');
    for(const k of controls.filter(k=>k!=='J'))validateMatrix(d[k],n,k,k==='Y');
    validateMatrix(d.Y1,n,'Y1');validateMatrix(d.freq,n,'freq',true);
    assert(upper(d.freq).every(v=>v===null||(v>=1&&Number.isInteger(2*v))),'Ungültige B3-Mittelwerte.');
    assert(extra&&typeof extra.individual==='boolean','Einzelangaben: Verfügbarkeit fehlt.');
    validateMatrix(extra.both,n,'both');
    for(const k of ['min','max'])validateMatrix(extra[k],n,'ra',true);
    if(extra.S)validateMatrix(extra.S,n,'S');
    if(extra.merged)validateMatrix(extra.merged,n,'B');
    const maxRatings=upper(extra.max),meanRatings=upper(d.freq);
    if(extra.individual)assert(upper(extra.min).every((v,i)=>{const max=maxRatings[i],f=meanRatings[i];return f===null?v===null&&max===null:v>=1&&max<=5&&v<=f&&f<=max&&Math.abs((v+max)/2-f)<1e-10;}),'B3-Einzelangaben inkonsistent.');
    assert(d.Y.every((r,i)=>r.every((v,j)=>i===j||v===(d.Y1[i][j]?(d.freq[i][j]===null?null:+(d.freq[i][j]>=3)):0))),'Referenzmatrix weicht von B3-Regel ab.');
    assert(Array.isArray(selection)&&selection.length>0&&selection.every(id=>lib.models.some(m=>m.id===id)),'Unbekannte Modellauswahl.');
    const input=await hash([version,sourceHash,snapshot]),jobs=[],payloads={},seen=new Map();
    for(const m of lib.models.filter(m=>selection.includes(m.id)))for(const [key,label] of defs){
      if(!applicable(m.formula,key)||quick&&!['reference','seed21','seed23','strict','and'].includes(key))continue;
      const v=derive(snapshot,m,key),id=m.id+'-'+key;
      const j={id,model:m.id,key,label,formula:v.formula,seed:v.seed,start:v.start,stats:v.stats,status:v.reason?'unavailable':'pending',reason:v.reason};
      if(!v.reason){
        const relevant={Y:v.data.Y,...Object.fromEntries(v.keys.flatMap(k=>k==='JF'?[['J',v.data.J],['F',v.data.F]]:k==='JB'?[['J',v.data.J],['B',v.data.B]]:[[k,v.data[k]]]))};
        j.matrixHash=await hash(relevant);
        const identity=await hash([v.formula,v.seed,v.start,j.matrixHash,settings]);
        if(seen.has(identity)){j.status='duplicate';j.alias=seen.get(identity);}else{seen.set(identity,id);payloads[id]=v.data;}
      }
      jobs.push(j);
    }
    const supplemental=[];
    if(complement)for(const key of ['J','strict','alt']){
      const m=d[key];
      let reason='';try{validateMatrix(m,n,key);}catch(e){reason=snapshot.locationIssue||e.message;}
      const id='M07-M08-'+key;
      supplemental.push({id,key,label:{J:'Jaccard A',strict:'Jaccard B',alt:'Team-Etagenmodell'}[key],status:reason?'unavailable':'pending',reason});
      if(!reason)payloads[id]={...d,J:m};
    }
    return {version,generator,input,sourceHash,selection:lib.models.filter(m=>selection.includes(m.id)).map(m=>m.id),quick,complement,settings,baseline:stats(d.Y),jobs,supplemental,payloads};
  }
  const api={version,generator,settings,defs,capture,plan,derive,requiresLocations,stats,hash,validateMatrix,rank,clone};
  if(typeof module==='object')module.exports=api;else root.NXTValidation=Object.freeze(api);
})(globalThis);
