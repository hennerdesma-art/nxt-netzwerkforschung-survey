/* Emit an R-only integration test using the same generators as the browser.
   All matrices are synthetic. No network, credentials or fixtures are loaded. */
'use strict';
const lib=require('../js/ergm-models.js');
let seed=273;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const n=34;
function matrix(make){
  const rows=Array.from({length:n},()=>Array(n).fill(0));
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)rows[i][j]=rows[j][i]=make(i,j);
  return rows;
}
const groups=Array.from({length:n},()=>[4,3,5].map(k=>Math.floor(random()*k)));
const locations=Array.from({length:n},()=>Array.from({length:29},()=>+(random()<.28)));
const days=Array.from({length:n},()=>Array.from({length:5},()=>+(random()<.6)));
const X={Y:matrix(()=>+(random()<.58)),J:matrix((i,j)=>{
  const a=locations[i],b=locations[j];
  return a.reduce((s,x,k)=>s+x*b[k],0)/a.reduce((s,x,k)=>s+(x||b[k]),0);
}),F:matrix((i,j)=>+(groups[i][0]!==groups[j][0])),G:matrix((i,j)=>+(groups[i][1]===groups[j][1])),
B:matrix((i,j)=>+(groups[i][2]===groups[j][2])),P:matrix((i,j)=>days[i].reduce((s,x,k)=>s+x*days[j][k],0))};
console.log(lib.inputs(X));
for(const m of lib.models){
  console.log('local({');
  console.log(lib.script(m.formula));
  console.log('stopifnot(nrow(terms_out)=='+m.formula.split('+').length+', all(is.finite(terms_out$beta)), all(is.finite(terms_out$p)), nrow(checks)==3, is.finite(aic), is.finite(bic), is.finite(ll))');
  console.log('cat("NXT '+m.id+' synthetic fit passed.\\n")');
  console.log('})');
}
