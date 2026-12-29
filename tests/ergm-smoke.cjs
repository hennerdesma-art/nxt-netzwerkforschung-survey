'use strict';
const assert=require('node:assert/strict');
const m=require('../js/ergm-models.js'),j=require('../js/jaccard.js');
assert.deepEqual(j.compare([1,0,1,'NA'],[1,0,0,1]),{value:.5,known:3,overlap:1,union:2});
assert.equal(j.compare([0,'NA'],[0,1]).value,null);
assert.equal(j.compare([1],[0]).value,0);
assert.throws(()=>j.compare([1],[2]));
const ids=['P001','P002','P003','P004'];
const grid=ids.map((x,i)=>ids.map((y,k)=>({known:10,value:i===k?1:(i+k)/10})));
const input={ids,eligible:ids.slice(0,3),categories:Array(10),grid};
const pair=(i,k)=>({person_a_code:ids[i],person_b_code:ids[k],nomination_ab:false,nomination_ba:k===1,
  tie_or:k===1,same_discipline:false,same_status:true,common_presence_days:0,same_building:false});
const pairs=[pair(1,2),pair(0,2),pair(0,1)];
const prepared=j.prepare(input,pairs);
assert.equal(prepared.edges,1);
assert.deepEqual(prepared.data.F,[[0,1,1],[1,0,1],[1,1,0]]);
assert.deepEqual(prepared.data.Y,[[0,1,0],[1,0,0],[0,0,0]]);
assert.equal(prepared.data.J[2][1],.3);
assert.equal(prepared.data.G[0][1],1);
assert.throws(()=>j.prepare(input,pairs.slice(1)));
assert.throws(()=>j.prepare(input,[...pairs,pair(0,1)]));
assert.throws(()=>j.prepare(input,[...pairs.slice(1),{...pair(1,2),common_presence_days:null}]));
assert.ok(!m.inputs(prepared.data).includes('P001'));
assert.deepEqual(m.models.map(x=>m.compile(x.formula).split('+').length),[1,2,8,8,9,10]);
for(const model of m.models)assert.ok(m.script(model.formula).includes('spec <- '+model.formula));
for(const model of m.models.slice(2)){
  assert.match(model.formula,/gwdegree\(3, fixed = TRUE\)/);
  assert.match(model.formula,/gwesp\(1\.5, fixed = TRUE\)/);
  const c=m.variantFormula(model.id,'calibrated');
  assert.match(c,/gwdegree\(1\.5, fixed = TRUE\)/);
  assert.match(c,/gwesp\(0\.75, fixed = TRUE\)/);
  for(const key of ['original','calibrated','degree','shared','dyadic','degree-low','shared-low','combined-low']){
    const v=m.variantFormula(model.id,key);
    assert.equal(m.compile(v),v);
    assert.equal(v.includes('gwdegree'),['original','calibrated','degree','degree-low','combined-low'].includes(key));
    assert.equal(v.includes('gwesp'),['original','calibrated','shared','shared-low','combined-low'].includes(key));
  }
  assert.match(m.script(c),/MCMLE.effectiveSize=128/);
  assert.match(m.script(c),/dyad-independent submodel/);
  assert.match(m.script(c),/MCMLE.steplength.margin=0.15/);
  const plan=m.calibrationPlan(model.id);
  assert.equal(plan.length,11);
  assert.equal(plan[0].key,'dyadic');
  assert.equal(plan.find(x=>x.key==='original').formula,model.formula);
  assert.equal(plan.filter(x=>x.seed===m.seed+2).length,3);
  for(const entry of plan)assert.ok(m.script(entry.formula,entry.seed).includes('set.seed('+entry.seed+')'));
  assert.throws(()=>m.script(c,1));
}
for(const invalid of ['net ~ edges + print(Y)','net ~ edges + edgecov(JF)','net ~ edges + edgecov(J) + edgecov(J)','net ~ edges; quit()','net ~ edges + gwesp(0,fixed=TRUE)'])assert.throws(()=>m.compile(invalid));
const batch=require('../analysis/ergm-calibrate.cjs');
const fake=Object.fromEntries(['Y','F','G','P','B','J'].map(k=>[k,Array.from({length:36},(_,i)=>Array.from({length:36},(_,j)=>i===j?0:1))]));
assert.deepEqual(batch.parse(m.inputs(fake)),fake);
assert.throws(()=>batch.parse(m.inputs(prepared.data)));
assert.match(batch.makeBatch(fake),/M05-original-repeat/);
console.log('AP03–07 | Jaccard, OR coding, controls, missingness, six R formulas and safe editor verified.');

const b3=require('../js/b3-data.js');
const score=(a,b)=>b3.classify({tie_or:true,frequency_ab:a,frequency_ba:b,frequency_mean:a==null?b:b==null?a:(a+b)/2});
assert.equal(score(2,3),0);
assert.equal(score(2,4),1);
assert.equal(score(3,null),1);
assert.equal(score(null,null),null);
assert.equal(b3.classify({tie_or:false,frequency_mean:null}),0);
assert.throws(()=>score(0,4));
assert.throws(()=>b3.classify({tie_or:true,frequency_ab:2,frequency_ba:3,frequency_mean:3}));
fake.L=fake.G;fake.Y[0][1]=fake.Y[1][0]=null;
assert.deepEqual(batch.parse(m.inputs(fake)),fake);
assert.throws(()=>m.inputs({...fake,J:fake.Y}));
const team=b3.teamMatrix(['x','y'],[{person_code:'x',building:'D',floor:'EG'},{person_code:'y',building:'D',floor:'UG1'}],
  [{person_code:'x',question_key:'C5_Ankunft'},{person_code:'x',category:'Sanitaer',building:'16',floor:'OG1'}]);
assert.equal(team.matrix[0][1],.5);

{
  const B=require('../js/binary-location-matrix.js'),L=require('../js/location-matrix.js');
  const r={...Object.fromEntries(L.keys.split(',').map(k=>[k,''])),person_code:'P01',office_building:'21',office_floor:'EG',
    arrival_known:true,arrival_codes:['10'],aula:'Nein',community_center:'Nein',
    answer_flags:{C2_Drucker:false,C2_Kueche:false,C2_Meeting:false,C7_Aula:false,C7_RZ:false,C7_Mensa:false,
      C7_Lernzentrum:false,C7_Sonstige:false,C7_Sonstige2:false}};
  const base=[r,{...r,person_code:'P02'}];
  const visit=(question_key,building,floor,category)=>({person_code:'P01',question_key,category,
    occurrence:1,building,floor,source_question:question_key.slice(0,2)});
  const v=[visit('C6_Raum_1','16','OG1'),visit('C6_Raum_2','16','OG1'),visit('C2_Sekretariat','16','OG1','Sekretariat'),
    visit('C2_Sanitaer','21','OG2','Sanitaer'),visit('C6_Raum_3','17',null),visit('C6_Raum_4','anderes Gebäude',null),
    visit('C6_Raum_5','16','UG'),visit('C8_Mensa','11','EG')];
  const enriched=B.enrich(base,v),profile=L.create(enriched),bin=B.create(enriched),d=j.create(enriched,base);
  const cell=k=>bin.rows[0][bin.header.indexOf(k)];
  assert.deepEqual(['16 OG1','21 OG1','16 UG1','17 EG','11 EG'].map(cell),[1,1,1,'NA',0]);
  assert.match(profile.rows[0].at(-2),/17 Etage offen/);
  assert.match(profile.rows[0].at(-2),/Gebäude offen/);
  assert.deepEqual(profile.rows[0].at(-1).split(', '),bin.header.filter((_,i)=>bin.rows[0][i]===1));
  assert.equal(d.grid[0][1].value,2/5);
  const missingFloor=B.enrich(base,[visit('C2_Sanitaer','21',null,'Sanitaer'),visit('C6_Raum_1','21',null)]);
  assert.equal(missingFloor[0].visits[0].key,'21 OG1');
  assert.equal(missingFloor[0].visits[1].key,null);
  const source={...r,site_sources:{direct:true,extra:null,visits:[
    visit('C2_Sekretariat_Standorte','16','EG','Sekretariat'),
    visit('C6_Raum_1','16','OG1','NXT_Raum'),
    {...visit('C6_Raum_2',null,null,'NXT_Raum'),kind:'community'},
    {...visit('C6_Raum_3','21',null,'NXT_Raum'),kind:'all21'}
  ]}};
  const normalized=B.normalize([source]),sites=B.create(normalized);
  for(const key of ['16 EG','16 OG1','21 EG','21 OG1','Gemeindezentrum Hohbuch','Gebäudeumfeld 21']){
    assert.equal(sites.header.filter(x=>x===key).length,1);
    assert.equal(sites.rows[0][sites.header.indexOf(key)],1);
  }
  assert.throws(()=>B.normalize([r]));
  assert.throws(()=>B.enrich(base,[]));
  assert.throws(()=>B.enrich(base,[...v,v[0]]));
  assert.throws(()=>B.enrich(base,[{...v[0],person_code:'P03'}]));
}

// Independent R limits accommodate genuine MCMLE computation on 36 nodes.
const labSource=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../js/ergm-lab.js'),'utf8');
assert.match(labSource,/const limit=600000/);
assert.doesNotMatch(labSource,/360000-\(Date.now\(\)-started\)/);
assert.match(labSource,/Zeitlimit von 10 Minuten/);
