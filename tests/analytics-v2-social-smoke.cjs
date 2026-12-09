/* AP03 presentation-data invariants; synthetic data only. */
'use strict';
const assert=require('node:assert/strict');
const engine=require('../js/analytics-v2.js');
const social=require('../js/analytics-v2-social.js');
const people=['A','B','C','D','E','F'].map((id,i)=>({person_id:id,person_code:id,building:i<3?'16':'21',discipline:i<3?'Soziale Arbeit':'Produktion & Digitalisierung',discipline_key:i<3?'Soziale Arbeit':'Produktion & Digitalisierung',status_group:'Professor:in'}));
const pairs=[];
for(let i=0;i<people.length;i++)for(let j=i+1;j<people.length;j++){
  const p=people[i],q=people[j],edge=i===0||i===1&&j===2,missing=i===0&&j===1;
  pairs.push({person_a_id:p.person_id,person_b_id:q.person_id,tie_or:edge,tie_and:edge&&!missing,frequency_mean:edge&&!missing?3:null,frequency_max:edge&&!missing?4:null,topics:edge?['F']:null,pure_sv:false,distance_m:20,distance_class:i===4&&j===5?4:1,same_discipline:p.discipline===q.discipline,same_building:p.building===q.building,exchange_mode:edge?'S':null});
}
const a=engine.analyze({persons:people,pairs,places:[]},{distanceClasses:[1]});
const weighted=social.matrixData(a,'code','weighted'),binary=social.matrixData(a,'code','binary');
assert.equal(weighted.cells.length,6);
assert.equal(weighted.cells[0][1].state,'unknown');
assert.equal(weighted.cells[1][0].state,'unknown');
assert.equal(binary.cells[0][1].value,1);
assert.equal(weighted.cells[0][2].value,3);
assert.equal(weighted.cells[1][3].value,0);
assert.equal(weighted.cells[4][5].state,'excluded');
assert.equal(weighted.cells[4][4].state,'diagonal');
for(let i=0;i<6;i++)for(let j=0;j<6;j++)assert.deepEqual(weighted.cells[i][j],weighted.cells[j][i]);
const group=social.groupPalette(people,'building');
assert.equal(group.labels.get('A').color,'#008B92');
assert.equal(group.labels.get('D').color,'#D18B28');
const masked=social.groupPalette(people.map((p,i)=>({...p,building:i===0?'5':'16'})),'building');
assert.ok(masked.groups.every(g=>g.key==='__masked__'),'Mask small group and its complementary group');
const mix=social.mixingData(a,'building');
assert.equal(mix.validEdges,6);
assert.equal(mix.cells[0][0],3);
assert.equal(mix.cells[0][1],3);
assert.equal(mix.cells[1][0],3);
assert.equal(mix.cells[1][1],null);
const h=social.histogram([1,1.5,2,null],[{label:'low',lo:1,hi:2},{label:'high',lo:2,hi:3,last:true}]);
assert.deepEqual(h,{counts:[{label:'low',n:2},{label:'high',n:1}],missing:1,total:4});
for(const mode of ['circle','force','3d']){
  const l=social.layout(people,a.edges,mode);
  assert.equal(l.size,6);assert.ok([...l.values()].flat().every(Number.isFinite));
  assert.deepEqual([...l],[...social.layout(people,a.edges,mode)]);
  if(mode==='3d')assert.ok([...l.values()].some(p=>Math.abs(p[2])>.01));
  else assert.ok([...l.values()].every(p=>p[2]===0));
}
assert.equal(a.metrics.K10.iterations,1000);
console.log('AP03 social smoke: matrix states/symmetry, stable colors, small groups, mixing cells, histogram, deterministic 2D/3D layouts and permutations passed.');
