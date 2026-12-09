'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const engine=require('../js/analytics-v2.js');
const models=require('../js/analytics-v2-models.js');
const quality=require('../js/analytics-v2-quality.js');
const persons=Array.from({length:6},(_,i)=>({person_id:'private-uuid-'+i,person_code:'P'+String(i+1).padStart(3,'0'),name:'PRIVATE_NAME',email:'private@example.invalid',room:'PRIVATE_ROOM_'+i,discipline:i<3?'Sonstiges':'X',discipline_key:i<3?'PRIVATE_DISCIPLINE_'+i:'X',status_group:'PRIVATE_STATUS',building:'PRIVATE_BUILDING',floor:'EG',age_group:i===0?null:3,presence_days:['Mo','Di'],presence_day_count:2,remote_days:[],remote_day_count:0,before_nxt:true,free_text:'PRIVATE_TEXT'}));
const pairs=persons.flatMap((p,i)=>persons.slice(i+1).map((q,j)=>({person_a_id:p.person_id,person_b_id:q.person_id,person_a_code:p.person_code,person_b_code:q.person_code,nomination_ab:i===0,nomination_ba:false,tie_or:i===0,tie_and:false,frequency_mean:i===0&&j!==0?3:null,frequency_max:i===0&&j!==0?3:null,topics:i===0?['F']:null,pure_sv:i===0?false:null,exchange_mode:i===0?'S':null,exchange_medium:i===0?'P':null,known_before_nxt:i===0?'conflict':null,same_room:false,same_building:true,same_floor:true,same_discipline:p.discipline_key===q.discipline_key,same_status:true,common_presence_days:2,distance_m:10,distance_class:1,path_overlap_m:null,path_overlap_class:null,path_overlap_per_100m:null})));
const data={persons,pairs,places:[{person_id:persons[0].person_id,source_question:'C7',place_key:'PRIVATE_PLACE',place_label:'PRIVATE_TEXT'},{person_id:persons[0].person_id,source_question:'C7',place_key:'PRIVATE_PLACE2'},{person_id:persons[0].person_id,source_question:'C7',place_key:'PRIVATE_PLACE3'}],presence:[],distanceClasses:[{dataset_date:'2026-12-09',q1_upper_m:10,q2_upper_m:10,q3_upper_m:10}]};
async function run(){
 const r=quality.inspect(data,engine);assert.equal(r.ok,true);assert.equal(r.actual,15);assert.equal(r.edges,5);
 assert.equal(r.checks.find(x=>x.id==='age').reportable,false,'Small missing complement masked');
 assert.equal(r.checks.find(x=>x.id==='place').reportable,false,'3 mentions from 1 person must remain masked');
 assert.equal(r.checks.find(x=>x.id==='b3').missing,1);
 assert.equal(r.checks.find(x=>x.id==='overlap').missing,15);
 assert.equal(r.routeReady,false);
 const x=quality.exportContext(data,engine,models);
 assert.equal(x.people.length,6);assert.equal(x.pairs.length,15);assert.equal(x.presence.length,30);
 assert.equal(x.people[0].age_group,null);assert.equal(x.people[1].age_group,3);
 assert.notEqual(x.people[0].discipline_code,x.people[1].discipline_code);
 assert.equal(x.people[0].discipline_group,x.people[1].discipline_group);
 assert.equal(x.people[3].discipline_code,x.people[4].discipline_code);
 assert.equal(x.frequency[1][2],null);assert.equal(x.adjacency[1][2],1);
 assert.equal(x.adjacency[2][3],0);
 assert.equal(x.pairs.filter(p=>p.tie_or===0).length,10);
 assert.ok(x.pairs.every(p=>p.path_overlap_m===null));
 assert.equal(x.pairs[0].known_before_nxt,'conflict');
 const files=await quality.filesFor(data,engine,models);
 const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
 assert.equal(sha(files.models.content),await models.fingerprint(models.input(data,engine)));
 assert.equal(sha(files.clusters.content),await models.fingerprint(models.clusterInput(data,engine)));
 const manifest=JSON.parse(files.manifest.content);
 assert.equal(manifest.files.length,9);
 assert.equal(manifest.pairs,15);
 for(const f of manifest.files)assert.equal(f.sha256,sha(Object.values(files).find(x=>x.name===f.name).content));
 for(const f of Object.values(files)){
   assert.ok(!f.content.includes('PRIVATE_'),'Raw identifiers or category labels leaked');
   assert.ok(!f.content.includes('private-uuid-'));assert.ok(!f.content.includes('private@example.invalid'));
 }
 assert.ok(quality.csv([['=HYPERLINK("x")','+formula','@formula','-formula',null,-1]]).includes("'=HYPERLINK"));
 assert.equal(files.pairs.content.trimEnd().split(/\r?\n/).length,16);
 assert.equal(quality.inspect({...data,persons:persons.map((p,i)=>i===0?{...p,person_code:'RealName'}:p)},engine).ok,false);
 assert.throws(()=>quality.exportContext({...data,pairs:pairs.slice(1)},engine,models));
 assert.throws(()=>quality.exportContext({...data,pairs:pairs.map((p,i)=>i===0?{...p,same_room:true}:p)},engine,models));
 console.log('AP07 quality smoke passed: structural gates, person and dyad coverage, missing values, coded categories, no raw identifiers, CSV injection guard, exact AP06/K18 SHA-256 and manifest.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
