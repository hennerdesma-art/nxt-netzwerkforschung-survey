/* AP05 | Synthetic data only. No participant information. */
'use strict';
const assert=require('node:assert/strict');
const engine=require('../js/analytics-v2.js');
const socio=require('../js/analytics-v2-socio.js');
const persons=Array.from({length:8},(_,i)=>({person_id:String(i),person_code:'TEST-'+i,building:i<4?'16':'21',discipline:i<4?'X':'Y',discipline_key:i<4?'X':'Y',floor:'EG',presence_days:['Mo','Di']}));
const pairs=[];
for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
  const same=persons[i].building===persons[j].building,tie=same?j===i+1:j===i+4;
  const w=tie?(i===1&&j===2?null:same?4:2):null;
  pairs.push({person_a_id:String(i),person_b_id:String(j),tie_or:tie,tie_and:tie&&same,frequency_mean:w,frequency_max:w==null?null:Math.min(5,w+1),topics:tie?[same?'F':'SV']:[],pure_sv:tie&&!same,exchange_mode:tie?(same?'B':'G'):null,distance_m:same?10:500,distance_class:same?1:3,same_discipline:same,same_building:same,same_floor:same,common_presence_days:2,path_overlap_m:null,path_overlap_class:null});
}
const data={persons,pairs,places:[],distanceClasses:[{dataset_date:'2026-12-09',q1_upper_m:10,q2_upper_m:500,q3_upper_m:500}]};
const analyze=options=>engine.analyze(data,{permutations:false,...options});
let a=analyze(),s=socio.describe(a);
const get=(rows,c,same)=>rows.find(r=>r.class===c&&(same===undefined||r.same===same));
assert.equal(s.overall.pairs,28);assert.equal(s.overall.edges,10);
assert.equal(get(s.r4,1,true).pairs,12);assert.equal(get(s.r4,1,true).edges,6);
assert.equal(get(s.r4,1,true).exchangeRate,.5);
assert.equal(get(s.r4,1,true).b3Mean,null,'One missing B3 must not leak via count complement');
assert.equal(get(s.r4,3,false).pairs,16);assert.equal(get(s.r4,3,false).exchangeRate,.25);
assert.equal(get(s.r4,3,false).b3N,4);assert.equal(get(s.r4,3,false).b3Mean,2);
assert.equal(get(s.r4,1,false).pairs,null);
assert.equal(get(s.r6distance,1).spontaneousShare,1,'B counts as spontaneous under E4');
assert.equal(get(s.r6distance,3).spontaneousShare,0,'Planned-only contacts');
assert.equal(get(s.r6distance,3).plannedOnlyShare,1);
assert.equal(s.presence[2].pairs,28);assert.equal(s.presence[2].edges,10);
assert.equal(s.contrast,null,'No fabricated interaction from absent cells');
for(const row of s.r4){const e=a.metrics.R4.find(x=>x.distance_class===row.class&&x.same_discipline===row.same);if(row.exchangeRate!==null)assert.equal(row.exchangeRate,e.exchange.rate);if(row.b3Mean!==null)assert.equal(row.b3Mean,e.frequency.mean);}
for(const row of s.r6distance){if(row.spontaneousShare!==null)assert.equal(row.spontaneousShare,a.metrics.R6.distance.find(x=>x.class===row.class).share);}
s=socio.describe(analyze({topics:['F']}));
assert.equal(s.overall.pairs,28);assert.equal(s.overall.edges,6);
assert.equal(get(s.r4,3,false).pairs,16);assert.equal(get(s.r4,3,false).edges,0);assert.equal(get(s.r4,3,false).exchangeRate,0);
assert.equal(get(s.r4,3,false).b3Mean,null,'No B3 on absent edge');
s=socio.describe(analyze({topics:['L']}));
assert.equal(s.overall.exchangeRate,0,'An empty filtered edge set is not missing');
assert.equal(s.overall.b3Mean,null);
s=socio.describe(analyze({rule:'and',weight:'max'}));
assert.equal(s.overall.edges,6);assert.equal(get(s.r4,3,false).exchangeRate,0);
s=socio.describe(analyze({distanceMin:100,weight:'max'}));
assert.equal(s.overall.pairs,16);assert.equal(s.overall.edges,4);assert.equal(s.overall.b3Mean,3);
const missing={...data,pairs:pairs.map(p=>p.person_a_id==='0'&&p.person_b_id==='4'?{...p,exchange_mode:null,same_discipline:null,common_presence_days:null}:p)};
s=socio.describe(engine.analyze(missing,{permutations:false}));
assert.equal(get(s.r6distance,3).b4N,null,'Missing B4 is not planned');
assert.equal(get(s.r6distance,3).spontaneousShare,null);
assert.equal(s.overall.pairs,28);assert.equal(s.overall.edges,10);
assert.equal(get(s.r4,3,false).pairs,15,'Unknown discipline excluded from R4 only');
assert.equal(s.presence[2].pairs,null,'Small complementary presence cell masked');
assert.equal(s.cov.overlap.known,0);assert.equal(socio.overlapReadiness(data).ready,false);
const p12=Array.from({length:12},(_,i)=>({person_id:String(i).padStart(2,'0'),person_code:'TEST12-'+i,building:i<6?'16':'21',discipline:i%6<3?'X':'Y',discipline_key:i%6<3?'X':'Y'}));
const groups=new Map();
for(let i=0;i<12;i++)for(let j=i+1;j<12;j++){
  const x=p12[i],y=p12[j],inside=x.building===y.building,same=x.discipline===y.discipline,k=String(inside)+String(same);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push({person_a_id:x.person_id,person_b_id:y.person_id,same_building:inside,same_discipline:same,distance_m:inside?10:100,distance_class:inside?1:4});
}
const targets={truetrue:6,truefalse:12,falsetrue:6,falsefalse:6};
const p12pairs=[...groups].flatMap(([k,rs])=>rs.map((p,i)=>({...p,tie_or:i<targets[k],tie_and:false,frequency_mean:i<targets[k]?3:null,frequency_max:i<targets[k]?3:null})));
s=socio.describe(engine.analyze({persons:p12,pairs:p12pairs,places:[]},{permutations:false}));
assert.ok(Math.abs(s.contrast.internal-1/6)<1e-12);assert.ok(Math.abs(s.contrast.external-1/3)<1e-12);assert.ok(Math.abs(s.contrast.difference-1/6)<1e-12);
const p4=persons.slice(0,4);
const vals=[0,1,2,3,4,5],classes=[0,1,1,2,3,3];
const approved=p4.flatMap((p,i)=>p4.slice(i+1).map(q=>({person_a_id:p.person_id,person_b_id:q.person_id}))).map((p,i)=>({...p,path_overlap_m:vals[i],path_overlap_class:classes[i],path_overlap_model_version:'test-reviewed'}));
const model={version:'test-reviewed',status:'validated',review_note:'Synthetic review',graph:{complete:true,atomic_segments:true,edges:[{atomic:true}]}};
const d={persons:p4,pairs:approved,routing:{models:[{...model,version:'other-reviewed'},model]}};
const ready=socio.overlapReadiness(d);
assert.equal(ready.ready,true);assert.equal(ready.modelVersion,'test-reviewed');
assert.ok(Math.abs(ready.q1-7/3)<1e-12);assert.ok(Math.abs(ready.q2-11/3)<1e-12);
assert.equal(socio.overlapReadiness({...d,routing:{models:[{...model,status:'draft'}]}}).ready,false);
assert.equal(socio.overlapReadiness({...d,pairs:approved.map(p=>({...p,path_overlap_model_version:null}))}).reason,'version_pending');
assert.equal(socio.overlapReadiness({...d,pairs:approved.map((p,i)=>i===1?{...p,path_overlap_class:0}:p)}).reason,'class_mismatch');
assert.equal(socio.overlapReadiness({...d,pairs:approved.map((p,i)=>i===1?{...p,path_overlap_m:null}:p)}).reason,'routing_pending');
console.log('AP05 socio-spatial smoke passed: R4/R6 parity with AP01, active denominators, actual zero, B3/B4 missing, unknown discipline/presence, H02 contrast, fixed R5 classes and reviewed version gate.');
