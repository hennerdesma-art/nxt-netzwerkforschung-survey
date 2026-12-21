/* Local-only R calibration batch. Use the authenticated V3 R export.
   Never commit the generated .R file or JSON result: it is internal research. */
'use strict';
const fs=require('node:fs'),lib=require('../js/ergm-models.js');
function parse(source,expected=36){
  const data={};
  for(const key of ['Y','F','G','P','B','J','L']){
    if(key==='L'&&!/^L <- /m.test(source))continue;
    const re=new RegExp('^'+key+' <- matrix\\(c\\(([0-9NAeE+.,\\s-]+)\\), nrow=(\\d+), byrow=TRUE\\)\\s*$','m');
    const m=source.match(re);
    if(!m||Number(m[2])!==expected)throw Error(key+': expected '+expected+' x '+expected+' export matrix');
    const tokens=m[1].split(',');
    if(tokens.some(x=>!x.trim()))throw Error(key+': empty matrix token');
    const values=tokens.map(x=>key==='Y'&&x.trim()==='NA'?null:Number(x.trim()));
    if(values.length!==expected*expected||values.some(v=>v!==null&&!Number.isFinite(v)))throw Error(key+': matrix length or nonfinite value');
    if(values.some(v=>v===null?false:key==='J'?(v<0||v>1):key==='P'?(!Number.isInteger(v)||v<0||v>5):![0,1].includes(v)))throw Error(key+': invalid range');
    data[key]=Array.from({length:expected},(_,i)=>values.slice(i*expected,(i+1)*expected));
  }
  lib.inputs(data);
  return data;
}
function makeBatch(data,selected='M05',sourceHash=null){
  if(sourceHash!==null&&!/^[0-9a-f]{64}$/.test(sourceHash))throw Error('Invalid source fingerprint');
  const ids=selected==='all'?['M03','M04','M05','M06']:[selected];
  if(ids.some(id=>!['M03','M04','M05','M06'].includes(id)))throw Error('Use M03, M04, M05, M06 or all.');
  const runs=lib.models.map(m=>({key:m.id,formula:m.formula,seed:lib.seed}));
  for(const id of ids)for(const p of lib.calibrationPlan(id))runs.push({key:id+'-'+p.key,formula:p.formula,seed:p.seed});
  const n=data.Y.length;
  const code=[
    '# Private research data; keep this file outside the repository.',
    'if (!requireNamespace("jsonlite",quietly=TRUE)) stop("Install jsonlite")',
    'args <- commandArgs(trailingOnly=TRUE)',
    'if (length(args)!=1 || file.exists(args[1])) stop("Supply a new output JSON path")',
    lib.inputs(data),
    'out <- list(version="'+lib.version+'",n='+n+',dyads='+n*(n-1)/2+',edges=sum(Y,na.rm=TRUE)/2,missing=sum(is.na(Y))/2,source_hash='+(sourceHash?'"'+sourceHash+'"':'NULL')+',runs=list())'
  ];
  for(const p of runs){
    if(!data.L)p.formula=p.formula.replace(' +\n  edgecov(L)','');
    code.push('message("Running '+p.key+'")','out$runs[["'+p.key+'"]] <- tryCatch(local({',
      lib.script(p.formula,p.seed),
      'list(status="computed",formula='+JSON.stringify(p.formula)+',seed='+p.seed+',result=result)',
      '}),error=function(e) list(status="error",formula='+JSON.stringify(p.formula)+',seed='+p.seed+',error=conditionMessage(e)))');
  }
  code.push('jsonlite::write_json(out,args[1],auto_unbox=TRUE,na="null",pretty=TRUE,digits=12)');
  return code.join('\n')+'\n';
}
if(require.main===module){
  const [src,dest,id='M05']=process.argv.slice(2);
  if(!src||!dest)throw Error('node analysis/ergm-calibrate.cjs <V3-export.R> <private-batch.R> [M03|M04|M05|M06|all]');
  const source=fs.readFileSync(src,'utf8');
  const hash=source.match(/^# Interne Forschungsdaten · ([0-9a-f]{64})\s*$/m)?.[1]??null;
  fs.writeFileSync(dest,makeBatch(parse(source),id,hash),{flag:'wx'});
  console.log('Private local R batch prepared. No data printed or sent.');
}
module.exports={parse,makeBatch};
