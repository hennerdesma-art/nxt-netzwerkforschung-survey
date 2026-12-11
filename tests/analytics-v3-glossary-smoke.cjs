'use strict';
const assert=require('node:assert/strict'),gl=require('../js/analytics-v3-glossary.js'),engine=require('../js/analytics-v2.js');
assert.ok(Object.keys(engine.catalog).every(id=>gl.entries[id]));
assert.match(gl.detail('K9'),/Nutzen/);
assert.match(gl.glossary(),/Betweenness/);
const persons=Array.from({length:8},(_,i)=>({person_id:'P'+i,person_code:'P'+i,status_group:i<4?'Statusgruppe 01':'Statusgruppe 02',discipline:i%2?'Fachgruppe 01':'Fachgruppe 02',discipline_key:i%2?'Fachgruppe 01':'Fachgruppe 02',building:i<4?'16':'17',room:'R'+i,presence_days:['Mo'],presence_day_count:1}));
const pairs=[];for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){const a=persons[i],b=persons[j],tie=(i+j)%3!==0;pairs.push({person_a_id:a.person_id,person_b_id:b.person_id,tie_or:tie,tie_and:false,nomination_ab:tie,nomination_ba:false,frequency_mean:tie?3:null,frequency_max:tie?3:null,same_discipline:a.discipline===b.discipline,same_building:a.building===b.building,same_status:a.status_group===b.status_group,topics:tie?['F']:null,distance_m:20,distance_class:1});}
const data={persons,pairs,places:[]},a=engine.analyze(data,{topics:['F'],permutations:false}),s=gl.subgroup(data,a,engine,'Statusgruppe 01');
assert.equal(s.population.persons,4);assert.equal(s.population.eligiblePairs,6);
assert.equal(s.population.edges,a.edges.filter(e=>e.person_a_id<'P4'&&e.person_b_id<'P4').length);
assert.equal(gl.subgroup(data,a,engine,'nonexistent'),null);
assert.equal(gl.subgroup(data,a,engine,''),a);
assert.ok(s.eligiblePairs.every(e=>e.person_a_id<'P4'&&e.person_b_id<'P4'));
console.log('V3 AP06 definitions cover catalog; local status filter recomputes identical induced population and pair denominator.');
