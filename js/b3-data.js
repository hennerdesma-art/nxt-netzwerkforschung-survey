/* V3 AP04. Numeric matrices only. Unmeasured frequency never becomes an absent tie. */
(function(root){
  'use strict';
  function classify(p){
    const ratings=[p.frequency_ab,p.frequency_ba].filter(v=>v!=null);
    if(ratings.some(v=>!Number.isInteger(v)||v<1||v>5))throw Error('Ungültige B3-Einzelangabe.');
    const mean=p.frequency_mean;
    if(mean===undefined||mean!==null&&(!p.tie_or||!Number.isInteger(mean*2)||!Number.isFinite(mean)||mean<1||mean>5))
      throw Error('B3-Mittel fehlt als Feld oder ist ungültig.');
    if('frequency_ab' in p||'frequency_ba' in p){
      const check=ratings.length?ratings.reduce((s,v)=>s+v,0)/ratings.length:null;
      if(check!==mean)throw Error('B3-Mittel stimmt nicht mit den Einzelangaben überein.');
    }
    return !p.tie_or?0:mean===null?null:+(mean>=3);
  }
  function teamMatrix(ids,persons,places){
    const map=new Map(persons.map(p=>[p.person_code,p]));
    const bld=x=>String(x||'').trim().split(' ')[0];
    const site=(b,f)=>b+':'+(b==='D'?'UG1':b==='16'&&f==='UG'?'UG1':b==='21'&&f==='OG2'?'OG1':f);
    const sets=new Map(),unknown=new Map();
    let unresolved=0,imputed=0;
    for(const id of ids){
      const p=map.get(id);
      if(!p?.building||!p.floor)return null;
      sets.set(id,new Set([site(bld(p.building),p.floor)]));unknown.set(id,new Set());
    }
    for(const p of places){
      const id=p.person_code,set=sets.get(id);
      if(!set)continue;
      if(['C7_Aula','C7_Lernzentrum','C7_Mensa','C7_RZ'].includes(p.question_key)){set.add(p.question_key);continue;}
      if(!['Drucker','Kueche','Sanitaer','Sekretariat'].includes(p.category))continue;
      const b=bld(p.building),office=map.get(id);
      if(!/^(?:[0-9]+|D)$/.test(b)){unresolved++;continue;}
      let f=p.floor;
      if(!f&&!p.reviewed&&b===bld(office.building)){f=office.floor;imputed++;}
      if(f)set.add(site(b,f));
      else{unresolved++;unknown.get(id).add(b);}
    }
    const matrix=ids.map((i,a)=>ids.map((j,b)=>{
      if(a===b)return 0;
      let common=0,total=0;
      for(const x of new Set([...sets.get(i),...sets.get(j)])){
        const key=x.split(':')[0];
        if([i,j].some(z=>unknown.get(z).has(key)&&!sets.get(z).has(x)))continue;
        total++;if(sets.get(i).has(x)&&sets.get(j).has(x))common++;
      }
      return total?common/total:null;
    }));
    return {matrix,unresolved,imputed};
  }
  function prepare(J,d,ctx){
    const s=J.prepare(d,ctx.pairs),ids=d.eligible;
    if(s.total!==s.n)throw Error('Personen mit fehlenden Kontrollwerten. Vor der Schätzung klären.');
    const index=new Map(ids.map((id,i)=>[id,i]));
    const prev=new Map(ctx.persons.map(p=>[p.person_code,p.before_nxt]));
    const matrix=()=>ids.map(()=>ids.map(()=>0));
    const {data}=s;
    data.Y1=data.Y;data.Y=matrix();data.freq=matrix();data.mode=matrix();data.L=matrix();
    let edges=0,missing=0;
    for(const p of ctx.pairs){
      const a=p.person_a_code,b=p.person_b_code,i=index.get(a),j=index.get(b);
      if(!index.has(a)||!index.has(b))continue;
      const y=classify(p);
      if(y===null)missing++;else edges+=y;
      if([a,b].some(k=>typeof prev.get(k)!=='boolean'))throw Error('A6 ist unvollständig. Keine stillschweigende Ersetzung.');
      if(p.exchange_mode!=null&&!['S','B','G'].includes(p.exchange_mode))throw Error('Ungültige B4-Kategorie.');
      const values={Y:y,L:+(prev.get(a)&&prev.get(b)),freq:p.frequency_mean,mode:p.tie_or?(p.exchange_mode??null):null};
      for(const [key,value] of Object.entries(values))data[key][i][j]=data[key][j][i]=value;
    }
    const team=d.grid?teamMatrix(ids,ctx.persons,ctx.places||[]):null;
    if(team&&ctx.places?.some(p=>['Drucker','Kueche','Sekretariat','Sanitaer'].includes(p.category)))data.alt=team.matrix;
    return {...s,b1:s.edges,edges,missing,observed:s.dyads-missing,unresolved:team?.unresolved,imputed:team?.imputed};
  }
  const api={classify,prepare,teamMatrix};
  if(typeof module==='object')module.exports=api;else root.NXTB3=api;
})(globalThis);
