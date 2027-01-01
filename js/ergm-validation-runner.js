/* One sequential validation queue; all state is memory-only. */
(function(root){
  'use strict';
  const V=typeof module==='object'?require('./ergm-validation.js'):root.NXTValidation;
  const lib=typeof module==='object'?require('./ergm-models.js'):root.NXTERGM;
  const terminal=new Set(['computed','partial','error','timeout','cancelled','unavailable','duplicate','skipped']);
  const executable=new Set(['pending','error','timeout','cancelled','partial','skipped']);
  const assert=(x,m)=>{if(!x)throw Error(m);};
  function resultStatus(a,j){
    assert(a&&typeof a==='object'&&a.version===lib.version&&a.diagnostics_version===V.generator&&a.seed===j.seed&&a.start_profile===j.start,'R-Ergebnis: Version, Seed oder Startprofil stimmt nicht.');
    assert(['observed','missing','edges'].every(k=>a[k]===j.stats[k]),'R-Ergebnis: Zielmatrix stimmt nicht.');
    assert(Array.isArray(a.terms)&&a.terms.length===j.formula.split('+').length&&a.terms.every(t=>typeof t.term==='string'&&[t.beta,t.se,t.p,t.low,t.high].every(Number.isFinite)&&t.se>0&&t.p>=0&&t.p<=1&&t.low<=t.beta&&t.high>=t.beta),'Ungültige Koeffizienten.');
    const cov=a.covariance,struct=j.formula.includes('gwdegree'),n=a.terms.length;
    const finiteOrNull=x=>x===null||Number.isFinite(x);
    const numbers=(x,length,nullable=false)=>Array.isArray(x)&&x.length===length&&x.every(nullable?finiteOrNull:Number.isFinite);
    const strings=(x,length)=>Array.isArray(x)&&x.length===length&&x.every(v=>typeof v==='string'&&v.length<=2000);
    if(cov!=null)assert(strings(cov.terms,n)&&Array.isArray(cov.matrix)&&cov.matrix.length===n&&cov.matrix.every(r=>numbers(r,n))&&Number.isFinite(cov.minEigen),'Ungültige Kovarianzstruktur.');
    const validCov=cov?.psd===true&&cov.matrix.every((r,i)=>r.every((x,k)=>Math.abs(x-cov.matrix[k][i])<=1e-8*Math.max(1,Math.abs(x)))&&cov.terms[i]===a.terms[i].term&&Math.abs(r[i]-a.terms[i].se**2)<=1e-8*Math.max(1,r[i]));
    const gof=a.gof_full;
    const gofRows=x=>Array.isArray(x)&&x.length<=1000&&x.every(r=>typeof r.measure==='string'&&[r.observed,r.mean,r.low,r.high].every(Number.isFinite)&&r.low<=r.high);
    if(a.gof!=null)assert(gofRows(a.gof),'Ungültige GOF-Basiswerte.');
    if(gof!=null)assert(gof.simulations===100&&gofRows(gof.summary)&&strings(gof.measures,gof.summary.length)&&Array.isArray(gof.values)&&gof.values.length===100&&gof.values.every(r=>numbers(r,gof.summary.length))&&numbers(gof.full_edges,100),'Ungültige GOF-Verteilungen.');
    const needed=struct?['sample',...(j.stats.missing?['sample_obs']:[])]:[];
    const validChain=c=>{
      if(!c||!['available','unavailable','not-applicable'].includes(c.status)||!Array.isArray(c.chains)||c.chains.length>20)return false;
      if(c.status!=='available')return c.chains.length===0;
      return c.chains.length>0&&c.chains.every(ch=>{
        const k=ch.terms?.length,len=ch.values?.length,l=ch.lag?.length;
        return Number.isInteger(k)&&k>0&&k<=n&&strings(ch.terms,k)&&Number.isInteger(len)&&len>=3&&len<=250000&&numbers(ch.time,len)&&ch.values.every(r=>numbers(r,k))&&numbers(ch.ess,k,true)&&numbers(ch.sd,k,true)&&Number.isInteger(l)&&l>0&&l<=41&&numbers(ch.lag,l)&&Array.isArray(ch.acf)&&ch.acf.length===k&&ch.acf.every(r=>numbers(r,l,true));
      });
    };
    if(a.chains_full!=null)assert(['sample','sample_obs'].every(k=>a.chains_full[k]==null||validChain(a.chains_full[k])),'Ungültige Kettendiagnostik.');
    if(a.contrast!=null)assert(Array.isArray(a.contrast)&&a.contrast.length<=6&&a.contrast.every(x=>[0,1].includes(x.fill)&&['all','F0','F1'].includes(x.group)&&Number.isInteger(x.n)&&x.n>=1&&[x.p0,x.p1,x.delta,x.se,x.low,x.high].every(Number.isFinite)&&x.p0>=0&&x.p0<=1&&x.p1>=0&&x.p1<=1&&x.se>=0),'Ungültige Wahrscheinlichkeitskontraste.');
    for(const k of ['warnings','diagnostic_errors'])if(a[k]!=null)assert(Array.isArray(a[k])&&a[k].length<=1000&&a[k].every(x=>typeof x==='string'&&x.length<=10000),'Ungültiges Diagnoseprotokoll.');
    const complete=validCov&&gof?.simulations===100&&needed.every(k=>a.chains_full?.[k]?.status==='available')&&(!j.formula.includes('edgecov(J)')||Array.isArray(a.contrast)&&a.contrast.length>0)&&!a.diagnostic_errors?.length;
    return complete?'computed':'partial';
  }
  function supplementStatus(a){
    assert(a&&Array.isArray(a.ordinal)&&a.ordinal.length===2&&Array.isArray(a.modes)&&a.modes.length===4&&Array.isArray(a.combined)&&a.combined.length===2,'Ungültige M07/M08-Antwort.');
    assert(a.ordinal.every(x=>x.error||x.p===null&&Number.isFinite(x.slope)&&Number.isFinite(x.t)),'M07: unzulässiger Ergebniswert.');
    assert([...a.modes,...a.combined].every(x=>Number.isInteger(x.n)&&x.n>=0&&(x.mean===null||Number.isFinite(x.mean)&&x.mean>=0&&x.mean<=1)&&!(x.n<3&&x.mean!==null)),'M08: Gruppenschutz oder Wertebereich verletzt.');
    return a.ordinal.some(x=>x.error)?'partial':'computed';
  }
  const metadata=p=>{const{payloads,...m}=p;return m;};
  const pristine=j=>['id','model','key','label','formula','seed','start','stats','matrixHash','alias'].map(k=>j[k]??null).concat(j.status==='unavailable'?['unavailable',j.reason]:j.status==='duplicate'?['duplicate']:['executable']);
  function checkpoint(p){return {...metadata(p),jobs:p.jobs.map(j=>({...j,status:j.status==='running'?'pending':j.status})),supplemental:p.supplemental.map(j=>({...j,status:j.status==='running'?'pending':j.status})),savedAt:new Date().toISOString()};}
  function restore(p,f){
    assert(f&&f.version===p.version&&f.generator===p.generator&&f.input===p.input&&f.sourceHash===p.sourceHash&&JSON.stringify(f.selection)===JSON.stringify(p.selection)&&f.quick===p.quick&&f.complement===p.complement&&JSON.stringify(f.settings)===JSON.stringify(p.settings),'Checkpoint: Datenstand, Version oder Prüfauswahl stimmt nicht.');
    for(const k of ['jobs','supplemental']){
      assert(Array.isArray(f[k])&&f[k].length===p[k].length,'Checkpoint: unvollständiges Manifest.');
      p[k].forEach((j,i)=>{
        const x=f[k][i];
        assert(x&&JSON.stringify(pristine(x))===JSON.stringify(pristine(j))&& (terminal.has(x.status)||x.status==='pending'),'Checkpoint: Variante oder Einstellungen stimmen nicht.');
        if(['computed','partial'].includes(x.status)){
          const status=k==='jobs'?resultStatus(x.result,j):supplementStatus(x.result);
          assert(status===x.status,'Checkpoint: Status passt nicht zu Diagnostik.');
          j.result=x.result;
        }
        // Only a bounded, typed attempt log; imported results are marked as such.
        if(x.attempts!==undefined)assert(Array.isArray(x.attempts)&&x.attempts.length<=100&&x.attempts.every(a=>a&&typeof a.started==='string'&&Number.isFinite(a.durationMs)&&a.durationMs>=0&&typeof a.status==='string'&&(a.error===undefined||typeof a.error==='string')),'Checkpoint: ungültiges Laufprotokoll.');
        j.status=x.status;j.attempts=x.attempts||[];j.origin='imported · '+(x.origin==='native-R'?'native-R':'checkpoint');
      });
    }
    return p;
  }
  function create({guard,estimate,supplement,close,update,timeout=V.settings.timeoutMs}){
    let p=null,running=false,paused=false,epoch=0;
    async function run(retry=false){
      if(running||!p)return;
      running=true;paused=false;const own=++epoch;update();
      try{
        for(const j of [...p.jobs,...p.supplemental]){
          if(own!==epoch||paused)break;
          if(j.status!=='pending'&&!(retry&&executable.has(j.status)))continue;
          await guard();if(own!==epoch||paused)break;
          const start=Date.now();
          j.status='running';delete j.result;delete j.reason;update();
          let timer;
          try{
            const answer=await Promise.race([j.model?estimate(j,p.payloads[j.id]):supplement(j,p.payloads[j.id]),new Promise((_,no)=>{timer=setTimeout(()=>{no(Error('Zeitlimit'));close();},j.model?timeout:120000);})]);
            if(own!==epoch)return;
            // Do not store or display an answer until the authorization and source have been rechecked.
            await guard();if(own!==epoch)return;
            j.status=j.model?resultStatus(answer,j):supplementStatus(answer);j.result=answer;j.origin=j.model?'WebR / Browser':'Lokaler JS-Worker';
          }catch(e){
            if(own!==epoch)return;
            j.status=e.message==='Zeitlimit'?'timeout':'error';j.reason=String(e.message).slice(0,2000);close();
            // The guard is outside the per-fit catch as well; access failure must end the series.
            await guard();if(own!==epoch)return;
            if(e.bootstrapFailure){paused=true;}
          }finally{
            clearTimeout(timer);
            if(own===epoch)(j.attempts??=[]).push({started:new Date(start).toISOString(),durationMs:Date.now()-start,status:j.status,error:j.reason||''});
          }
          update();
        }
      }finally{if(own===epoch){running=false;close();update();}}
    }
    return {get plan(){return p;},get busy(){return running;},setPlan(x){assert(!running,'Prüfung läuft.');p=x;update();},run,pause(){paused=true;update();},cancel(){++epoch;paused=true;running=false;close();if(p)for(const j of [...p.jobs,...p.supplemental])if(j.status==='running'){j.status='cancelled';j.reason='Manuell abgebrochen.';(j.attempts??=[]).push({started:new Date().toISOString(),durationMs:0,status:'cancelled',error:j.reason});}update();},clear(){this.cancel();p=null;update();}};
  }
  // Serialize only trusted generated code and numeric matrices, never imported R text.
  function batch(p){
    const base=checkpoint(p);
    for(const j of base.jobs){if(j.status==='running')j.status='pending';}
    const compact=JSON.stringify(base);
    // R string literals: JSON string escaping is valid for this UTF-8 content.
    const literal=s=>JSON.stringify(s).replace(/\\u2028/g,'\\u2028');
    const out=['# NXT private research input; run with Rscript. Do not upload.','library(jsonlite)','checkpoint <- fromJSON('+literal(compact)+', simplifyVector=FALSE)','save_checkpoint <- function() { write_json(checkpoint,"NXT_Validation_Checkpoint.json.tmp",auto_unbox=TRUE,na="null",digits=12); if(!file.rename("NXT_Validation_Checkpoint.json.tmp","NXT_Validation_Checkpoint.json"))stop("Checkpoint konnte nicht gespeichert werden") }'];
    p.jobs.forEach((j,i)=>{
      if(!['pending','error','timeout','cancelled','partial','skipped'].includes(j.status)||!p.payloads[j.id])return;
      out.push('started <- Sys.time()','cat('+literal(j.id+'\n')+')','ans <- tryCatch(local({',lib.inputs(p.payloads[j.id]),lib.script(j.formula,j.seed,{start:j.start}),'}),error=function(e) e)',
        'j <- checkpoint$jobs[['+(i+1)+']]','j$origin <- "native-R"','j$result <- NULL',
        'if(inherits(ans,"error")) { j$status <- "error"; j$reason <- conditionMessage(ans) } else { j$result <- fromJSON(ans,simplifyVector=FALSE); j$reason <- ""; a <- j$result; needed <- if(grepl("gwdegree",j$formula)) c("sample",if(j$stats$missing>0)"sample_obs") else character(); ok <- isTRUE(a$covariance$psd) && identical(as.integer(a$gof_full$simulations),100L) && all(vapply(needed,function(k)identical(a$chains_full[[k]]$status,"available"),logical(1))) && (!grepl("edgecov(J)",j$formula,fixed=TRUE)||length(a$contrast)>0) && length(a$diagnostic_errors)==0; j$status <- if(ok)"computed" else "partial" }',
        'j$attempts <- c(j$attempts,list(list(started=format(started,tz="UTC",usetz=TRUE),durationMs=1000*as.numeric(difftime(Sys.time(),started,units="secs")),status=j$status,error=j$reason)))','checkpoint$jobs[['+(i+1)+']] <- j','save_checkpoint()');
    });
    out.push('save_checkpoint()');return out.join('\n')+'\n';
  }
  const api={create,checkpoint,restore,resultStatus,supplementStatus,batch};
  if(typeof module==='object')module.exports=api;else root.NXTValidationRunner=Object.freeze(api);
})(globalThis);
