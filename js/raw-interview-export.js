/* NXT V3 AP02 | Protected pseudonymized original structured interview export, no real data. */
(function(root){
function createRawExport(){
 "use strict";
 const VERSION="v3-ap02-1";
 const token=(x,values)=>{const i=values.indexOf(x);return i>=0?i+1:null;};
 const personCode=x=>typeof x==="string"&&/^P[0-9]{1,10}$/.test(x);
 const text=x=>typeof x==="string"&&x.trim()!=="";
 const building=x=>["5","16","17","21","D (Alice-Salomon-Haus)","anderes Gebäude"].includes(x)?x==="D (Alice-Salomon-Haus)"?"D":x==="anderes Gebäude"?"other":x:null;
 const floor=x=>typeof x==="string"&&/^(UG1?|EG|OG[12])(?:$| \()/.test(x)?x.match(/^(UG1?|EG|OG[12])/)[0]:null;
 const consent="Ja, ich bin einverstanden.";
 const cleanStatus=x=>["planned","in_progress","completed","draft","pending","ongoing"].includes(x)?x:null;
 const bool=x=>typeof x==="boolean"?x:null;
 const val=(x,allowed)=>allowed.includes(x)?x:null;
 const rawGroups=["Professor:in","Wissenschaftliche:r Mitarbeiter:in","Technische:r Mitarbeiter:in","Fakultätsmitarbeiter:in"];
 const rawDisciplines=["Produktion & Digitalisierung","Logistik & Operations","Betriebswirtschaft & Management","Mathematik & Data Science","Soziale Arbeit","Werk150 & Labore","Sonstiges"];
 const rawAges=["unter 30","30–39","40–49","50–59","60 und älter"];
 const gender=["weiblich","männlich","divers","keine Angabe"];
 const c2=["Kueche","Drucker","Sekretariat","Meeting","Sanitaer"];
 const c7=["Mensa","Lernzentrum","RZ","Aula","Sonstige","Sonstige2"];
 const c8=["Parkplatz","Buero","Mensa","Lernzentrum","RZ","Aula","Flure","Kueche","Drucker","Sekretariat","Meeting","Digital","Wege","Sonstige"];
 const scales={B7_Wichtigkeit:["Überhaupt nicht wichtig","Wenig wichtig","Teils / teils","Wichtig","Sehr wichtig"],C9:["Stark erschwerend","Eher erschwerend","Kein Einfluss","Eher erleichternd","Stark erleichternd"],C10:["Nie","Selten","Manchmal","Oft","Sehr oft"],C11:["Sehr schlecht","Eher schlecht","Teils / teils","Eher gut","Sehr gut"],C12:["Sehr schlecht","Schlecht","Neutral","Gut","Sehr gut"],C13:["Sehr schlecht","Schlecht","Neutral","Gut","Sehr gut"]};
 const redactedKeys=new Set(["A3_Selbstbezeichnung","A6_seit","C5_anderer_Ort","C7_Sonstige_Text","C7_Sonstige2_Text","C8_Sonstige_Text","Datum","Kuerzel","Interview_Nr"]);
 const knownKeys=new Set(["A1_Gruppe","A2_Kategorie","A3_Selbstbezeichnung","A4_Alter","A5_Geschlecht","A6_vor_NXT","A6_seit","Einwilligung","Fragebogen_Version","B7_Wichtigkeit","C1_Gebaeude","C1_Raum","C5_Ankunft","C5_anderer_Ort","C8_Anzahl","Datum","Kuerzel","Interview_Nr","no_exchange",...Object.keys(scales),...c2.flatMap(k=>["C2_"+k,"C2_"+k+"_Etage","C2_"+k+"_Standorte"]),...["C3","C4"].flatMap(k=>["Mo","Di","Mi","Do","Fr"].map(d=>k+"_"+d)),...Array.from({length:6},(_,i)=>["C6_Gebaeude_"+(i+1),"C6_Raum_"+(i+1)]).flat(),...c7.flatMap(k=>["C7_"+k,"C7_"+k+"_Text"]),...c8.flatMap(k=>["C8_"+k,"C8_"+k+"_Text"])]);
 const booleanKeys=new Set(["no_exchange",...c2.map(k=>"C2_"+k),...c7.map(k=>"C7_"+k),...c8.map(k=>"C8_"+k),...["C3","C4"].flatMap(k=>["Mo","Di","Mi","Do","Fr"].map(d=>k+"_"+d))]);
 const safeMissing=x=>x==null||x==="";
 function create(data){
   const {people,interviews,edges,locations,answers}=data;
   if(![people,interviews,edges,locations,answers].every(Array.isArray))throw Error("Invalid source snapshot");
   const eligible=new Set(answers.filter(a=>a.question_key==="Einwilligung"&&a.answer===consent).map(a=>a.interview_id));
   const included=interviews.filter(i=>eligible.has(i.id)).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   const persons=people.filter(p=>included.some(i=>i.person_id===p.id));
   if(!persons.length||persons.some(p=>!personCode(p.code))||new Set(persons.map(p=>p.code)).size!==persons.length)throw Error("Invalid pseudonym population");
   const byId=new Map(persons.map(p=>[p.id,p.code])),iById=new Map(),interviewCounts=new Map(),locMap=new Map();
   const placeCode=(b,r)=>{
     if(!text(r))return null;
     const k=JSON.stringify([b??null,r]);if(!locMap.has(k))locMap.set(k,"L"+String(locMap.size+1).padStart(4,"0"));return locMap.get(k);
   };
   const rowsPeople=persons.slice().sort((a,b)=>a.code.localeCompare(b.code)).map(p=>({person_id:p.code,status_code:token(p.role_group,rawGroups),building:building(p.building),office_code:placeCode(building(p.building),p.room),professional_title_redacted:text(p.professional_title),unit_redacted:text(p.unit),notes_redacted:text(p.notes)}));
   const rowsInterviews=included.map(i=>{
     const p=byId.get(i.person_id);if(!p)throw Error("Missing consented person");
     const c=(interviewCounts.get(p)||0)+1;interviewCounts.set(p,c);const id="I-"+p+"-"+c;iById.set(i.id,{id,person:p});
     return {interview_id:id,person_id:p,status:cleanStatus(i.status),version:Number.isSafeInteger(i.version)&&i.version>=0?i.version:null,interviewer_redacted:text(i.interviewer_name),dates_redacted:!!(i.started_at||i.completed_at),notes_redacted:text(i.notes)};
   });
   const per=new Map();
   for(const a of answers){if(!iById.has(a.interview_id))continue;if(!per.has(a.interview_id))per.set(a.interview_id,new Map());per.get(a.interview_id).set(a.question_key,a.answer);}
   function sanitize(a){
     const key=a.question_key,x=a.answer,other=per.get(a.interview_id),person=iById.get(a.interview_id);
     if(!knownKeys.has(key))return {key:"UNKNOWN_QUESTION",value:null,state:"redacted"};
     if(safeMissing(x))return {key,value:null,state:"blank"};
     let v=null,state="coded";
     if(redactedKeys.has(key)||/_Text$/.test(key))state="redacted";
     else if(booleanKeys.has(key))v=bool(x);
     else if(key==="A1_Gruppe")v=token(x,rawGroups);
     else if(key==="A2_Kategorie")v=token(x,rawDisciplines);
     else if(key==="A4_Alter")v=token(x,rawAges);
     else if(key==="A5_Geschlecht")v=token(x,gender);
     else if(key==="A6_vor_NXT")v=x==="Ja"?true:x==="Nein"?false:null;
     else if(key==="Einwilligung")v=x===consent?true:null;
     else if(key==="Fragebogen_Version")state="redacted";
     else if(key in scales)v=token(x,scales[key]);
     else if(key==="C8_Anzahl")v=Number.isInteger(x)&&x>=0&&x<=100?x:null;
     else if(key==="C5_Ankunft")v=typeof x==="string"&&/^(1[0-6])(?: |$)/.test(x)?Number(x.slice(0,2)):x==="direkt an meinem Gebäude"?98:x==="anderer Ort"?99:null;
     else if(key==="C1_Gebaeude"||/^C6_Gebaeude_[1-6]$/.test(key))v=building(x);
     else if(key==="C1_Raum"||/^C6_Raum_[1-6]$/.test(key)){
       const b=key==="C1_Raum"?other?.get("C1_Gebaeude"):other?.get(key.replace("Raum","Gebaeude"));
       v=placeCode(building(b),x);
     }
     else if(/^C2_.+_Standorte$/.test(key)&&Array.isArray(x))v=x.map(site=>{
       if(!site||typeof site!=="object")return {building:null,floor:null,place_code:null};
       const b=building(site.building);
       return {building:b,floor:floor(site.floor),place_code:placeCode(b,site.floor)};
     });
     else if(/^C2_.+_Etage$/.test(key))v=placeCode(building(other?.get("C1_Gebaeude")),x);
     else state="redacted";
     if(v===null&&state==="coded")state="redacted";
     return {key,value:v,state};
   }
   const rowsAnswers=answers.filter(a=>iById.has(a.interview_id)).map(a=>({interview_id:iById.get(a.interview_id).id,person_id:iById.get(a.interview_id).person,...sanitize(a)}));
   const rowsEdges=edges.filter(e=>iById.has(e.interview_id)).map(e=>{
     if(!byId.has(e.source_person_id)||iById.get(e.interview_id).person!==byId.get(e.source_person_id))throw Error("Inconsistent source edge");
     const freq=typeof e.frequency==="string"&&/^[1-5]$/.test(e.frequency)?e.frequency:Number.isInteger(e.frequency)&&e.frequency>=1&&e.frequency<=5?String(e.frequency):null;
     const topics=Array.isArray(e.topics)?e.topics.filter(x=>["F","L","SV"].includes(x)):null;
     return {interview_id:iById.get(e.interview_id).id,source:byId.get(e.source_person_id),target:byId.get(e.target_person_id)??null,target_redacted:!byId.has(e.target_person_id),B2:topics,B3:freq,B4:val(e.exchange_mode,["S","G","B"]),B5:val(e.exchange_medium,["P","D","B"]),B6:bool(e.known_before_nxt),note_redacted:text(e.note)};
   });
   const rowsLocations=locations.filter(l=>byId.has(l.person_id)).map(l=>({person_id:byId.get(l.person_id),building:building(l.building),place_code:placeCode(building(l.building),l.place),frequency:val(l.frequency,["1","2","3","4","5"]),notes_redacted:text(l.notes)}));
   return {schema_version:VERSION,classification:"CONFIDENTIAL_PSEUDONYMISED_NOT_ANONYMOUS",scope:"consenting interviews only, original structured answers and directed nominations; no derived network metrics",codebook:{person_id:"Stable survey pseudonym",interview_id:"Pseudonymous reference within snapshot",state:"coded = retained controlled response or coded category; blank = empty original; redacted = withheld to avoid identifying detail",A1:"group code 1–4 in questionnaire order",A2:"field code 1–7 in questionnaire order",A4:"age group 1–5 in questionnaire order",A5:"category code 1–4 in questionnaire order",A6:"yes/no only; exact tenure redacted",B7_Wichtigkeit:"ordinal 1–5, ascending importance",C9_C13:"ordinal 1–5 in questionnaire order",C5:"campus site 10–16; 98 directly at own building; 99 other",place_code:"Snapshot-specific opaque place code; no mapping included",free_text:"All unrestricted texts, exact dates, initials, interview numbers and precise tenure excluded; no claim of complete anonymization."},persons:rowsPeople,interviews:rowsInterviews,answers:rowsAnswers,edges:rowsEdges,locations:rowsLocations,coverage:{interviews:rowsInterviews.length,answer_rows:rowsAnswers.length,redacted_answers:rowsAnswers.filter(a=>a.state==="redacted").length,blank_answers:rowsAnswers.filter(a=>a.state==="blank").length,directed_edges:rowsEdges.length}};
 }
 return Object.freeze({VERSION,create});
}
const api=createRawExport();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTRawExport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
