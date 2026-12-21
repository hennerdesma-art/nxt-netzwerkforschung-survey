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
    for(const k of ['Y','F','G','P','B','J']){
      const a=data[k];
      if(a.length!==n||a.some((r,i)=>r.length!==n||r.some((v,j)=>!Number.isFinite(v)||v!==a[j][i]||
        (i===j&&v!==0)||v<0||v>(k==='P'?5:1)||(k!=='J'&&!Number.isInteger(v)))))throw Error('Ungültige Matrix '+k);
    }
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      index[i][j]=index[j][i]=pairs.length;
      const row={i,j,one:1};
      for(const k of ['Y','F','G','P','B','J'])row[k]=data[k][i][j];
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
      if(a.Y!==b.Y||c.Y!==d.Y||a.Y===c.Y)return;
      const r={};
      for(const k of specs[5])r[k]=(a.Y?1:-1)*(a[k]+b[k]-c[k]-d[k]);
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
    const sims=Array.from({length:200},()=>metrics(ctx,pr.map(p=>+(random()<p))));
    return ['Kanten','Streuung der Grade','Dreiecke'].map((measure,i)=>{
      const v=sims.map(a=>a[i]).sort((a,b)=>a-b);
      return {measure,observed:observed[i],low:v[4],high:v[195],mean:v.reduce((a,b)=>a+b)/v.length};
    });
  }
  function run(data,progress=()=>{}){
    const ctx=prepare(data),rows=[],degree=data.Y.map(r=>r.reduce((s,x)=>s+x));
    const safe=fn=>{try{return fn();}catch(e){return {error:e.message};}};
    progress('Vierergruppen werden geprüft',0);
    const {out,contributors}=tetrads(ctx);
    specs.forEach((keys,i)=>{
      const id='M0'+(i+1),target=[null,'J','B','J','J','JF'][i];
      progress(id+' · Logit und Modellgüte',i*3+1);
      const base=safe(()=>logit(ctx.pairs,['one',...keys]));
      if(base.beta)base.gof=gof(ctx,base.beta);
      progress(id+' · Tetraden-Logit',i*3+2);
      const adjusted=i?safe(()=>logit(out,keys,true)):null;
      progress(id+' · MRQAP',i*3+3);
      const test=i?safe(()=>qap(ctx,keys,target)):null;
      rows.push({id,keys,target,base,adjusted,test});
    });
    return {rows,seed,contributors,contrasts:out.length,degreeRange:[Math.min(...degree),Math.max(...degree)],
      method:'Logit, Tetrad Logit, Freedman-Lane MRQAP (two-sided t)',gofSimulations:200,gofSeed:seed+1};
  }
  if(typeof module==='object'&&module.exports)module.exports={run,prepare,tetrads,logit,qap,metrics};
  else root.onmessage=({data})=>{
    try{const result=run(data,(phase,step)=>root.postMessage({phase,step}));root.postMessage({result});}
    catch(e){root.postMessage({error:e.message});}
  };
})(globalThis);
