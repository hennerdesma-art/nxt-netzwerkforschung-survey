/* Private, local native-R fallback. Input is an explicit validation export.
   Never commit these inputs or results. This CLI only generates R; it does not evaluate arbitrary imported code. */
'use strict';
const fs=require('node:fs');
const V=require('../js/ergm-validation.js'),R=require('../js/ergm-validation-runner.js');
(async()=>{
  const [file,out='NXT_Validation_Batch.R',only]=process.argv.slice(2);
  if(!file)throw Error('Usage: node analysis/ergm-validate.cjs private-input.json [batch.R] [job-ID]');
  if(fs.statSync(file).size>300*1024*1024)throw Error('Input exceeds 300 MB.');
  const {snapshot,checkpoint}=JSON.parse(fs.readFileSync(file,'utf8'));
  const p=await V.plan(snapshot,checkpoint.selection,checkpoint.complement,checkpoint.quick,checkpoint.sourceHash);
  R.restore(p,checkpoint);
  if(only){
    if(!p.jobs.some(j=>j.id===only&&p.payloads[j.id]))throw Error('Unknown or unavailable job.');
    for(const j of p.jobs)if(j.id!==only)delete p.payloads[j.id];
  }
  fs.writeFileSync(out,R.batch(p),{flag:'wx',mode:0o600});
  console.log('Private batch written. Execute in your private R environment; checkpoint is written after each fit.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
