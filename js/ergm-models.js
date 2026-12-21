/* NXT · versioned model library. Only numeric matrices enter the isolated R worker. */
(function(root){
  'use strict';
  const version='NXT-B3-1.4.0',seed=20261219;
  const controls=['gwdegree(3, fixed = TRUE)','gwesp(1.5, fixed = TRUE)','edgecov(F)','edgecov(G)','edgecov(P)','edgecov(L)'];
  const building='edgecov(B)',jaccard='edgecov(J)';
  const models=[
    ['M01','Basis','Kantendichte','Wie häufig sind regelmäßige Austauschbeziehungen?',[]],
    ['M02','Jaccard','H01a','Geht eine größere räumliche Überschneidung mit einer höheren Wahrscheinlichkeit für regelmäßigen Austausch einher?',[jaccard]],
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
      const cov=/^edgecov\((J|G|P|B|F|JF|L)\)$/.exec(t);
      const gw=/^(gwdegree|gwesp)\((\d{1,2}(?:\.\d{1,4})?),fixed=TRUE\)$/.exec(t);
      if(!cov&&!(gw&&+gw[2]>0&&+gw[2]<=10))throw Error('Zulässig sind die angegebenen edgecov-Terme und gwdegree oder gwesp mit festem Decay über 0 bis 10.');
      const key=(cov||gw)[1];
      if(keys.has(key))throw Error('Jeder Term darf nur einmal vorkommen.');
      keys.add(key);return cov?t:gw[1]+'('+Number(gw[2])+', fixed = TRUE)';
    });
    if(keys.has('JF')&&!(keys.has('J')&&keys.has('F')))throw Error('Die Interaktion JF benötigt J und F als Haupteffekte.');
    return ['net ~ edges',...terms].join(' +\n  ');
  }
  // Fixed comparison grid. Decays are predeclared, never selected by significance.
  function variantFormula(id,variant){
    const original=models.find(m=>m.id===id)?.formula;
    if(!original)throw Error('Unbekanntes Modell.');
    if(variant==='original')return original;
    if(!original.includes('gwdegree'))throw Error('Dieses Modell hat keine Strukturterme.');
    const low=['degree-low','shared-low','combined-low'].includes(variant);
    const calibrated=original.replace('gwdegree(3, fixed = TRUE)',low?'gwdegree(0.5, fixed = TRUE)':'gwdegree(1.5, fixed = TRUE)')
      .replace('gwesp(1.5, fixed = TRUE)',low?'gwesp(0.25, fixed = TRUE)':'gwesp(0.75, fixed = TRUE)');
    if(['calibrated','combined-low'].includes(variant))return calibrated;
    if(['degree','degree-low'].includes(variant))return calibrated.replace(/ \+\n  gwesp\([^\n]+\)/,'');
    if(['shared','shared-low'].includes(variant))return calibrated.replace(/ \+\n  gwdegree\([^\n]+\)/,'');
    if(variant==='dyadic')return original.replace(/ \+\n  gw(?:degree|esp)\([^\n]+\)/g,'');
    throw Error('Unbekannte Testvariante.');
  }
  function calibrationPlan(id){
    const variants=[
      ['dyadic','Nur Kontrollvariablen'],
      ['degree-low','GWDegree 0,5'],['degree','GWDegree 1,5'],
      ['shared-low','GWESP 0,25'],['shared','GWESP 0,75'],
      ['combined-low','Beide · 0,5 / 0,25'],['calibrated','Beide · 1,5 / 0,75'],
      ['original','Referenz · 3 / 1,5']
    ];
    const plan=variants.map(([key,label])=>({key,label,formula:variantFormula(id,key),seed}));
    for(const entry of plan.slice(5))plan.push({...entry,key:entry.key+'-repeat',label:entry.label+' · Zweitlauf',seed:seed+2});
    return plan;
  }
  function inputs(data){
    return ['Y','F','G','P','B','J',...(data.L?['L']:[])].map(k=>{
      const m=data[k],n=data.Y.length;
      if(m.length!==n||m.some((r,i)=>r.length!==n||r.some((v,j)=>(!(k==='Y'&&v===null)&&!Number.isFinite(v))||v!==m[j][i]||((k==='Y'||k==='L')&&v!==null&&v!==0&&v!==1)||i===j&&v!==0)))throw Error('Ungültige Modellmatrix');
      return k+' <- matrix(c('+m.map(row=>row.map(v=>v===null?'NA':v).join(',')).join(',\n')+'), nrow='+n+', byrow=TRUE)';
    }).join('\n');
  }
  function script(formula,runSeed=seed){
    const code=compile(formula);
    if(!Number.isInteger(runSeed)||![seed,seed+2].includes(runSeed))throw Error('Ungültiger Seed.');
    const parts=code.split(' +\n  '),dyadic=parts.filter(t=>!/^gw(?:degree|esp)\(/.test(t)),positions=parts.map((t,i)=>dyadic.includes(t)?i+1:null).filter(Boolean);
    const structural=dyadic.length!==parts.length, covars=dyadic.slice(1).map(t=>t.match(/^edgecov\((\w+)\)$/)[1]);
    return `# ${version} · J gemäß Eingabe · B1 OR und B3-Mittel >= 3, NA = unbekannt
# Y, F, G, P, B, optional L und J sind symmetrisch und haben dieselbe Personenfolge.
suppressPackageStartupMessages(library(ergm))
suppressPackageStartupMessages(library(network))
export_json <- requireNamespace("jsonlite", quietly=TRUE)
set.seed(${runSeed})
JF <- J * F
missing_mask <- is.na(Y)
net <- network(Y, directed=FALSE, loops=FALSE, matrix.type="adjacency")
observed_matrix <- as.matrix(net,matrix.type="adjacency")
stopifnot(all(is.na(observed_matrix)==missing_mask), all(observed_matrix[!missing_mask]==Y[!missing_mask]))
spec <- ${code}
warn <- character()
record_warning <- function(w) {
  warn <<- unique(c(warn, conditionMessage(w)))
  invokeRestart("muffleWarning")
}
# Assess the fixed dyadic design before attempting MCMLE.
u <- upper.tri(Y) & !missing_mask
design <- cbind(edges=rep(1,sum(u))${covars.map(k=>', '+k+'='+k+'[u]').join('')})
design_rank <- qr(design)$rank
if (design_rank < ncol(design)) stop("Kontrollvariablen: Rangdefizienter dyadischer Modellaufbau.",call.=FALSE)
design_kappa <- kappa(design,exact=TRUE)
init <- NULL
${structural ? `# Warm start using the exact MLE of the dyad-independent submodel.
# Structural coefficients start at zero; no reduced fit is substituted for the full model.
reduced <- ${dyadic.join(' +\n  ')}
basefit <- tryCatch(withCallingHandlers(ergm(reduced,estimate="MLE",
  control=control.ergm(seed=${runSeed},parallel=0,
    MPLE.nonident="error",MPLE.nonvar="error",MCMLE.steplength.solver="lpsolve",
    CD.steplength.solver="lpsolve")),warning=record_warning),
  error=function(e) stop(paste0("Startmodell: ",conditionMessage(e)),call.=FALSE))
basecoef <- coef(basefit)
if (length(basecoef)!=${dyadic.length} || any(!is.finite(basecoef)) ||
    isTRUE(basefit$failure) || any(grepl("did not converge|not converged|failed to converge|nonidentifiable|nonidentifiability",warn,ignore.case=TRUE)))
  stop("Startmodell ohne stabile Koeffizienten.",call.=FALSE)
init <- rep(0,${parts.length})
init[c(${positions.join(',')})] <- unname(basecoef)
` : ''}
set.seed(${runSeed})
trace_messages <- character()
record_message <- function(m) {
  trace_messages <<- tail(c(trace_messages,substr(trimws(conditionMessage(m)),1,180)),80)
  invokeRestart("muffleMessage")
}
fit <- tryCatch(withCallingHandlers(ergm(spec, estimate="MLE",verbose=FALSE,
  control=control.ergm(seed=${runSeed}, parallel=0, MCMLE.maxit=60, init=init,
    MCMC.prop.weights="random", MCMLE.interval=1024, MCMLE.burnin=32768, MCMLE.samplesize=768,
    MCMLE.effectiveSize=128, MCMLE.steplength.margin=0.15,
    MPLE.nonident="error", MPLE.nonvar="error",
    MCMLE.steplength.solver="lpsolve", CD.steplength.solver="lpsolve")),
  warning=record_warning,message=record_message),
  error=function(e) stop(paste0("Schätzung: ",conditionMessage(e),
    if(length(trace_messages)) paste0(" | Verlauf: ",paste(tail(trace_messages,5),collapse=" | ")) else "",
    if(length(warn)) paste0(" | R-Warnungen: ", paste(tail(warn,3),collapse=" | ")) else ""),call.=FALSE))
beta <- coef(fit)
se <- sqrt(diag(vcov(fit)))
problems <- character()
if (isTRUE(fit$failure)) problems <- c(problems,"R meldet Fehlschlag")
if (any(grepl("did not converge|not converged|not mix|failed to converge|degeneracy|nonidentifiable|nonidentifiability",warn,ignore.case=TRUE)))
  problems <- c(problems,"Konvergenz-/Identifizierbarkeitswarnung")
if (length(beta)!=length(se) || length(beta)!=${code.split('+').length}) problems <- c(problems,"Termzahl stimmt nicht")
if (any(!is.finite(beta))) problems <- c(problems,"Koeffizienten nicht endlich")
if (any(!is.finite(se)) || any(se<=0,na.rm=TRUE)) problems <- c(problems,"Standardfehler nicht endlich oder nicht positiv")
if (length(problems))
  stop(paste0("Keine stabile, vollständige Schätzung verfügbar: ",paste(problems,collapse="; "), if(length(warn)) paste0(" | R-Warnungen: ",paste(tail(warn,3),collapse=" | ")) else ""),call.=FALSE)
z <- beta/se
terms_out <- data.frame(term=names(beta), beta=unname(beta), se=unname(se),
  low=unname(beta-qnorm(.975)*se), high=unname(beta+qnorm(.975)*se),
  p=unname(2*pnorm(-abs(z))), odds=unname(exp(beta)), row.names=NULL)
safe <- function(expr) tryCatch(withCallingHandlers(expr,warning=record_warning),
  error=function(e) {warn <<- unique(c(warn, conditionMessage(e))); NA_real_})
aic <- safe(as.numeric(AIC(fit)))
bic <- safe(as.numeric(BIC(fit)))
ll <- safe(as.numeric(logLik(fit)))
ess <- NA_real_
chain_checks <- data.frame()
trace_blocks <- list()
if (!is.null(fit$sample) && ${structural ? 'TRUE':'FALSE'}) {
  chain <- safe(as.matrix(fit$sample))
  chain_ess <- safe(coda::effectiveSize(fit$sample))
  if (is.matrix(chain) && nrow(chain)>2 && length(chain_ess)==ncol(chain)) {
    ess <- min(chain_ess)
    blocks <- split(seq_len(nrow(chain)),ceiling(seq_len(nrow(chain))*min(20,nrow(chain))/nrow(chain)))
    trace_blocks <- lapply(blocks,function(i) unname(colMeans(chain[i,,drop=FALSE])))
    chain_checks <- data.frame(term=if(is.null(colnames(chain))) seq_len(ncol(chain)) else colnames(chain),
      sd=apply(chain,2,sd),ess=unname(chain_ess),min=apply(chain,2,min),max=apply(chain,2,max),row.names=NULL)
  }
}
# Out-of-model checks. Compare with networks simulated from the fitted ERGM.
metrics <- function(x) {
  a <- as.matrix(x, matrix.type="adjacency")
  # Project observations and simulations onto the identical observed dyads.
  # Zeros here only remove masked contributions to counts, never fit the model.
  a[missing_mask] <- 0
  stopifnot(!anyNA(a))
  c(sum(a)/2,sd(rowSums(a)),sum((a %*% a)*a)/6)
}
set.seed(${runSeed+1})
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
result <- list(observed=sum(u),missing=sum(upper.tri(Y)&missing_mask),edges=sum(Y[u]),terms=terms_out, AIC=aic, BIC=bic, logLik=ll, ess=ess,
  iterations=if(is.null(fit$iterations)) NA_integer_ else as.integer(fit$iterations)[1],
  gof=checks,chain=chain_checks,trace_blocks=unname(trace_blocks),messages=I(trace_messages),design=list(rank=design_rank,columns=ncol(design),kappa=design_kappa),
  initialization="${structural ? "dyadic-MLE" : "default"}",warnings=I(warn),R=R.version.string,packages=as.list(versions),
  seed=${runSeed},version="${version}")
if (export_json) as.character(jsonlite::toJSON(result,auto_unbox=TRUE,na="null",digits=12)) else result`;
  }
  const api=Object.freeze({models,version,seed,compile,inputs,script,variantFormula,calibrationPlan});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTERGM=api;
})(globalThis);
