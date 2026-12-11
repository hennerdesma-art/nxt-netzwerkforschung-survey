'use strict';const assert=require('node:assert/strict'),r=require('../js/analytics-v3-review.js');
const persons=['P001','P002','P003'].map(id=>({person_id:id,person_code:id,presence_days:['Mo']}));
const pairs=[['P001','P002'],['P001','P003'],['P002','P003']].map(([a,b])=>({person_a_id:a,person_b_id:b,distance_m:10,same_room:false,same_floor:false,same_building:false,tie_and:false,tie_or:false}));
const d={persons,pairs,places:[]};assert.equal(r.inspect(d).allPassed,true);assert.match(r.html(d),/Manuell bestätigen/);
assert.equal(r.inspect({...d,pairs:[...pairs,pairs[0]]}).allPassed,false);
assert.equal(r.inspect({...d,pairs:pairs.map((p,i)=>i===0?{...p,same_room:true}:p)}).allPassed,false);
console.log('V3 AP08 structural checks pass on a complete fixture and reject inconsistent distances/duplicates.');
