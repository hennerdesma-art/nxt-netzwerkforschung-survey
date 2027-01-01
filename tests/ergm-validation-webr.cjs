/* Real isolated WebR integration check; only deterministic synthetic data is passed.
   Requires browser internet access to the already-approved WebR package host. */
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const lib=require('../js/ergm-models.js'),V=require('../js/ergm-validation.js'),R=require('../js/ergm-validation-runner.js'),fixture=require('./ergm-validation-fixture.cjs');
const base=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/analytics-v3/probe.html'){res.setHeader('content-type','text/html');return res.end('<html><body><script src="../js/ergm-runtime.js"></script></body></html>');}
  const name=path.resolve(base,'.'+pathname);
  if(!name.startsWith(base+path.sep)||!fs.existsSync(name)||!fs.statSync(name).isFile()){res.statusCode=404;return res.end();}
  res.setHeader('content-type',name.endsWith('.html')?'text/html':'application/javascript');fs.createReadStream(name).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true,...(process.env.NXT_CHROMIUM?{executablePath:process.env.NXT_CHROMIUM}:{})});
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:'+server.address().port+'/analytics-v3/probe.html');
    const {snapshot}=fixture();for(const k of ['J','strict','alt'])delete snapshot.d[k];
    const p=await V.plan(snapshot,['M01'],false,true,'synthetic-no-sites');
    const j=p.jobs[0],code=lib.inputs(p.payloads[j.id])+'\n'+lib.script(j.formula,j.seed,{start:j.start});
    const a=await page.evaluate(async code=>{
      const rt=window.NXTRuntime.create(()=>{});
      let timer;
      try{return await Promise.race([rt.run(code),new Promise((_,no)=>timer=setTimeout(()=>no(Error('WebR probe exceeded 10 minutes')),600000))]);}
      finally{clearTimeout(timer);rt.close();}
    },code);
    assert.equal(R.resultStatus(a,j),'computed');
    assert.equal(a.observed,622);assert.equal(a.missing,8);assert.equal(a.edges,159);
    assert.ok(Math.abs(a.terms[0].beta-Math.log(159/(622-159)))<1e-5);
    console.log('Real WebR M01 extended diagnostic test passed.');
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
