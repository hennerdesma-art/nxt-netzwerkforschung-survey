'use strict';
const assert=require('node:assert/strict'),science=require('../js/analytics-v3-science.js'),engine=require('../js/analytics-v2.js'),socio=require('../js/analytics-v2-socio.js');
const persons=Array.from({length:8},(_,i)=>({person_id:'P'+i,person_code:'P'+i,status_group:'S1',discipline:i%2?'F1':'F2',discipline_key:i%2?'F1':'F2',building:i<4?'16':'17',room:'R'+i,presence_day_count:1,presence_days:['Mo']}));
const pairs=[];for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){const a=persons[i],b=persons[j];pairs.push({person_a_id:a.person_id,person_b_id:b.person_id,tie_or:true,tie_and:false,nomination_ab:true,nomination_ba:false,same_building:a.building===b.building,same_discipline:a.discipline_key===b.discipline_key,frequency_mean:3,frequency_max:3,common_presence_days:1,distance_m:20,path_overlap_m:5,path_overlap_per_100m:.05,path_overlap_class:1});}
const data={persons,pairs,places:[],routing:{models:[]}};
assert.equal(science.interactionSupport(data,engine).reason,'insufficient_support');
assert.equal(science.gateOverlap(data,socio).ready,false);assert.ok(data.pairs.every(p=>p.path_overlap_m===null&&p.path_overlap_class===null));
assert.match(science.statusHtml(data,engine,socio),/Nicht ausreichend besetzt/);
console.log('V3 AP07: unreviewed route data cannot enter any V3 analysis; sparse H02 model flagged.');
