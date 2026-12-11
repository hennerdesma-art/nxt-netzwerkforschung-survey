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
