'use strict';
const assert=require('node:assert/strict');
const vis=require('../js/analytics-v3-visual.js');
const social=require('../js/analytics-v3-social.js');
const expected={"5":"#222222","16":"#009E73","17":"#0072B2","21":"#E69F00","D":"#CC79A7"};
assert.deepEqual(Object.fromEntries(Object.entries(vis.buildings).map(([k,v])=>[k,v.color])),expected);
assert.equal(vis.building('D (Alice-Salomon-Haus)').color,expected.D);
assert.equal(vis.building(null),vis.masked);
const area=ps=>Math.abs(ps.reduce((s,p,i)=>{const q=ps[(i+1)%ps.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2;
for(const t of [...Object.values(vis.buildings),...vis.categories,vis.masked]){
 assert.ok(vis.contrast(t.color,t.ink)>=4.5,'Text AA contrast');
 assert.ok(vis.path(t.shape).startsWith('M '));
 if(t.shape!=='circle')assert.ok(Math.abs(area(vis.points[t.shape])-Math.PI)<1e-8,'Equal area');
}
assert.equal(new Set(Object.values(vis.buildings).map(t=>t.shape)).size,5);
assert.equal(new Set(vis.categories.map(t=>t.shape)).size,7);
assert.equal(vis.categories.filter(t=>t.shape===vis.masked.shape).length,0);
// Redundancy must hold under all CVD simulations and grayscale: the glyph path
// and direct label do not change with hue. No assertion that all hue pairs pass.
const persons=Object.keys(expected).flatMap((b,i)=>Array.from({length:3},(_,j)=>({person_id:b+'-'+j,building:b,discipline:'Fachgruppe 0'+(i+1)})));
const g=social.groupPalette(persons,'building');
assert.equal(g.groups.length,5);
assert.equal(new Set(g.groups.map(t=>vis.path(t.shape))).size,5);
assert.ok(g.groups.every(t=>t.label.startsWith('Gebäude ')));
const mask=social.groupPalette([...persons,{person_id:'new',building:'unknown'}],'building');
assert.equal(mask.labels.get('new').shape,'cross');
console.log('V3 AP03 visual system passed: fixed palette, text contrast, equal-area shapes, stable category codes and redundant legend.');

// Deliberately interleave the codes to ensure the circle actually reorders.
const sample=Array.from({length:36},(_,i)=>({person_id:'P'+String(i+1).padStart(3,'0'),person_code:'P'+String(i+1).padStart(3,'0'),building:['16','17','21','D (Alice-Salomon-Haus)'][i%4]}));
const links=sample.flatMap((p,i)=>sample.slice(i+1).filter((q,j)=>(i*7+j*3)%10<6).map(q=>({person_a_id:p.person_id,person_b_id:q.person_id})));
const original=JSON.stringify({sample,links});
const palette=social.groupPalette(sample,'building');
const compare=(a,b)=>{for(const p of sample)assert.deepEqual(a.get(p.person_id),b.get(p.person_id));};
const ring=social.buildingLayout(sample,'circle',links),freeRing=social.layout(sample,links,'circle');
assert.deepEqual([...ring.values()],[...freeRing.values()],'Circle has exactly the original angular slots and radius');
assert.notDeepEqual(ring.get('P002'),freeRing.get('P002'),'Interleaved nodes really reorder');
const order=[...ring.keys()].map(id=>palette.labels.get(id).key);
assert.equal(order.filter((k,i)=>i===0||k!==order[i-1]).length,4,'Each building forms one contiguous arc');
const meanDistance=(positions,same)=>{
 let sum=0,n=0;
 for(let i=0;i<sample.length;i++)for(let j=i+1;j<sample.length;j++){
  const p=sample[i],q=sample[j];if((p.building===q.building)!==same)continue;
  const a=positions.get(p.person_id),b=positions.get(q.person_id);
  sum+=Math.hypot(...a.map((v,k)=>v-b[k]));n++;
 }
 return sum/n;
};
const freeForce=social.layout(sample,links,'force'),groupedForce=social.buildingLayout(sample,'force',links);
assert.ok(meanDistance(groupedForce,true)<meanDistance(freeForce,true),'Force layout increases same-building proximity');
assert.ok(meanDistance(groupedForce,true)<meanDistance(groupedForce,false),'Grouped force separates categories without region boxes');
assert.ok([...groupedForce.values()].some(p=>Math.hypot(...p)<.8),'Force layout is not a ring');
for(const mode of ['circle','force','3d']){
 const positions=social.buildingLayout(sample,mode,links),reverse=social.buildingLayout(sample.slice().reverse(),mode,links.slice().reverse());
 assert.equal(positions.size,sample.length);compare(positions,reverse);
 for(const p of sample){
   assert.ok(positions.get(p.person_id).every(Number.isFinite));
   assert.ok(Math.hypot(...positions.get(p.person_id))<=1.00000001);
   if(mode!=='3d')assert.equal(positions.get(p.person_id)[2],0);
 }
 if(mode==='3d'){
   assert.ok(meanDistance(positions,true)<meanDistance(positions,false));
   assert.ok([...positions.values()].some(p=>Math.abs(p[2])>.01));
 }
}
assert.equal(JSON.stringify({sample,links}),original,'Layout does not modify input');
assert.equal(social.buildingLayout([], '3d').size,0);
assert.deepEqual(social.buildingLayout([{person_id:'P001',person_code:'P001',building:'16'}],'3d').get('P001'),[0,0,0]);
const withMissing=[...sample,{person_id:'mask1',person_code:'P99',building:'5'},{person_id:'mask2',person_code:'P100',building:null}];
assert.equal(social.groupPalette(withMissing,'building').labels.get('mask1').key,'__masked__');
const m=social.buildingLayout(withMissing,'3d');
assert.ok(Math.hypot(...m.get('mask1').map((v,i)=>v-m.get('mask2')[i]))<.3,'Small and unknown groups share one masked cluster');
console.log('V3 building grouping: original circle slots, contiguous arcs, force cohesion, 3D clusters, stable masking and unchanged graph.');
