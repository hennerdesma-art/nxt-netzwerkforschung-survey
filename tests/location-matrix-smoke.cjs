'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const matrix=require('../js/location-matrix.js');
const people=[
  {person_code:'P92',person_id:'y',building:'D (Alice-Salomon-Haus)',room:'1000',floor:null},
  {person_code:'P90',person_id:'x',building:'16',room:'001',floor:'EG'}
];
function at(person_code,question_key,building=null,floor=null,occurrence=1,room=null){
  return {person_code,question_key,building,floor,occurrence,room,source_question:question_key.split('_')[0]};
}
const places=[
  at('P90','C2_Meeting_Standorte','16','OG1',2,'105'),
  at('P90','C2_Meeting_Standorte','16','OG1',1,'104'),
  at('P92','C2_Drucker_Standorte','D (Alice-Salomon-Haus)','UG'),
  at('P92','C6_Raum_3','21',null,3),
  at('P90','C7_Mensa'), at('P90','C8_Buero'),at('P90','C8_Digital'),
  at('P92','C8_Sonstige'),at('P90','C8_Kueche')
];
const result=matrix.create(people,places,[
  {person_id:'y',question_key:'C8_Sonstige_Text',answer:'SECRET NAME'},
  {person_id:'x',question_key:'C8_RZ',answer:true}
]);
const {header,rows,count}=result;
const get=(row,key)=>{assert.ok(header.includes(key),key);return rows[row][header.indexOf(key)];};
assert.equal(count,10);
assert.equal(rows.length,2);
assert.equal(header.length,new Set(header).size);
assert.ok(rows.every(row=>row.length===header.length));
assert.deepEqual(rows[0].slice(0,4),['P90','16','001','EG']);
assert.equal(get(1,'Büro Etage'),'EG');
assert.equal(get(1,'Druckerraum Etage'),'UG');
assert.equal(get(0,'Druckerraum Etage'),'');
assert.equal(get(0,'Meetingraum 1 Raum / Ort'),'104');
assert.equal(get(0,'Meetingraum 2 Raum / Ort'),'105');
assert.equal(get(1,'C6 NXT-Raum 3 Etage'),'OG1');
assert.equal(get(0,'C7 Mensa Etage'),'EG');
assert.equal(get(0,'C7 Mensa Gebäude'),'11');
assert.equal(get(0,'C8 Eigenes Büro Raum / Ort'),'001');
assert.equal(get(0,'C8 Digital Etage'),'Entfällt');
assert.equal(get(0,'C8 Kaffeeküche Gebäude'),'Offen');
assert.equal(get(0,'C8 Rechenzentrum Gebäude'),'8');
assert.throws(()=>matrix.create([people[0],people[0]],[]));
assert.throws(()=>matrix.create(people,[places[0],places[0]]));
const extra=matrix.create(people,[{...at('P90','C2_Kueche_Standorte','21','OG2'),floor_basis:'reported_or_room_number'}, {...at('P90','C2_Sanitaer_Standorte','16'),floor_basis:'multiple_floors_reported'}]);
assert.equal(extra.rows[0][extra.header.indexOf('Kaffeeküche Etage')],'OG2');
assert.equal(extra.rows[0][extra.header.indexOf('Sanitäranlage Etage')],'Mehrere Etagen');
const lines=matrix.tsv(result).slice(1).trimEnd().split('\r\n');
assert.equal(lines.length,3);
assert.ok(!lines.join('').includes('SECRET'));
assert.equal(lines[1].split('\t')[2],'001');
assert.ok(matrix.tsv({header:['a'],rows:[[' =1+1\t\n']]}).includes("' =1+1  "));
const app=fs.readFileSync(path.resolve(__dirname,'../js/app.js'),'utf8');
assert.match(app,/data-action="export-matrix" data-format="xlsx"/);
assert.match(app,/data-action="export-matrix" data-format="tsv"/);
console.log('V1 location matrix: row keys, repeated sites, D, missing data and TSV passed.');
