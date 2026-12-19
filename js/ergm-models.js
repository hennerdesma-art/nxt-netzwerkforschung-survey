/* NXT · versioned model library. Only numeric matrices enter the isolated R worker. */
(function(root){
  'use strict';
  const version='NXT-JA-1.1.0',seed=20261219;
  const controls=['gwdegree(3, fixed = TRUE)','gwesp(1.5, fixed = TRUE)','edgecov(F)','edgecov(G)','edgecov(P)'];
  const building='edgecov(B)',jaccard='edgecov(J)';
  const models=[
    ['M01','Basis','Kantendichte','Wie häufig ist fachlicher Austausch im Gesamtnetz?',[]],
    ['M02','Jaccard','H01a','Geht eine größere räumliche Überschneidung mit häufigerem Austausch einher?',[jaccard]],
    ['M03','Gebäude','H01b · Vergleich','Wie hängt ein gemeinsames Bürogebäude mit Austausch zusammen?',[...controls,building]],
    ['M04','Jaccard mit Kontrollen','H01b · Vergleich','Wie verändert sich der Jaccard-Koeffizient mit Netzwerk- und Personenkontrollen?',[...controls,jaccard]],
    ['M05','Gebäude und Jaccard','H01b · Hauptmodell','Besteht auch bei gleichem Gebäudestatus ein Zusammenhang zwischen räumlicher Überschneidung und Austausch?',[...controls,building,jaccard]],
    ['M06','Interaktion','H02','Ist der Jaccard-Zusammenhang zwischen unterschiedlichen Fachrichtungen stärker?',[...controls,building,jaccard,'edgecov(JF)']]
  ].map(([id,name,tag,question,terms])=>Object.freeze({id,name,tag,question,formula:['net ~ edges',...terms].join(' +\n  ')}));
  // Compile a small, editable R formula grammar. Never interpolate unchecked editor input.
  function compile(input){
    const s=input.trim().replace(/\s+/g,'');
    if(!/^net~edges(\+|$)/.test(s))throw Error('Die Formel muss mit net ~ edges beginnen.');
    const keys=new Set();
    const terms=s.split('+').slice(1).map(t=>{
      const cov=/^edgecov\((J|G|P|B|F|JF)\)$/.exec(t);
      const gw=/^(gwdegree|gwesp)\((\d{1,2}(?:\.\d{1,4})?),fixed=TRUE\)$/.exec(t);
      if(!cov&&!(gw&&+gw[2]>0&&+gw[2]<=10))throw Error('Zulässig sind die angegebenen edgecov-Terme und gwdegree oder gwesp mit festem Decay über 0 bis 10.');
      const key=(cov||gw)[1];
      if(keys.has(key))throw Error('Jeder Term darf nur einmal vorkommen.');
      keys.add(key);return cov?t:gw[1]+'('+Number(gw[2])+', fixed = TRUE)';
    });
    if(keys.has('JF')&&!(keys.has('J')&&keys.has('F')))throw Error('Die Interaktion JF benötigt J und F als Haupteffekte.');
    return ['net ~ edges',...terms].join(' +\n  ');
  }
  // Explicit calibration and isolation tests. No automatic changes to the six hypotheses/models.
  function variantFormula(id,variant){
    const original=models.find(m=>m.id===id)?.formula;
    if(!original)throw Error('Unbekanntes Modell.');
    if(variant==='original')return original;
    const calibrated=original.replace('gwdegree(3, fixed = TRUE)','gwdegree(1.5, fixed = TRUE)').replace('gwesp(1.5, fixed = TRUE)','gwesp(0.75, fixed = TRUE)');
    if(variant==='calibrated')return calibrated;
    if(variant==='degree')return calibrated.replace(' +\n  gwesp(0.75, fixed = TRUE)','');
    if(variant==='shared')return calibrated.replace(' +\n  gwdegree(1.5, fixed = TRUE)','');
    if(variant==='dyadic')return calibrated.replace(' +\n  gwesp(0.75, fixed = TRUE)','').replace(' +\n  gwdegree(1.5, fixed = TRUE)','');
    throw Error('Unbekannte Testvariante.');
  }
  function inputs(data){
    return ['Y','F','G','P','B','J'].map(k=>{
      const m=data[k],n=data.Y.length;
      if(m.length!==n||m.some((r,i)=>r.length!==n||r.some((v,j)=>!Number.isFinite(v)||v!==m[j][i]||i===j&&v!==0)))throw Error('Ungültige Modellmatrix');
      return k+' <- matrix(c('+m.map(row=>row.join(',')).join(',\n')+'), nrow='+n+', byrow=TRUE)';
    }).join('\n');
  }
  function script(formula){
    const code=compile(formula);
    return `# ${version} · A mit Büro · B1 OR
# Y, F, G, P, B und J sind symmetrisch und haben dieselbe Personenfolge.
suppressPackageStartupMessages(library(ergm))
suppressPackageStartupMessages(library(network))
export_json <- requireNamespace("jsonlite", quietly=TRUE)
set.seed(${seed})
JF <- J * F
net <- network(Y, directed=FALSE, loops=FALSE, matrix.type="adjacency")
spec <- ${code}
warn <- character()
record_warning <- function(w) {
  warn <<- unique(c(warn, conditionMessage(w)))
  invokeRestart("muffleWarning")
}
# Explicitly selected calibration variants start from MPLE. The original structural\n# formula retains its neutral initialization. The final estimate is MLE throughout.
fit <- tryCatch(withCallingHandlers(ergm(spec, estimate="MLE",
  control=control.ergm(seed=${seed}, parallel=0, MCMLE.maxit=60,
    ${code.includes('gwdegree(3,')&&code.includes('gwesp(1.5,')?'init=c(qlogis(mean(Y[upper.tri(Y)])), rep(0, '+(code.split('+').length-1)+')),':''}
    MCMC.prop.weights="random", MCMLE.interval=1024, MCMLE.burnin=32768, MCMLE.samplesize=768,
    MCMLE.effectiveSize=128, MPLE.nonident="error", MPLE.nonvar="error",
    MCMLE.steplength.solver="lpsolve")),
  warning=record_warning),
  error=function(e) stop(paste0("Schätzung: ",conditionMessage(e),
    if(length(warn)) paste0(" | R-Warnungen: ", paste(tail(warn,3),collapse=" | ")) else ""),call.=FALSE))
beta <- coef(fit)
se <- sqrt(diag(vcov(fit)))
if (isTRUE(fit$failure) || any(grepl("did not converge|not converged|not mix|failed to converge|degeneracy|nonidentifiable|nonidentifiability",warn,ignore.case=TRUE)) || any(!is.finite(c(beta,se))) || any(se<=0) ||
    length(beta)!=length(se) || length(beta)!=${code.split('+').length})
  stop(paste0("Keine stabile, vollständige Schätzung verfügbar.", if(length(warn)) paste0(" | R-Warnungen: ",paste(tail(warn,3),collapse=" | ")) else ""),call.=FALSE)
z <- beta/se
terms_out <- data.frame(term=names(beta), beta=unname(beta), se=unname(se),
  low=unname(beta-qnorm(.975)*se), high=unname(beta+qnorm(.975)*se),
  p=unname(2*pnorm(-abs(z))), odds=unname(exp(beta)), row.names=NULL)
safe <- function(expr) tryCatch(withCallingHandlers(expr,warning=record_warning),
  error=function(e) {warn <<- unique(c(warn, conditionMessage(e))); NA_real_})
aic <- safe(as.numeric(AIC(fit)))
bic <- safe(as.numeric(BIC(fit)))
ll <- safe(as.numeric(logLik(fit)))
ess <- if (is.null(fit$sample)) NA_real_ else safe(min(coda::effectiveSize(fit$sample)))
# Out-of-model checks. Compare with networks simulated from the fitted ERGM.
metrics <- function(x) {
  a <- as.matrix(x, matrix.type="adjacency")
  c(sum(a)/2,sd(rowSums(a)),sum((a %*% a)*a)/6)
}
set.seed(${seed+1})
checks <- safe({
  sims <- simulate(fit, nsim=100, output="network",
    control=control.simulate.ergm(MCMC.burnin=16384,MCMC.interval=1024))
  sim <- vapply(sims,metrics,numeric(3))
  data.frame(measure=c("Kanten","Streuung der Grade","Dreiecke"),
    observed=metrics(net),mean=rowMeans(sim),low=apply(sim,1,quantile,.025),
    high=apply(sim,1,quantile,.975),row.names=NULL)
})
if(!is.data.frame(checks)) checks <- data.frame()
versions <- vapply(c("ergm","network",if (export_json) "jsonlite","coda"),function(pkg)as.character(packageVersion(pkg)),character(1))
result <- list(terms=terms_out, AIC=aic, BIC=bic, logLik=ll, ess=ess,
  iterations=if(is.null(fit$iterations)) NA_integer_ else as.integer(fit$iterations)[1],
  gof=checks,warnings=I(warn),R=R.version.string,packages=as.list(versions),
  seed=${seed},version="${version}")
if (export_json) as.character(jsonlite::toJSON(result,auto_unbox=TRUE,na="null",digits=12)) else result`;
  }
  const api=Object.freeze({models,version,seed,compile,inputs,script,variantFormula});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTERGM=api;
})(globalThis);
