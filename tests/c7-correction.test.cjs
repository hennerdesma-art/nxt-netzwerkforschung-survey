const assert = require('node:assert/strict');
const B = require('../js/binary-location-matrix.js');
const J = require('../js/jaccard.js');
const row=(person_code,other_places,other_buildings,other_floors,aula='Nein')=>({
 person_code,office_building:'16',office_floor:'EG',office_room:'005',
 printer_buildings:'',printer_floors:'',kitchen_buildings:'',kitchen_floors:'',meeting_buildings:'',meeting_floors:'',
 aula,learning_building:'',learning_floor:'',mensa_building:'',mensa_floor:'',rz_building:'',rz_floor:'',
 community_center:'Nein',other_places,other_buildings,other_floors,
 answer_flags:{C2_Drucker:false,C2_Kueche:false,C2_Meeting:false,C7_Aula:aula==='Ja',C7_Lernzentrum:false,C7_Mensa:false,C7_RZ:false,C7_Sonstige:!!other_places,C7_Sonstige2:false},
 arrival_codes:[],arrival_known:true,
 site_sources:{visits:[{source_question:'C6',question_key:'C6_Raum_1',occurrence:1,category:'NXT_Raum',building:'16',floor:'EG',kind:'reported'}],direct:false,extra:null}
});
const rows=B.normalize([
 row('P01','Gleichstellungs-/Diversity-Stelle','3','OG1'),
 row('P02','Verwaltung','3','OG1'),
 row('P03','Alice-Salomon-Haus, Gleichstellungs-/Diversity-Stelle','D, 3','UG1, OG1'),
 row('P04','','','','Ja')
]);
const m=B.create(rows);
const value=(id,site)=>m.rows.find(r=>r[0]===id)[m.header.indexOf(site)];
assert.equal(rows[0].other_buildings,'6');assert.equal(rows[0].other_floors,'UG');
assert.equal(rows[1].other_floors,'EG');
assert.equal(value('P01','Aula'),1);assert.equal(value('P03','Aula'),1);
assert.equal(value('P01','3 OG1'),0);assert.equal(value('P03','3 OG1'),0);
assert.equal(value('P02','3 EG'),1);assert.equal(value('P02','3 OG1'),0);
assert.equal(value('P03','D UG1'),1);
assert.equal(value('P01','6 UG'),0); // Aula is a single eigenständige Ortskategorie
assert.ok(B.evidence(rows[0]).some(r=>r[2]==='Gleichstellungs-/Diversity-Stelle'&&r[3]==='Aula'));
const people=rows.map(r=>({person_code:r.person_code,discipline_key:'F',status_group:'G',building:'16',presence_days:['Mo']}));
const d=J.create(rows,people);
assert.equal(d.grid[0][3].value,1);
assert.ok(d.grid.every((r,i)=>r.every((x,k)=>x.value===d.grid[k][i].value)));
console.log('C7 corrections: passed');
