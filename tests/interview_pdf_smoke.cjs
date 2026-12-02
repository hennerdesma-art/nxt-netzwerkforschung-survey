/* Synthetic data only. No Supabase connection or real interview data. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const base=path.join(__dirname,'..');
const ctx={window:{},console};vm.createContext(ctx);
for(const file of ['js/questionnaire.js','js/interview-pdf.js'])vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),ctx);
const Q=ctx.window.NXT_QUESTIONNAIRE,PDF=ctx.window.NXTInterviewPDF;
const person={id:'p1',code:'P01',full_name:'Fiktiv Łukasz Müller-Öztürk'};
const other={id:'p2',code:'P02',full_name:'Fiktiver Partner'};
const interview={id:'i1',person_id:'p1',status:'completed',version:4,updated_at:'2026-12-01T10:00:00Z',interviewer_name:'TEST',notes:'Notiz'};
const answers=[{question_key:'A1_Gruppe',answer:'Professor:in'},{question_key:'C2_Sekretariat',answer:true},{question_key:'C2_Sekretariat_Standorte',answer:[{building:'16',floor:'OG 1'}]},{question_key:'C12',answer:'Gut'},{question_key:'Einwilligung',answer:'Ja, ich bin einverstanden.'},{question_key:'historische_angabe',answer:'Altwert unverändert'}];
const edge={interview_id:'i1',source_person_id:'p1',target_person_id:'p2',frequency:'4',topics:['F','SV'],exchange_mode:'B',exchange_medium:'B',known_before_nxt:false};
const input={person,interview,answers,edges:[edge,{...edge,interview_id:'other',target_person_id:'not-included'}],locations:[{person_id:'p2',place:'DO-NOT-INCLUDE'}],people:[person,other],questionnaire:Q};
const report=PDF.buildReport(input),text=report.groups.flatMap(g=>g.rows).map(r=>r.label+' '+r.value).join('\n');
assert.match(text,/Fiktiver Partner/);assert.match(text,/B4 Zustandekommen: beides/);assert.match(text,/B5 Austauschmedium: beides/);
assert.match(text,/Dekanat Sekretariat\/ NXT Stop\/ Postraum: Ja/);assert.match(text,/Gebäude 16, Etage \/ Flur OG 1/);
assert.match(text,/B6 Vor NXT persönlich bekannt: Nein/);assert.match(text,/C12 .* Gut/);assert.match(text,/Altwert unverändert/);assert.doesNotMatch(text,/DO-NOT-INCLUDE|not-included/);
assert.throws(()=>PDF.buildReport({...input,interview:{...interview,status:'in_progress'}}),/abgeschlossene/);
assert.throws(()=>PDF.buildReport({...input,interview:{...interview,person_id:'other'}}),/abgeschlossene/);
function dbMock({role='admin',active=true,status='completed',changed=false}={}){
 const calls=[];let interviewReads=0;
 const db={from(table){calls.push(table);return {select(){return this},eq(){return this},in(){return this},async maybeSingle(){if(table==='survey_members')return {data:{role,active}};if(table==='persons')return {data:person};if(table==='interviews'){interviewReads++;return {data:{...interview,status,version:changed&&interviewReads>1?5:4}};}throw Error(table)},then(resolve,reject){return Promise.resolve({data:table==='answers'?answers:table==='edges'?[edge]:table==='persons'?[other]:[]}).then(resolve,reject)}}}};
 return {db,calls};
}
(async()=>{
 const good=dbMock(),snapshot=await PDF.loadSnapshot(good.db,'admin','p1',Q);
 assert.equal(snapshot.interview.id,'i1');assert.equal(snapshot.edges.length,1);assert.equal(good.calls.filter(t=>t==='survey_members').length,2);
 const nonadmin=dbMock({role:'interviewer'});await assert.rejects(PDF.loadSnapshot(nonadmin.db,'interviewer','p1',Q),/Administratoren/);assert.deepEqual(nonadmin.calls,['survey_members']);
 const draft=dbMock({status:'in_progress'});await assert.rejects(PDF.loadSnapshot(draft.db,'admin','p1',Q),/abgeschlossene/);assert.ok(!draft.calls.includes('answers'));
 const changed=dbMock({changed:true});await assert.rejects(PDF.loadSnapshot(changed.db,'admin','p1',Q),/inzwischen geändert/);
 const src=fs.readFileSync(path.join(base,'js/app.js'),'utf8'),html=fs.readFileSync(path.join(base,'index.html'),'utf8');
 assert.ok(src.includes("i?.status==='completed'&&state.member?.role==='admin'"));assert.ok(src.includes("a==='download-interview-pdf'"));
 assert.ok(html.indexOf('interview-pdf.js')<html.indexOf('/js/app.js'));
 console.log('Individual interview PDF: report, original values, scope, admin/status guards and snapshot checks passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
