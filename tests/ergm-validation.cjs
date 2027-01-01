'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const V=require('../js/ergm-validation.js'),R=require('../js/ergm-validation-runner.js'),lib=require('../js/ergm-models.js'),W=require('../js/ergm-validation-workbook.js'),fixture=require('./ergm-validation-fixture.cjs');
const {snapshot,pairs}=fixture();
const plan=()=>V.plan(snapshot,lib.models.map(m=>m.id),true,false,'synthetic');
function result(j){
  const n=j.formula.split('+').length,terms=Array.from({length:n},(_,i)=>({term:i?'t'+i:'edges',beta:.2,se:.1,p:.04,low:.004,high:.396}));
  const chain={status:'available',chains:[{terms:terms.map(t=>t.term),time:[1,2,3],values:Array.from({length:3},()=>Array(n).fill(1)),ess:Array(n).fill(128),sd:Array(n).fill(1),lag:[0,1],acf:Array.from({length:n},()=>[1,0])}]};
  return {...j.stats,version:lib.version,diagnostics_version:V.generator,seed:j.seed,start_profile:j.start,terms,
    covariance:{terms:terms.map(t=>t.term),matrix:Array.from({length:n},(_,i)=>Array.from({length:n},(_,k)=>i===k?.01:0)),psd:true,minEigen:.01},
    gof_full:{simulations:100,summary:[{measure:'Grad 0',observed:2,mean:2,low:0,high:4}],measures:['Grad 0'],values:Array.from({length:100},()=>[2]),full_edges:Array(100).fill(2)},chains_full:{sample:chain,sample_obs:chain},contrast:[{fill:0,group:'all',n:630,p0:.2,p1:.25,delta:.05,se:.01,low:.03,high:.07}],diagnostic_errors:[]};
}
(async()=>{
  assert.deepEqual(V.stats(snapshot.d.Y),{n:36,dyads:630,observed:622,missing:8,edges:159});
  const p=await plan(),p2=await plan();assert.equal(p.input,p2.input);
  assert.equal(p.jobs.length,105);assert.deepEqual(p.selection.map(id=>p.jobs.filter(j=>j.model===id).length),[8,10,20,21,23,23]);
  for(const id of p.selection){
    const ref=p.jobs.find(j=>j.id===id+'-reference');assert.deepEqual(p.payloads[ref.id].Y,snapshot.d.Y);assert.equal(ref.formula,lib.models.find(m=>m.id===id).formula);
    assert.equal(p.jobs.find(j=>j.id===id+'-missing0').stats.missing,0);
    assert.equal(p.jobs.find(j=>j.id===id+'-missing1').stats.edges,167);
    assert.equal(p.jobs.find(j=>j.id===id+'-and').stats.missing,8);
  }
  for(const j of p.jobs.filter(j=>j.status==='pending')){
    const code=lib.inputs(p.payloads[j.id])+'\n'+lib.script(j.formula,j.seed,{start:j.start});
    assert.ok(code.includes('NXT-ERGM-DIAGNOSTICS-1.0.0')&&!code.includes('TEST0'));
  }
  // All six selections: J is required only by formulas with a Jaccard term.
  const noSites=V.clone(snapshot);
  for(const key of ['J','strict','alt'])delete noSites.d[key];
  noSites.locationIssue='Ortsmatrix nicht vollständig verfügbar.';
  const mixed=await V.plan(noSites,p.selection,true,false,'no-sites');
  for(const id of p.selection){
    const j=mixed.jobs.find(j=>j.id===id+'-reference'),requires=!['M01','M03'].includes(id);
    assert.equal(V.requiresLocations([id],false),requires);
    assert.equal(V.requiresLocations([id],true),true);
    if(requires){assert.equal(j.status,'unavailable');assert.match(j.reason,/Ortsmatrix/);assert.equal(mixed.payloads[j.id],undefined);}
    else{
      assert.equal(j.status,'pending');assert.deepEqual(mixed.payloads[j.id].Y,snapshot.d.Y);
      assert.equal(mixed.payloads[j.id].J,undefined);
      assert.equal(j.matrixHash,p.jobs.find(x=>x.id===j.id).matrixHash);
      const code=lib.inputs(mixed.payloads[j.id])+'\n'+lib.script(j.formula,j.seed,{start:j.start});
      assert.doesNotMatch(code,/^J <-|^JF <-|^JB <-/m);
    }
  }
  assert.ok(mixed.supplemental.every(j=>j.status==='unavailable'));
  const noSpatial=await V.plan(noSites,['M01','M03'],false,false,'no-sites');
  assert.equal(noSpatial.jobs.length,28);
  assert.ok(noSpatial.jobs.every(j=>j.status!=='unavailable'||!j.reason.includes('Ortsmatrix')));
  const noJCheckpoint=R.checkpoint(noSpatial);R.restore(await V.plan(noSites,['M01','M03'],false,false,'no-sites'),noJCheckpoint);
  const badJ=V.clone(snapshot);badJ.d.J[0][1]=null;
  const badJPlan=await V.plan(badJ,p.selection,true,false,'bad-j');
  assert.equal(badJPlan.jobs.find(j=>j.id==='M01-reference').status,'pending');
  assert.equal(badJPlan.jobs.find(j=>j.id==='M03-reference').status,'pending');
  for(const id of ['M01','M03'])assert.doesNotMatch(lib.inputs(badJPlan.payloads[id+'-reference']),/^J <-/m);
  for(const id of ['M02','M04','M05','M06'])assert.equal(badJPlan.jobs.find(j=>j.id===id+'-reference').status,'unavailable');
  assert.equal(badJPlan.supplemental[0].status,'unavailable');
  const supplement=require('../js/nxt-analysis.js').validateSupplement(snapshot.d);
  const a=supplement.modes.find(x=>x.mode==='S'),b=supplement.modes.find(x=>x.mode==='B'),g=supplement.modes.find(x=>x.mode==='G');
  assert.equal(supplement.combined[0].n,a.n+b.n);assert.equal(supplement.combined[1].n,g.n+b.n);
  assert.ok(supplement.ordinal.every(x=>x.p===null));
  assert.equal(R.supplementStatus(supplement),'computed');
  const m05=id=>p.jobs.find(j=>j.id==='M05-'+id);
  assert.deepEqual(p.payloads['M05-strict'].J,snapshot.d.strict);
  assert.deepEqual(p.payloads['M05-alt'].J,snapshot.d.alt);
  assert.notDeepEqual(p.payloads['M05-mergeB'].B,snapshot.d.B);
  assert.ok(m05('JB').formula.includes('edgecov(JB)'));
  assert.ok(m05('office').formula.includes('edgecov(S)'));
  assert.ok(!m05('noP').formula.includes('edgecov(P)'));
  assert.match(m05('d05').formula,/gwdegree\(0.5,.*\n  gwesp\(1.5,/);
  assert.match(lib.script(m05('warm').formula,m05('warm').seed,{start:'offset'}),/init\[-c\(.+\)\] <- 0.1/);
  assert.throws(()=>lib.compile('net ~ edges + edgecov(S)'));
  assert.throws(()=>lib.compile('net ~ edges + edgecov(JB)',true));
  const bad=V.clone(snapshot);bad.d.strict[0][1]=bad.d.strict[1][0]=null;bad.extra.S=null;bad.extra.individual=false;
  const pp=await V.plan(bad,['M05'],false,false,'synthetic');for(const key of ['strict','office','min','max'])assert.equal(pp.jobs.find(j=>j.key===key).status,'unavailable');
  const rank=V.clone(snapshot);rank.d.G=rank.d.F;assert.equal((await V.plan(rank,['M05'],false,false,'synthetic')).jobs[0].status,'unavailable');
  const corrupt=V.clone(snapshot);corrupt.d.Y[0][1]=2;await assert.rejects(()=>V.plan(corrupt,['M01']));
  const one=await V.plan(snapshot,['M01'],false,false,'synthetic');let active=0,peak=0,calls=0,fail=true,runner;
  runner=R.create({guard:async()=>{},close(){},update(){},timeout:30,estimate:async j=>{
    calls++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,1));active--;
    if(fail&&j.key==='and')throw Error('synthetic failure');return result(j);
  },supplement:async()=>{}});
  runner.setPlan(one);await runner.run();assert.equal(peak,1);assert.equal(one.jobs[0].status,'computed');
  assert.equal(one.jobs.find(j=>j.key==='and').status,'error');const old=calls;fail=false;await runner.run(true);assert.equal(calls,old+1);
  const cp=R.checkpoint(one),fresh=await V.plan(snapshot,['M01'],false,false,'synthetic');R.restore(fresh,JSON.parse(JSON.stringify(cp)));assert.equal(fresh.jobs[0].status,'computed');
  assert.throws(()=>R.restore(fresh,{...cp,input:'wrong'}));
  const altered=V.clone(cp);altered.jobs[0].formula='system("unsafe")';assert.throws(()=>R.restore(fresh,altered));
  const invalid=V.clone(cp); invalid.jobs[0].result.terms[0].se=-1;assert.throws(()=>R.restore(fresh,invalid));
  const t=await V.plan(snapshot,['M01'],false,true,'synthetic');
  let stop=R.create({guard:async()=>{},close(){},update(){},timeout:5,estimate:j=>j.key==='reference'?new Promise(()=>{}):Promise.resolve(result(j)),supplement:async()=>{}});
  stop.setPlan(t);await stop.run();assert.equal(t.jobs[0].status,'timeout');assert.equal(t.jobs[1].status,'computed');
  const bootstrap=await V.plan(snapshot,['M01'],false,true,'synthetic');
  const bootstrapRunner=R.create({guard:async()=>{},close(){},update(){},estimate:async()=>{const e=Error('WebR boot failed');e.bootstrapFailure=true;throw e;},supplement:async()=>{}});
  bootstrapRunner.setPlan(bootstrap);await bootstrapRunner.run();assert.equal(bootstrap.jobs[0].status,'error');assert.equal(bootstrap.jobs[1].status,'pending');
  const paused=await V.plan(snapshot,['M01'],false,true,'synthetic');let rr;
  rr=R.create({guard:async()=>{},close(){},update(){},estimate:async j=>{rr.pause();return result(j);},supplement:async()=>{}});rr.setPlan(paused);await rr.run();assert.equal(paused.jobs[0].status,'computed');assert.equal(paused.jobs[1].status,'pending');
  let guards=0;const denied=await V.plan(snapshot,['M01'],false,true,'synthetic');
  const access=R.create({guard:async()=>{if(++guards>1)throw Error('Membership revoked');},close(){},update(){},estimate:async j=>result(j),supplement:async()=>{}});access.setPlan(denied);await assert.rejects(()=>access.run(),/Membership/);assert.equal(denied.jobs[0].result,undefined);
  const native=R.batch(await V.plan(snapshot,['M01'],false,true,'synthetic'));assert.match(native,/save_checkpoint/);assert.ok(!native.includes('TEST0'));
  const book=W.exportWorkbook(cp);assert.equal(Buffer.from(await book.arrayBuffer()).readUInt32LE(0),0x04034b50);
  if(process.env.NXT_VALIDATION_XLSX)fs.writeFileSync(process.env.NXT_VALIDATION_XLSX,Buffer.from(await book.arrayBuffer()));
  console.log('Validation: 105 variants; exact 36/630/622/8/159; matrix, rank, unsafe input, serial retry, timeout, pause, revoked access, checkpoint and XLSX checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
