'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const matrix=require('../js/location-matrix.js');
const first={arrival_codes:['10'],arrival_known:true,answer_flags:{C2_Drucker:true,C2_Kueche:true,C2_Meeting:true,C7_Aula:true,C7_Lernzentrum:true,C7_Mensa:true,C7_RZ:true,C7_Sonstige:true,C7_Sonstige2:false},person_code:'P01',office_building:'16',office_room:'001',office_floor:'OG1',
 printer_buildings:'16',printer_floors:'EG',kitchen_buildings:'5',kitchen_floors:'UG',
 meeting_buildings:'16, 5',meeting_floors:'UG, UG',
 aula:'Ja',learning_building:'3',learning_floor:'EG',mensa_building:'11',mensa_floor:'EG',rz_building:'8',rz_floor:'UG',
 community_center:'Nein',other_places:'Druckzentrum, Senatssaal',other_buildings:'5, 5',other_floors:'UG, OG1'};
const second={...first,arrival_known:false,arrival_codes:[],answer_flags:{...first.answer_flags,C2_Kueche:false,C7_Aula:false,C7_Lernzentrum:false,C7_Sonstige:false},person_code:'P02',printer_buildings:'16, 16',printer_floors:'OG1, EG',kitchen_buildings:'',kitchen_floors:'',
 office_building:'D',office_floor:'UG1',aula:'Nein',community_center:'Ja',learning_building:'',learning_floor:'',
 other_places:'',other_buildings:'',other_floors:''};
const result=matrix.create([second,first]);
assert.equal(result.header.length,27);
assert.equal(result.rows.length,2);
assert.deepEqual(result.rows[0].slice(0,10),['P01','16','001','OG1','16','EG','5','UG','16, 5','UG, UG']);
assert.deepEqual(result.rows[1].slice(4,8),['16, 16','OG1, EG','','']);
assert.throws(()=>matrix.create([first,first]));
assert.throws(()=>matrix.create([{...first,meeting_floors:'UG'}]));
assert.throws(()=>matrix.create([{...first,meeting_buildings:'16, 16'}]));
assert.throws(()=>matrix.create([{...first,office_room:1}]));
assert.deepEqual(result.header.slice(10,21),['Aula','Lernzentrum Gebäude','Lernzentrum Etage','Mensa Gebäude','Mensa Etage','RZ Gebäude','RZ Etage','Gemeindezentrum','Sonstige Orte','Sonstige Gebäude','Sonstige Etage']);
assert.deepEqual(result.rows[0].slice(10,21),['Ja','3','EG','11','EG','8','UG','Nein','Druckzentrum, Senatssaal','5, 5','UG, OG1']);
assert.deepEqual(result.rows[1].slice(17,21),['Ja','','','']);
for(const invalid of [{aula:''},{community_center:'true'},{learning_floor:'UG'},{mensa_building:''},{rz_floor:'EG'},
 {office_building:'D',office_floor:'EG'},{printer_buildings:'D',printer_floors:'EG'},
 {other_places:'Druckzentrum'},{other_floors:'UG'},{other_places:'Test, Test',other_floors:'EG, EG'}]){
  assert.throws(()=>matrix.create([{...first,...invalid}]));
}
const tsv=matrix.tsv(result);
assert.equal(tsv.slice(1).trimEnd().split('\r\n').length,3);
assert.equal(tsv.split('\r\n')[1].split('\t')[2],'001');
assert.ok(matrix.tsv({header:['a'],rows:[[' =1+1\t\n']]}).includes("' =1+1  "));
assert.ok(tsv.split('\r\n').slice(0,-1).every(row=>row.split('\t').length===27));
const tabs=matrix.excel(value=>value,result);
assert.deepEqual(tabs.map(t=>t.name),['Gebäude und Treffpunkte','Quellennachweis','Prüfbedarf']);
assert.ok(tabs[1].rows.some(row=>row[0]==='P01'&&row[1]==='C5'&&row[3]==='Großer Parkplatz (Südwest)'));
assert.deepEqual(tabs[2].rows.map(r=>r.slice(0,2)),[['P02','C5']]);
assert.deepEqual(result.header.slice(23),['C6 NXT-Räume (Etagen)','C5 Ankunft','Prüfbedarf','Alle genutzten Orte']);
assert.ok(result.rows[0][26].includes('Großer Parkplatz (Südwest)'));
assert.deepEqual(tabs[0].rows,result.rows);
assert.equal(tabs[0].widths.length,27);
const xlsx=matrix.excel(require('../js/analytics-v3-workbook.js'),result);
assert.equal(xlsx.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const app=fs.readFileSync(path.resolve(__dirname,'../js/app.js'),'utf8');
assert.match(app,/data-action="export-matrix" data-format="xlsx"/);
assert.match(app,/data-action="export-matrix" data-format="tsv"/);
assert.match(app,/from\('analytics_v1_site_inputs'\)/);
console.log('V1 location matrix: 27 columns, C7 flags, paired lists and triples, uniqueness, leading zeroes, TSV and XLSX passed.');
