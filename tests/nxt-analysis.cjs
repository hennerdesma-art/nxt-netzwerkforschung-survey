'use strict';
const assert=require('node:assert/strict');
const engine=require('../js/nxt-analysis.js');
let s=114;
const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
function matrix(n,fn){
  const m=Array.from({length:n},()=>Array(n).fill(0));
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)m[i][j]=m[j][i]=fn(i,j);
  return m;
}
const n=36;
const data=Object.fromEntries(['Y','J','F','G','B','P'].map(k=>[k,matrix(n,(i,j)=>k==='J'?random():k==='P'?Math.floor(6*random()):+(k==='Y'&&i===0||random()<.52))]));
const fit=engine.run(data),ctx=engine.prepare(data),rows=fit.rows;
assert.equal(fit.contributors,35);
assert.equal(rows.length,6);
assert.ok(fit.contrasts>0);
for(const row of rows){
  assert.ok(row.base.maxScore<1e-4);
  assert.equal(row.base.gof.length,3);
  if(!row.target)continue;
  assert.ok(row.adjusted.maxScore<1e-4);
  assert.ok(row.test.p>0&&row.test.p<=1);
  assert.equal(row.test.count,4999);
}
assert.deepEqual(engine.qap(ctx,rows[4].keys,'J'),rows[4].test);
const p=ctx.y.reduce((a,b)=>a+b)/ctx.y.length;
assert.ok(Math.abs(rows[0].base.beta.one-Math.log(p/(1-p)))<1e-7);
assert.throws(()=>engine.prepare({...data,Y:matrix(n,()=>0)}));
assert.throws(()=>engine.prepare({...data,J:matrix(n,()=>1.1)}));
assert.throws(()=>engine.logit(ctx.pairs,['one','F','F']));
assert.throws(()=>engine.logit(ctx.pairs,['one','Y']));
const tiny=Object.fromEntries(Object.keys(data).map(k=>[k,matrix(4,(i,j)=>+(k==='Y'&&((i===0&&j===1)||(i===2&&j===3))))]));
assert.equal(engine.tetrads(engine.prepare(tiny)).out.length,2);
assert.deepEqual(engine.metrics(engine.prepare(tiny),[1,1,1,1,1,1]),[6,0,4]);
// Independent R reference for the dyadic likelihood, tetrad likelihood and observed t.
console.log(require('../js/ergm-models.js').inputs(data));
console.log('u <- upper.tri(Y); d <- data.frame(Y=Y[u],F=F[u],G=G[u],P=P[u],B=B[u],J=J[u])');
console.log('g <- glm(Y~F+G+P+B+J,data=d,family=binomial()); m <- lm(Y~F+G+P+B+J,data=d)');
console.log('stopifnot(abs(coef(g)["J"]-('+rows[4].base.beta.J+'))<1e-6,abs(summary(m)$coef["J",3]-('+rows[4].test.t+'))<1e-6)');
console.log(`
quads <- combn(nrow(Y),4)
pair <- function(mat,a,b) mat[cbind(quads[a,],quads[b,])]
matches <- list(c(1,2,3,4),c(1,3,2,4),c(1,4,2,3))
difference <- function(ab){
  a <- matches[[ab[1]]]; b <- matches[[ab[2]]]
  diff <- function(x) pair(x,a[1],a[2])+pair(x,a[3],a[4])-pair(x,b[1],b[2])-pair(x,b[3],b[4])
  z <- diff(Y); use <- abs(z)==2
  sapply(list(F,G,P,B,J),diff)[use,,drop=FALSE]*sign(z[use])
}
x <- do.call(rbind,lapply(list(c(1,2),c(1,3),c(2,3)),difference))
f <- glm.fit(x,rep(1,nrow(x)),family=binomial(),intercept=FALSE)
stopifnot(f$converged,nrow(x)==${fit.contrasts},abs(f$coefficients[5]-(${rows[4].adjusted.beta.J}))<1e-6)
cat("Local comparison engine passed independent R checks.\\n")
`);

assert.deepEqual(Array.from(engine.ranks([2,4,2,3])),[1.5,4,1.5,3]);
const masked={...data,Y1:data.Y,L:matrix(n,(i,j)=>+(i>5&&j>5)),mode:matrix(n,()=>'S'),
  freq:matrix(n,(i,j)=>data.Y[i][j]?Math.floor(random()*5)+1:null)};
for(let i=1;i<=8;i++)masked.freq[0][i]=masked.freq[i][0]=null;
masked.Y=matrix(n,(i,j)=>!data.Y[i][j]?0:masked.freq[i][j]===null?null:+(masked.freq[i][j]>=3));
const extra=engine.run(masked);
assert.equal(extra.known,622);
assert.equal(extra.ordinal[1].valid,9999);
assert.equal(extra.ordinal[1].p,null);
assert.equal(extra.rows[4].base.pairs,622);
assert.equal(extra.rows[4].test,null);
assert.equal(extra.ordinal[0].n,ctx.y.reduce((a,b)=>a+b)-8);
console.log(require('../js/ergm-models.js').inputs(masked));
console.log('freq <- matrix(c('+masked.freq.flat().map(x=>x??'NA').join(',')+'),nrow=36,byrow=TRUE)');
console.log('u <- upper.tri(Y) & !is.na(freq); d <- data.frame(r=rank(freq[u]),J=J[u],F=F[u],G=G[u],P=P[u],B=B[u],L=L[u])');
console.log('fit <- lm(r~F+G+P+B+L+J,d); stopifnot(abs(summary(fit)$coefficients["J",3]-('+extra.ordinal[1].t+'))<1e-6); cat("M07 observed t matches R.\\n")');
