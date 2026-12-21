/* Emit an R-only integration test using the same generators as the browser.
   All matrices are synthetic. No network, credentials or fixtures are loaded. */
'use strict';
const lib=require('../js/ergm-models.js');
let seed=273;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const n=36;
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
  console.log('stopifnot(nrow(terms_out)=='+m.formula.split('+').length+', all(is.finite(terms_out$beta)), all(is.finite(terms_out$p)), nrow(checks)==3, design_rank==ncol(design), is.finite(aic), is.finite(bic), is.finite(ll))');
  console.log('cat("NXT '+m.id+' synthetic fit passed.\\n")');
  console.log('})');
}
// Calibration is an investigation, not a guarantee of estimability. Require the dyadic
// control and exercise successful and rejected structural alternatives with strict checks.
const candidates=lib.calibrationPlan('M05').filter(x=>['dyadic','degree-low','degree','shared-low','shared','combined-low','calibrated','combined-low-repeat','calibrated-repeat'].includes(x.key));
for(const m of candidates){
  console.log('local({ outcome <- tryCatch(local({');
  console.log(lib.script(m.formula,m.seed));
  console.log('stopifnot(nrow(terms_out)=='+m.formula.split('+').length+', all(is.finite(terms_out$beta)), all(is.finite(terms_out$p)), nrow(checks)==3, design_rank==ncol(design), is.finite(aic), is.finite(bic), is.finite(ll)); TRUE');
  console.log('}),error=function(e)e); if(inherits(outcome,"error")){');
  console.log('  if ("'+m.key+'"=="dyadic" || !grepl("Keine stabile, vollständige Schätzung verfügbar|did not mix|degenera|nonidentifi|density guard|did not converge|not converged", conditionMessage(outcome),ignore.case=TRUE)) stop(outcome)');
  console.log('  cat("NXT M05-'+m.key+' statistically rejected (expected diagnostic outcome): ",conditionMessage(outcome),"\\n")');
  console.log('} else cat("NXT M05-'+m.key+' synthetic fit passed.\\n") })');
}

// A duplicate dyadic covariate must stop rather than produce a hypothesis result.
console.log('local({ G <- F; err <- tryCatch({');
console.log(lib.script(lib.models[4].formula));
console.log('NULL }, error=function(e)e); stopifnot(inherits(err,"error"),grepl("Rangdefizienter", conditionMessage(err))); cat("NXT rank-deficient design rejected.\\n") })');

require('./nxt-analysis.cjs');
