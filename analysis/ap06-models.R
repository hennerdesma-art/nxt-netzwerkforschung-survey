# NXT AP06 | Scientific model computation, local approved research environment.
# Rscript analysis/ap06-models.R INPUT.json OUTPUT.json [full|distance_only]
# Rscript analysis/ap06-models.R --self-test
# Never commit real input/output, model objects or diagnostic traces.
SEED <- 20261209L
REPS <- 1000L
SIMS <- 100L
VARIANTS <- c("main","and","no-sv")
SCHEMA <- "nxt-ap06-result-v1"
VERSION <- "ap06-v1"

mat <- function(x,n,label,allow_null=FALSE) {
  if(is.null(x) && allow_null) return(NULL)
  if(!is.list(x) || length(x)!=n || any(vapply(x,length,integer(1))!=n)) stop("Invalid matrix dimensions: ",label)
  y <- do.call(rbind,lapply(x,function(row) vapply(row,function(v){
    if(is.null(v)) return(NA_real_)
    if(!is.numeric(v)||length(v)!=1L||!is.finite(v)) stop("Invalid matrix value")
    as.numeric(v)
  },numeric(1))))
  if(!isTRUE(all.equal(y,t(y),check.attributes=FALSE))) stop("Asymmetric matrix: ",label)
  y
}
attr_string <- function(a,k) vapply(a,function(p) {
  v<-p[[k]];if(is.character(v)&&length(v)==1L&&nzchar(trimws(v)))v else NA_character_
},character(1))
attr_number <- function(a,k) vapply(a,function(p) {
  v<-p[[k]];if(is.numeric(v)&&length(v)==1L&&is.finite(v))as.numeric(v) else NA_real_
},numeric(1))
prepare <- function(d,scope) {
  if(!identical(d$schema_version,"nxt-ap06-input-v1")||!identical(d$method_version,VERSION)||!identical(as.integer(d$seed),SEED))stop("Unsupported input version")
  if(!scope%in%c("full","distance_only"))stop("Invalid scope")
  if(!d$distance_basis%in%c("validated_walk","imported_office_matrix"))stop("Unknown distance basis")
  if(scope=="full"&&(!identical(d$distance_basis,"validated_walk")||!is.character(d$routing_version)||!nzchar(d$routing_version)))stop("Full model requires validated walking distances and overlaps")
  codes<-unlist(d$person_codes,use.names=FALSE);n<-length(codes)
  if(n<3||!is.character(codes)||any(!nzchar(codes))||anyDuplicated(codes)||length(d$attributes)!=n||!identical(attr_string(d$attributes,"person_code"),codes))stop("Invalid participant order")
  a<-setNames(lapply(VARIANTS,function(k)mat(d$adjacency[[k]],n,k)),VARIANTS)
  for(y in a)if(anyNA(y)||any(!y%in%c(0,1))||any(diag(y)!=0))stop("Complete binary dyads required")
  if(any(a$and>a$main)||any(a[["no-sv"]]>a$main))stop("Invalid sensitivity network")
  dist<-mat(d$distance_m,n,"distance");b<-mat(d$same_building,n,"building")
  f<-mat(d$same_discipline,n,"discipline");p<-mat(d$common_presence_days,n,"presence")
  o<-mat(d$path_overlap_per_100m,n,"overlap",TRUE)
  disc<-attr_string(d$attributes,"discipline_key");status<-attr_string(d$attributes,"status_group")
  building<-attr_string(d$attributes,"building");days<-attr_number(d$attributes,"presence_day_count")
  # Conservative complete-case induced network: do not convert unknown dyads to nonedges.
  keep<-which(!is.na(disc)&!is.na(status)&!is.na(building)&!is.na(days)&days%in%0:5)
  if(length(keep)<6)stop("Too few complete persons for the prespecified model")
  sub<-function(m)m[keep,keep,drop=FALSE]
  dist<-sub(dist);b<-sub(b);f<-sub(f);p<-sub(p);a<-lapply(a,sub)
  u<-upper.tri(dist);s<-outer(status[keep],status[keep],"==")*1
  if(any(!is.finite(dist[u]))||any(dist[u]<0)||any(diag(dist)!=0)||any(!b[u]%in%0:1)||any(!f[u]%in%0:1)||any(!p[u]%in%0:5))stop("Unknown or invalid dyadic covariates after complete-case person selection")
  if(any(b[u]!=(outer(building[keep],building[keep],"==")*1)[u])||any(f[u]!=(outer(disc[keep],disc[keep],"==")*1)[u]))stop("Inconsistent category matrices")
  x<-list(distance=log1p(dist),same_building=b,different_discipline=1-f,same_status=s,presence=p,building_x_discipline=b*(1-f))
  cor_value<-NA_real_;policy<-"included"
  if(scope=="full"){
    if(is.null(o))stop("Overlap missing")
    o<-sub(o)
    if(any(!is.finite(o[u]))||any(o[u]<0))stop("Incomplete validated overlap")
    cor_value<-cor(p[u],o[u])
    if(!is.finite(cor_value))stop("E10 correlation undefined; review constant predictors")
    if(cor_value>.7){x$presence<-NULL;policy<-"omitted_correlation"}
    x$overlap<-o;x$overlap_x_discipline<-o*(1-f)
  }
  x<-lapply(x,function(m){diag(m)<-0;m})
  list(x=x,a=a,n=length(keep),source_n=n,policy=policy,correlation=cor_value,scope=scope,basis=d$distance_basis)
}
support_ok<-function(y,x){
  u<-upper.tri(y)
  for(b in 0:1)for(f in 0:1){
    k<-u&x$same_building==b&x$different_discipline==f
    # Require at least 3 dyads and distinct participants, edges and nonedges >=3.
    if(sum(k)<3||length(unique(as.vector(which(k,arr.ind=TRUE))))<3||sum(y[k])<3||sum(1-y[k])<3)return(FALSE)
  }
  TRUE
}
design_ok<-function(x){
  u<-upper.tri(x[[1]])
  m<-cbind(1,do.call(cbind,lapply(x,function(z)z[u])))
  qr(m)$rank==ncol(m)
}
network_stats<-function(y){
  g<-igraph::graph_from_adjacency_matrix(y,mode="undirected",diag=FALSE)
  dg<-rowSums(y);d<-igraph::distances(g);u<-upper.tri(d);z<-d[u]
  c(density=mean(y[upper.tri(y)]),degree_0=mean(dg==0),degree_mean=mean(dg),degree_sd=sd(dg),
    transitivity=igraph::transitivity(g,type="global",isolates="zero"),
    mean_path=if(any(is.finite(z)))mean(z[is.finite(z)])else NA_real_,
    unreachable=mean(!is.finite(z)))
}
# Fit via statnet MCMLE (not MPLE). MPLE change scores are used only to compute
# conditional probability contrasts of the MCMLE coefficients.
ergm_fit<-function(y,x,simulations=SIMS){
  nw<-network::network(y,directed=FALSE,matrix.type="adjacency",loops=FALSE)
  # Assign matrices into formula environment; safe fixed term names only.
  env<-new.env(parent=environment());env$nw<-nw
  for(k in names(x))assign(k,x[[k]],envir=env)
  rhs<-paste(c("edges","gwdegree(0.5,fixed=TRUE)","gwesp(0.5,fixed=TRUE)",paste0("edgecov(",names(x),")")),collapse=" + ")
  form<-as.formula(paste("nw ~",rhs),env=env)
  set.seed(SEED)
  fit<-ergm::ergm(form,estimate="MLE",control=ergm::control.ergm(MCMC.burnin=16384,MCMC.interval=1024,MCMC.samplesize=4096,MCMLE.maxit=60,MCMLE.steplength=0.5,MCMLE.termination="confidence",MCMLE.dampening=TRUE))
  beta<-coef(fit);cov<-vcov(fit);se<-sqrt(diag(cov))
  if(length(beta)!=3+length(x)||any(!is.finite(beta))||any(!is.finite(se))||any(se<=0)||any(abs(beta)>100)||any(se>100))stop("Invalid or unstable MCMLE coefficients")
  term<-c("edges","gwdegree","gwesp",names(x))
  rows<-lapply(seq_along(beta),function(i)list(term=term[i],estimate=unname(beta[i]),se=unname(se[i]),low=unname(beta[i]-qnorm(.975)*se[i]),high=unname(beta[i]+qnorm(.975)*se[i]),p=unname(2*pnorm(-abs(beta[i]/se[i])))))
  # Fixed-network conditional changes (not marginal network simulations).
  mp<-ergm::ergmMPLE(form,output="array")
  pred<-mp$predictor;mask<-mp$weights==1
  if(dim(pred)[3]!=length(beta)||sum(mask)!=choose(nrow(y),2))stop("Change-score dimensions mismatch")
  z<-do.call(cbind,lapply(seq_along(beta),function(i)pred[,,i][mask]))
  colnames(z)<-term
  if(any(!is.finite(z)))stop("Invalid change scores")
  # Verify linear covariate change scores against input before using them.
  for(k in names(x))if(!isTRUE(all.equal(as.numeric(z[,k]),as.numeric(x[[k]][mask]),tolerance=1e-8)))stop("Change-score order mismatch")
  prob<-function(v)plogis(drop(v%*%beta))
  effect<-function(kind,diff){
    lo<-hi<-z
    lo[,"different_discipline"]<-hi[,"different_discipline"]<-diff
    if("overlap"%in%term)lo[,"overlap_x_discipline"]<-hi[,"overlap_x_discipline"]<-diff*z[,"overlap"]
    if(kind=="building"){
      lo[,"same_building"]<-0;hi[,"same_building"]<-1
      lo[,"building_x_discipline"]<-0;hi[,"building_x_discipline"]<-diff
    }else{
      lo[,"building_x_discipline"]<-hi[,"building_x_discipline"]<-diff*z[,"same_building"]
      hi[,"overlap"]<-lo[,"overlap"]+1
      hi[,"overlap_x_discipline"]<-diff*hi[,"overlap"]
    }
    mean(prob(hi)-prob(lo))
  }
  bi<-effect("building",0);be<-effect("building",1)
  eff<-list(building_internal=bi,building_external=be,building_second=be-bi)
  if("overlap"%in%term){oi<-effect("overlap",0);oe<-effect("overlap",1);eff<-c(eff,list(overlap_internal=oi,overlap_external=oe,overlap_second=oe-oi))}
  # Goodness-of-fit: aggregate summaries of degree, closure and paths.
  # Raw networks and MCMC traces stay local. Save separately for manual review if required.
  sims<-simulate(fit,nsim=simulations,output="network",control=ergm::control.simulate.ergm(MCMC.burnin=16384,MCMC.interval=1024))
  obs<-network_stats(y)
  sm<-vapply(seq_len(simulations),function(i)network_stats(as.matrix(sims[[i]],matrix.type="adjacency")),numeric(length(obs)))
  if(any(!is.finite(obs))||any(!is.finite(sm)))stop("Undefined GOF statistic")
  gof<-lapply(seq_along(obs),function(i){q<-quantile(sm[i,],c(.025,.5,.975),names=FALSE);list(metric=names(obs)[i],observed=unname(obs[i]),median=q[2],low=q[1],high=q[3],simulations=simulations)})
  ess<-tryCatch(min(coda::effectiveSize(fit$sample)),error=function(e)NA_real_)
  if(!is.finite(ess))ess<-NA_real_
  aic<-tryCatch(as.numeric(AIC(fit)),error=function(e)NA_real_)
  bic<-tryCatch(as.numeric(BIC(fit)),error=function(e)NA_real_)
  list(coefficients=rows,gof=gof,effects=eff,min_ess=ess,aic=aic,bic=bic)
}
mrqap_fit<-function(y,x,reps=REPS){
  n<-nrow(y);stack<-array(0,c(length(x),n,n))
  for(i in seq_along(x))stack[i,,]<-x[[i]]
  set.seed(SEED)
  # QAP-SPP / semi-partialling plus, studentized statistic, undirected dyads.
  # OLS on binary y is a linear probability comparison, not a logistic model.
  q<-sna::netlm(y,stack,intercept=TRUE,mode="graph",diag=FALSE,nullhyp="qapspp",test.statistic="t-value",reps=reps)
  beta<-as.numeric(q$coefficients)
  if(length(beta)!=length(x)+1L||any(!is.finite(beta)))stop("Invalid MRQAP coefficient")
  # netlm's two-sided empirical tail probability, not classical t-test.
  pv<-as.numeric(q$pgreqabs)
  if(length(pv)!=length(beta)||any(!is.finite(pv))||any(pv<0|pv>1))stop("MRQAP permutation diagnostics unavailable")
  lapply(seq_along(beta),function(i)list(term=c("edges",names(x))[i],estimate=beta[i],p=(1+reps*pv[i])/(reps+1),permutations=reps))
}
run_variant<-function(prepared,variant){
  y<-prepared$a[[variant]];x<-prepared$x
  out<-list(variant=variant,status="blocked",edges=sum(y[upper.tri(y)]),possible_pairs=choose(nrow(y),2),ergm=NULL,mrqap=NULL,gof=NULL,conditional_effects=NULL,
    diagnostics=list(code="insufficient_support",min_ess=NULL,warnings=0L,aic=NULL,bic=NULL,h02_support=support_ok(y,x)))
  if(!out$diagnostics$h02_support)return(out)
  if(!design_ok(x)){out$diagnostics$code<-"rank_deficient";return(out)}
  warnings<-0L
  capture<-function(expr)withCallingHandlers(expr,warning=function(w){warnings<<-warnings+1L;invokeRestart("muffleWarning")})
  set.seed(SEED)
  e<-tryCatch(capture(ergm_fit(y,x)),error=function(e){message("ERGM/GOF failed: ",conditionMessage(e));NULL})
  if(is.null(e)){out$status<-"failed";out$diagnostics$code<-"fit_failed";out$diagnostics$warnings<-warnings;return(out)}
  q<-tryCatch(capture(mrqap_fit(y,x)),error=function(e){message("MRQAP failed: ",conditionMessage(e));NULL})
  if(is.null(q)){out$status<-"failed";out$diagnostics$code<-"mrqap_failed";out$diagnostics$warnings<-warnings;return(out)}
  out$status<-"estimated";out$ergm<-e$coefficients;out$mrqap<-q;out$gof<-e$gof;out$conditional_effects<-e$effects
  out$diagnostics<-list(code="review_required",min_ess=e$min_ess,warnings=warnings,aic=e$aic,bic=e$bic,h02_support=TRUE)
  out
}
as_rows<-function(m)lapply(seq_len(nrow(m)),function(i)lapply(m[i,],function(v)if(is.na(v))NULL else unname(v)))
synthetic<-function(){
  n<-36L;ids<-paste0("TEST",seq_len(n));set.seed(SEED)
  b<-rep(c("A","B","C"),each=12);f<-rep(rep(c("X","Y"),each=6),3);s<-rep(c("P","Q"),18)
  m<-function(v)outer(v,v,"==")*1
  dist<-matrix(runif(n*n,1,700),n);dist<-(dist+t(dist))/2;diag(dist)<-0
  presence<-matrix(sample(0:5,n*n,TRUE),n);presence[lower.tri(presence)]<-t(presence)[lower.tri(presence)]
  y<-matrix(rbinom(n*n,1,.22),n);y[lower.tri(y)]<-t(y)[lower.tri(y)];diag(y)<-0
  a<-lapply(seq_len(n),function(i)list(person_code=ids[i],building=b[i],discipline_key=f[i],status_group=s[i],presence_day_count=3L))
  list(schema_version="nxt-ap06-input-v1",method_version=VERSION,seed=SEED,distance_basis="imported_office_matrix",person_codes=as.list(ids),attributes=a,adjacency=list(main=as_rows(y),and=as_rows(y),`no-sv`=as_rows(y)),distance_m=as_rows(dist),same_building=as_rows(m(b)),same_discipline=as_rows(m(f)),common_presence_days=as_rows(presence),path_overlap_per_100m=NULL)
}
self_test<-function(){
  d<-synthetic();p<-prepare(d,"distance_only")
  stopifnot(p$n==36L,p$policy=="included",design_ok(p$x),support_ok(p$a$main,p$x))
  stopifnot(inherits(try(prepare(d,"full"),silent=TRUE),"try-error"))
  d$attributes[[1]]$discipline_key<-NULL
  stopifnot(prepare(d,"distance_only")$n==35L)
  # Test actual MRQAP API with a small synthetic run. No research data.
  q<-mrqap_fit(p$a$main,p$x,20L)
  stopifnot(length(q)==length(p$x)+1L,all(vapply(q,function(z)is.finite(z$p),logical(1))))
  st<-network_stats(p$a$main);stopifnot(length(st)==7L,all(is.finite(st)))
  cat("AP06 R self-test passed: complete-case population, full-model gate, rank, support, MRQAP-SPP API and network summaries.\n")
}
args<-commandArgs(trailingOnly=TRUE)
if(identical(args,"--self-test")){self_test()}else if(identical(args,"--fit-self-test")){
  p<-prepare(synthetic(),"distance_only");set.seed(SEED)
  fit<-ergm_fit(p$a$main,p$x,20L)
  stopifnot(length(fit$coefficients)==3L+length(p$x),length(fit$gof)==7L,all(is.finite(unlist(fit$effects))))
  cat("AP06 synthetic MCMLE, conditional effects and simulation test passed.\n")
  # Test-only bridge. The V2 analysis path never invokes Node or changes model definitions.
  if (file.exists("tests/ergm-fit.cjs") && nzchar(Sys.which("node"))) {
    script_file <- tempfile(fileext=".R")
    stopifnot(system2("node", "tests/ergm-fit.cjs", stdout=script_file)==0L)
    sys.source(script_file, envir=new.env(parent=globalenv()))
    unlink(script_file)
  }
}else{
  if(length(args)!=3L||file.exists(args[2]))stop("Usage: Rscript analysis/ap06-models.R INPUT.json OUTPUT.json full|distance_only (new output path)")
  if(!all(vapply(c("jsonlite","digest","network","ergm","sna","igraph","coda"),requireNamespace,logical(1),quietly=TRUE)))stop("Required R packages missing")
  d<-jsonlite::fromJSON(args[1],simplifyVector=FALSE);prepared<-prepare(d,args[3])
  result<-list(schema_version=SCHEMA,method_version=VERSION,input_sha256=digest::digest(args[1],file=TRUE,algo="sha256",serialize=FALSE),
    scope=args[3],seed=SEED,persons=prepared$n,source_persons=prepared$source_n,excluded_persons=prepared$source_n-prepared$n,
    distance_basis=prepared$basis,presence_policy=prepared$policy,presence_correlation=prepared$correlation,
    runs=lapply(VARIANTS,function(k)run_variant(prepared,k)),packages=c(list(R=paste(R.version$major,R.version$minor,sep=".")),setNames(lapply(c("ergm","sna","network","igraph","coda"),function(k)as.character(packageVersion(k))),c("ergm","sna","network","igraph","coda"))),review_required=TRUE)
  jsonlite::write_json(result,args[2],auto_unbox=TRUE,na="null",null="null",digits=12,pretty=TRUE)
}
