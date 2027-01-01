/* Generate an independent native-R check of toggles, full diagnostics and MLE on
   the deterministic synthetic 36-node / 8-missing fixture. No research data. */
'use strict';
const lib=require('../js/ergm-models.js'),V=require('../js/ergm-validation.js'),fixture=require('./ergm-validation-fixture.cjs');
(async()=>{
  const {snapshot}=fixture();
  const p=await V.plan(snapshot,['M01','M02','M05','M06'],false,false,'synthetic');
  console.log('suppressPackageStartupMessages(library(ergm)); library(network); library(jsonlite)');
  console.log(lib.inputs({...snapshot.d,S:snapshot.extra.S}));
  console.log('JF <- J*F; JB <- J*B; a <- Y; a[is.na(a)] <- 0');
  // Independently verify the analytical toggle formulas against the difference
  // in statnet summary() for each formula, including both interactions.
  for(const key of ['M05-reference','M05-d05','M05-bothLow','M05-bothHigh','M05-JB','M06-reference','M06-JB','M05-office']){
    const j=p.jobs.find(z=>z.id===key); console.log('local({');
    console.log(lib.toggleCode(j.formula));
    console.log('for (ij in list(c(1,2),c(3,8),c(5,12),c(10,11),c(17,21),c(34,36))) {');
    console.log('i<-ij[1]; j<-ij[2]; a0<-a1<-a; a0[i,j]<-a0[j,i]<-0; a1[i,j]<-a1[j,i]<-1');
    console.log('net0<-network(a0,directed=FALSE,matrix.type="adjacency"); net1<-network(a1,directed=FALSE,matrix.type="adjacency")');
    console.log('actual<-unname(summary('+j.formula.replace('net ~','net1 ~')+')-summary('+j.formula.replace('net ~','net0 ~')+'))');
    console.log('expected<-toggle_stats(a,i,j,J[i,j]); stopifnot(isTRUE(all.equal(actual,expected,tolerance=1e-8))) }');
    console.log('cat("Statnet toggle comparison '+key+' passed.\\n") })');
  }
  // M01/M03 must run with no J variable in their isolated inputs.
  const noSites=V.clone(snapshot);for(const k of ['J','strict','alt'])delete noSites.d[k];
  const social=await V.plan(noSites,['M01','M03'],false,false,'synthetic-no-sites');
  for(const j of social.jobs.filter(j=>j.key==='reference')){
    console.log('local({');console.log(lib.inputs(social.payloads[j.id]));
    console.log('stopifnot(!exists("J",inherits=FALSE))');
    console.log(lib.script(j.formula,j.seed,{start:j.start}));
    console.log('stopifnot(result$observed==622,result$edges==159,result$gof_full$simulations==100,isTRUE(result$covariance$psd));cat("No-site '+j.model+' passed.\\n") })');
  }
  // Confirm coefficients match the ordinary path exactly with the same seed;
  // R fit and diagnostic assertions must both succeed.
  for(const id of ['M01','M02','M05','M06']){
    const j=p.jobs.find(z=>z.id===id+'-reference');
    console.log('local({');
    console.log(lib.inputs(p.payloads[j.id]));
    console.log('ordinary <- local({'+lib.script(j.formula,j.seed)+'})');
    console.log(lib.script(j.formula,j.seed,{start:'default'}));
    console.log('ordinary <- fromJSON(ordinary); stopifnot(isTRUE(all.equal(ordinary$terms$beta,terms_out$beta,tolerance=1e-8)), result$observed==622, result$missing==8, result$edges==159, result$gof_full$simulations==100, nrow(result$gof_full$summary)==109, isTRUE(result$covariance$psd), length(result$covariance$terms)==nrow(terms_out))');
    console.log('g <- result$gof_full$summary; stopifnot(sum(g$observed[grepl("^Grad ",g$measure)])==36, sum(g$observed[grepl("^ESP ",g$measure)])==159, sum(g$observed[grepl("^Distanz ",g$measure)|g$measure=="Nicht erreichbar"])==630)');
    // Independently reproduce probability and full-covariance delta-method calculation for M02.
    if(id==='M02')console.log('for(z in result$contrast) { jj<-J[upper.tri(J)&J<=0.9]; p0<-plogis(beta[1]+beta[2]*jj); p1<-plogis(beta[1]+beta[2]*(jj+.1)); gg<-c(mean(p1*(1-p1)-p0*(1-p0)),mean(p1*(1-p1)*(jj+.1)-p0*(1-p0)*jj)); stopifnot(abs(z$delta-mean(p1-p0))<1e-10, abs(z$se-sqrt(drop(t(gg)%*%vcov(fit)%*%gg)))<1e-10) }');
    if(id==='M05'||id==='M06')console.log('stopifnot(result$chains_full$sample$status=="available",length(result$chains_full$sample$chains)>0,length(result$contrast)>0)');
    console.log('cat("Native extended '+id+' passed.\\n") })');
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
