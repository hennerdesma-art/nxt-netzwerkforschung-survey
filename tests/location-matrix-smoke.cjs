'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const matrix=require('../js/location-matrix.js');
const first={person_code:'P01',office_building:'16',office_room:'001',office_floor:'OG1',
 printer_buildings:'16',printer_floors:'EG',kitchen_buildings:'5',kitchen_floors:'UG',
 meeting_buildings:'16, 5',meeting_floors:'UG, UG'};
const second={...first,person_code:'P02',printer_buildings:'16, 16',printer_floors:'OG1, EG',kitchen_buildings:'',kitchen_floors:''};
const result=matrix.create([second,first]);
assert.equal(result.header.length,10);
assert.equal(result.rows.length,2);
assert.deepEqual(result.rows[0],['P01','16','001','OG1','16','EG','5','UG','16, 5','UG, UG']);
assert.deepEqual(result.rows[1].slice(4,8),['16, 16','OG1, EG','','']);
assert.throws(()=>matrix.create([first,first]));
assert.throws(()=>matrix.create([{...first,meeting_floors:'UG'}]));
assert.throws(()=>matrix.create([{...first,meeting_buildings:'16, 16'}]));
assert.throws(()=>matrix.create([{...first,office_room:1}]));
const tsv=matrix.tsv(result);
assert.equal(tsv.slice(1).trimEnd().split('\r\n').length,3);
assert.equal(tsv.split('\r\n')[1].split('\t')[2],'001');
assert.ok(matrix.tsv({header:['a'],rows:[[' =1+1\t\n']]}).includes("' =1+1  "));
const xlsx={utils:{book_new:()=>({}),aoa_to_sheet:rows=>({'!ref':'A1:J3',rows}),book_append_sheet:(b,s)=>{b.sheet=s}}};
assert.deepEqual(matrix.excel(xlsx,result).sheet.rows,[result.header,...result.rows]);
const app=fs.readFileSync(path.resolve(__dirname,'../js/app.js'),'utf8');
assert.match(app,/data-action="export-matrix" data-format="xlsx"/);
assert.match(app,/data-action="export-matrix" data-format="tsv"/);
assert.match(app,/from\('analytics_v1_location_matrix'\)/);
console.log('V1 location matrix: ten columns, paired lists, uniqueness, leading zeroes, TSV and XLSX passed.');
