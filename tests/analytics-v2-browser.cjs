/* AP02 browser integration: synthetic data and mocked auth, never real credentials. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const repo=path.resolve(__dirname,'..');
const V3=process.env.NXT_ANALYTICS_VERSION==='3';if(V3)require('./ergm-smoke.cjs');const route=V3?'analytics-v3/':'analytics/';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
  let file=path.resolve(repo,'.'+new URL(req.url,'http://localhost').pathname);
  if(file!==repo&&!file.startsWith(repo+path.sep)){res.writeHead(403);return res.end();}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  if(!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
});
function mockSupabase(){
  // Entirely synthetic, same-origin fake session for browser-only tests.
  const key="nxt-test-session";
  const user={id:"test-research-member",email:"test@example.invalid"};
  const persons=Array.from({length:8},(_,i)=>({person_id:"synthetic-"+i,person_code:"P"+String(i+1).padStart(3,"0"),status_group:"Professor:in",discipline:i<4?"Soziale Arbeit":"Produktion & Digitalisierung",discipline_key:i<4?"Soziale Arbeit":"Produktion & Digitalisierung",age_group:i<2?1:3,building:i<4?"16":"21",room:String(100+i),floor:"OG1",presence_days:["Mo","Di"],presence_day_count:2,remote_days:["Fr"],remote_day_count:1,interview_version:1,before_nxt:true}));
  const pairs=[];
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
    const a=persons[i],b=persons[j],same=a.building===b.building,within=same&&j===i+1,cross=!same&&j===i+4,tie=within||cross,f=tie?(within&&i%2===0?4:2):null,dist=same?10:500;
    pairs.push({person_a_id:a.person_id,person_b_id:b.person_id,person_a_code:a.person_code,person_b_code:b.person_code,tie_or:tie,tie_and:within,nomination_ab:tie,nomination_ba:within,frequency_mean:i===1&&j===2?null:f,frequency_max:i===1&&j===2?null:f,topics:tie?(cross?["SV"]:["F"]):null,pure_sv:tie?cross:null,exchange_mode:tie?"S":null,exchange_medium:tie?"P":null,known_before_nxt:tie?"yes":null,distance_m:dist,distance_class:same?1:3,log_distance_m:Math.log(1+dist),same_building:same,same_room:false,same_floor:same,same_discipline:same,same_status:true,common_presence_days:2,path_overlap_m:null,path_overlap_per_100m:null,path_overlap_class:null});
  }
  const tables={analytics_v2_persons:persons,analytics_v2_pairs:pairs,analytics_v2_presence:[],analytics_v2_routing_models:[{version:'synthetic-draft',status:'draft',source_ref:'Synthetic gateway model',source_date:'2026-01-01',limitations:['No scientific activation'],graph:{unit:'m',complete:false,atomic_segments:false,nodes:[{id:'E16',label:'Test entrance A',kind:'entrance',building:'16'},{id:'B16',label:'Test bridge A',kind:'bridge_end',building:'16'},{id:'B17',label:'Test bridge B',kind:'bridge_end',building:'17'},{id:'E17',label:'Test entrance B',kind:'entrance',building:'17'}],edges:[{id:'access-a',a:'E16',b:'B16',length_m:10,kind:'access',atomic:false},{id:'bridge',a:'B16',b:'B17',length_m:20,kind:'bridge',atomic:false},{id:'access-b',a:'B17',b:'E17',length_m:30,kind:'access',atomic:false}]}}],analytics_v2_places:persons.map(p=>({person_id:p.person_id,person_code:p.person_code,question_key:"C8_Buero",occurrence:1,source_question:"C8",place_key:"C8:Büro",place_label:"Büro"})),analytics_v2_distance_classes:[{dataset_date:"2026-12-09",q1_upper_m:45.25,q2_upper_m:490,q3_upper_m:530}],persons:[],interviews:[],edges:[],locations:[]};
  tables.analytics_v1_location_matrix=persons.map((p,i)=>({
    person_code:p.person_code,office_building:i?'16':'D',office_room:'00'+i,office_floor:i?'OG1':'UG1',
    printer_buildings:'16',printer_floors:'EG',kitchen_buildings:'',kitchen_floors:'',
    meeting_buildings:'16, 21',meeting_floors:'EG, OG1',aula:i?'Nein':'Ja',
    learning_building:'3',learning_floor:'EG',mensa_building:'11',mensa_floor:'EG',rz_building:'8',rz_floor:'UG',
    community_center:'Nein',other_places:'Druckzentrum, Senatssaal',other_buildings:'5, 5',other_floors:'UG, OG1'
  }));
  tables.analytics_v1_binary_location_matrix=tables.analytics_v1_location_matrix.map((r,i)=>({...r,
    arrival_known:i>0,arrival_codes:i?['10']:[],answer_flags:{
      C2_Drucker:true,C2_Kueche:false,C2_Meeting:true,C7_Aula:!i,C7_Lernzentrum:true,
      C7_Mensa:true,C7_RZ:true,C7_Sonstige:true,C7_Sonstige2:false}}));
  // V3 fixture is independently minimized exactly like the server projection.
  tables.analytics_v3_persons=persons.map((p,i)=>({...p,person_id:p.person_code,discipline:i<4?"Fachgruppe 05":"Fachgruppe 01",discipline_key:i<4?"Fachgruppe 05":"Fachgruppe 01",status_group:"Statusgruppe 01",room:"O"+String(i+1).padStart(4,"0")}));
  tables.analytics_v3_pairs=pairs.map(p=>({...p,person_a_id:p.person_a_code,person_b_id:p.person_b_code}));
  tables.analytics_v3_presence=[];
  tables.analytics_v3_places=tables.analytics_v2_places.map(p=>({...p,person_id:p.person_code,room:null,place_key:"L0001"}));
  tables.analytics_v1_sites_16=tables.analytics_v1_binary_location_matrix.map((r,i)=>({...r,
    site_sources:{direct:false,extra:null,visits:[
      {source_question:'C2',category:'Drucker',question_key:'C2_Drucker',occurrence:1,building:'16',floor:'EG'},
      ...['16','21'].map((building,j)=>({source_question:'C2',category:'Meeting',question_key:'C2_Meeting',occurrence:j+1,building,floor:j?'OG1':'EG'})),
      ...(i?[]:['C6_Raum_1','C6_Raum_2','C2_Sekretariat','C2_Sanitaer'].map((question_key,j)=>({
        question_key,source_question:question_key.slice(0,2),occurrence:1,
        category:j===2?'Sekretariat':j===3?'Sanitaer':'NXT_Raum',building:j===3?'17':'16',floor:'OG1'
      })))
    ]}}));
  tables.analytics_v3_distance_classes=tables.analytics_v2_distance_classes;
  const getSession=()=>localStorage.getItem(key)?{user,access_token:"test-only"}:null;
  window.__testRequests=[];
  window.supabase={createClient(){
    const listeners=new Set();
    const emit=(event,session)=>listeners.forEach(fn=>fn(event,session));
    window.addEventListener("storage",e=>{if(e.key===key)emit(e.newValue?"SIGNED_IN":"SIGNED_OUT",getSession());});
    return {
      auth:{
        async getSession(){return {data:{session:getSession()},error:null};},
        async getUser(){return {data:{user:getSession()?user:null},error:null};},
        onAuthStateChange(fn){listeners.add(fn);queueMicrotask(()=>fn("INITIAL_SESSION",getSession()));return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
        async signInWithPassword({email,password}){if(!email||!password)return {error:{message:"Invalid"}};localStorage.setItem(key,"active");emit("SIGNED_IN",getSession());return {data:{user,session:getSession()},error:null};},
        async signOut(){localStorage.removeItem(key);emit("SIGNED_OUT",null);return {error:null};}
      },
      from(name){
        window.__testRequests.push(name);
        let rows=name==="analytics_v1_sites_16"&&window.__testMissingSites?[]:name==="survey_members"?(getSession()?[{user_id:user.id,display_name:"Test Team",role:"admin",active:localStorage.getItem(key)==="active"}]:[]):(tables[name]||[]);
        const q={
          select(){return q;},
          eq(k,v){rows=rows.filter(r=>r[k]===v);return q;},
          order(){return q;},
          async maybeSingle(){return {data:rows[0]||null,error:null};},
          async range(a,b){return {data:rows.slice(a,b+1),count:rows.length,error:null};},
          async limit(n){return {data:rows.slice(0,n),error:null};}
        };return q;
      },
      channel(){const c={on(){return c;},subscribe(){return c;}};return c;},
      async removeChannel(){}
    };
  }};
}
const mock='('+mockSupabase.toString()+')();';
async function context(browser,mode){
  const c=await browser.newContext({viewport:{width:1440,height:950}});
  await c.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0',route=>route.fulfill({contentType:'application/javascript',body:mock}));
  await c.route('https://cdn.sheetjs.com/**',route=>route.fulfill({contentType:'application/javascript',body:'window.XLSX={};'}));
  if(mode)await c.addInitScript(m=>{try{if(!sessionStorage.getItem('mock-initialized')){localStorage.setItem('nxt-test-session',m);sessionStorage.setItem('mock-initialized','yes');}}catch(_){}},mode);
  return c;
}
async function text(page,sel,expected){
  await page.waitForFunction(([selector,value])=>document.querySelector(selector)?.textContent.trim()===value,[sel,expected],{timeout:10000});
}
async function ready(page){await page.locator('[data-kpi="K2"]').waitFor({timeout:15000});}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({headless:true,...(process.env.NXT_CHROMIUM?{executablePath:process.env.NXT_CHROMIUM}:{} )});
  try{
    const c=await context(browser),p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    await p.goto(base+route);
    await p.locator('#v2-login').waitFor();
    assert.equal(await p.locator('[data-kpi]').count(),0,'Unauthenticated view contains no KPI');
    assert.equal(await p.evaluate(()=>window.__testRequests.filter(x=>x.startsWith('analytics_v2')||x.startsWith('analytics_v3')).length),0,'No research requests before authorization');
    await p.locator('#v2-email').fill('test@example.invalid');
    await p.locator('#v2-password').fill('test-only');
    await p.locator('#v2-login button[type=submit]').click();
    await ready(p);
    if(V3){
      assert.ok(await p.evaluate(()=>window.__testRequests.includes('analytics_v3_persons')));
      assert.equal(await p.evaluate(()=>window.__testRequests.filter(x=>['analytics_v2_persons','analytics_v2_pairs','analytics_v2_presence','analytics_v2_places','analytics_v2_distance_classes'].includes(x)).length),0,'V3 cannot request original V2 person/room fields');
    }
    await text(p,'[data-kpi="N"]','8');
    await text(p,'[data-kpi="P"]','28');
    await text(p,'[data-kpi="K2"]','10');
    await text(p,'[data-kpi="K3"]','35,71 %');
    await text(p,'[data-kpi="K4"]','60,00 %');
    assert.equal(await p.locator('.v2-nav a').count(),7);
    await p.locator('[data-mode="explore"]').click();
    await p.locator('[data-multi="buildings"] summary').click();
    await p.locator('[data-multi="buildings"] label').filter({hasText:'Gebäude 16'}).locator('input').check();
    await text(p,'[data-kpi="N"]','4');
    await text(p,'[data-kpi="P"]','6');
    await text(p,'[data-kpi="K2"]','3');
    await text(p,'[data-kpi="K3"]','50,00 %');
    await p.locator('.v2-nav [data-route="social"]').click();
    await text(p,'#v2-heading','Social Network');
    assert.match(await p.locator('#v2-results').innerText(),/4 Personen/);
    await p.locator('[data-social-svg]').waitFor();
    if(V3){assert.equal(await p.locator('[data-social-node="P001"] [data-shape]').getAttribute('fill'),'#009E73');assert.equal(await p.locator('[data-social-node="P001"] [data-shape]').getAttribute('data-shape'),'circle');}
    assert.equal(await p.locator('[data-social-node]').count(),4,'Filtered graph population');
    assert.equal(await p.locator('[data-edge-key]').count(),3,'Undirected edges drawn once');
    await p.locator('[data-social-control="layout"]').selectOption('3d');
    assert.equal(await p.locator('[data-social-node]').count(),4);
    if(V3){
      const initial=await p.locator('[data-social-node="P001"]').getAttribute('transform');
      await p.locator('[data-social-control="spacing"]').evaluate(el=>{el.value='2';el.dispatchEvent(new Event('input',{bubbles:true}));});
      assert.notEqual(await p.locator('[data-social-node="P001"]').getAttribute('transform'),initial);
      assert.match(await p.locator('[data-spacing-value]').innerText(),/2×/);
      await p.locator('[data-social-action="fit"]').click();
    }
    await p.locator('[data-social-action="zoom-in"]').click();
    await p.locator('[data-social-action="fullscreen"]').click();
    await p.locator('.social-expanded[role="dialog"]').waitFor();
    if(V3){
      assert.ok(await p.evaluate(()=>{const r=document.querySelector('.social-expanded .social-viewport').getBoundingClientRect();return Math.abs(r.width-innerWidth)<3&&Math.abs(r.height-innerHeight)<3;}),'Immersive viewport fills screen');
      assert.equal(await p.locator('.social-expanded>.social-controls').isVisible(),false);
      assert.equal(await p.locator('[data-social-control="clusterBuildings"]').isVisible(),true);
      await p.locator('[data-social-action="toggle-tools"]').click();
      assert.equal(await p.locator('.social-expanded .v3-explorer-controls').isVisible(),false);
      await p.locator('[data-social-action="toggle-tools"]').click();
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.social-expanded').count(),0);
    await p.locator('[data-social-control="focus"]').selectOption(V3?'P001':'synthetic-0');
    assert.match(await p.locator('[data-social-focus]').innerText(),/P001/);
    if(V3){
      await p.waitForFunction(()=>{const el=document.querySelector('[data-social-node="P001"]');return el&&/^translate\(450(?:\.0+)? 280(?:\.0+)?\)$/.test(el.getAttribute('transform'));},{timeout:2000});
      await p.locator('[data-social-action="next-node"]').click();
      assert.match(await p.locator('[data-social-focus]').innerText(),/P002/);
      await p.locator('[data-social-action="back-node"]').click();
      assert.match(await p.locator('[data-social-focus]').innerText(),/P001/);
    }
    await p.locator('[data-social-control="ties"]').selectOption('unknown');
    assert.equal(await p.locator('[data-edge-key]').count(),1,'Unknown B3 remains an unweighted edge');
    await p.locator('[data-social-tab="matrix"]').click();
    await p.locator('[data-social-matrix="binary"]').waitFor();
    if(V3){await p.locator('[data-social-control="employeeGroup"]').selectOption('Statusgruppe 01');assert.equal(await p.locator('[data-social-matrix] tbody tr').count(),4);await p.locator('[data-social-action="matrix-fullscreen"]').click();await p.locator('.v3-matrix-expanded[role="dialog"]').waitFor();await p.keyboard.press('Escape');assert.equal(await p.locator('.v3-matrix-expanded').count(),0);}
    assert.equal(await p.locator('[data-social-matrix] td.present').count(),6,'Symmetric binary matrix counts each edge twice');
    await p.locator('[data-social-control="matrixMode"]').selectOption('weighted');
    assert.equal(await p.locator('[data-social-matrix] td.unknown').count(),2,'Missing frequency distinct from absence');
    await p.locator('[data-social-tab="metrics"]').click();
    await p.getByRole('heading',{name:'Betweenness · K16'}).waitFor();
    assert.match(await p.locator('[data-social-content]').innerText(),/keine personenbezogene Rangliste/);
    await p.locator('[data-social-tab="homophily"]').click();
    await p.getByRole('heading',{name:'E-I-Index · K10'}).waitFor();
    if(V3){assert.equal(await p.locator('[data-social-control="employeeGroup"]').inputValue(),'Statusgruppe 01');assert.ok(await p.locator('[data-metric-definition="K9"]').count()>0);await p.locator('[data-social-tab="glossary"]').click();await p.getByRole('heading',{name:'Kennzahlenlexikon',exact:true}).waitFor();assert.ok(await p.locator('.v3-glossary article').count()>=20);await p.locator('[data-social-tab="homophily"]').click();}
    assert.match(await p.locator('[data-social-content]').innerText(),/1\.000/);
    await p.locator('[data-social-tab="clusters"]').click();
    await p.getByRole('heading',{name:'Clusteranalyse · K18'}).waitFor();
    assert.match(await p.locator('[data-social-content]').innerText(),/R-Ergebnis ausstehend/);
    await p.locator('[data-social-tab="graph"]').click();
    await p.locator('[data-social-control="ties"]').selectOption('all');
    await p.locator('.v2-nav [data-route="overview"]').click();
    await text(p,'[data-kpi="N"]','4');
    await p.locator('[data-action="reset"]').first().click();
    await text(p,'[data-kpi="N"]','8');
    if(V3){
      await p.locator('.v2-nav [data-route="social"]').click();
      await p.locator('[data-social-svg]').waitFor();
      const consent=p.locator('[data-social-consent]');
      const excel=p.locator('[data-social-download="xlsx"]');
      assert.ok(await excel.isDisabled());
      await consent.check();
      const [book]=await Promise.all([p.waitForEvent('download',{timeout:10000}),excel.click()]);
      const xlsx=fs.readFileSync(await book.path());
      assert.equal(xlsx.readUInt32LE(0),0x04034b50);
      for(const token of ['Adjazenzmatrix','Gewichtete Adjazenzmatrix','Network Metrics','Kennzahlenlexikon','Homophilie','Clusteranalyse','outlineLevel="1"','state="frozen"','autoFilter','Nur für das vollständige Standardnetz verfügbar.'])assert.ok(xlsx.includes(token),token);
      assert.ok(!xlsx.includes('synthetic-'));
      const [socialFile]=await Promise.all([p.waitForEvent('download',{timeout:10000}),p.locator('[data-social-download="csv"]').click()]);
      const rows=fs.readFileSync(await socialFile.path(),'utf8').trim().split(/\r?\n/);
      assert.equal(rows.filter(x=>x.startsWith('"Adjazenzmatrix",')).length,64);
      assert.equal(rows.filter(x=>x.startsWith('"Adjazenzmatrix",')&&x.endsWith(',1,')).length,20);
      assert.ok(rows.some(x=>x.includes('"K3","Wert",0.357142857')));
      assert.ok(!rows.some(x=>x.includes('synthetic-')));
      await consent.uncheck();
      await p.locator('[data-social-control="layout"]').selectOption('force');
      const readEdges=()=>p.locator('[data-edge-key]').evaluateAll(els=>els.map(e=>e.dataset.edgeKey).sort());
      const originalEdges=await readEdges();
      assert.equal(originalEdges.length,10);
      await p.locator('[data-social-control="clusterBuildings"]').check();
      assert.equal(await p.locator('[data-social-building-cluster]').count(),2);
      assert.match(await p.locator('[data-social-building-cluster="16"]').textContent(),/Gebäude 16/);
      assert.match(await p.locator('[data-social-building-cluster="21"]').textContent(),/Gebäude 21/);
      assert.equal(await p.locator('[data-social-node]').count(),8);
      assert.deepEqual(await readEdges(),originalEdges,'Building grouping retains every edge');
      const separated=await p.evaluate(()=>{
        const coord=id=>Number(document.querySelector('[data-social-node="'+id+'"]').getAttribute('transform').match(/translate\(([^ ]+)/)[1]);
        const xs=Array.from({length:8},(_,i)=>coord('P'+String(i+1).padStart(3,'0')));
        return Math.min(...xs.slice(0,4))>Math.max(...xs.slice(4))||Math.max(...xs.slice(0,4))<Math.min(...xs.slice(4));
      });
      assert.equal(separated,true,'Distinct building clusters spatially separated in 2D');
      const nodeTransforms=()=>p.locator('[data-social-node]').evaluateAll(els=>els.map(e=>[e.dataset.socialNode,e.getAttribute('transform')]).sort((a,b)=>a[0].localeCompare(b[0])));
      const beforeHide=await nodeTransforms();
      const edgeToggle=p.locator('[data-social-control="hideEdges"]');
      assert.equal(await edgeToggle.isChecked(),false);
      await edgeToggle.check();
      assert.equal(await p.locator('[data-social-edges]').isVisible(),false);
      assert.match(await p.locator('[data-social-visible]').innerText(),/Alle Kanten ausgeblendet/);
      assert.equal(await p.locator('[data-social-node]').count(),8);
      assert.deepEqual(await nodeTransforms(),beforeHide,'Hiding edges does not move nodes');
      assert.deepEqual(await readEdges(),originalEdges,'Hiding edges does not remove analytical relationships');
      await edgeToggle.uncheck();
      assert.equal(await p.locator('[data-social-edges]').isVisible(),true);
      assert.deepEqual(await nodeTransforms(),beforeHide);
      await edgeToggle.check();
      await p.locator('[data-social-control="color"]').selectOption('discipline');
      assert.equal(await p.locator('[data-social-building-cluster]').count(),2,'Grouping is independent of node coloring');
      await p.locator('[data-social-control="color"]').selectOption('building');
      await p.locator('[data-social-control="layout"]').selectOption('3d');
      assert.equal(await p.locator('[data-social-control="clusterBuildings"]').isChecked(),true);
      assert.equal(await p.locator('[data-social-building-cluster]').count(),2);
      assert.deepEqual(await readEdges(),originalEdges);
      assert.equal(await p.locator('[data-social-edges]').isVisible(),false,'Hide edges persists in 3D');
      await p.locator('[data-social-control="hideEdges"]').uncheck();
      assert.equal(await p.locator('[data-social-edges]').isVisible(),true);
      await p.locator('[data-social-control="clusterBuildings"]').uncheck();
      assert.equal(await p.locator('[data-social-building-cluster]').count(),0);
      assert.deepEqual(await readEdges(),originalEdges);
      await p.locator('.v2-nav [data-route="overview"]').click();
      await text(p,'[data-kpi="K2"]','10');
    }
    await p.locator('[data-multi="topics"] summary').click();
    await p.locator('[data-multi="topics"] label').filter({hasText:'Forschung'}).locator('input').check();
    await text(p,'[data-kpi="P"]','28');
    await text(p,'[data-kpi="K2"]','6');
    await p.locator('[data-action="reset"]').first().click();
    await p.locator('[data-multi="ageGroups"] summary').click();
    await p.locator('[data-multi="ageGroups"] label').filter({hasText:V3?/^Altersgruppe 1$/:/^1$/}).locator('input').check();
    await p.getByRole('heading',{name:'Keine ausreichend große Auswertungsgruppe'}).waitFor();
    assert.equal(await p.locator('[data-kpi]').count(),0,'Small cohort suppressed');
    await p.locator('[data-mode="standard"]').click();
    await text(p,'[data-kpi="K2"]','10');
    await p.locator('[data-mode="robust"]').click();
    await text(p,'[data-kpi="K2"]','6');
    await text(p,'[data-kpi="P"]','28');
    await p.locator('#v2-preset').selectOption('no-sv');
    await text(p,'[data-kpi="K2"]','6');
    await p.locator('[data-mode="standard"]').click();
    await text(p,'[data-kpi="K2"]','10');
    await p.locator('.v2-nav [data-route="spatial"]').click();
    await text(p,'#v2-heading','Spatial Network');
    await p.locator('[data-spatial-map]').waitFor();
    assert.equal(await p.locator('[data-spatial-building]').count(),5);
    if(V3){assert.equal(await p.locator('[data-spatial-building="21"] [data-shape]').getAttribute('fill'),'#E69F00');assert.equal(await p.locator('[data-spatial-building="21"] [data-shape]').getAttribute('data-shape'),'triangle');}
    const beforeZoom=await p.locator('[data-spatial-map]').getAttribute('viewBox');
    await p.locator('[data-spatial-action="zoom-in"]').click();
    assert.notEqual(await p.locator('[data-spatial-map]').getAttribute('viewBox'),beforeZoom);
    await p.locator('[data-spatial-action="reset-map"]').click();
    assert.equal(await p.locator('[data-spatial-map]').getAttribute('viewBox'),beforeZoom);
    await p.locator('[data-spatial-building="16"]').click();
    await p.getByRole('heading',{name:'Gebäudedetails · 16'}).waitFor();
    if(V3){
      assert.equal(await p.locator('[data-spatial-site]').count(),11);
      await p.locator('[data-spatial-site="site-6"]').click();
      await p.getByRole('heading',{name:'Campus Route & Encounter Explorer'}).waitFor();
      assert.equal(await p.locator('[data-campus-site]').count(),11);
      assert.match(await p.locator('.v3-campus-detail').innerText(),/Nutzende \(C7\)/);
      assert.match(await p.locator('.v3-campus-detail').innerText(),/Wege gesperrt/);
      assert.equal(await p.locator('[data-campus-route]').count(),0);
      await p.locator('[data-campus-site="site-10"]').click();
      assert.match(await p.locator('.v3-campus-detail').innerText(),/Nicht punktgenau zuordenbar/);
      await p.locator('[data-campus-control="mode"]').selectOption('person');
      await p.locator('[data-campus-control="person"]').selectOption('P001');
      assert.match(await p.locator('.v3-campus-detail').innerText(),/P001/);
      await p.locator('[data-campus-control="mode"]').selectOption('group');
      await p.locator('[data-campus-control="groupValue"]').selectOption('16');
      assert.match(await p.locator('.v3-campus-detail').innerText(),/Gruppe · 16/);
      await p.locator('[data-campus-action="fullscreen"]').click();
      await p.locator('.v3-campus-expanded[role="dialog"]').waitFor();
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('.v3-campus-expanded').count(),0);
    }
    await p.locator('[data-spatial-tab="distance"]').click();
    await p.locator('[data-spatial-matrix]').waitFor();
    assert.equal(await p.locator('[data-spatial-matrix] td.known').count(),56);
    assert.equal(await p.locator('[data-spatial-matrix] td.diagonal').count(),8);
    await p.locator('[data-spatial-control="matrixSort"]').selectOption('building');
    assert.equal(await p.locator('[data-spatial-matrix] td.known').count(),56);
    await p.locator('[data-mode="explore"]').click();
    // Prior exploratory cohort is intentionally retained when leaving Standard mode.
    await p.getByRole('heading',{name:'Keine ausreichend große Auswertungsgruppe'}).waitFor();
    await p.locator('[data-action="reset"]').first().click();
    await p.waitForFunction(()=>document.querySelectorAll('[data-spatial-matrix] td.known').length===56);
    await p.locator('#v2-distanceMin').fill('100');
    await p.locator('#v2-distanceMin').press('Tab');
    await p.waitForFunction(()=>document.querySelectorAll('[data-spatial-matrix] td.excluded').length===24);
    assert.equal(await p.locator('[data-spatial-matrix] td.known').count(),32);
    await p.locator('[data-action="reset"]').first().click();
    await p.waitForFunction(()=>document.querySelectorAll('[data-spatial-matrix] td.known').length===56);
    await p.locator('[data-mode="standard"]').click();
    await p.locator('[data-spatial-tab="places"]').click();
    await p.locator('[data-spatial-control="placeQuestion"]').selectOption('C8');
    assert.match(await p.locator('[data-spatial-content]').innerText(),/Büro/);
    await p.locator('[data-spatial-tab="presence"]').click();
    await p.getByRole('heading',{name:'R8 · Gemeinsame Präsenztage'}).waitFor();
    assert.match(await p.locator('[data-spatial-content]').innerText(),/Montag/);
    await p.locator('[data-spatial-tab="routing"]').click();
    await p.locator('[data-spatial-route-result]').waitFor();
    assert.match(await p.locator('[data-spatial-route-result]').innerText(),/60,00 m/);
    assert.match(await p.locator('[data-spatial-content]').innerText(),/Nicht aktiviert/);
    await p.locator('[data-spatial-control="routeTo"]').selectOption('B17');
    assert.match(await p.locator('[data-spatial-route-result]').innerText(),/30,00 m/);
    await p.locator('.v2-nav [data-route="socio-spatial"]').click();
    await text(p,'#v2-heading','Socio-Spatial Analytics');
    await p.getByRole('heading',{name:'R4 · Austausch nach Distanz und Fach',exact:true}).waitFor();
    const r4=p.getByRole('region',{name:'R4 · Austausch nach Distanz und Fach',exact:true});
    const sameNear=r4.locator('tbody tr').filter({hasText:/Q1.*Fachgleich/});
    const externalFar=r4.locator('tbody tr').filter({hasText:/Q3.*Fachfremd/});
    assert.equal(await sameNear.locator('td').nth(0).innerText(),'12');
    assert.equal(await sameNear.locator('td').nth(1).innerText(),'6');
    assert.equal(await sameNear.locator('td').nth(2).innerText(),'50,00 %');
    assert.equal(await sameNear.locator('td').nth(4).innerText(),'–','Small missing B3 complement masked');
    assert.equal(await externalFar.locator('td').nth(0).innerText(),'16');
    assert.equal(await externalFar.locator('td').nth(2).innerText(),'25,00 %');
    await p.locator('[data-socio-control="metric"]').first().selectOption('b3Mean');
    assert.equal(await p.locator('[data-socio-control="metric"]').last().inputValue(),'b3Mean');
    await p.locator('[data-socio-tab="building"]').click();
    await p.getByRole('heading',{name:'K11 · Gebäude × Fach',exact:true}).waitFor();
    await p.locator('[data-socio-tab="presence"]').click();
    await p.getByRole('heading',{name:'Gemeinsame Präsenztage und Austausch',exact:true}).waitFor();
    await p.locator('[data-socio-tab="overlap"]').click();
    await p.locator('[data-socio-overlap="pending"]').waitFor();
    assert.equal(await p.locator('[data-socio-overlap="available"]').count(),0);
    await p.locator('[data-socio-tab="format"]').click();
    await p.locator('[data-socio-r6="distance"]').waitFor();
    const r6=p.getByRole('region',{name:'R6 · Distanzklassen',exact:true});
    const q3=r6.locator('tbody tr').filter({hasText:/^Q3/});
    assert.equal(await q3.locator('td').nth(1).innerText(),'4');
    assert.equal(await q3.locator('td').nth(2).innerText(),'100,00 %');
    await p.locator('.v2-nav [data-route="hypotheses"]').click();
    await text(p,'#v2-heading','Hypothesis Analysis');
    if(V3){
      const hp=p.locator('.hp');
      await hp.locator('.hp-stats').waitFor({timeout:10000});
      assert.ok(await p.locator('#v2-controls').isHidden());
      assert.match(await hp.locator('.hp-stats').innerText(),/4 \/ 27/);
      assert.match(await hp.innerText(),/H01a · M02/);
      assert.equal(await hp.locator('[data-hp-id]').count(),5);
      assert.equal(await hp.locator('figure').count(),2);
      assert.equal(await hp.locator('figure circle').count(),16);
      await hp.locator('[data-hp-id="H1b"]').click();
      assert.match(await hp.innerText(),/zweiseitig/i);
      await hp.locator('[data-hp-parts]').selectOption('5');
      assert.equal(await hp.locator('.hp-band').count(),5);
      await hp.locator('[data-hp-id="H2"]').click();
      assert.match(await hp.innerText(),/J × F/);
      await hp.locator('[data-hp-id="H3"]').click();
      assert.match(await hp.innerText(),/Alle 10 B1-Beziehungen/);
      assert.match(await hp.innerText(),/10 Paare · Ø/);
      await hp.locator('[data-hp-id="team"]').click();
      await hp.locator('details').filter({hasText:'H1a · Regelmäßiger Austausch'}).locator('summary').click();
      assert.ok(await hp.locator('[data-hp-note="H1adecision"]').isDisabled());
      assert.equal(await hp.locator('[data-hp-note="H3decision"]').count(),0);
      await hp.locator('[data-hp-note="H1avisual"]').fill('Matrix <B3> & Prüfung');
      await hp.locator('[data-hp-id="H1b"]').click();
      await hp.locator('[data-hp-action="model"]').click();
    }else{
    await p.getByRole('heading',{name:'Funktionale Wegeüberschneidung',exact:true}).waitFor();
    await p.locator('[data-socio-overlap="pending"]').waitFor();
    await p.locator('[data-socio-tab="h02"]').click();
    await p.getByRole('heading',{name:'Deskriptiver Gebäudekontrast',exact:true}).waitFor();
    assert.match(await p.locator('[data-socio-content]').innerText(),/Nicht alle vier Vergleichszellen/);
    await p.locator('[data-socio-tab="h03"]').click();
    await p.getByRole('heading',{name:'Spontaner gegenüber geplantem Austausch',exact:true}).waitFor();
    assert.match(await p.locator('[data-socio-content]').innerText(),/Keine inferenzielle Hypothesenentscheidung/);
    await p.locator('[data-mode="explore"]').click();
    await p.locator('[data-action="reset"]').first().click();
    await p.locator('[data-multi="topics"] summary').click();
    await p.locator('[data-multi="topics"] label').filter({hasText:'Forschung'}).locator('input').check();
    await p.locator('[data-socio-tab="h02"]').click();
    assert.equal(await externalFar.locator('td').nth(0).innerText(),'16');
    assert.equal(await externalFar.locator('td').nth(1).innerText(),'0','Exchange filter preserves denominator');
    assert.equal(await externalFar.locator('td').nth(2).innerText(),'0,00 %');
    await p.locator('[data-action="reset"]').first().click();
    await p.locator('[data-multi="exchangeModes"] summary').click();
    await p.locator('[data-multi="exchangeModes"] label').filter({hasText:'Geplant'}).locator('input').check();
    await p.locator('[data-socio-tab="h03"]').click();
    assert.match(await p.locator('[data-socio-content]').innerText(),/Aktiver B4-Filter/i);
    assert.match(await p.locator('.v2-scope').innerText(),/28 zulässige Paare/);
    await p.locator('[data-action="reset"]').first().click();
    await p.locator('[data-mode="standard"]').click();
    await p.locator('.v2-nav [data-route="models"]').click();
    }
    await text(p,'#v2-heading','Statistical Models');
    if(V3)await p.locator('.hp-archive>summary').click();
    await p.getByRole('heading',{name:'Modellgrundlage',exact:true}).waitFor();
    if(V3){
      const lab=p.locator('.er-lab');
      await lab.waitFor({timeout:5000});
      assert.equal(await lab.locator('.er-library button').count(),6);
      assert.match(await lab.locator('#er-code').inputValue(),/edgecov\(J\)/);
      assert.equal(await p.locator('iframe[title="R Statistik"]').count(),0);
      assert.ok(await lab.locator('[data-er="xlsx"]').isDisabled());
      const workbookDownload=async (action,name,upload)=>{
        const [file]=await Promise.all([p.waitForEvent('download',{timeout:10000}),upload?
          lab.locator('[data-er-archive]').setInputFiles(upload):lab.locator('[data-er="'+action+'"]').click()]);
        assert.match(file.suggestedFilename(),new RegExp('^NXT_'+name+'_[0-9a-f]{12}\\.xlsx$'));
        const bytes=fs.readFileSync(await file.path());
        assert.equal(bytes.readUInt32LE(0),0x04034b50);
        assert.ok(!bytes.includes('synthetic-')&&!bytes.includes('matrix(c('));
        assert.ok(bytes.includes('xl/charts/chart1.xml')&&bytes.includes('xl/styles.xml'));
        if(process.env.CI)console.log(require('node:child_process').execFileSync('python3',[path.join(__dirname,'check-ergm-xlsx.py')],{input:bytes}).toString());
        return bytes;
      };
      await lab.locator('[data-er="inspect"]').click();
      await lab.getByText('Daten geprüft.',{exact:false}).waitFor({timeout:8000});
      assert.match(await lab.locator('.er-stats').innerText(),/8 \/ 8/);
      await lab.locator('[data-er="analysis"]').click();
      await lab.locator('.na-report').waitFor({timeout:15000});
      assert.equal(await lab.locator('.na-effect').count(),6);
      assert.equal(await lab.locator('[aria-label="MRQAP-Ergebnisse"] tbody tr').count(),2);
      assert.match(await lab.locator('.na-report').innerText(),/M08/);
      assert.match(await lab.locator('.er-stats').innerText(),/27 \/ 28/);
      const [inputFile]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="script"]').click()]);
      const dataScript=fs.readFileSync(await inputFile.path(),'utf8');
      assert.match(dataScript,/^Y <- matrix\(c\([^)]*NA/m);
      assert.match(dataScript,/edgecov\(L\)/);
      assert.equal(await p.locator('iframe[title="R Statistik"]').count(),0);
      const [compareFile]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="csv"]').click()]);
      assert.match(fs.readFileSync(await compareFile.path(),'utf8'),/M06;JF;/);
      await lab.locator('[data-er-scope]').selectOption('M07');
      const freqBook=await workbookDownload('xlsx','M07');
      assert.ok(freqBook.includes('B3 Häufigkeit')&&!freqBook.includes('M08 Austauschform'));
      await lab.locator('[data-er-scope]').selectOption('M08');
      const b4Book=await workbookDownload('xlsx','M08');
      assert.ok(b4Book.includes('M08 Austauschform')&&!b4Book.includes('M07 Rangdiagnostik'));
      await lab.locator('[data-er-scope]').selectOption('all');
      await lab.locator('[data-id="M06"]').click();
      assert.match(await lab.locator('#er-code').inputValue(),/edgecov\(JF\)/);
      assert.match(await lab.locator('#er-code').inputValue(),/gwdegree\(3,/);
      await lab.getByText('Schätzprobleme eingrenzen',{exact:true}).click();
      await lab.locator('[data-er="calibrated"]').click();
      assert.match(await lab.locator('#er-code').inputValue(),/gwesp\(0\.75/);
      await lab.locator('[data-er="reset"]').click();
      assert.match(await lab.locator('#er-code').inputValue(),/gwdegree\(3,/);
      await lab.locator('#er-code').fill('net ~ edges + unknown(1)');
      await lab.locator('[data-er="run"]').click();
      await lab.locator('.er-status').getByText(/Zulässig/).waitFor({timeout:4000});
      assert.equal(await p.locator('iframe[title="R Statistik"]').count(),0);
      await lab.locator('[data-er="reset"]').click();
      // Exercise UI/result handling offline. Actual WebR is tested separately.
      await p.evaluate(()=>{
        window.NXTRuntime={create(progress){return {close(){},async run(code){
          if(!code.includes('set.seed(')||!code.includes('matrix(c('))throw Error('Missing numeric model input');
          progress('Modell wird geschätzt und geprüft');
          if(code.includes('edgecov(JF)'))throw Error('Unconstrained MCMC sampling did not mix at all. Testdiagnose');
          return {observed:27,edges:4,missing:1,terms:[{term:'edgecov.J',beta:0.3,se:0.1,low:0.104,high:0.496,p:0.003,odds:1.35}],
            gof:[{measure:'Kanten',observed:10,mean:11,low:5,high:17}],packages:{ergm:'synthetic'},
            warnings:[],seed:Number(code.match(/set.seed\((\d+)\)/)[1]),version:'synthetic',AIC:30,BIC:31,logLik:-14};
        }}}};
      });
      await lab.locator('[data-er="run"]').click();
      await lab.getByText('R-Fehlerdetails',{exact:true}).waitFor({timeout:8000});
      await lab.getByText('R-Fehlerdetails',{exact:true}).click();
      assert.match(await lab.locator('details[open] pre').innerText(),/Testdiagnose/);
      const [failureLog]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="save"]').click()]);
      const failed=JSON.parse(fs.readFileSync(await failureLog.path(),'utf8'));
      assert.match(failed.errorDetails.M06,/Testdiagnose/);
      assert.match(failed.attempts.at(-1).formula,/edgecov\(JF\)/);
      assert.equal(failed.attempts.at(-1).status,'error');
      assert.equal(failed.comparisonRun.rows.length,6);
      assert.equal(failed.comparisonRun.hash,failed.input);
      await lab.locator('[data-id="M02"]').click();
      await lab.locator('[data-er="run"]').click();
      await lab.locator('[data-er-scale]').waitFor({timeout:5000});
      await lab.locator('[data-er-scale]').selectOption('odds');
      assert.match(await lab.locator('.er-plot').innerText(),/Odds Ratio/);
      await lab.locator('[data-er="compare"]').click();
      assert.match(await lab.locator('.er-detail table').innerText(),/30,00/);
      await lab.locator('[data-id="M05"]').click();
      await lab.getByText('Schätzprobleme eingrenzen',{exact:true}).click();
      await lab.locator('[data-er="calibrate"]').click();
      await lab.getByText('11 von 11 Stufen berechnet',{exact:false}).waitFor({timeout:15000});
      assert.equal(await lab.locator('[aria-label="Stufenprüfung"] tbody tr').count(),11);
      const [calLog]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="save"]').click()]);
      const stage=JSON.parse(fs.readFileSync(await calLog.path(),'utf8'));
      assert.equal(Object.keys(stage.calibrations.M05).length,11);
      assert.equal(stage.calibrations.M05.original.formula,stage.calibrations.M05['original-repeat'].formula);
      assert.notEqual(stage.calibrations.M05.original.seed,stage.calibrations.M05['original-repeat'].seed);
      assert.ok(!stage.runs.some(r=>r.id==='M05'),'Calibration must not overwrite hypothesis runs');
      await lab.locator('[data-er="editor"]').click();
      assert.match(await lab.locator('#er-code').inputValue(),/gwdegree\(3,/);
      await lab.locator('[data-er="full"]').click();
      await lab.getByText('Schnellanalyse beendet. R · 5 von 6',{exact:false}).waitFor({timeout:15000});
      const [fullFile]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="save"]').click()]);
      const full=JSON.parse(fs.readFileSync(await fullFile.path(),'utf8'));
      assert.equal(full.missing,1);assert.equal(full.observed,27);assert.equal(full.runs.length,5);
      assert.equal(full.comparisonRun.known,27);
      const fullBook=await workbookDownload('xlsx','Gesamtbericht');
      for(const token of ['Koeffizienten','Modellgüte','Schnellanalyse','M07 Rangdiagnostik','M08 Austauschform','Stufenprüfung','Testdiagnose','Robustheit','<v>0.003</v>'])assert.ok(fullBook.includes(token),token);
      assert.ok(fullBook.includes('<c:errBars>')&&fullBook.includes('Seedvergleich'));
      const justFive=await workbookDownload('single','M05');
      assert.ok(justFive.includes('Koeffizienten')&&!justFive.includes('M08 Austauschform')&&!justFive.includes('Testdiagnose'));
      // Exercise the new one-click validation in the same authenticated fixture.
      // Fake R only; the separate real-WebR and native-R jobs are not substituted.
      await lab.locator('[data-id="M01"]').click();
      await lab.locator('[data-er="validation"]').click();
      const validation=lab.locator('.er-validation');
      await p.evaluate(()=>{window.__testMissingSites=true;window.__testRequests=[];});
      await validation.locator('[data-val-complement]').uncheck();
      await validation.locator('[data-val-quick]').check();
      await p.evaluate(()=>{
        window.NXTRuntime={create(progress){return {close(){},async run(code){
          progress('Modell wird geschätzt und geprüft');
          const cells=code.match(/^Y <- matrix\(c\(([\s\S]*?)\), nrow=/m)[1].split(',').map(s=>s.trim());
          const missing=cells.filter(x=>x==='NA').length/2,edges=cells.filter(x=>x==='1').length/2;
          const seed=Number(code.match(/set.seed\((\d+)\)/)[1]);
          return {observed:28-missing,missing,edges,terms:[{term:'edges',beta:-1,se:.2,p:.01,low:-1.4,high:-.6}],
            covariance:{terms:['edges'],matrix:[[.04]],psd:true,minEigen:.04},
            gof_full:{simulations:100,summary:[{measure:'Grad 0',observed:2,mean:2,low:0,high:4}],measures:['Grad 0'],values:Array.from({length:100},()=>[2]),full_edges:Array(100).fill(2)},
            chains_full:{sample:{status:'not-applicable',chains:[]},sample_obs:{status:'not-applicable',chains:[]}},
            diagnostic_errors:[],seed,start_profile:'default',diagnostics_version:'NXT-ERGM-DIAGNOSTICS-1.0.0',version:'NXT-B3-1.6.2'};
        }}}};
      });
      await validation.locator('[data-val="plan"]').click();
      await validation.locator('[data-val="resume"]').waitFor({timeout:8000});
      assert.match(await validation.innerText(),/M01-reference/);
      assert.match(await validation.innerText(),/M01-and/);
      await validation.locator('[data-val="resume"]').click();
      await validation.getByText('Prüfung vollständig berechnet',{exact:false}).waitFor({timeout:15000});
      assert.equal(await p.evaluate(()=>window.__testRequests.filter(x=>x==='analytics_v1_sites_16').length),0,'M01 must not fetch unavailable private sites');
      assert.match(await validation.innerText(),/Berechnet · prüfen/);
      const [validationFile]=await Promise.all([p.waitForEvent('download'),validation.locator('[data-val="json"]').click()]);
      const validationBytes=fs.readFileSync(await validationFile.path());
      const checkpoint=JSON.parse(validationBytes);
      assert.ok(checkpoint.jobs.some(j=>j.status==='computed'));
      assert.ok(!validationBytes.includes('P001')&&!checkpoint.payloads);
      const [validationExcel]=await Promise.all([p.waitForEvent('download'),validation.locator('[data-val="xlsx"]').click()]);
      const validationXlsx=fs.readFileSync(await validationExcel.path());assert.equal(validationXlsx.readUInt32LE(0),0x04034b50);
      await validation.locator('[data-val-file]').setInputFiles({name:'checkpoint.json',mimeType:'application/json',buffer:validationBytes});
      await validation.getByText('Checkpoint geprüft',{exact:false}).waitFor({timeout:8000});
      // Test every selection with missing locations; the real model data must not be fabricated.
      for(const id of ['M03','M02','M04','M05','M06','all']){
        await p.evaluate(()=>window.__testRequests=[]);
        await validation.locator('[data-val-select]').selectOption(id);
        if(id==='all')await validation.locator('[data-val-complement]').uncheck();
        await validation.locator('[data-val="plan"]').click();
        await validation.getByText('Prüfmanifest erstellt.',{exact:false}).waitFor({timeout:10000});
        const body=await validation.innerText();
        assert.match(body,new RegExp((id==='all'?'M01':id)+'-reference'));
        const requests=await p.evaluate(()=>window.__testRequests.filter(x=>x==='analytics_v1_sites_16').length);
        if(id==='M03'){assert.equal(requests,0);assert.doesNotMatch(body,/Ortsmatrix nicht vollständig/);}
        else{assert.ok(requests>0);assert.match(body,/Ortsmatrix nicht vollständig/);}
      }
      await p.evaluate(()=>window.__testMissingSites=false);
      await validation.locator('[data-val-select]').selectOption('M02');
      await validation.locator('[data-val="plan"]').click();
      await validation.getByText('Prüfmanifest erstellt.',{exact:false}).waitFor({timeout:10000});
      assert.doesNotMatch(await validation.innerText(),/Ortsmatrix nicht vollständig/);
      await p.setViewportSize({width:390,height:844});
      await validation.locator('[data-val-select]').focus();assert.equal(await validation.locator('[data-val-select]').evaluate(x=>document.activeElement===x),true);
      assert.equal(await validation.evaluate(x=>x.scrollWidth<=x.clientWidth+3),true);
      await p.setViewportSize({width:1440,height:900});
      // Test-only screenshots, opt-in and synthetic.
      if(process.env.NXT_VALIDATION_SCREENSHOT)await validation.screenshot({path:process.env.NXT_VALIDATION_SCREENSHOT});
      await lab.locator('[data-id="M05"]').click();
      await lab.locator('[data-er="editor"]').click();
      const [unchangedLog]=await Promise.all([p.waitForEvent('download'),lab.locator('[data-er="save"]').click()]);
      assert.deepEqual(JSON.parse(fs.readFileSync(await unchangedLog.path(),'utf8')).runs,full.runs);
      const pathEngine=require('../js/hypothesis-path.js');
      assert.equal(pathEngine.compatible(full,full,full.input),true);
      assert.equal(pathEngine.compatible(full,{...full,missing:0},full.input),false);
      assert.equal(pathEngine.compatible(full,full,'b'.repeat(64)),false);
      assert.equal(pathEngine.ratio(2,30),null);
      assert.equal(pathEngine.ratio(28,30),null);
      const ends=pathEngine.bands({obs:[0,1].flatMap(J=>Array.from({length:6},(_,i)=>({J,Y:i%2})))},'H1a',4);
      assert.equal(ends[0].groups[0].value,.5);
      assert.equal(ends.at(-1).groups[0].value,.5);
      assert.equal(pathEngine.estimates(full,'H2').at(-1).key,'edgecov.JF');
      assert.equal(pathEngine.estimates(full,'H1b').at(-1).key,'edgecov.J');
      const changedModel=JSON.parse(JSON.stringify(full));
      changedModel.runs.find(a=>a.id==='M02').formula='net ~ edges';
      assert.match(pathEngine.estimates(changedModel,'H1a')[0].reason,/Eigene Formel/);
      const upload=obj=>({name:'run.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
      await lab.locator('[data-er-archive]').setInputFiles(upload({...full,version:'old'}));
      await lab.locator('[data-er-feedback]').filter({hasText:'vollständiges JSON'}).waitFor({timeout:8000});
      const foreign=JSON.parse(JSON.stringify(full).replaceAll(full.input,'a'.repeat(64)));
      await lab.locator('[data-er-archive]').setInputFiles(upload(foreign));
      await lab.locator('[data-er-feedback]').filter({hasText:'anderen Datenstand'}).waitFor({timeout:8000});
      const converted=await workbookDownload('archive','Gesamtbericht',upload(full));
      assert.ok(converted.includes('Gespeichertes Protokoll')&&converted.includes('Koeffizienten'));
      await p.locator('.v2-nav [data-route="hypotheses"]').click();
      const hp=p.locator('.hp');
      await hp.locator('.hp-stats').waitFor({timeout:10000});
      await hp.locator('[data-hp-id="H2"]').click();
      assert.match(await hp.innerText(),/Schätzung fehlgeschlagen/);
      await hp.locator('[data-hp-id="H1a"]').click();
      assert.match(await hp.innerText(),/1,030/);
      await hp.locator('[data-hp-id="team"]').click();
      assert.equal(await hp.locator('[data-hp-note="H1avisual"]').inputValue(),'Matrix <B3> & Prüfung');
      const [sheet]=await Promise.all([p.waitForEvent('download',{timeout:10000}),hp.locator('[data-hp-action="export"]').first().click()]);
      const data=fs.readFileSync(await sheet.path());
      assert.match(sheet.suggestedFilename(),/^NXT_Hypothesen_/);
      assert.ok(data.includes('Matrix &lt;B3&gt; &amp; Prüfung')&&!data.includes('synthetic-'));
      await hp.locator('[data-hp-id="H2"]').click();
      await hp.locator('[data-hp-file]').setInputFiles(upload(foreign));
      await hp.locator('[data-hp-feedback]').filter({hasText:'Import abgelehnt'}).waitFor({timeout:8000});
      await hp.locator('[data-hp-file]').setInputFiles(upload(full));
      await hp.locator('.hp-source').filter({hasText:'Gespeichertes Protokoll'}).waitFor({timeout:8000});
      await p.locator('.v2-nav [data-route="models"]').click();
      await p.locator('.hp-archive>summary').click();
      await p.setViewportSize({width:390,height:844});
      assert.ok(await lab.evaluate(node=>node.scrollWidth<=node.clientWidth+2),'Mobile ERGM width');
      await p.setViewportSize({width:1440,height:950});
    }
    if(V3){assert.match(await p.locator('[data-science-gates]').innerText(),/Vollständig validierte R3-Paarwerte\s+Ausstehend/);assert.match(await p.locator('[data-science-gates]').innerText(),/Nicht ausreichend besetzt/);}
    assert.match(await p.locator('[data-model-content]').innerText(),/Vollständiges H01-Modell\s+Gesperrt/);
    await p.locator('[data-model-tab="ergm"]').click();
    assert.match(await p.locator('[data-model-content]').innerText(),/Keine zum aktuellen Datenstand passende/);
    await p.locator('[data-model-tab="mrqap"]').click();
    await p.getByRole('heading',{name:'MRQAP · Kontrollmodell',exact:true}).waitFor();
    await p.locator('[data-model-tab="gof"]').click();
    await p.getByRole('heading',{name:'Modellgüte · ERGM',exact:true}).waitFor();
    await p.locator('[data-model-tab="robust"]').click();
    await p.getByRole('heading',{name:'Robustheitsvergleich',exact:true}).waitFor();
    await p.locator('[data-model-tab="import"]').click();
    await p.locator('[data-model-file]:not([disabled])').waitFor();
    // Independently derive a matching aggregate *blocked* result from synthetic fixture.
    const result=await p.evaluate(async()=>{
      const engine=window.NXTAnalyticsV2,models=window.NXTAnalyticsModels,cfg=window.NXT_CONFIG;
      const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY);
      const data=await engine.load(db);data.routing=await window.NXTAnalyticsSpatial.loadModels(db);
      const source=models.input(data,engine),hash=await models.fingerprint(source),n=models.completeIndices(source).length;
      return {schema_version:'nxt-ap06-result-v1',method_version:'ap06-v1',input_sha256:hash,scope:'distance_only',seed:20261209,persons:n,source_persons:source.person_codes.length,excluded_persons:source.person_codes.length-n,distance_basis:source.distance_basis,presence_policy:'included',presence_correlation:null,review_required:true,packages:{R:'synthetic',ergm:'synthetic',sna:'synthetic',network:'synthetic',igraph:'synthetic',coda:'synthetic'},runs:['main','and','no-sv'].map(variant=>({variant,status:'blocked',edges:models.supportContext(source,variant).edges,possible_pairs:n*(n-1)/2,ergm:null,mrqap:null,gof:null,conditional_effects:null,diagnostics:{code:'insufficient_support',min_ess:null,warnings:0,aic:null,bic:null,h02_support:models.supportContext(source,variant).h02Support}}))};
    });
    const importFile=async obj=>p.locator('[data-model-file]').setInputFiles({name:'synthetic-result.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
    await importFile({...result,input_sha256:'0'.repeat(64)});
    await p.waitForFunction(()=>document.querySelector('[data-model-feedback]')?.textContent.includes('Import abgelehnt'));
    await importFile(result);
    await p.waitForFunction(()=>document.querySelector('[data-model-feedback]')?.textContent.includes('Passender Ergebnisstand geladen'));
    await p.locator('[data-model-tab="ergm"]').click();
    assert.match(await p.locator('[data-model-content]').innerText(),/Voraussetzungen nicht erfüllt/);
    await p.locator('[data-mode="explore"]').click();
    assert.match(await p.locator('#v2-results').innerText(),/Globale explorative Filter verändern keine importierten R-Modelle/);
    await p.waitForFunction(()=>document.querySelector('[data-model-content]')?.textContent.includes('Importierte Ergebnisdatei'));
    await p.locator('[data-mode="standard"]').click();
    await p.locator('[data-model-tab="import"]').click();
    await p.locator('[data-model-clear]:not([disabled])').waitFor();
    await p.locator('[data-model-clear]').click();
    assert.match(await p.locator('[data-model-feedback]').innerText(),/Ergebnis entfernt/);
    await p.locator('.v2-nav [data-route="quality"]').click();
    await text(p,'#v2-heading','Data Quality & Export');
    await p.getByRole('heading',{name:'Strukturelle Datenvalidierung',exact:true}).waitFor();
    assert.match(await p.locator('[data-quality-content]').innerText(),/Strukturelle Prüfungen bestanden/);
    if(V3){assert.match(await p.locator('[data-v3-review]').innerText(),/Pseudonyme eindeutig\s+Bestanden/);assert.match(await p.locator('[data-v3-review]').innerText(),/Fachliche Abnahme · Henner \+ Geo/);}
    await p.locator('[data-quality-tab="privacy"]').click();
    assert.match(await p.locator('[data-quality-content]').innerText(),/Pseudonymisierte Daten sind keine anonymen Daten/);
    await p.locator('[data-quality-tab="export"]').click();
    assert.equal(await p.locator('[data-export-id="models"]').isDisabled(),true);
    await p.locator('[data-export-consent]').check();
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('[data-export-id="models"]').click()]);
    assert.equal(download.suggestedFilename(),'NXT_AP06_models_input.json');
    const downloaded=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    assert.equal(downloaded.person_codes.length,8);
    assert.equal(downloaded.distance_basis,'imported_office_matrix');
    assert.equal(downloaded.path_overlap_per_100m,null);
    assert.ok(downloaded.attributes.every(x=>/^F[0-9]+$/.test(x.discipline_key)&&/^B[0-9]+$/.test(x.building)&&!('room' in x)));
    assert.ok(!JSON.stringify(downloaded).includes('synthetic-'));
    const bytes=fs.readFileSync(await download.path());
    assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),result.input_sha256);
    await p.locator('[data-export-id="pairs"]:not([disabled])').waitFor();
    const [csvDownload]=await Promise.all([p.waitForEvent('download'),p.locator('[data-export-id="pairs"]').click()]);
    assert.equal(csvDownload.suggestedFilename(),'NXT_dyads.csv');
    const pairCsv=fs.readFileSync(await csvDownload.path(),'utf8');
    assert.equal(pairCsv.trimEnd().split(/\r?\n/).length,29);
    assert.ok(!pairCsv.includes('synthetic-'));
    await p.locator('[data-export-id="manifest"]:not([disabled])').waitFor();
    const [manifestDownload]=await Promise.all([p.waitForEvent('download'),p.locator('[data-export-id="manifest"]').click()]);
    const manifest=JSON.parse(fs.readFileSync(await manifestDownload.path(),'utf8'));
    assert.equal(manifest.files.find(x=>x.name===download.suggestedFilename()).sha256,result.input_sha256);
    await p.locator('[data-export-id="models"]:not([disabled])').waitFor();
    // Revocation in same tab, without auth-event notification, must fail closed on click.
    await p.evaluate(()=>localStorage.setItem('nxt-test-session','inactive'));
    await p.locator('[data-export-id="models"]').click();
    await p.getByRole('heading',{name:'Kein Zugriff'}).waitFor();
    assert.equal(await p.locator('[data-export-id]').count(),0);
    await p.evaluate(()=>localStorage.setItem('nxt-test-session','active'));
    await p.locator('[data-action="refresh"]').click();
    await p.locator('[data-quality]').waitFor();
    await p.locator('.v2-nav [data-route="overview"]').click();await ready(p);
    await p.setViewportSize({width:390,height:844});
    await p.locator('.v2-nav [data-route="social"]').click();
    await p.locator('[data-social-tab="matrix"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile adjacency matrix must stay inside its scrolling region');
    await p.locator('[data-social-tab="graph"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile network graph must not overflow');
    await p.locator('.v2-nav [data-route="spatial"]').click();
    await p.locator('[data-spatial-tab="distance"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile spatial matrix stays in scrolling region');
    await p.locator('[data-spatial-tab="campus"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile campus map must not overflow');
    if(V3){await p.locator('[data-spatial-tab="explorer"]').click();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile Campus Explorer must not overflow');}
    await p.locator('.v2-nav [data-route="socio-spatial"]').click();
    await p.locator('[data-socio-tab="distance"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile socio-spatial charts must not overflow');
    await p.locator('.v2-nav [data-route="hypotheses"]').click();
    if(V3){
      const hp=p.locator('.hp');
      await hp.locator('.hp-stats').waitFor({timeout:10000});
      await hp.locator('[data-hp-id="H2"]').click();
    }else await p.locator('[data-socio-tab="h02"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile hypothesis tables must stay in scroll region');
    await p.locator('.v2-nav [data-route="models"]').click();
    if(V3)await p.locator('.hp-archive>summary').click();
    await p.locator('[data-model-tab="readiness"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile model page must not overflow');
    await p.locator('.v2-nav [data-route="quality"]').click();
    await p.locator('[data-quality-tab="export"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile export cards must not overflow');
    await p.locator('.v2-nav [data-route="overview"]').click();
    await ready(p);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile page must not overflow horizontally');
    await p.locator('[data-mode="explore"]').click();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Mobile filter layout must not overflow');
    assert.equal(await p.locator('#v2-overlapClasses').isDisabled(),true);
    await p.setViewportSize({width:1440,height:950});
    await p.locator('[data-mode="standard"]').click();
    // Existing V1 boots using the same synthetic session; link opens V2 in a new tab.
    const v1=await c.newPage();await v1.goto(base);
    const link=v1.locator('a[href="./'+route+'"]');
    await link.waitFor({timeout:15000});
    assert.equal(await link.getAttribute('target'),'_blank');
    const popupPromise=v1.waitForEvent('popup');await link.click();
    const popup=await popupPromise;await ready(popup);await text(popup,'[data-kpi="K2"]','10');
    assert.ok(popup.url().includes('/'+route));
    // Exercise both V1 downloads with synthetic C2 and C7 data.
    await v1.locator('.sidebar [data-route="export"]').click();
    for(const format of ['xlsx','tsv']){
      const [matrixFile]=await Promise.all([v1.waitForEvent('download',{timeout:10000}),
        v1.locator('[data-action="export-matrix"][data-format="'+format+'"]').click()]);
      assert.ok(matrixFile.suggestedFilename().endsWith('.'+format));
      const contents=fs.readFileSync(await matrixFile.path());
      if(format==='xlsx'){
        assert.equal(contents.readUInt32LE(0),0x04034b50);
        for(const token of ['Gebäude und Treffpunkte','A1:AA9','Prüfbedarf','Quellennachweis','Sonstige Etage','UG1','Druckzentrum, Senatssaal','state="frozen"'])assert.ok(contents.includes(token),token);
      }else{
        const records=contents.toString('utf8').trimEnd().split('\r\n').map(line=>line.split('\t'));
        assert.equal(records.length,9);
        assert.ok(records.every(row=>row.length===27));
        assert.deepEqual(records[1].slice(21,24),['17 OG1','16 OG1','16 OG1']);
        assert.equal(records[1][26].split(', ').filter(k=>k==='16 OG1').length,1);
        assert.deepEqual(records[1].slice(1,4),['D','000','UG1']);
        assert.deepEqual(records[1].slice(17,21),['Nein','Druckzentrum, Senatssaal','5, 5','UG, OG2']);
      }
    }
    const [reviewFile]=await Promise.all([v1.waitForEvent('download',{timeout:10000}),
      v1.locator('[data-action="export-matrix"][data-format="html"]').click()]);
    const reviewPage=await c.newPage();
    await reviewPage.setContent(fs.readFileSync(await reviewFile.path(),'utf8'));
    assert.equal(await reviewPage.locator('#result tr').count(),9);
    await reviewPage.getByRole('button',{name:'P001 16 OG1 · Quellen'}).click();
    assert.match(await reviewPage.locator('#hint').innerText(),/C6_Raum_1.*C6_Raum_2/);
    await reviewPage.locator('#view').selectOption('open');
    await reviewPage.locator('#result select').first().selectOption({label:'Parkplatz Mitte'});
    assert.match(await reviewPage.locator('#stats').innerText(),/0 offene/);
    await reviewPage.close();
    const [binFile]=await Promise.all([v1.waitForEvent('download',{timeout:10000}),
      v1.locator('[data-action="export-binary-matrix"][data-format="csv"]').click()]);
    const [hdr,first]=fs.readFileSync(await binFile.path(),'utf8').trim().split(/\r?\n/).map(x=>x.split(','));
    for(const k of ['16 OG1','17 OG1'])assert.equal(first[hdr.indexOf('"'+k+'"')],'"1"');
    for(const format of ['xlsx','csv']){
      const [file]=await Promise.all([v1.waitForEvent('download',{timeout:10000}),
        v1.locator('[data-action="export-jaccard"][data-format="'+format+'"]').click()]);
      assert.match(file.suggestedFilename(),/^NXT_Jaccard_A_/);
      const bytes=fs.readFileSync(await file.path());
      if(format==='xlsx'){
        assert.equal(bytes.readUInt32LE(0),0x04034b50);
        for(const label of ['Jaccard A','Modellpopulation','Bekannte Orte','Schnittmenge','Vereinigungsmenge','A1:I9','Methode'])assert.ok(bytes.includes(label),label);
      }else{
        const rows=bytes.toString('utf8').trim().split(/\r?\n/).map(x=>x.split(','));
        assert.equal(rows.length,9);
        assert.equal(rows[1][1],'"1"');
        assert.equal(rows[1][2],rows[2][1]);
      }
    }
    // Sign-out from another same-origin tab clears the protected UI.
    await v1.evaluate(()=>localStorage.removeItem('nxt-test-session'));
    await p.locator('#v2-login').waitFor({timeout:10000});
    await popup.locator('#v2-login').waitFor({timeout:10000});
    assert.equal(await p.locator('[data-kpi]').count(),0);
    assert.deepEqual(errors,[]);
    await c.close();
    const denied=await context(browser,'inactive'),d=await denied.newPage();
    await d.goto(base+route);
    await d.getByRole('heading',{name:'Kein Zugriff'}).waitFor();
    assert.equal(await d.evaluate(()=>window.__testRequests.filter(x=>x.startsWith('analytics_v2')||x.startsWith('analytics_v3')).length),0,'Inactive member must not load analytics');
    assert.equal(await d.locator('[data-kpi]').count(),0);
    await denied.close();
    console.log('AP07 browser tests passed: AP01–AP06 regression, protected export consent, actual JSON/CSV downloads, exact R input fingerprint, manifest, membership revocation, mobile and shared authentication.');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
