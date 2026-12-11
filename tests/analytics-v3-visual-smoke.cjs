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

const sample=[['16',16],['17',5],['21',10],['D (Alice-Salomon-Haus)',5]].flatMap(([building,n],i)=>Array.from({length:n},(_,j)=>({person_id:'P'+i+'-'+j,person_code:'P'+i+'-'+j,building})));
const original=JSON.stringify(sample);
for(const mode of ['circle','force','3d']){
 const positions=social.buildingLayout(sample,mode),reverse=social.buildingLayout(sample.slice().reverse(),mode);
 assert.equal(positions.size,sample.length);
 const palette=social.groupPalette(sample,'building'),centers=new Map();
 for(const group of palette.groups){
   const points=sample.filter(p=>palette.labels.get(p.person_id).key===group.key).map(p=>positions.get(p.person_id));
   const center=[0,1,2].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length);
   centers.set(group.key,{center,radius:Math.max(...points.map(p=>Math.hypot(...p.map((v,i)=>v-center[i]))))});
 }
 for(const p of sample){
   assert.deepEqual(positions.get(p.person_id),reverse.get(p.person_id),'Deterministic grouping independent of input order');
   assert.ok(positions.get(p.person_id).every(Number.isFinite));
   assert.ok(Math.hypot(...positions.get(p.person_id))<=.90000001);
   if(mode!=='3d')assert.equal(positions.get(p.person_id)[2],0);
 }
 const clusters=[...centers.values()];
 for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
   const a=clusters[i],b=clusters[j];
   assert.ok(Math.hypot(...a.center.map((v,k)=>v-b.center[k]))>a.radius+b.radius,'Building groups separated in world coordinates');
 }
}
assert.equal(JSON.stringify(sample),original,'Layout does not modify input');
assert.equal(social.buildingLayout([], '3d').size,0);
assert.deepEqual(social.buildingLayout([{person_id:'P001',person_code:'P001',building:'16'}],'3d').get('P001'),[0,0,0]);
const withMissing=[...sample,{person_id:'mask1',person_code:'P99',building:'5'},{person_id:'mask2',person_code:'P100',building:null}];
assert.equal(social.groupPalette(withMissing,'building').labels.get('mask1').key,'__masked__');
const m=social.buildingLayout(withMissing,'3d');
assert.ok(Math.hypot(...m.get('mask1').map((v,i)=>v-m.get('mask2')[i]))<.3,'Small and unknown groups share one masked cluster');
console.log('V3 building clusters: deterministic separation, 2D and 3D, masked categories and source immutability verified.');
