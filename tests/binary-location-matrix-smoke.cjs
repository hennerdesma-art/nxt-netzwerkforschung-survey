'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const matrix=require('../js/binary-location-matrix.js');
const workbook=require('../js/analytics-v3-workbook.js');
const allFlags={C2_Drucker:true,C2_Kueche:true,C2_Meeting:true,C7_Aula:true,C7_Lernzentrum:true,
  C7_Mensa:true,C7_RZ:false,C7_Sonstige:true,C7_Sonstige2:false};
const base={person_code:'P01',office_building:'16',office_room:'001',office_floor:'OG1',
  printer_buildings:'16',printer_floors:'OG1',kitchen_buildings:'16',kitchen_floors:'OG1',
  meeting_buildings:'16, 5',meeting_floors:'UG, UG',aula:'Ja',
  learning_building:'3',learning_floor:'EG',mensa_building:'11',mensa_floor:'EG',rz_building:'',rz_floor:'',
  community_center:'Nein',other_places:'Basketballplatz, Senatssaal',other_buildings:'Außenbereich, 5',other_floors:'–, OG1',
  answer_flags:allFlags,arrival_codes:['10'],arrival_known:true};
const uncertain={...base,person_code:'P10',office_building:'17',office_floor:'Offen',
  printer_buildings:'',printer_floors:'',kitchen_buildings:'',kitchen_floors:'',meeting_buildings:'',meeting_floors:'',
  answer_flags:{...allFlags,C2_Drucker:false,C2_Kueche:false,C2_Meeting:false,
    C7_Aula:false,C7_Lernzentrum:false,C7_Mensa:false,C7_Sonstige:false},aula:'Nein',learning_building:'',learning_floor:'',
  mensa_building:'',mensa_floor:'',other_places:'',other_buildings:'',other_floors:'',
  arrival_codes:['10','11','14'],arrival_known:false};
const missing={...uncertain,person_code:'P02',office_building:'D',office_floor:'UG1',
  answer_flags:{...uncertain.answer_flags,C2_Kueche:null,C7_Aula:null},arrival_codes:[],arrival_known:false};
const result=matrix.create([uncertain,base,missing]);
const col=h=>result.header.indexOf(h);
function cell(person,h){assert.ok(col(h)>0,'missing column '+h);return result.rows.find(r=>r[0]===person)[col(h)];}
assert.deepEqual(result.rows.map(r=>r[0]),['P01','P02','P10']);
assert.equal(new Set(result.header).size,result.header.length);
assert.equal(cell('P01','16 OG1'),1);
assert.equal(result.header.filter(h=>h==='16 OG1').length,1);
assert.equal(cell('P01','16 UG1'),1);
assert.ok(!result.header.includes('16 UG'));
assert.ok(!result.header.includes('21 OG2'));
assert.equal(cell('P01','5 UG'),1);
assert.equal(cell('P01','5 OG1'),1);
assert.equal(cell('P01','3 EG'),1);
assert.equal(cell('P01','11 EG'),1);
assert.equal(cell('P01','8 UG'),0);
assert.equal(cell('P01','Basketballplatz'),1);
assert.equal(cell('P01','Gemeindezentrum Hohbuch'),0);
assert.equal(cell('P01','Großer Parkplatz (Südwest)'),1);
assert.equal(cell('P01','Parkplatz Mitte'),0);
assert.equal(cell('P02','D UG1'),1);
assert.equal(cell('P02','5 UG'),'NA');
assert.equal(cell('P02','Aula'),'NA');
assert.equal(cell('P02','Großer Parkplatz (Südwest)'),'NA');
assert.equal(cell('P10','17 EG'),'NA');
assert.equal(cell('P10','17 OG1'),'NA');
assert.equal(cell('P10','21 OG1'),0);
assert.equal(cell('P10','Parkplatz Mitte'),1);
assert.equal(cell('P10','Bushaltestelle Ost'),1);
assert.equal(cell('P10','Parkplatz Ost'),'NA');
assert.ok(result.rows.every(row=>row.length===result.header.length&&row.slice(1).every(x=>[0,1,'NA'].includes(x))));
assert.throws(()=>matrix.create([base,base]));
assert.throws(()=>matrix.create([{...base,meeting_floors:'UG'}]));
assert.throws(()=>matrix.create([{...base,arrival_codes:['raw free text']}]));
const canonical=matrix.create([{...base,office_building:'21',office_floor:'OG2',
  meeting_buildings:'16, 16, 21',meeting_floors:'UG, UG1, OG1',
  arrival_codes:['BUILDING_21','BUILDING_D','10'],arrival_known:true}]);
for(const h of ['16 UG1','21 OG1','Gebäudeumfeld 21','Gebäudeumfeld D','Großer Parkplatz (Südwest)'])
  assert.equal(canonical.rows[0][canonical.header.indexOf(h)],1);
assert.ok(!canonical.header.includes('21 OG2'));
assert.ok(!canonical.header.includes('16 UG'));
assert.ok(!canonical.header.includes('Fahrradparkplatz Alice-Salomon-Haus'));
const legacyBike=matrix.create([{...base,arrival_codes:['ASH_BIKE'],arrival_known:true}]);
assert.equal(legacyBike.rows[0][legacyBike.header.indexOf('Gebäudeumfeld D')],1);
const direct=matrix.create([{...base,arrival_codes:[],arrival_known:true}]);
assert.equal(direct.rows[0][direct.header.indexOf('Gebäudeumfeld 21')],0);
assert.equal(direct.rows[0][direct.header.indexOf('Gebäudeumfeld D')],0);
const extended=matrix.create([{...base,other_places:'Gebäude 21',other_buildings:'21',other_floors:'OG3'}]);
assert.ok(extended.header.includes('21 OG3'));
const csv=matrix.csv(result);
assert.ok(csv.startsWith('\uFEFF"Personen-ID",'));
assert.ok(csv.includes('"NA"'));
assert.equal(csv.trimEnd().split('\r\n').length,4);
const tabs=matrix.excel(x=>x,result);
assert.equal(typeof tabs[0].rows[0][col('16 OG1')],'number');
const blob=matrix.excel(workbook,result);
assert.equal(blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const app=fs.readFileSync(path.resolve(__dirname,'../js/app.js'),'utf8');
assert.match(app,/data-action="export-binary-matrix" data-format="xlsx"/);
assert.match(app,/data-action="export-binary-matrix" data-format="csv"/);
assert.match(app,/from\('analytics_v1_sites_16'\)/);
assert.ok(app.indexOf('id="location-matrix-title"')<app.indexOf('id="binary-location-matrix-title"'));
console.log('Binary matrix: '+result.header.length+' columns, unique ordered people, floor aggregation, C5 sites, NA and typed Excel/CSV passed.');
// v1.6 reviewed building-only C6, omitted C7/C5 and strict sensitivity.
const visit=(source_question,question_key,building,floor,kind,category='NXT_Raum')=>({source_question,question_key,building,floor,kind,category,occurrence:1});
const profile={...base,arrival_codes:['14'],arrival_known:true,answer_flags:{...allFlags,C2_Drucker:false,C2_Kueche:false,C2_Meeting:false},other_places:'Gebäude 21',other_buildings:'21',other_floors:'OG1',
 site_sources:{direct:false,extra:'walk',visits:[
 visit('C6','C6_Raum_1','21',null,'empty'),
 visit('C6','C6_Raum_2','5',null,'empty'),
 visit('C6','C6_Raum_3','11',null,'excluded'),
 visit('C6','C6_Raum_4','21','EG','reported')
 ]}};
const cleaned=matrix.normalize([profile]),wide=matrix.create(cleaned),strict=matrix.create(matrix.conservative(cleaned));
for(const k of ['21 EG','21 OG1','5 UG'])assert.equal(wide.rows[0][wide.header.indexOf(k)],1);
assert.equal(strict.rows[0][strict.header.indexOf('21 EG')],1);
for(const k of ['21 OG1','5 UG'])assert.equal(strict.rows[0][strict.header.indexOf(k)],'NA');
assert.equal(wide.rows[0][wide.header.indexOf('Bushaltestelle Ost')],0);
assert.ok(!wide.header.includes('5 UG1'));
// Since the 30.12 C7 correction, the bare building 21 is retained (EG/OG1).
// Only the reviewed C5 omission and excluded C6 location remain.
assert.deepEqual(cleaned[0].omissions.map(x=>x[0]).sort(),['C5','C6']);
assert.deepEqual(cleaned[0].c7Assumed,['21 EG','21 OG1']);
assert.equal(wide.review.length,0);
const stop=matrix.normalize([{...profile,site_sources:{...profile.site_sources,extra:'conflict'}}]);
assert.deepEqual(stop[0].arrival_codes,['14']);
console.log('Reviewed C6 floors, independent positive evidence, omitted locations and sensitivity passed.');
