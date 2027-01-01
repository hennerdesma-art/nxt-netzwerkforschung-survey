'use strict';
// Synthetic deterministic 36-person fixture, no real IDs, input or output.
const V=require('../js/ergm-validation.js');
function fixture(){
  let seed=719;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const n=36,ids=Array.from({length:n},(_,i)=>'TEST'+i),persons=ids.map((person_code,i)=>({person_code,building:['5','16','17','21','D'][i%5]}));
  const matrix=fn=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:fn(Math.min(i,j),Math.max(i,j))));
  const q=()=>Array.from({length:n},()=>Array(n).fill(0));
  const d=Object.fromEntries(['Y','Y1','freq','mode','J','F','G','P','B','L','strict','alt'].map(k=>[k,q()]));
  const order=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)order.push([i,j,rnd()]);
  order.sort((a,b)=>a[2]-b[2]);const pairs=[];
  order.forEach(([i,j],k)=>{
    const tie=k<260,unknown=k>=159&&k<167;
    const a=unknown||!tie?null:k<159?(k%3===0?2:4):1;
    const b=unknown||!tie?null:k<159?(k%3===0?4:k%3===1?null:5):3;
    const r=[a,b].filter(x=>x!=null),freq=r.length?r.reduce((s,x)=>s+x,0)/r.length:null;
    const building=persons[i].building===persons[j].building;
    const p={person_a_code:ids[i],person_b_code:ids[j],tie_or:tie,nomination_ab:tie,nomination_ba:tie&&k%2===0,frequency_ab:a,frequency_ba:b,frequency_mean:freq,same_room:building&&k%3===0};
    pairs.push(p);
    const values={Y:tie?(freq===null?null:+(freq>=3)):0,Y1:+tie,freq,mode:tie?['S','B','G',null][k%4]:null,J:rnd()*.8,F:+(rnd()>.5),G:+(rnd()>.5),P:Math.floor(rnd()*6),B:+building,L:+(rnd()>.45),strict:rnd()*.8,alt:rnd()*.8};
    for(const [key,v] of Object.entries(values))d[key][i][j]=d[key][j][i]=v;
  });
  const snapshot=V.capture({n,data:d},{persons,pairs},ids);
  return {snapshot,pairs,ids};
}
module.exports=fixture;
