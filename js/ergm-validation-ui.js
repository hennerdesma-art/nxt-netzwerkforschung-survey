/* NXT · one-click, resumable scientific validation. No storage or server writes. */
(function(root){
  'use strict';
  const V=root.NXTValidation,R=root.NXTValidationRunner,lib=root.NXTERGM;
  const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=x=>Number.isFinite(x)?x.toLocaleString('de-DE',{maximumFractionDigits:4}):'–';
  const labels={pending:'Offen',running:'Läuft',computed:'Berechnet · prüfen',partial:'Teilresultat · prüfen',error:'Fehler',timeout:'Zeitlimit',cancelled:'Abgebrochen',unavailable:'Nicht verfügbar',duplicate:'Identisch',skipped:'Übersprungen'};
  const list=x=>Array.isArray(x)?x:[];
  function download(name,content,type='application/json'){
    const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));
    const a=document.createElement('a');a.download=name;a.href=url;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }
  function create({load,authorize,changed}){
    let el=null,snapshot=null,sourceHash='',runtime=null,worker=null,workerReject=null,preparing=false,standardBusy=false,disposed=false,notice='',selected='M05',include=true,quick=false,phase='',timer=null,startTime=0,generation=0,spatialInput=false;
    const selection=()=>selected==='all'?lib.models.map(m=>m.id):selected==='main'?['M05','M06']:[selected];
    const close=()=>{runtime?.close();runtime=null;if(worker){worker.terminate();worker=null;workerReject?.(Error('Abgebrochen'));workerReject=null;}};
    async function guard(){
      await authorize();if(disposed)throw Error('Sitzung beendet.');
      const current=await load(spatialInput);
      const h=await V.hash([V.version,current.h,current.validation]);
      if(disposed||h!==runner.plan?.input)throw Error('Forschungsdaten geändert. Neue Prüfung erforderlich.');
      await authorize();
    }
    const runner=R.create({guard,close,update(){
      render();
    },estimate(j,data){
      if(!runtime)phase='R wird geladen';
      runtime??=root.NXTRuntime.create(m=>{phase=m;renderStatus();});
      return runtime.run(lib.inputs(data)+'\n'+lib.script(j.formula,j.seed,{start:j.start})).catch(e=>{
        if(!phase.startsWith('Modell wird')){e.bootstrapFailure=true;e.message='WebR konnte nicht geladen werden; Serie pausiert. '+e.message;}
        throw e;
      });
    },supplement(j,data){
      return new Promise((resolve,reject)=>{
        worker=new Worker('../js/nxt-analysis.js?v=validation1');workerReject=reject;
        worker.onmessage=({data:d})=>{if(!d.result&&!d.error)return;worker?.terminate();worker=null;workerReject=null;d.error?reject(Error(d.error)):resolve(d.result);};
        worker.onerror=()=>{worker?.terminate();worker=null;workerReject=null;reject(Error('M07/M08 Worker nicht verfügbar.'));};
        worker.postMessage({validationSupplement:true,data});
      });
    }});
    const busy=()=>preparing||runner.busy;
    const btn=(action,label,primary=false,disabled=false)=>'<button type="button" class="btn btn-'+(primary?'primary':'light')+'" data-val="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
    function detail(j){
      const a=j.result;if(!a)return j.reason?'<p>'+esc(j.reason)+'</p>':'';
      const table=(headers,rows)=>'<div class="er-scroll" tabindex="0"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      if(!j.model)return '<p>Explorative Rang-/Residualpermutationsdiagnostik: kein inferenzieller p-Wert. Beides zählt in beiden Sammelgruppen.</p>'+
        '<h4>M07 · Häufigkeit</h4>'+table(['Kontrollen','n','Δ Rang je +0,10 J','t','Permutationen gültig / geplant','Hinweis'],list(a.ordinal).map((z,i)=>[i?'F, G, P, B, L':'Keine',fmt(z.n),fmt(z.slope*.1),fmt(z.t),fmt(z.valid)+' / '+fmt(z.count),z.error||'Explorativ']))+
        '<h4>M08 · Austauschform</h4>'+table(['Kategorie','Paare','Ø Jaccard'],[...list(a.modes).map(z=>[(z.mode==='S'?'Spontan':z.mode==='G'?'Geplant':z.mode==='B'?'Beides':'Unbekannt')+' (exklusiv)',z.n,fmt(z.mean)]),...list(a.combined).map(z=>[z.mode==='S'?'Spontan inkl. Beides':'Geplant inkl. Beides',z.n,fmt(z.mean)])]);
      const ref=runner.plan.jobs.find(z=>z.model===j.model&&z.key==='reference')?.result;
      let html='<p>'+esc(a.R)+' · '+esc(Object.entries(a.packages||{}).map(([k,v])=>k+' '+v).join(' · '))+' · Rang '+fmt(a.design?.rank)+' / '+fmt(a.design?.columns)+' · Kondition '+fmt(a.design?.kappa)+' · Min. ESS '+fmt(a.ess)+'</p><pre>'+esc(j.formula)+'</pre>';
      html+=table(['Term','β','SE','95-%-KI','p','OR +0,10 J','Δ β zur Referenz'],a.terms.map(t=>[t.term,fmt(t.beta),fmt(t.se),fmt(t.low)+' – '+fmt(t.high),fmt(t.p),['edgecov.J','edgecov.JF','edgecov.JB'].includes(t.term)?fmt(Math.exp(.1*t.beta)):'–',fmt(t.beta-ref?.terms.find(z=>z.term===t.term)?.beta)]));
      html+='<h4>GOF · 100 Simulationen / gleiche Beobachtungsmaske</h4>'+table(['Merkmal','Beobachtet','Mittel','Simulationsbereich'],[...list(a.gof),...list(a.gof_full?.summary)].map(g=>[g.measure,fmt(g.observed),fmt(g.mean),fmt(g.low)+' – '+fmt(g.high)]));
      html+='<p>Vollnetz: annähernd leer '+fmt(a.gof_full?.near_empty)+' · annähernd vollständig '+fmt(a.gof_full?.near_full)+'.</p>';
      for(const [name,ch] of Object.entries(a.chains_full||{}))html+='<h4>'+esc(name)+' · '+esc(ch?.status||'nicht verfügbar')+'</h4>'+table(['Kette / Term','ESS','SD','ACF Lag 1','ACF Lag 10'],list(ch?.chains).flatMap((x,k)=>list(x.terms).map((t,i)=>[(k+1)+' · '+t,fmt(x.ess?.[i]),fmt(x.sd?.[i]),fmt(x.acf?.[i]?.[1]),fmt(x.acf?.[i]?.[10])])));
      html+='<p>Vollständiger Kettenverlauf und alle ACF-Lags im Export.</p>';
      if(a.covariance)html+='<h4>Kovarianz</h4>'+table(['Term',...a.covariance.terms],a.covariance.matrix.map((row,i)=>[a.covariance.terms[i],...row.map(fmt)]));
      html+='<h4>Bedingte Wahrscheinlichkeit · Δ J = +0,10</h4>'+table(['NA als','F','Dyaden','p₀','p₁','Δ p','95-%-KI'],list(a.contrast).map(c=>[c.fill,c.group,c.n,fmt(c.p0),fmt(c.p1),fmt(c.delta),fmt(c.low)+' – '+fmt(c.high)]));
      html+='<p>'+esc([...list(a.warnings),...list(a.diagnostic_errors)].join(' | '))+'</p>';
      return html;
    }
    function renderStatus(){
      if(!el?.isConnected)return;
      const p=runner.plan,entries=p?[...p.jobs,...p.supplemental]:[],n=entries.filter(j=>!['pending','running'].includes(j.status)).length;
      const current=entries.find(j=>j.status==='running');
      const info=el.querySelector('[data-val-info]');
      if(info)info.textContent=[notice,current?current.id+' · '+phase:'',busy()?'Laufzeit '+Math.floor((Date.now()-startTime)/1000)+' s':'',p?n+' / '+entries.length+' Varianten dokumentiert':''].filter(Boolean).join(' · ');
    }
    function render(){
      if(!el?.isConnected)return;
      const p=runner.plan,entries=p?[...p.jobs,...p.supplemental]:[],disabled=busy()||standardBusy?'disabled':'';
      const has=p&&entries.some(j=>['pending','error','timeout','cancelled','partial','skipped'].includes(j.status));
      const running=entries.find(j=>j.status==='running');
      const opened=new Set([...el.querySelectorAll('details[open][data-val-detail]')].map(x=>x.dataset.valDetail));
      const focus=el.contains(document.activeElement)?(document.activeElement?.dataset?.val||(['valSelect','valComplement','valQuick'].find(k=>document.activeElement.hasAttribute('data-'+k.replace(/[A-Z]/g,x=>'-'+x.toLowerCase()))))):null;
      el.innerHTML='<section class="er-validation" aria-label="Wissenschaftliche Validierung"><h3>Wissenschaftliche Validierung</h3><p>Vorab festgelegte Sensitivitätsvarianten, unabhängige Seeds, vollständige verfügbare Diagnostik und ergänzende Analysen. Die Standardmodelle bleiben unverändert.</p>'+
        '<div class="er-actions"><label>Modellauswahl <select data-val-select '+disabled+'>'+[...lib.models.map(m=>[m.id,m.id+' · '+m.name]),['main','M05 und M06'],['all','Alle M01–M06']].map(([id,label])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label><label><input type="checkbox" data-val-complement '+(include?'checked':'')+' '+disabled+'> M07/M08 ergänzen</label><label><input type="checkbox" data-val-quick '+(quick?'checked':'')+' '+disabled+'> Teilprüfung (verkürzt)</label></div>'+
        '<p>Maximal '+selection().reduce((s,id)=>s+({M01:8,M02:10,M03:20,M04:21,M05:23,M06:23}[id]),0)+' ERGM-Läufe in der Vollprüfung · höchstens 10 Minuten je Versuch. Identische Eingaben werden nur einmal berechnet. Ergebnisse bleiben vorläufig.</p>'+
        '<div class="er-actions">'+btn('start',(p?'Neue ':'')+(quick?'Teilprüfung starten':'Vollprüfung starten'),true,busy()||standardBusy)+btn('plan','Prüfplan anzeigen',false,busy()||standardBusy)+(has?btn('resume','Offene Läufe fortsetzen',false,busy())+btn('retry','Fehler / Teilresultate wiederholen',false,busy()):'')+(busy()?btn('pause','Nach aktuellem Lauf pausieren',false,preparing)+btn('cancel','Abbrechen'):'')+'</div>'+
        '<p class="er-status" data-val-info role="status" aria-live="polite"></p>'+
        (p?'<p>Prüfplan '+esc(p.selection.join(', '))+' · '+(p.quick?'Teilprüfung':'Vollprüfung')+' · Datenstand '+esc(p.input.slice(0,12))+' · '+p.baseline.n+' Personen · '+p.baseline.observed+' bekannte / '+p.baseline.dyads+' mögliche Paare · '+p.baseline.edges+' regelmäßige Kontakte. '+(p.baseline.n===36&&p.baseline.dyads===630&&p.baseline.observed===622&&p.baseline.edges===159?'':'<strong>Abweichung vom dokumentierten Referenzstand 36/630/622/159. Neue Vergleichsgrundlage.</strong>')+'</p>'+
        '<p>'+p.jobs.filter(j=>!['unavailable','duplicate'].includes(j.status)).length+' eigenständige ERGM-Aufträge · '+p.supplemental.filter(j=>j.status!=='unavailable').length+' ergänzende Auswertungen.</p><progress aria-label="Prüffortschritt" max="'+entries.length+'" value="'+entries.filter(j=>!['pending','running'].includes(j.status)).length+'"></progress>'+
        '<p>'+['computed','partial','error','timeout','cancelled','unavailable','duplicate','pending'].map(k=>labels[k]+': '+entries.filter(j=>j.status===k).length).join(' · ')+'</p>'+
        '<div class="er-scroll" tabindex="0" role="region" aria-label="Variantenliste"><table><thead><tr><th>Variante</th><th>Status</th><th>Bekannt / Kanten</th><th>β J / Interaktion</th><th>Min. ESS</th></tr></thead><tbody>'+entries.map(j=>{const effect=j.result?.terms?.find(t=>t.term===(j.model==='M06'?'edgecov.JF':'edgecov.J'));return '<tr><th scope="row">'+esc(j.id)+' · '+esc(j.label)+'</th><td>'+esc(labels[j.status])+(j.alias?' → '+esc(j.alias):'')+(j.reason?'<small>'+esc(j.reason)+'</small>':'')+'</td><td>'+(j.stats?j.stats.observed+' / '+j.stats.edges:'–')+'</td><td>'+fmt(effect?.beta)+' '+(effect?'['+fmt(effect.low)+'; '+fmt(effect.high)+']':'')+'</td><td>'+fmt(j.result?.ess)+'</td></tr>';}).join('')+'</tbody></table></div>'+
        entries.filter(j=>j.result||j.reason).map(j=>'<details class="er-info" data-val-detail="'+esc(j.id)+'" '+(opened.has(j.id)?'open':'')+'><summary>'+esc(j.id)+' · '+esc(j.label)+' · '+esc(labels[j.status])+'</summary>'+(opened.has(j.id)?detail(j):'')+'</details>').join(''):'')+
        '<h4>Reproduzierbarkeit und Export</h4><p>Private Forschungsablage verwenden. Kein automatischer Upload. Importierte Ergebnisse sind als solche gekennzeichnet; keine wissenschaftliche Freigabe.</p><div class="er-actions">'+btn('json','Checkpoint JSON',false,!p||preparing)+btn('xlsx','Excel herunterladen',false,!p||preparing)+btn('r','R-Stapel privat',false,!p||busy())+btn('input','R-Eingabe JSON privat',false,!p||busy())+btn('import','Checkpoint laden',false,busy())+'<input type="file" data-val-file accept=".json,application/json" hidden aria-label="Validierungscheckpoint"></div></section>';
      for(const d of el.querySelectorAll('[data-val-detail]'))d.addEventListener('toggle',()=>{if(d.open&&d.children.length===1){const j=entries.find(x=>x.id===d.dataset.valDetail);d.insertAdjacentHTML('beforeend',detail(j));}});
      if(focus)(el.querySelector('[data-val="'+focus+'"]')||el.querySelector('[data-'+focus.replace(/[A-Z]/g,x=>'-'+x.toLowerCase())+']'))?.focus({preventScroll:true});
      renderStatus();
    }
    async function prepare(file,ticket){
      let f;
      if(file){
        if(file.size>300*1024*1024)throw Error('Checkpoint zu groß.');
        f=JSON.parse(await file.text());
        selected=f.selection?.length===6?'all':f.selection?.length===2&&f.selection.includes('M05')&&f.selection.includes('M06')?'main':f.selection?.[0];
        include=f.complement===true;quick=f.quick===true;
      }
      spatialInput=V.requiresLocations(selection(),include);
      let current=await load(spatialInput);await authorize();if(disposed||ticket!==generation)throw Error('Sitzung beendet.');
      let p=await V.plan(current.validation,selection(),include,quick,current.h);
      // Older M01/M03 checkpoints included the complete site data even when unused.
      if(f&&!spatialInput&&f.input!==p.input){
        current=await load(true);await authorize();p=await V.plan(current.validation,selection(),include,quick,current.h);spatialInput=true;
      }
      if(f)R.restore(p,f);
      if(disposed||ticket!==generation)return;
      snapshot=current.validation;sourceHash=current.h;runner.setPlan(p);
      notice=f?'Checkpoint geprüft · importierte Ergebnisse sind nicht unabhängig verifiziert.':'Prüfmanifest erstellt.';
    }
    async function action(a,file){
      if(a==='cancel'){generation++;runner.cancel();preparing=false;notice='Abgebrochen · Zwischenstand erhalten.';changed();render();return;}
      if(a==='pause'){runner.pause();notice='Pause nach dem laufenden Versuch angefordert.';renderStatus();return;}
      const exportAction=['json','xlsx','r','input'].includes(a);
      if(standardBusy||busy()&&!exportAction)return;
      if(exportAction){
        try{
          await guard();const p=runner.plan;if(!p||disposed)return;const f=R.checkpoint(p),name='NXT_Validierung_'+p.input.slice(0,12);
          if(a==='json')download(name+'.json',JSON.stringify(f));
          if(a==='xlsx')download(name+'.xlsx',root.NXTValidationWorkbook.exportWorkbook(f),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          if(a==='r')download(name+'.R',R.batch(p),'text/plain;charset=utf-8');
          if(a==='input')download(name+'_R_Eingabe.json',JSON.stringify({snapshot,checkpoint:f}));
          notice='Privater Download vorbereitet.';renderStatus();
        }catch(e){if(!disposed){notice=e.message;runner.clear();snapshot=null;render();}}
        return;
      }
      const ticket=++generation;preparing=true;startTime=Date.now();notice='Daten und Zugriff werden geprüft';changed();render();
      const ownTimer=setInterval(renderStatus,1000);timer=ownTimer;
      try{
        if(['start','plan','import'].includes(a))await prepare(file,ticket);
        if(disposed||ticket!==generation)return;
        preparing=false;
        if(['start','resume','retry'].includes(a)){
          notice='Prüfung läuft';await runner.run(a==='retry');if(ticket!==generation||disposed)return;const entries=[...runner.plan.jobs,...runner.plan.supplemental];
          notice=entries.some(j=>['pending','running','cancelled','skipped'].includes(j.status))?'Serie angehalten · Status und Diagnostik prüfen.':entries.every(j=>['computed','duplicate'].includes(j.status))?'Prüfung vollständig berechnet · Wissenschaftliche Bewertung offen.':'Prüfung beendet · Fehlende oder fehlerhafte Varianten und Diagnostik prüfen.';
        }
      }catch(e){if(!disposed&&ticket===generation){notice=String(e.message).slice(0,500);runner.clear();snapshot=null;}}
      finally{clearInterval(ownTimer);if(!disposed&&ticket===generation){preparing=false;changed();render();}}
    }
    return {get busy(){return busy();},destroy(){disposed=true;generation++;clearInterval(timer);runner.clear();snapshot=null;sourceHash='';el=null;},mount(host,model,locked=false){
      standardBusy=locked;el=host;if(!el)return;
      if(!runner.plan&&!busy())selected=model||selected;
      el.onclick=e=>{const b=e.target.closest('[data-val]');if(!b)return;if(b.dataset.val==='import')el.querySelector('[data-val-file]').click();else action(b.dataset.val);};
      el.onchange=e=>{if(e.target.matches('[data-val-select]')){selected=e.target.value;if(selected==='all')include=true;render();}if(e.target.matches('[data-val-complement]'))include=e.target.checked;if(e.target.matches('[data-val-quick]')){quick=e.target.checked;render();}if(e.target.matches('[data-val-file]')&&e.target.files[0])action('import',e.target.files[0]);};
      render();
    }};
  }
  root.NXTValidationUI=Object.freeze({create});
})(globalThis);
