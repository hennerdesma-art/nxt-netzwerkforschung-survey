const assert = require('node:assert/strict');
const B=require('../js/binary-location-matrix.js');
const J=require('../js/jaccard.js');
const L=require('../js/location-matrix.js');
const flags={C2_Drucker:false,C2_Kueche:false,C2_Meeting:false,C7_Aula:false,C7_Lernzentrum:false,C7_Mensa:false,C7_RZ:false,C7_Sonstige:true,C7_Sonstige2:false};
function row(id,building,floor,labels,buildings,floors,visits=[]){
 return {person_code:id,office_building:building,office_floor:floor,office_room:'001',
 printer_buildings:'',printer_floors:'',kitchen_buildings:'',kitchen_floors:'',meeting_buildings:'',meeting_floors:'',
 aula:'Nein',learning_building:'',learning_floor:'',mensa_building:'',mensa_floor:'',rz_building:'',rz_floor:'',
 community_center:'Nein',other_places:labels,other_buildings:buildings,other_floors:floors,
 answer_flags:flags,arrival_codes:[],arrival_known:true,
 site_sources:{visits,direct:false,extra:null}};
}
const reported=(i,b,f)=>({source_question:'C6',question_key:'C6_Raum_'+i,occurrence:i,category:'NXT_Raum',building:b,floor:f,kind:'reported'});
const data=B.normalize([
 row('P01','21','OG1','Gebäude 16','16','Offen'),
 row('P02','16','OG1','Gebäude 21','21','Offen'),
 row('P03','16','EG','Gebäude 17','17','EG'),
 row('P04','D','UG1','Alice-Salomon-Haus, Gebäude 16, Gleichstellungs-/Diversity-Stelle','D, 16, 6','UG1, Offen, UG',[reported(1,'16','EG'),reported(2,'16','OG1')]),
 row('P05','16','EG','Gebäude 3','3','EG'),
 row('P06','16','EG','Verwaltung','3','EG'),
 row('P07','16','EG','Gebäude 5','5','Offen'),
 row('P08','16','EG','RRI-Büro','2','Offen'),
 row('P09','16','EG','Senatssaal','5','OG1'),
 row('P10','16','EG','Basketballplatz','Außenbereich','–')
]);
const m=B.create(data),strict=B.create(B.conservative(data));
const val=(matrix,id,site)=>matrix.rows.find(r=>r[0]===id)[matrix.header.indexOf(site)];
for(const [id,b] of [['P01','16'],['P02','21'],['P03','17']]){
  for(const f of ['EG','OG1']){
    assert.equal(val(m,id,b+' '+f),1);
    assert.equal(val(strict,id,b+' '+f),'NA');
    assert.ok(B.evidence(data.find(r=>r.person_code===id)).some(v=>v[3]===b+' '+f&&v[4].includes('Etagenannahme C7')));
  }
}
assert.equal(data[0].other_buildings,'16, 16');
assert.equal(data[0].other_floors,'EG, OG1');
assert.equal(data[1].other_buildings,'21, 21');
assert.equal(data[2].other_floors,'EG, OG1');
assert.equal(val(strict,'P04','16 EG'),1);
assert.equal(val(strict,'P04','16 OG1'),1);
assert.equal(val(m,'P04','Aula'),1);
assert.equal(val(m,'P04','D UG1'),1);
assert.equal(data[4].other_floors,'Offen');
assert.equal(val(m,'P05','3 EG'),'NA');
assert.equal(val(m,'P06','3 EG'),1);
assert.equal(val(m,'P07','5 UG'),1);
assert.equal(val(strict,'P07','5 UG'),'NA');
assert.equal(val(m,'P08','2 EG'),1);
assert.equal(val(m,'P09','5 OG2'),1);
assert.equal(val(m,'P10','Basketballplatz'),1);
assert.ok(data.every(r=>!r.omissions.some(v=>v[0]==='C7')));
const location=L.create(data);
assert.ok(location.rows[0][location.header.indexOf('Alle genutzten Orte')].includes('16 OG1'));
const people=data.map(r=>({person_code:r.person_code,discipline_key:'F',status_group:'G',building:r.office_building,presence_days:['Mo']}));
const j=J.create(data,people);
assert.ok(j.strict);
assert.ok(j.grid.every((r,i)=>r.every((x,k)=>x.value===j.grid[k][i].value)));
assert.ok(j.strict.grid.every((r,i)=>r.every((x,k)=>x.value===j.strict.grid[k][i].value)));
assert.ok(j.grid.every((r,i)=>r[i].value===1));
assert.ok(j.strict.categories.every((v,i)=>v===j.categories[i]));
assert.ok(J.excel(tabs=>tabs,j).some(t=>t.name==='J ohne C6-C7-Annahmen'));
console.log('C7 building coverage, V1 export, Jaccard and conservative model: passed');
