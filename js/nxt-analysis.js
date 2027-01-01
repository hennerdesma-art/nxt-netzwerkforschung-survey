/* NXT V3. Local numeric worker. Only unordered pairs, no diagonals or person codes. */
(function(root){
  'use strict';
  const specs=[[],['J'],['F','G','P','B'],['F','G','P','J'],['F','G','P','B','J'],['F','G','P','B','J','JF']];
  const seed=20261221, permutations=4999;
  const dot=(a,b)=>{let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v;};
  const zeros=n=>new Float64Array(n);
  function rng(s){
    return ()=>{s=(s+0x6D2B79F5)|0;let x=Math.imul(s^s>>>15,1|s);
      x^=x+Math.imul(x^x>>>7,61|x);return ((x^x>>>14)>>>0)/4294967296;};
  }
  function prepare(data){
    const n=data.Y.length, pairs=[], index=Array.from({length:n},()=>zeros(n));
    if(n<4)throw Error('Mindestens vier Personen erforderlich.');
    for(const k of ['Y','F','G','P','B','J',...(data.L?['L']:[])]){
      const a=data[k];
      if(a.length!==n||a.some((r,i)=>r.length!==n||r.some((v,j)=>v!==a[j][i]||(!(k==='Y'&&v===null&&data.freq)&&(!Number.isFinite(v)||
        (i===j&&v!==0)||v<0||v>(k==='P'?5:1)||(k!=='J'&&!Number.isInteger(v)))))))throw Error('Ungültige Matrix '+k);
    }
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      index[i][j]=index[j][i]=pairs.length;
      const row={i,j,one:1};
      for(const k of ['Y','F','G','P','B','J',...(data.L?['L']:[])])row[k]=data[k][i][j];
      if(data.freq){
        row.freq=data.freq[i][j];row.mode=data.mode[i][j];row.Y1=data.Y1[i][j];
        if(row.Y!==(row.Y1?(row.freq==null?null:+(row.freq>=3)):0))throw Error('B3-Kodierung inkonsistent.');
      }
      row.JF=row.J*row.F;pairs.push(row);
    }
    const y=pairs.map(p=>p.Y);
    if(!y.includes(0)||!y.includes(1))throw Error('Keine Variation in den Beziehungen.');
    return {n,index,pairs,y};
  }
  // Cholesky solve with explicit rank and separation guards. No silent regularisation.
  function solve(A,b){
    const p=b.length,L=A.map(r=>r.slice()),x=b.slice();
    for(let i=0;i<p;i++){
      for(let j=0;j<=i;j++){
        let v=L[i][j];for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
        if(i===j&&!(v>1e-10*Math.max(1,A[i][i])))throw Error('Zu wenig Variation oder linear abhängige Terme.');
        L[i][j]=i===j?Math.sqrt(v):v/L[j][j];
      }
      for(let k=0;k<i;k++)x[i]-=L[i][k]*x[k];
      x[i]/=L[i][i];
    }
    for(let i=p-1;i>=0;i--){
      for(let k=i+1;k<p;k++)x[i]-=L[k][i]*x[k];
      x[i]/=L[i][i];
    }
    return x;
  }
  function logit(rows,keys,conditional=false){
    if(!rows.length)throw Error('Keine vergleichbaren Vierergruppen.');
    const d=keys.length, X=rows.map(r=>keys.map(k=>r[k])),y=rows.map(r=>conditional?1:r.Y);
    let b=zeros(d);
    const loss=coef=>X.reduce((s,x,i)=>{const a=dot(x,coef)*(y[i]?-1:1);return s+Math.max(a,0)+Math.log1p(Math.exp(-Math.abs(a)));},0);
    for(let step=1;step<=50;step++){
      const A=Array.from({length:d},()=>zeros(d)),u=zeros(d);
      for(let i=0;i<X.length;i++){
        const x=X[i],p=1/(1+Math.exp(-dot(b,x))),w=p*(1-p);
        for(let j=0;j<d;j++){
          u[j]+=(y[i]-p)*x[j];
          for(let k=0;k<=j;k++)A[j][k]+=w*x[j]*x[k];
        }
      }
      const delta=solve(A,u);
      if(Math.max(...delta.map(Math.abs))<1e-8){
        return {beta:Object.fromEntries(keys.map((k,i)=>[k,b[i]])),steps:step,maxScore:Math.max(...u.map(Math.abs)),pairs:rows.length};
      }
      const before=loss(b);
      let h=1,next;
      do{next=b.map((v,j)=>v+h*delta[j]);h/=2;}while(h>1e-7&&loss(next)>before+1e-9);
      if(h<=1e-7||next.some(v=>!Number.isFinite(v)||Math.abs(v)>100))break;
      b=next;
    }
    throw Error('Keine stabile Lösung. Separation oder schwache Identifikation prüfen.');
  }
  // Graham tetrad logit. Compare each pair of disjoint matchings once.
  function tetrads({n,pairs,index}){
    const edge=(i,j)=>pairs[index[i][j]],out=[],used=new Set();
    function compare(a,b,c,d){
      if([a,b,c,d].some(x=>x.Y===null)||a.Y!==b.Y||c.Y!==d.Y||a.Y===c.Y)return;
      const r={};
      for(const k of [...specs[5],...('L' in a?['L']:[])])r[k]=(a.Y?1:-1)*(a[k]+b[k]-c[k]-d[k]);
      out.push(r);used.add(a.i);used.add(a.j);used.add(b.i);used.add(b.j);
    }
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++)for(let l=k+1;l<n;l++){
      const a=edge(i,j),b=edge(k,l),c=edge(i,k),d=edge(j,l),e=edge(i,l),f=edge(j,k);
      compare(a,b,c,d);compare(a,b,e,f);compare(c,d,e,f);
    }
    return {out,contributors:used.size};
  }
  function residual(v,Q){
    const r=Float64Array.from(v);
    for(const q of Q){const a=dot(q,r);for(let i=0;i<r.length;i++)r[i]-=a*q[i];}
    return r;
  }
  // Freedman–Lane: permute both indices of the symmetric reduced-model residual,
  // then refit with nuisance regressors. Orthogonal projection avoids repeated inversions.
  function qap({n,pairs,index,y},keys,target,count=permutations){
    const Q=[],col=k=>pairs.map(p=>p[k]),random=rng(seed);
    for(const k of ['one',...keys.filter(x=>x!==target),target]){
      const r=residual(residual(col(k),Q),Q),length=Math.sqrt(dot(r,r));
      if(!(length>1e-8))throw Error('Rangdefizit im Permutationsmodell.');
      Q.push(r.map(v=>v/length));
    }
    const q=Q.pop(),e=residual(y,Q),scale=dot(q,col(target)),df=e.length-Q.length-1;
    const t=r=>{
      let ss=dot(r,r);
      for(const z of Q)ss-=dot(z,r)**2;
      const effect=dot(q,r);ss-=effect**2;
      if(!(ss>1e-10&&df>0))throw Error('Keine Reststreuung für den Permutationstest.');
      return effect*Math.sqrt(df/ss);
    };
    const obs=t(e),values=[],perm=Array.from({length:n},(_,i)=>i),tmp=zeros(e.length);
    let extreme=0;
    for(let b=0;b<count;b++){
      for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]];}
      for(let k=0;k<pairs.length;k++){
        const p=pairs[k];tmp[k]=e[index[perm[p.i]][perm[p.j]]];
      }
      const v=t(tmp);values.push(v);if(Math.abs(v)>=Math.abs(obs)-1e-10)extreme++;
    }
    values.sort((a,b)=>a-b);
    return {target,slope:dot(q,e)/scale,t:obs,p:(extreme+1)/(count+1),extreme,count,seed,
      null95:[values[Math.floor(count*.025)],values[Math.floor(count*.975)]]};
  }
  function metrics({n,pairs,index},v){
    const degrees=zeros(n);let edges=0,triangles=0;
    pairs.forEach(({i,j},k)=>{
      if(!v[k])return;
      degrees[i]++;degrees[j]++;edges++;
      for(let l=j+1;l<n;l++)triangles+=v[index[i][l]]*v[index[j][l]];
    });
    return [edges,Math.sqrt(degrees.reduce((s,d)=>s+(d-2*edges/n)**2,0)/(n-1)),triangles];
  }
  function gof(ctx,beta){
    const random=rng(seed+1),observed=metrics(ctx,ctx.y);
    const pr=ctx.pairs.map(row=>1/(1+Math.exp(-Object.keys(beta).reduce((s,k)=>s+beta[k]*row[k],0))));
    const sims=Array.from({length:200},()=>metrics(ctx,pr.map((p,i)=>ctx.y[i]===null?null:+(random()<p))));
    return ['Kanten','Streuung der Grade','Dreiecke'].map((measure,i)=>{
      const v=sims.map(a=>a[i]).sort((a,b)=>a-b);
      return {measure,observed:observed[i],low:v[4],high:v[195],mean:v.reduce((a,b)=>a+b)/v.length};
    });
  }
  function ranks(values){
    const order=values.map((v,i)=>i).sort((a,b)=>values[a]-values[b]),out=zeros(values.length);
    for(let i=0;i<order.length;){
      let j=i+1;
      while(j<order.length&&values[order[i]]===values[order[j]])j++;
      for(let k=i;k<j;k++)out[order[k]]=(i+1+j)/2;
      i=j;
    }
    return out;
  }
  function basis(rows,keys){
    const Q=[];
    for(const k of ['one',...keys]){
      const r=residual(residual(rows.map(x=>x[k]),Q),Q),len=Math.sqrt(dot(r,r));
      if(!(len>1e-8))throw Error('Kontrollen nicht unabhängig.');
      Q.push(r.map(v=>v/len));
    }
    return Q;
  }
  // Exploratory predictor-residual permutations. Only J is relabelled; neither
  // the outcome nor its sparse support moves. No inferential p-value is released.
  function ordinal(ctx,controls,count=9999){
    const all=ctx.pairs,rows=all.filter(p=>p.freq!=null),df=rows.length-controls.length-2;
    if(df<1)throw Error('Zu wenige B3-Angaben.');
    const Q=basis(rows,controls),rank=ranks(rows.map(r=>r.freq)),y=residual(rank,Q),yy=dot(y,y);
    const x=residual(rows.map(r=>r.J),Q),xx=dot(x,x),xy=dot(x,y);
    if(!(xx>1e-10&&yy>1e-10&&xx*yy-xy*xy>1e-10))throw Error('Fehlende Variation in B3 oder Jaccard.');
    const result={controls,n:rows.length,slope:xy/xx,t:xy*Math.sqrt(df/(xx*yy-xy*xy)),p:null,seed,count,method:'B3 midranks / residual permutation of J on full network / fixed outcome support'};
    const full=residual(all.map(p=>p.J),basis(all,controls)),random=rng(seed);
    const perm=Array.from({length:ctx.n},(_,i)=>i),tmp=zeros(rows.length),values=[];
    for(let b=0;b<count;b++){
      for(let i=perm.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[perm[i],perm[j]]=[perm[j],perm[i]];}
      for(let k=0;k<rows.length;k++){
        const {i,j}=rows[k];tmp[k]=full[ctx.index[perm[i]][perm[j]]];
      }
      let ss=dot(tmp,tmp);
      for(const q of Q)ss-=dot(q,tmp)**2;
      const z=dot(tmp,y),denom=ss*yy-z*z;
      if(denom>1e-10)values.push(z*Math.sqrt(df/denom));
    }
    values.sort((a,b)=>a-b);
    result.valid=values.length;
    result.range=values.length===count?[values[Math.floor(.025*count)],values[Math.floor(.975*count)]]:null;
    return result;
  }
  function modeSummary(pairs){
    return ['S','G','B',null].map(mode=>{
      const values=pairs.filter(p=>p.Y1===1&&p.mode===mode).map(p=>p.J);
      return {mode,n:values.length,mean:values.length?values.reduce((s,v)=>s+v,0)/values.length:null};
    });
  }
  function run(data,progress=()=>{}){
    const ctx=prepare(data),rows=[],degree=data.Y.map(r=>r.reduce((s,x)=>s+x));
    const safe=fn=>{try{return fn();}catch(e){return {error:e.message};}};
    progress('Vierergruppen werden geprüft',0);
    const {out,contributors}=tetrads(ctx);
    const observed=ctx.pairs.filter(p=>p.Y!==null);
    specs.forEach((terms,i)=>{
      const keys=data.L&&i>=2?[...terms,'L']:terms;
      const id='M0'+(i+1),target=[null,'J','B','J','J','JF'][i];
      progress(id+' · Logit und Modellgüte',i*3+1);
      const base=safe(()=>logit(observed,['one',...keys]));
      if(base.beta)base.gof=gof(ctx,base.beta);
      progress(id+' · Tetraden-Logit',i*3+2);
      const adjusted=i?safe(()=>logit(out,keys,true)):null;
      progress(id+' · Vergleich',i*3+3);
      const test=i&&!data.freq?safe(()=>qap(ctx,keys,target)):null;
      rows.push({id,keys,target,base,adjusted,test});
    });
    const extra={};
    if(data.freq){
      progress('M07 · B3-Ränge und Jaccard',18);
      extra.ordinal=[[],['F','G','P','B','L']].map(keys=>safe(()=>ordinal(ctx,keys)));
      progress('M08 · Spontaner Austausch',19);
      extra.modes=modeSummary(ctx.pairs);
      extra.known=observed.length;
      extra.frequencyCounts=Array.from({length:9},(_,i)=>ctx.pairs.filter(p=>p.freq===1+i/2).length);
      extra.sensitivity={};
      const controls=['one','F','G','P','B','J','L'];
      for(const v of [0,1])extra.sensitivity['missing'+v]=safe(()=>logit(ctx.pairs.map(p=>({...p,Y:p.Y??v})),controls));
      extra.sensitivity.withoutPresence=safe(()=>logit(observed,controls.filter(k=>k!=='P')));
      if(data.strict)extra.sensitivity.strict=safe(()=>{
        const strict=observed.map(p=>({...p,J:data.strict[p.i][p.j]}));
        if(strict.some(p=>!Number.isFinite(p.J)))throw Error('Jaccard ohne C6-/C7-Annahmen undefiniert.');
        return logit(strict,controls);
      });
      if(data.alt)extra.sensitivity.team=safe(()=>{
        const alt=observed.map(p=>({...p,J:data.alt[p.i][p.j]}));
        if(alt.some(p=>!Number.isFinite(p.J)))throw Error('Etagenüberschneidung undefiniert.');
        return logit(alt,controls);
      });
    }
    return {...extra,rows,seed,contributors,contrasts:out.length,degreeRange:[Math.min(...degree),Math.max(...degree)],
      method:data.freq?'B3 observed Logit, Tetrad Logit, rank MRQAP diagnostic, B4 summary':'Logit, Tetrad Logit, Freedman-Lane MRQAP (two-sided t)',gofSimulations:200,gofSeed:seed+1};
  }
  function validateSupplement(data){
    const ctx=prepare(data),safe=fn=>{try{return fn();}catch(e){return {error:e.message};}};
    const ordinalResults=[[],['F','G','P','B','L']].map(keys=>safe(()=>ordinal(ctx,keys)));
    const modes=modeSummary(ctx.pairs).map(x=>({...x,mean:x.mode&&x.n>=3?x.mean:null}));
    const combined=['S','G'].map(mode=>{
      const values=ctx.pairs.filter(p=>p.Y1===1&&(p.mode===mode||p.mode==='B')).map(p=>p.J);
      return {mode,n:values.length,mean:values.length>=3?values.reduce((s,v)=>s+v,0)/values.length:null};
    });
    return {ordinal:ordinalResults,modes,combined,method:'Explorative Rang-/Residualpermutationsdiagnostik; kein inferenzieller p-Wert. B4: Beides zählt in spontaner und geplanter Sammelgruppe.',seed,known:ctx.pairs.filter(p=>p.freq!=null).length};
  }
  if(typeof module==='object'&&module.exports)module.exports={run,prepare,tetrads,logit,qap,metrics,ordinal,ranks,validateSupplement};
  else root.onmessage=({data})=>{
    try{const result=data.validationSupplement?validateSupplement(data.data):run(data,(phase,step)=>root.postMessage({phase,step}));root.postMessage({result});}
    catch(e){root.postMessage({error:e.message});}
  };
})(globalThis);
