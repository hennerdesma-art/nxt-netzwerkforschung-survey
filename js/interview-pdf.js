/* NXT individual interview export. No external PDF service or extra network dependency.
 * The report is built from a saved snapshot, never from unsaved form state.
 * Canvas supplies Unicode-safe page graphics; an invisible PDF text layer carries
 * the original text via ActualText for copying/search in compatible PDF readers.
 */
(function(root){
  'use strict';
  const missing='Nicht erfasst / übersprungen';
  const present=v=>v!==undefined&&v!==null&&v!=='';
  const yes=v=>v===true||v===1||['ja','true','1','x'].includes(String(v).toLowerCase());
  const no=v=>v===false||v===0||['nein','false','0'].includes(String(v).toLowerCase());
  const binary=v=>yes(v)?'Ja':no(v)?'Nein':present(v)?raw(v):missing;
  function raw(v){
    if(!present(v))return missing;
    if(typeof v==='boolean')return v?'Ja':'Nein';
    if(Array.isArray(v))return v.length?v.map(raw).join('; '):'Keine Einträge';
    if(typeof v==='object')return Object.entries(v).map(([k,x])=>k+': '+raw(x)).join('; ');
    return String(v);
  }
  function optionLabel(value,options){
    if(!present(value))return missing;
    const item=(options||[]).find(x=>String(Array.isArray(x)?x[0]:x)===String(value));
    return Array.isArray(item)?String(item[1]):item!==undefined?String(item):raw(value);
  }
  function dateLabel(value){if(!present(value))return missing;const d=new Date(value);return Number.isNaN(d.getTime())?raw(value):d.toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'});}
  function buildReport({person,interview,answers,edges,locations,people,questionnaire:Q}){
    if(!person||!interview||interview.status!=='completed'||interview.person_id!==person.id)throw Error('Nur abgeschlossene Interviews können exportiert werden.');
    Q=Q||{};edges=edges||[];locations=locations||[];people=people||[];
    const a=Array.isArray(answers)?Object.fromEntries(answers.map(x=>[x.question_key,x.answer])):{...(answers||{})};
    const used=new Set();const groups=[];let group;
    function get(key){used.add(key);return a[key];}
    function section(title){group={title,rows:[]};groups.push(group);}
    function row(label,value){group.rows.push({label:String(label),value:raw(value)});}
    function q(num,title,value){row(num+' · '+(title||num),value);}
    const peopleById=new Map(people.map(p=>[p.id,p]));
    const ownEdges=edges.filter(e=>e.interview_id===interview.id&&e.source_person_id===person.id);
    const qA=Q.questionsA||{},qC=Q.questionsC||{};
    section('Einwilligung und Interviewdaten');
    row(Q.consent_question||'Einwilligung',get('Einwilligung'));
    row('Interview-Nr.',get('Interview_Nr'));
    row('Kürzel der interviewenden Person',interview.interviewer_name||get('Kuerzel'));used.add('Kuerzel');
    row('Interviewdatum',get('Datum'));
    row('Gespeicherte Fragebogenversion',get('Fragebogen_Version'));
    row('Letzte Speicherung',dateLabel(interview.updated_at));
    section('Teil A · Angaben zur Person');
    for(const [number,key] of [['A1','A1_Gruppe'],['A2','A2_Kategorie'],['A3','A3_Selbstbezeichnung'],['A4','A4_Alter'],['A5','A5_Geschlecht'],['A6','A6_vor_NXT'],['A6.1','A6_seit']])q(number,qA[number],get(key));
    section('Teil B · Fachlicher Austausch');
    const noExchange=get('no_exchange');
    row('B1 · Fachlicher Austausch in den letzten 6 Monaten',ownEdges.length+' gespeicherte positive Nennung(en). '+(yes(noExchange)?'Ausdrücklich keine Austauschpartner genannt.':!ownEdges.length?'Keine positive Nennung gespeichert; dies ist nicht gleichbedeutend mit einer ausdrücklich bestätigten Negativantwort.':'Nicht aufgeführte Personen haben keine gespeicherte positive Nennung.'));
    for(const e of ownEdges.slice().sort((x,y)=>String(peopleById.get(x.target_person_id)?.code||'').localeCompare(String(peopleById.get(y.target_person_id)?.code||''),'de',{numeric:true}))){
      const p=peopleById.get(e.target_person_id);
      const topics=(Array.isArray(e.topics)?e.topics:[e.topics]).filter(present).map(t=>optionLabel(t==='S'?'SV':t==='A'?'F+L+SV':t,Q.b2));
      row('B1–B6 · '+(p?[p.code,p.full_name].filter(Boolean).join(' · '):'Nicht mehr zuordenbare Person'),[
        'B2 Gesprächsinhalte: '+(topics.length?topics.join(', '):missing),
        'B3 Häufigkeit: '+optionLabel(e.frequency,Q.b3),
        'B4 Zustandekommen: '+optionLabel(e.exchange_mode,Q.b4),
        'B5 Austauschmedium: '+optionLabel(e.exchange_medium,Q.b5),
        'B6 Vor NXT persönlich bekannt: '+binary(e.known_before_nxt),
        ...(present(e.note)?['Interne Anmerkung: '+raw(e.note)]:[])
      ].join('\n'));
    }
    q('B7',Q.b7_question,get('B7_Wichtigkeit'));
    section('Teil C · Wege und Orte');
    q('C1',qC.C1,'Gebäude: '+raw(get('C1_Gebaeude'))+'\nRaum: '+raw(get('C1_Raum')));
    const c2=[];
    for(const [key,label] of Q.spacesC2||[]){
      const base='C2_'+key,value=get(base),entries=get(base+'_Standorte'),floor=get(base+'_Etage');
      let detail='';
      if(Array.isArray(entries)&&entries.length)detail=entries.map(x=>[x?.building?'Gebäude '+x.building:'',x?.floor?'Etage / Flur '+x.floor:''].filter(Boolean).join(', ')||raw(x)).join('; ');
      else if(present(floor))detail='Etage / Flur: '+raw(floor)+' (ältere Standortangabe)';
      c2.push(label+': '+binary(value)+(detail?' · '+detail:''));
    }
    q('C2',qC.C2,c2.join('\n')||missing);
    for(const key of ['C3','C4']){
      const list=(Q.weekdays||[]).map(([code,label])=>({label,v:get(key+'_'+code)}));
      const selected=list.filter(x=>yes(x.v)).map(x=>x.label),unknown=list.filter(x=>!yes(x.v)&&!no(x.v)).map(x=>x.label);
      q(key,qC[key],selected.length?selected.join(', ')+(unknown.length?'\nNicht erfasst: '+unknown.join(', '):''):list.some(x=>no(x.v))?'Keine Tage ausgewählt'+(unknown.length?'\nNicht erfasst: '+unknown.join(', '):''):missing);
    }
    const arrival=get('C5_Ankunft'),arrivalText=get('C5_anderer_Ort');
    q('C5',qC.C5,optionLabel(arrival,Q.arrivals)+(present(arrivalText)?'\nSonstiger Ort: '+raw(arrivalText):''));
    const c6=[];const remaining=locations.slice().filter(l=>l.person_id===person.id);
    function roomLine(building,place,extra){return [present(building)?'Gebäude '+raw(building):'',present(place)?'Raum '+raw(place):'',present(extra?.frequency)?'Häufigkeit: '+raw(extra.frequency):'',present(extra?.notes)?'Notiz: '+raw(extra.notes):''].filter(Boolean).join(' · ');}
    for(let i=1;i<=6;i++){
      const b=get('C6_Gebaeude_'+i),r=get('C6_Raum_'+i);
      if(present(b)||present(r)){const j=remaining.findIndex(l=>String(l.building||'')===String(b||'')&&String(l.place||'')===String(r||''));const extra=j>=0?remaining.splice(j,1)[0]:null;c6.push('Eintrag '+i+': '+roomLine(b,r,extra));}
    }
    for(const l of remaining){const line=roomLine(l.building,l.place,l);if(line)c6.push('Weiterer gespeicherter Ort: '+line);}
    q('C6',qC.C6,c6.join('\n')||missing);
    const c7=[];
    for(const [key,label] of Q.placesC7||[]){const v=get('C7_'+key),note=key.startsWith('Sonstige')?get('C7_'+key+'_Text'):undefined;c7.push(label+': '+binary(v)+(present(note)?' · '+raw(note):''));}
    q('C7',qC.C7,c7.join('\n')||missing);
    const c8=(Q.encountersC8||[]).map(([key,label])=>({label,v:get('C8_'+key)}));const chosen=c8.filter(x=>yes(x.v)).map(x=>x.label);const c8text=get('C8_Sonstige_Text');used.add('C8_Anzahl');
    q('C8',qC.C8,(chosen.length?chosen.join('\n'):c8.some(x=>no(x.v))?'Keine Orte ausgewählt':missing)+(present(c8text)?'\nSonstige Gebäude / Raum: '+raw(c8text):''));
    for(const key of ['C9','C10','C11','C12','C13'])q(key,qC[key],get(key));
    const extra=Object.keys(a).filter(k=>!used.has(k));
    if(extra.length||present(interview.notes)){
      section('Weitere gespeicherte Angaben');
      if(present(interview.notes))row('Interne Interviewnotizen',interview.notes);
      for(const key of extra.sort())row((Q.codebook||[]).find(r=>r[0]===key)?.[2]||key,a[key]);
    }
    return {title:'Interviewprotokoll',person:[person.code,person.full_name].filter(Boolean).join(' · '),groups,version:interview.version,code:person.code||'Interview'};
  }

  const W=595.28,H=841.89,M=43,TOP=91,BOTTOM=H-52;
  const COLORS={ink:'#15343d',muted:'#61777e',teal:'#008b92',line:'#d9e7e8',light:'#eaf5f5'};
  const font=(size,bold=false)=>`${bold?'600':'400'} ${size}px Arial, sans-serif`;
  async function loadLogo(){return new Promise(resolve=>{const img=new Image();let done=false;const finish=v=>{if(!done){done=true;resolve(v);}};img.onload=()=>finish(img);img.onerror=()=>finish(null);img.src='./assets/nxt-logo.png';setTimeout(()=>finish(null),1500);});}
  function layoutReport(report,logo,makeCanvas=()=>document.createElement('canvas')){
    const pages=[];let page,ctx,y;
    function line(text,x,baseline,size=10,bold=false,color=COLORS.ink){ctx.font=font(size,bold);ctx.fillStyle=color;ctx.fillText(text,x,baseline);page.text.push({text,x,y:baseline,size,bold});}
    function measure(text,size,bold){ctx.font=font(size,bold);return ctx.measureText(text).width;}
    function wrap(value,width,size,bold=false){
      const result=[];
      for(const paragraph of String(value??'').replace(/\r\n?/g,'\n').split('\n')){
        let current='';
        for(const word of paragraph.split(/\s+/).filter(Boolean)){
          if(measure(word,size,bold)>width){
            if(current){result.push(current);current='';}
            for(const ch of Array.from(word)){if(current&&measure(current+ch,size,bold)>width){result.push(current);current='';}current+=ch;}
          }else if(current&&measure(current+' '+word,size,bold)>width){result.push(current);current=word;}
          else current+=(current?' ':'')+word;
        }
        result.push(current);
      }
      return result.length?result:[''];
    }
    function rule(at){ctx.strokeStyle=COLORS.line;ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(M,at);ctx.lineTo(W-M,at);ctx.stroke();}
    function newPage(){
      const canvas=makeCanvas();canvas.width=Math.ceil(W*2);canvas.height=Math.ceil(H*2);ctx=canvas.getContext('2d');ctx.scale(canvas.width/W,canvas.height/H);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);page={canvas,text:[]};pages.push(page);
      ctx.fillStyle=COLORS.teal;ctx.fillRect(0,0,W,5);
      if(logo&&logo.naturalWidth){const h=31,w=Math.min(170,h*logo.naturalWidth/logo.naturalHeight);ctx.drawImage(logo,M,20,w,h);}else line('NXT',M,43,23,true,COLORS.teal);
      const header='NETZWERKFORSCHUNG';line(header,W-M-measure(header,9,true),35,9,true,COLORS.muted);
      rule(63);line('Interviewprotokoll · vertraulich',M,78,9,true,COLORS.muted);
      y=TOP;
    }
    function ensure(h){if(y+h>BOTTOM)newPage();}
    function drawLines(lines,size,bold,color,indent=0){for(const txt of lines){ensure(size*1.35);line(txt,M+indent,y+size,size,bold,color);y+=size*1.38;}}
    function heading(title){const lines=wrap(title,W-2*M-16,13,true);ensure(lines.length*18+52);ctx.fillStyle=COLORS.light;ctx.fillRect(M,y,W-2*M,lines.length*18+12);let baseline=y+17;for(const t of lines){line(t,M+8,baseline,13,true,COLORS.teal);baseline+=18;}y+=lines.length*18+21;}
    function drawRow(r){
      const label=wrap(r.label,W-2*M-10,10.4,true),answer=wrap(r.value,W-2*M-10,10.6,false);
      const blockHeight=label.length*14.4+answer.length*14.7+17;
      // Keep ordinary answers and each exchange partner together. Only very
      // long free-text answers may continue on a new page.
      ensure(blockHeight<=BOTTOM-TOP?blockHeight:label.length*14.4+45);
      drawLines(label,10.4,true,COLORS.ink,4);y+=2;
      for(const txt of answer){
        if(y+14.7>BOTTOM){newPage();drawLines(wrap(r.label+' (Fortsetzung)',W-2*M-10,10.4,true),10.4,true,COLORS.teal,4);y+=3;}
        drawLines([txt],10.6,false,COLORS.ink,4);
      }
      if(y+15<=BOTTOM){y+=7;rule(y);y+=8;}else y=BOTTOM;
    }
    newPage();drawLines(wrap(report.title,W-2*M,23,true),23,true,COLORS.ink);y+=4;
    drawLines(wrap(report.person,W-2*M,15,true),15,true,COLORS.teal);y+=7;
    drawLines(wrap('Status: Durchgeführt · Gespeicherte Version: '+raw(report.version),W-2*M,10),10,false,COLORS.muted);y+=7;
    drawLines(wrap('Personenbezogene Forschungsdaten. Nur für den internen, autorisierten Gebrauch. Nicht ausgefüllte Antworten werden ausdrücklich gekennzeichnet. Fragetexte gemäß aktuellem Fragebogen; gespeicherte Antworten bleiben unverändert.',W-2*M,9.5),9.5,false,COLORS.muted);y+=12;
    for(const group of report.groups){heading(group.title);for(const r of group.rows)drawRow(r);y+=6;}
    // Draw the page numbers only after the total page count is known.
    pages.forEach((p,i)=>{page=p;ctx=p.canvas.getContext('2d');rule(H-39);line('NXT Netzwerkforschung  |  Vertraulich',M,H-23,8,false,COLORS.muted);const n='Seite '+(i+1)+' / '+pages.length;line(n,W-M-measure(n,8,false),H-23,8,false,COLORS.muted);});
    return pages;
  }
  const ascii=s=>new TextEncoder().encode(s);
  function utf16Hex(str){let hex='FEFF';for(let i=0;i<str.length;i++)hex+=str.charCodeAt(i).toString(16).padStart(4,'0').toUpperCase();return hex;}
  function safeText(str){return str.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?').replace(/([\\()])/g,'\\$1');}
  function makePdf(pages){
    const chunks=[];let length=0;const offsets=[0];
    const append=v=>{const b=typeof v==='string'?ascii(v):v;chunks.push(b);length+=b.length;};
    const object=(id,parts)=>{offsets[id]=length;append(id+' 0 obj\n');for(const v of parts)append(v);append('\nendobj\n');};
    append('%PDF-1.7\n');append(new Uint8Array([37,226,227,207,211,10]));
    object(1,['<< /Type /Catalog /Pages 2 0 R /Lang (de-DE) >>']);
    object(2,[`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>(4+3*i)+' 0 R').join(' ')}] >>`]);
    object(3,['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']);
    pages.forEach((p,i)=>{
      const id=4+3*i,imgId=id+1,streamId=id+2;
      const jpg=Uint8Array.from(atob(p.canvas.toDataURL('image/jpeg',.93).split(',')[1]),c=>c.charCodeAt(0));
      object(id,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${imgId} 0 R >> /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`]);
      object(imgId,[`<< /Type /XObject /Subtype /Image /Width ${p.canvas.width} /Height ${p.canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,jpg,'\nendstream']);
      let drawing=`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q\n`;
      // ActualText preserves Unicode (including umlauts and non-Latin names).
      for(const t of p.text){if(t.text)drawing+=`/Span << /ActualText <${utf16Hex(t.text)}> >> BDC\nBT /F1 ${t.size} Tf 3 Tr 1 0 0 1 ${t.x.toFixed(2)} ${(H-t.y).toFixed(2)} Tm (${safeText(t.text)}) Tj ET\nEMC\n`;}
      const b=ascii(drawing);object(streamId,[`<< /Length ${b.length} >>\nstream\n`,b,'endstream']);
    });
    const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(let i=1;i<offsets.length;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n');append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks,{type:'application/pdf'});
  }
  async function create(snapshot){const report=buildReport(snapshot);const logo=await loadLogo();return makePdf(layoutReport(report,logo));}
  async function download(snapshot){const blob=await create(snapshot);const code=String(snapshot.person.code||'Interview').replace(/[^A-Za-z0-9_-]/g,'_');const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='NXT_Interview_'+code+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  // Keep the existing data-access/RLS model and recheck the active admin role.
  // Read only the saved selected interview; abort if its status/version changes.
  async function loadSnapshot(db,userId,personId,questionnaire){
    if(!db||!userId||!personId)throw Error('Keine gültige Anmeldung.');
    async function read(query){const {data,error}=await query;if(error)throw error;return data;}
    async function checkAdmin(){
      const member=await read(db.from('survey_members').select('role,active').eq('user_id',userId).maybeSingle());
      if(!member?.active||member.role!=='admin')throw Error('PDF-Export ist nur für Administratoren freigegeben.');
    }
    await checkAdmin();
    const [person,interview]=await Promise.all([
      read(db.from('persons').select('id,code,full_name').eq('id',personId).maybeSingle()),
      read(db.from('interviews').select('*').eq('person_id',personId).maybeSingle())
    ]);
    if(!person||!interview||interview.status!=='completed'||interview.person_id!==person.id)
      throw Error('Nur abgeschlossene Interviews können exportiert werden.');
    const [answers,edges,locations]=await Promise.all([
      read(db.from('answers').select('question_key,answer').eq('interview_id',interview.id)),
      read(db.from('edges').select('*').eq('interview_id',interview.id).eq('source_person_id',person.id)),
      read(db.from('locations').select('*').eq('person_id',person.id))
    ]);
    const ids=[...new Set((edges||[]).map(e=>e.target_person_id).filter(Boolean))];
    const people=ids.length?await read(db.from('persons').select('id,code,full_name').in('id',ids)):[];
    const current=await read(db.from('interviews').select('id,person_id,status,version,updated_at').eq('id',interview.id).maybeSingle());
    if(!current||current.person_id!==person.id||current.status!=='completed'||current.version!==interview.version||current.updated_at!==interview.updated_at)
      throw Error('Das Interview wurde inzwischen geändert. Bitte aktualisieren und erneut herunterladen.');
    await checkAdmin();
    return {person,interview,answers:answers||[],edges:edges||[],locations:locations||[],people:people||[],questionnaire};
  }
  root.NXTInterviewPDF=Object.freeze({buildReport,layoutReport,makePdf,create,download,loadSnapshot});
})(typeof window!=='undefined'?window:globalThis);