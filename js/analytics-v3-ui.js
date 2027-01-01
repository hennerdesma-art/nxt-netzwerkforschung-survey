/* NXT | Research Lab, AP 02. Browser controller; research data remain in authenticated memory. */
(function createAnalyticsWorkspace(win,doc){
  "use strict";
  const root=doc.getElementById("analytics-root");
  const config=win.NXT_CONFIG||{},engine=win.NXTAnalyticsV2;
  const state={db:null,userId:null,data:null,generation:0,loading:false,checking:false,signingIn:false,signingOut:false,mode:"standard",filters:{},preset:"and",filterOpen:false,loadedAt:null,socialPrefs:{},spatialPrefs:{},socioPrefs:{},modelPrefs:{}};
  const pages=[
    ["overview","01","Executive Overview","Zentrale Forschungskennzahlen auf einen Blick.","layout"],
    ["social","02","Social Network","Austauschbeziehungen, Netzwerkstruktur und Homophilie.","network"],
    ["spatial","03","Spatial Network","Campus, Bürostandorte, Distanzen und Präsenz.","map"],
    ["socio-spatial","04","Socio-Spatial Analytics","Zusammenhang zwischen räumlicher Nähe und fachlichem Austausch.","merge"],
    ["hypotheses","05","Hypothesis Analysis","Von der Forschungsfrage zur gemeinsamen Bewertung von H1a, H1b, H2 und H3.","flask"],
    ["models","06","Statistical Models","ERGM, MRQAP, Modellgüte und Robustheit.","chart"],
    ["quality","07","Data Quality & Export","Datenqualität, Datenschutz und Forschungsdatensätze.","database"]
  ];
  const paths={
    layout:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    network:'<circle cx="5" cy="7" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="12" cy="18" r="2"/><path d="M7 7h10M6.5 9l4.3 7M17.5 9l-4.3 7"/>',
    map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
    merge:'<path d="M4 5h4a6 6 0 0 1 6 6v8M4 19h4a6 6 0 0 0 6-6V5M11 8l3-3 3 3M11 16l3 3 3-3"/>',
    flask:'<path d="M9 3h6M10 3v7l-6 9a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10"/>',
    chart:'<path d="M3 3v18h18M7 15l4-4 4 2 5-8"/>',
    database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    users:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M17 3a4 4 0 0 1 0 8M18 15a4 4 0 0 1 4 4v2"/>',
    sliders:'<path d="M4 3v18M12 3v18M20 3v18M1 8h6M9 15h6M17 10h6"/>',
    refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9M3 4v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',
    logout:'<path d="M10 17l-5-5 5-5M5 12h10M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    back:'<path d="m11 5-7 7 7 7M4 12h16"/>',
    shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
    ruler:'<path d="m3 16 13-13 5 5-13 13zM7 12l3 3M11 8l3 3M15 4l3 3"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  const icon=name=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.layout}</svg>`;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num=(v,d=0)=>Number.isFinite(v)?v.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}):"–";
  const pct=v=>Number.isFinite(v)?num(v*100,2)+" %":"–";
  const countOk=n=>n===0||n>=3;
  const fmtCount=n=>Number.isFinite(n)&&countOk(n)?num(n):"–";
  const privateValue="Nicht ausgewiesen";
  const unique=a=>[...new Set(a)];
  const currentPage=()=>pages.find(p=>p[0]===win.location.hash.slice(1))||pages[0];
  const options=a=>a.map(v=>Array.isArray(v)?v:[v,v==null?"Unbekannt":String(v)]);
  const buildingOptions=options([["5","Gebäude 5"],["16","Gebäude 16"],["17","Gebäude 17"],["21","Gebäude 21"],["D (Alice-Salomon-Haus)","Gebäude D"],[null,"Unbekannt"]]);
  const disciplineOptions=options([...Array.from({length:7},(_,i)=>"Fachgruppe 0"+(i+1)),null]);
  const statusOptions=options([...Array.from({length:4},(_,i)=>"Statusgruppe 0"+(i+1)),null]);
  const dayOptions=options([["Mo","Montag"],["Di","Dienstag"],["Mi","Mittwoch"],["Do","Donnerstag"],["Fr","Freitag"]]);
  const defs=[
    {title:"Population",fields:[
      {key:"buildings",label:"Gebäude",type:"multi",choices:buildingOptions,help:"Beide Personen eines Paares müssen zur Auswahl gehören."},
      {key:"disciplines",label:"Fachgruppe",type:"multi",choices:disciplineOptions},
      {key:"statusGroups",label:"Statusgruppe",type:"multi",choices:statusOptions},
      {key:"ageGroups",label:"Altersgruppe",type:"multi",choices:options([[1,"Altersgruppe 1"],[2,"Altersgruppe 2"],[3,"Altersgruppe 3"],[4,"Altersgruppe 4"],[5,"Altersgruppe 5"],null])},
      {key:"floors",label:"Etage",type:"multi",choices:options(["UG","UG1","EG","OG1","OG2",null])},
      {key:"presenceDay",label:"Präsenz am Wochentag",type:"single",choices:dayOptions},
      {key:"encounterPlaces",label:"Begegnungsort (C8)",type:"multi",choices:[],help:"Nur aufgelöste Orte mit mindestens drei unterschiedlichen Nennenden."}
    ]},
    {title:"Personenpaare",fields:[
      {key:"sameRoom",label:"Bürobeziehung",type:"bool",choices:options([[true,"Gleiches Büro"],[false,"Verschiedene Büros"]])},
      {key:"sameBuilding",label:"Gebäudebeziehung",type:"bool",choices:options([[true,"Gleiches Gebäude"],[false,"Verschiedene Gebäude"]])},
      {key:"sameFloor",label:"Etagenbeziehung",type:"bool",choices:options([[true,"Gleiche Etage im selben Gebäude"],[false,"Verschiedene physische Etagen"]])},
      {key:"sameDiscipline",label:"Fachbeziehung",type:"bool",choices:options([[true,"Fachgleich"],[false,"Fachfremd"]])},
      {key:"distanceClasses",label:"Entfernungsklassen",type:"multi",choices:options([[1,"Q1"],[2,"Q2"],[3,"Q3"],[4,"Q4"]]),help:"Feste Quartilgrenzen des Matrixstands, keine Neuberechnung durch Filter."},
      {key:"distanceMin",label:"Mindestdistanz (m)",type:"number",min:0},
      {key:"distanceMax",label:"Maximaldistanz (m)",type:"number",min:0},
      {key:"commonPresenceDays",label:"Gemeinsame Präsenztage",type:"multi",choices:options([0,1,2,3,4,5,null])},
      {key:"overlapClasses",label:"Wegeüberschneidung",type:"multi",choices:options([[0,"0 m"],[1,"Niedrig"],[2,"Mittel"],[3,"Hoch"]]),pending:true,help:"Wird nach Fertigstellung des metrischen Wegenetzes verfügbar."}
    ]},
    {title:"Austauschbeziehungen",fields:[
      {key:"topics",label:"Themen (B2)",type:"multi",choices:options([["F","Forschung"],["L","Lehre"],["SV","Selbstverwaltung"]])},
      {key:"topicMatch",label:"Themenlogik",type:"single",choices:options([["any","Mindestens ein Thema"],["all","Alle ausgewählten Themen"]]),default:"any"},
      {key:"frequencyMin",label:"Häufigkeit ab (B3)",type:"number",min:1,max:5,step:0.5},
      {key:"frequencyMax",label:"Häufigkeit bis (B3)",type:"number",min:1,max:5,step:0.5},
      {key:"exchangeModes",label:"Zustandekommen (B4)",type:"multi",choices:options([["S","Spontan"],["G","Geplant"],["B","Beides"],[null,"Unbekannt"]])},
      {key:"media",label:"Medium (B5)",type:"multi",choices:options([["P","Persönlich"],["D","Digital"],["B","Beides"],[null,"Unbekannt"]])},
      {key:"knownBefore",label:"Vor NXT bekannt (B6)",type:"multi",choices:options([["yes","Ja"],["no","Nein"],["conflict","Widersprüchlich"],[null,"Unbekannt"]])},
      {key:"tieStrengths",label:"Beziehungsstärke",type:"multi",choices:options([["weak","Weak Tie"],["strong","Strong Tie"],["unknown","Häufigkeit unbekannt"]])},
      {key:"strongThreshold",label:"Strong-Tie-Schwelle",type:"number",min:1,max:5,step:0.5,default:3},
      {key:"rule",label:"Netzwerkregel",type:"single",choices:options([["or","Oder-Regel"],["and","Und-Regel"]]),default:"or"}
    ]}
  ];
  const fields=defs.flatMap(g=>g.fields);
  function actualChoices(f){
    if(f.key==="encounterPlaces"){
      const by=new Map();
      for(const row of state.data?.places||[]){
        if(row.source_question!=="C8"||!row.place_key||!row.place_label)continue;
        if(!by.has(row.place_key))by.set(row.place_key,{label:row.place_label,ids:new Set()});
        by.get(row.place_key).ids.add(row.person_id);
      }
      return [...by].filter(([,v])=>v.ids.size>=3).map(([k,v])=>[k,v.label]).sort((a,b)=>a[1].localeCompare(b[1],"de"));
    }
    if(f.key==="distanceClasses"){
      const d=state.data?.distanceClasses?.[0];
      if(d&&[d.q1_upper_m,d.q2_upper_m,d.q3_upper_m].every(Number.isFinite))return [[1,`Q1 · bis ${num(d.q1_upper_m,2)} m`],[2,`Q2 · bis ${num(d.q2_upper_m)} m`],[3,`Q3 · bis ${num(d.q3_upper_m)} m`],[4,`Q4 · über ${num(d.q3_upper_m)} m`]];
    }
    return f.choices||[];
  }
  function pending(f){return f.pending&&(!state.data||!win.NXTAnalyticsSocio.overlapReadiness(state.data).ready);}
  function activeEntries(){return Object.entries(state.filters).filter(([k,v])=>v!==undefined&&(!Array.isArray(v)||v.length>0));}
  function selectedNames(f,value){return (Array.isArray(value)?value:[value]).map(v=>actualChoices(f).find(([x])=>x===v)?.[1]??String(v??"Unbekannt"));}
  function activeCount(){return activeEntries().length;}
  function analysisOptions(){
    const base={permutations:false,minCell:3};
    if(state.mode==="standard")return base;
    if(state.mode==="robust"){
      return {...base,...(state.preset==="and"?{rule:"and"}:state.preset==="no-sv"?{excludePureSv:true}:state.preset==="max"?{weight:"max"}:{rule:"and",excludePureSv:true})};
    }
    const o={...base,...state.filters};
    if(o.encounterPlaces?.length){
      o.personIds=unique((state.data.places||[]).filter(p=>p.source_question==="C8"&&o.encounterPlaces.includes(p.place_key)).map(p=>p.person_id));
      // AP01 treats an empty array as "all": use a non-existent sentinel for an empty cohort.
      if(!o.personIds.length)o.personIds=["__no_matching_person__"];
    }
    delete o.encounterPlaces;
    return o;
  }
  function getError(){
    for(const f of fields){
      const v=state.filters[f.key];
      if(f.type==="number"&&v!=null&&(!Number.isFinite(v)||v<f.min||f.max!=null&&v>f.max))return "Bitte gültige Werte für "+f.label+" eingeben.";
    }
    const o=state.filters;
    if(o.distanceMin!=null&&o.distanceMax!=null&&o.distanceMin>o.distanceMax)return "Die Mindestdistanz darf nicht über der Maximaldistanz liegen.";
    if(o.frequencyMin!=null&&o.frequencyMax!=null&&o.frequencyMin>o.frequencyMax)return "Die minimale Häufigkeit darf nicht über der maximalen Häufigkeit liegen.";
    return "";
  }
  function renderAuth(kind,message=""){
    const signIn=kind==="login";
    root.innerHTML=`<main class="v2-auth"><section class="panel v2-auth-card" aria-labelledby="gate-title"><img src="../assets/nxt-logo.png" alt="NXT Hochschule Reutlingen"><div class="eyebrow">Research Lab · Geschützter Team-Zugang</div><h1 id="gate-title">${kind==="loading"?"Zugang wird geprüft …":signIn?"Willkommen im Research Lab":kind==="denied"?"Kein Zugriff":"Verbindung nicht verfügbar"}</h1>${kind==="loading"?'<span class="spinner" role="status" aria-label="Wird geladen"></span><p>Anmeldung und Forschungsdaten werden geprüft.</p>':`<p>${esc(message|| (signIn?"Melde dich mit demselben Konto wie in Netzwerkforschung V1 an.":"Der geschützte Arbeitsbereich ist momentan nicht verfügbar."))}</p>`}
    ${signIn?`<form id="v2-login">${config.AUTH_EMAIL?"":'<div class="field"><label for="v2-email">E-Mail-Adresse</label><input id="v2-email" type="email" name="email" autocomplete="email" required></div>'}<div class="field"><label for="v2-password">Passwort</label><input id="v2-password" name="password" type="password" autocomplete="current-password" required></div><div id="v2-login-error" class="form-error" role="alert" hidden></div><button class="btn btn-primary" type="submit">Sicher anmelden</button></form><p class="small">Einladungen und erstmalige Passwortvergabe erfolgen in V1.</p>`:kind==="loading"?"":`<button type="button" class="btn btn-primary" data-action="refresh">Erneut prüfen</button>${kind==="denied"?'<button type="button" class="btn btn-light" data-action="logout">Abmelden</button>':""}`}
    <a class="v2-auth-back" href="../index.html">${icon("back")} Zurück zu Netzwerkforschung V1</a></section></main>`;
  }
  function disposeLab(){
    state.lab?.destroy();
    state.lab=null;state.hypotheses=null;state.nextModel=null;
  }
  function clearProtected(kind,message){
    disposeLab();
    state.generation++;state.loading=false;state.checking=false;state.data=null;state.userId=null;state.filters={};state.mode="standard";state.preset="and";state.filterOpen=false;state.loadedAt=null;state.socialPrefs={};state.spatialPrefs={};state.socioPrefs={};state.modelPrefs={};
    renderAuth(kind,message);
  }
  async function checkMember(){
    const sessionResult=await state.db.auth.getSession();
    if(sessionResult.error)throw Error("Session check failed");
    if(!sessionResult.data?.session)return {kind:"login"};
    const {data,error}=await state.db.auth.getUser();
    if(error||!data?.user)return {kind:"login",message:"Die Anmeldung ist nicht mehr gültig. Bitte erneut anmelden."};
    const m=await state.db.from("survey_members").select("user_id,active,role").eq("user_id",data.user.id).maybeSingle();
    if(m.error)throw Error("Membership check failed");
    if(!m.data?.active)return {kind:"denied",message:"Dieses Konto besitzt keine aktive Freigabe für die Forschungsplattform."};
    return {kind:"ok",userId:data.user.id,role:m.data.role};
  }
  async function refresh(){
    if(!state.db){renderAuth("error","Die Anmeldung konnte nicht initialisiert werden.");return;}
    const generation=++state.generation;
    disposeLab();state.loading=true;state.data=null;state.modelPrefs={};renderAuth("loading");
    try{
      const access=await checkMember();
      if(generation!==state.generation)return;
      if(access.kind!=="ok"){clearProtected(access.kind,access.message);return;}
      if(state.userId&&state.userId!==access.userId){state.filters={};state.mode="standard";state.preset="and";state.filterOpen=false;state.socialPrefs={};state.spatialPrefs={};state.socioPrefs={};state.modelPrefs={};}
      state.userId=access.userId;
      const data=await engine.load(state.db);
      if(generation!==state.generation)return;
      data.routing=win.NXTAnalyticsSpatial?.loadModels?await win.NXTAnalyticsSpatial.loadModels(state.db):{models:[],error:true};
      win.NXTAnalyticsScience.gateOverlap(data,win.NXTAnalyticsSocio);
      if(generation!==state.generation)return;
      const after=await checkMember();
      if(generation!==state.generation)return;
      if(after.kind!=="ok"||after.userId!==access.userId){clearProtected(after.kind==="ok"?"login":after.kind,after.message);return;}
      state.role=after.role;state.data=data;state.loadedAt=new Date();state.loading=false;
      renderShell();
    }catch(_err){
      if(generation!==state.generation)return;
      clearProtected("error","Die Anmeldung oder Analysedaten konnten nicht vollständig geprüft werden. Bitte Netzwerkverbindung kontrollieren und erneut versuchen.");
    }finally{if(generation===state.generation)state.loading=false;}
  }
  async function authorizeResearchExport(snapshot,identityOnly=false,page="quality"){
    const generation=state.generation,userId=state.userId;
    if(!state.data||state.loading||state.signingOut||currentPage()[0]!==page)throw Error("No active export context");
    const verify=async()=>{
      const a=await checkMember();
      if(generation!==state.generation||!state.data||state.userId!==userId||currentPage()[0]!==page)throw Error("Export context changed");
      if(a.kind!=="ok"||a.userId!==userId){
        clearProtected(a.kind==="ok"?"login":a.kind,a.message);
        throw Error("Membership revoked");
      }
      if(a.role!=="admin")throw Error("Admin export role required");
    };
    await verify();
    if(identityOnly)return snapshot;
    const fresh=await engine.load(state.db);
    fresh.routing=await win.NXTAnalyticsSpatial.loadModels(state.db);
    win.NXTAnalyticsScience.gateOverlap(fresh,win.NXTAnalyticsSocio);
    await verify();
    // Reject a changed source, including interview revisions and routing state.
    if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error("Research snapshot changed; refresh required");
    return fresh;
  }
  async function revalidate(){
    if(!state.data||state.loading||state.checking||state.signingOut)return;
    const generation=state.generation;state.checking=true;
    try{
      const access=await checkMember();
      if(generation!==state.generation)return;
      if(access.kind!=="ok"||access.userId!==state.userId){
        clearProtected(access.kind==="ok"?"login":access.kind,access.message);
        if(access.kind==="ok")await refresh();
      }else if(state.role!==access.role){disposeLab();state.role=access.role;renderResults();}
    }catch(_err){if(generation===state.generation)clearProtected("error","Die Zugriffsberechtigung konnte nicht erneut geprüft werden.");}
    finally{if(generation===state.generation)state.checking=false;}
  }
  async function boot(){
    if(!config.SUPABASE_URL||!config.SUPABASE_PUBLISHABLE_KEY||!win.supabase?.createClient||!engine){renderAuth("error","Anwendungskomponenten konnten nicht geladen werden. Bitte die Seite neu laden.");return;}
    try{
      state.db=win.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:false}});
      state.db.auth.onAuthStateChange((event,session)=>{
        if(event==="SIGNED_OUT"){
          if(!state.signingOut)clearProtected("login");
          return;
        }
        if(event==="INITIAL_SESSION")return;
        if(session?.user&&state.userId&&session.user.id!==state.userId)clearProtected("loading");
        if(event==="SIGNED_IN"||event==="TOKEN_REFRESHED"||event==="USER_UPDATED"){
          win.setTimeout(()=>{
            if(state.signingIn||state.signingOut||state.loading)return;
            if(state.data)revalidate();
            else if(session?.user)refresh();
          },0);
        }
      });
      win.addEventListener("focus",revalidate);
      doc.addEventListener("visibilitychange",()=>{if(doc.visibilityState==="visible")revalidate();});
      win.setInterval(revalidate,60000);
      win.addEventListener("pagehide",()=>{disposeLab();state.generation++;state.loading=false;state.data=null;root.replaceChildren();});
      win.addEventListener("pageshow",e=>{if(e.persisted)refresh();});
      await refresh();
    }catch(_err){clearProtected("error","Die Verbindung zur gemeinsamen Anmeldung konnte nicht hergestellt werden.");}
  }
  function renderShell(){
    if(!state.data)return;
    const page=currentPage();
    root.innerHTML=`<a class="v2-skip" href="#v2-main-content" data-action="skip">Zum Inhalt springen</a><div class="v2-shell"><aside class="v2-sidebar"><a class="sidebar-logo" href="#overview" aria-label="NXT Executive Overview"><img src="../assets/nxt-logo.png" alt="NXT Hochschule Reutlingen"></a><div class="v2-workspace"><span class="eyebrow">Research Workspace</span><strong>Network Analytics</strong><small>Version 3 · Research Lab</small></div><nav class="v2-nav" aria-label="Analysebereiche">${pages.map(p=>`<a href="#${p[0]}" data-route="${p[0]}" ${p[0]===page[0]?'aria-current="page"':""}>${icon(p[4])}<span>${p[2]}</span><span class="v2-nav-number">${p[1]}</span></a>`).join("")}</nav><div class="v2-side-end"><a class="v2-back" href="../index.html">${icon("back")} Netzwerkforschung V1</a><a class="v2-back" href="../analytics/">${icon("back")} Network Analytics V2</a><div class="v2-side-note">Hochschule Reutlingen · NXT<br>Interne, pseudonymisierte Forschungsdaten.<br>Nur für das freigeschaltete Team.</div></div></aside><div class="v2-main"><header class="v2-topbar"><div><div class="v2-topbar-title">NXT <span>/ Network Analytics</span></div><div class="v2-topbar-sub">Sozial-räumliche Netzwerkforschung</div></div><div class="v2-top-actions"><span class="v2-connected">Team-Zugang</span><button type="button" class="btn btn-light btn-sm" data-action="refresh" aria-label="Analysedaten aktualisieren">${icon("refresh")}<span class="v2-top-label">Aktualisieren</span></button><button type="button" class="btn btn-light btn-sm" data-action="logout" aria-label="Abmelden">${icon("logout")}<span class="v2-top-label">Abmelden</span></button></div></header><main id="v2-main-content" class="v2-content" tabindex="-1"><div id="v2-page-head"></div><section id="v2-controls" aria-label="Globale Analysefilter"></section><div id="v2-context"></div><section id="v2-results" aria-live="polite" aria-label="Analyseergebnisse"></section><footer class="v2-footer">Interne Forschungsumgebung · V3 · Methodenstand ${esc(engine.VERSION)} · Social ${esc(win.NXTAnalyticsSocial?.VERSION||"ausstehend")} · Spatial ${esc(win.NXTAnalyticsSpatial?.VERSION||"ausstehend")} · Socio-Spatial ${esc(win.NXTAnalyticsSocio?.VERSION||"ausstehend")} · Keine Veröffentlichung personenbezogener Einzelergebnisse.</footer></main></div></div>`;
    renderPageHead();renderControls();renderResults();
  }
  function renderPageHead(){
    const p=currentPage(),host=doc.getElementById("v2-page-head");
    if(!host)return;
    host.innerHTML=`<div class="v2-intro"><div><div class="eyebrow">NXT | Analyse ${p[1]}</div><h1 id="v2-heading">${p[2]}</h1><p>${p[3]}</p></div><span class="v2-version">V3 · ${["overview","social","spatial","socio-spatial","hypotheses","quality"].includes(p[0])?"Live-Analyse":p[0]==="models"?"R-Ergebnisse":"Aufbau"}</span></div>`;
    root.querySelectorAll("[data-route]").forEach(el=>{if(el.dataset.route===p[0])el.setAttribute("aria-current","page");else el.removeAttribute("aria-current");});
  }
  function fieldHtml(f){
    f={...f,help:win.NXTAnalyticsGlossary?.filterHelp[f.key]||f.help};
    const val=state.filters[f.key],displayValue=val??f.default??"",choices=actualChoices(f),isPending=pending(f);
    if(isPending)return `<div class="v2-field"><label for="v2-${f.key}">${esc(f.label)}</label><select id="v2-${f.key}" disabled><option>Wegenetz ausstehend</option></select><small>${esc(f.help||"")}</small></div>`;
    if(f.type==="multi"){
      const values=Array.isArray(val)?val:[],names=selectedNames(f,values),text=names.length?names.join(", "):"Alle";
      return `<div class="v2-field"><span id="v2-label-${f.key}">${esc(f.label)}</span><details class="v2-multi" data-multi="${f.key}"><summary aria-labelledby="v2-label-${f.key} v2-summary-${f.key}"><span id="v2-summary-${f.key}" title="${esc(text)}">${esc(text)}</span></summary><div class="v2-multi-options"><button type="button" data-action="clear-field" data-key="${f.key}">Alle / Auswahl leeren</button>${choices.map(([value,label])=>`<label><input type="checkbox" data-field="${f.key}" value="${esc(JSON.stringify(value))}" ${values.includes(value)?"checked":""}>${esc(label)}</label>`).join("")}${!choices.length?'<p class="small">Noch keine auswählbaren Orte.</p>':""}</div></details>${f.help?`<small>${esc(f.help)}</small>`:""}</div>`;
    }
    if(f.type==="number")return `<div class="v2-field"><label for="v2-${f.key}">${esc(f.label)}</label><input id="v2-${f.key}" data-field="${f.key}" type="number" min="${f.min??0}" ${f.max!=null?`max="${f.max}"`:""} step="${f.step??1}" value="${esc(displayValue)}" placeholder="Alle">${f.help?`<small>${esc(f.help)}</small>`:""}</div>`;
    const all=f.default!==undefined?"":`<option value="">Alle</option>`;
    return `<div class="v2-field"><label for="v2-${f.key}">${esc(f.label)}</label><select id="v2-${f.key}" data-field="${f.key}">${all}${choices.map(([value,label])=>`<option value="${esc(JSON.stringify(value))}" ${displayValue===value?"selected":""}>${esc(label)}</option>`).join("")}</select>${f.help?`<small>${esc(f.help)}</small>`:""}</div>`;
  }
  function renderControls(){
    const host=doc.getElementById("v2-controls");if(!host)return;
    host.hidden=currentPage()[0]==="hypotheses";
    const modeNames={standard:"Standardanalyse",explore:"Explorativ",robust:"Robustheit"};
    const modeText={standard:"Verbindliche Berechnungsgrundlage: ungerichtete Oder-Regel, mittlere B3-Häufigkeit, Gesamtpopulation.",explore:"Population, Paare und Kanten getrennt filtern. Die Grundgesamtheit bleibt transparent.",robust:"Vorab definierte Sensitivitätsanalysen; unveränderte Grundgesamtheit."};
    let controls="";
    if(state.mode==="explore"){
      controls=`<section class="panel v2-filter"><div class="v2-filter-head"><div class="v2-filter-title">${icon("sliders")}<div><h2>Global Filters</h2><p id="v2-filter-count">${activeCount()} aktive Filter · gelten außerhalb der festen Hypothesen- und Modellstichprobe</p></div></div><div class="v2-filter-actions"><button type="button" class="btn btn-light btn-sm" data-action="reset">Zurücksetzen</button><button type="button" class="btn btn-light btn-sm" data-action="toggle-filters" aria-controls="v2-filter-body" aria-expanded="${state.filterOpen}">${state.filterOpen?"Filter schließen":"Filter öffnen"}</button></div></div><div id="v2-filter-body" class="v2-filter-body" ${state.filterOpen?"":"hidden"}>${defs.map(g=>`<fieldset><legend>${g.title}</legend><div class="v2-filter-grid">${g.fields.map(fieldHtml).join("")}</div></fieldset>`).join("")}<p class="v2-note">Personenfilter verändern die Population. Paarfilter schränken den Nenner ein. Austauschfilter verändern nur die gezählten Kanten, nicht die möglichen Paare. Gruppen mit weniger als drei Personen bzw. kleinen Zellen werden nicht separat ausgewiesen.</p></div></section>`;
    }else if(state.mode==="robust"){
      controls=`<section class="panel v2-filter"><div class="v2-filter-head"><div class="v2-filter-title">${icon("sliders")}<div><h2>Robustheitsvariante</h2><p>Explorative Filter sind in diesem Modus nicht aktiv.</p></div></div><div class="v2-field"><label for="v2-preset">Variante</label><select id="v2-preset" data-action="preset">${[["and","Nur gegenseitige Nennungen (Und)"],["no-sv","Ohne reine Selbstverwaltungskontakte"],["max","Maximalwert statt B3-Mittelwert"],["and-no-sv","Und-Regel ohne reine SV-Kontakte"]].map(([key,label])=>`<option value="${key}" ${state.preset===key?"selected":""}>${label}</option>`).join("")}</select></div></div></section>`;
    }
    host.innerHTML=`<section class="panel v2-mode-panel"><div><h2>Analysemodus</h2><p>${modeText[state.mode]}</p></div><div class="v2-modes" role="group" aria-label="Analysemodus">${Object.entries(modeNames).map(([key,label])=>`<button type="button" data-mode="${key}" aria-pressed="${state.mode===key}">${label}</button>`).join("")}</div></section>${controls}`;
  }
  function renderContext(){
    const host=doc.getElementById("v2-context");if(!host)return;
    if(currentPage()[0]==="hypotheses"||state.mode!=="explore"||!activeCount()){host.replaceChildren();return;}
    host.innerHTML=`<div class="v2-context" aria-label="Aktive Filter">${activeEntries().map(([key,value])=>{const f=fields.find(x=>x.key===key);if(!f)return "";return `<span class="v2-chip">${esc(f.label)}: ${esc(selectedNames(f,value).join(", "))}<button type="button" data-action="remove-filter" data-key="${key}" aria-label="${esc(f.label)} zurücksetzen">×</button></span>`;}).join("")}</div>`;
  }
  function updateMultiSummaries(){
    root.querySelectorAll("[data-multi]").forEach(el=>{
      const f=fields.find(x=>x.key===el.dataset.multi);if(!f)return;
      const value=state.filters[f.key]||[],s=el.querySelector("summary span"),names=selectedNames(f,value);
      if(s){s.textContent=names.length?names.join(", "):"Alle";s.title=s.textContent;}
      el.querySelectorAll("input[type=checkbox]").forEach(i=>i.checked=value.includes(JSON.parse(i.value)));
    });
    const label=doc.getElementById("v2-filter-count");if(label)label.textContent=activeCount()+" aktive Filter · gelten außerhalb der festen Hypothesen- und Modellstichprobe";
  }
  function allowedRate(n,d){return Number.isFinite(n)&&Number.isFinite(d)&&d>=3&&n>=0&&n<=d&&countOk(n)&&countOk(d-n);}
  function cohortAllowed(a){
    const n=a.population.persons,total=state.data.persons.length,p=a.population.eligiblePairs,all=a.population.possiblePairs;
    const participants=new Set(a.eligiblePairs.flatMap(p=>[p.person_a_id,p.person_b_id])).size;
    return n>=3&&countOk(total-n)&&p>=3&&participants>=3&&countOk(all-p);
  }
  function safePercent(n,d,value){return allowedRate(n,d)?pct(value):"–";}
  function support(rows){return new Set(rows.flatMap(r=>[r.person_a_id,r.person_b_id])).size;}
  function kpi(id,title,value,desc,ico){
    return `<article class="panel v2-kpi"><div class="v2-kpi-top"><span><span class="v2-kpi-id">${esc(id)}</span><br>${esc(title)}</span>${icon(ico)}</div><strong data-kpi="${esc(id)}">${esc(value)}</strong><small>${esc(desc)}</small>${win.NXTAnalyticsGlossary?.detail(id)||""}</article>`;
  }
  function bar(label,n,total,kind){
    return `<div><div class="v2-bar-label"><span>${esc(label)}</span><strong>${num(n)} · ${pct(total?n/total:null)}</strong></div><div class="v2-track" aria-hidden="true"><span class="v2-fill ${kind||""}" style="width:${total?Math.max(0,Math.min(100,n/total*100)):0}%"></span></div></div>`;
  }
  function metricRow(label,value){return `<div class="v2-metric-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;}
  function suppressNote(){return '<p class="v2-note">Kleine Zellen oder ergänzende Angaben werden vorläufig gemäß D02 unterdrückt. „–“ bedeutet nicht ausgewiesen oder nicht verfügbar, nicht 0.</p>';}
  function overview(a){
    const m=a.metrics,p=a.population,threshold=a.settings.strongThreshold??3;
    const edgeSupported=!p.edges||support(a.edges)>=3;
    const edgeAllowed=allowedRate(p.edges,p.eligiblePairs)&&edgeSupported;
    const confirmAllowed=allowedRate(m.K4.numerator,m.K4.denominator);
    const freq=m.K7,frequencyAllowed=freq.n>=3&&countOk(freq.missing)&&edgeSupported;
    const fach=m.K8,fachAllowed=allowedRate(fach.external,fach.known)&&countOk(fach.missing)&&edgeSupported;
    const pairDistance=m.R1.all,edgeDistance=m.R1.ties;
    const safeStats=(s,total)=>s.n>=3&&countOk(total-s.n);
    const same=(s,total)=>allowedRate(s.count,s.known)&&countOk(total-s.known)?pct(s.share):"–";
    const kpis=[
      kpi("N","Personen",num(p.persons),"Abgeschlossene, eingewilligte Interviews in der Auswahl.","users"),
      kpi("P","Mögliche Paare",num(p.eligiblePairs),"Ungeordnete, zulässige Personenpaare ohne Selbstverbindungen.","merge"),
      kpi("K2","Ungerichtete Kanten",edgeAllowed?num(p.edges):"–",a.settings.rule==="and"?"Und-Regel: beide nennen einander.":"Oder-Regel: mindestens eine Nennung erfüllt die aktiven Filter.","network"),
      kpi("K3","Netzwerkdichte",edgeAllowed?pct(m.K3.value):"–",edgeAllowed?`${num(p.edges)} von ${num(p.eligiblePairs)} möglichen Paaren.`:privateValue,"chart"),
      kpi("K4","Bestätigungsquote",confirmAllowed?pct(m.K4.value):"–",confirmAllowed?`${num(m.K4.numerator)} gegenseitig bestätigte von ${num(m.K4.denominator)} Oder-Kanten.`:privateValue,"check"),
      kpi("K7","Mittlere B3-Häufigkeit",frequencyAllowed?num(freq.mean,2):"–","Skala 1–5. Fehlende Angaben zählen nicht als 0.","chart"),
      kpi("K8","Fachübergreifende Kanten",fachAllowed?pct(fach.share):"–","Anteil an Kanten mit bekannter Fachzuordnung beider Personen.","network"),
      kpi("R1","Mittlere Modelldistanz",safeStats(pairDistance,p.eligiblePairs)?num(pairDistance.mean,2)+" m":"–","Importierte Büro-Distanzmatrix; kein validierter Fußweg.","ruler")
    ].join("");
    const tieChart=frequencyAllowed&&[freq.strong,freq.weak,freq.missing].every(countOk)&&edgeAllowed?`<div class="v2-bars">${bar("Strong Ties · B3 ≥ "+num(threshold,threshold%1?1:0),freq.strong,p.edges,"")}${bar("Weak Ties · darunter",freq.weak,p.edges,"weak")}${bar("Häufigkeit unbekannt",freq.missing,p.edges,"unknown")}</div>`:suppressNote();
    const degree=m.K6;
    const distRows=[metricRow("Alle Paare · Median",safeStats(pairDistance,p.eligiblePairs)?num(pairDistance.median,1)+" m":"–"),metricRow("Paare mit Kante · Mittelwert",edgeAllowed&&safeStats(edgeDistance,p.edges)?num(edgeDistance.mean,2)+" m":"–"),metricRow("Gleiches Gebäude",same(m.R2.sameBuilding,p.eligiblePairs)),metricRow("Gleiches Büro",same(m.R2.sameRoom,p.eligiblePairs)),metricRow("Gleiche physische Etage",same(m.R2.sameFloor,p.eligiblePairs))].join("");
    const groupKeys=disciplineOptions.filter(([d])=>d!=null&&a.persons.filter(p=>p.discipline===d).length>=3);
    const buildingKeys=buildingOptions.filter(([b])=>b!=null&&a.persons.filter(p=>p.building===b).length>=3);
    const cells=new Map(m.K11.map(c=>[c.building+"|"+c.discipline,c]));
    const matrix=groupKeys.length&&buildingKeys.length?`<div class="v2-table-wrap" tabindex="0" role="region" aria-label="Gebäude-Fach-Kreuztabelle"><table class="v2-table"><caption class="sr-only">Personen nach Gebäude und Fach; kleine Zellen unterdrückt</caption><thead><tr><th scope="col">Gebäude</th>${groupKeys.map(([,label])=>`<th scope="col">${esc(label)}</th>`).join("")}</tr></thead><tbody>${buildingKeys.map(([building,label])=>`<tr><th scope="row">${esc(label)}</th>${groupKeys.map(([disc])=>{const c=cells.get(building+"|"+disc);return `<td>${c&&!c.suppressed?`<span class="v2-cell">${num(c.count)}</span>`:'<span class="v2-cell-muted" aria-label="Nicht ausgewiesen">–</span>'}</td>`;}).join("")}</tr>`).join("")}</tbody></table></div>`:suppressNote();
    const dataDate=state.data.distanceClasses?.[0]?.dataset_date;
    return `<p class="v2-scope" data-scope="true">Auswahl: ${num(p.persons)} Personen · ${num(p.eligiblePairs)} zulässige Paare · ${edgeAllowed?num(p.edges)+" Kanten":"Kantenzahl nicht ausgewiesen"} · ${esc(state.mode==="standard"?"Standardanalyse":state.mode==="robust"?"Robustheitsanalyse":"Explorative Analyse")}</p><div class="v2-kpis">${kpis}</div><div class="v2-grid"><section class="panel v2-panel"><h2>Beziehungsstärke</h2><p class="v2-panel-desc">K7 · Verteilung der Kontakte nach der gewählten B3-Schwelle.</p>${tieChart}</section><section class="panel v2-panel"><h2>Netzwerkstruktur</h2><p class="v2-panel-desc">K6, K12, K14 · Struktur der ausgewählten ungerichteten Beziehungen.</p><div class="v2-metric-list">${metricRow("Kontaktzahl · Median",edgeAllowed?num(degree.median,1):"–")}${metricRow("Kontaktzahl · Min. / Max.",edgeAllowed?`${num(degree.min)} / ${num(degree.max)}`:"–")}${metricRow("Transitivität",edgeAllowed&&m.K12.triples>=3?pct(m.K12.value):"–")}${metricRow("Zusammenhängende Komponenten",edgeAllowed?fmtCount(m.K14.components):"–")}${metricRow("Isolierte Personen",edgeAllowed&&countOk(p.persons-m.K14.isolates)?fmtCount(m.K14.isolates):"–")}</div></section></div><div class="v2-grid"><section class="panel v2-panel"><h2>Räumlicher Zusammenhang</h2><p class="v2-panel-desc">R1 · R2 · Modelldistanzen${dataDate?" (Stand "+esc(dataDate)+")":""}. Fehlende Etagen sind nicht als „verschieden“ gewertet.</p><div class="v2-metric-list">${distRows}</div></section><section class="panel v2-panel"><h2>Fachliche Durchmischung</h2><p class="v2-panel-desc">K9 · Newman-Assortativität: −1 = gegensätzlich, 0 = keine nominale assortative Mischung, +1 = gleichartig.</p><div class="v2-metric-list">${[["discipline","Fach"],["building","Gebäude"],["status","Status"]].map(([key,label])=>metricRow(label,edgeAllowed&&m.K9[key].n>=3&&countOk(p.edges-m.K9[key].n)?num(m.K9[key].value,3):"–")).join("")}</div><p class="v2-note">„Sonstiges“ wird bei Fachvergleichen je Person intern getrennt kodiert.</p></section></div><section class="panel v2-panel"><h2>Gebäude × Fach</h2><p class="v2-panel-desc">K11 · Anzahl ausgewählter Personen je Kombination. Keine Randtotalen; kleine Gruppen und Zellen werden nicht einzeln ausgewiesen.</p>${matrix}</section><p class="v2-note warn"><strong>Methodischer Hinweis:</strong> Die validierten Wegeüberschneidungen stehen noch aus. R-Eingabedateien und Datenqualität sind unter Data Quality &amp; Export verfügbar; Ergebnisse werden im statistischen Bereich nach Datenstandsprüfung importiert. Mindestgruppenschutz vorläufig, keine anonymisierte Veröffentlichung.</p><p class="v2-footer">Daten abgerufen: ${esc(state.loadedAt.toLocaleString("de-DE"))} · Live-Auswertung der geschützten AP-01-Views.</p>`;
  }
  const plan={
    social:[["Netzwerkgraph","Interaktive 2D-/3D-Ansicht mit pseudonymisierten Knoten, Kantengewichten und Layoutsteuerung."],["Adjazenzmatrix","Binäre und gewichtete Beziehungen; Fach und Gebäude als Sortierung."],["Zentralität & Struktur","Degree, Betweenness, Transitivität, Pfadlänge und Komponenten."],["Homophilie & Cluster","Assortativität, E-I-Index und gewichtetes Louvain-Verfahren."]],
    spatial:[["Campus & Gebäude","Gebäudemodell, Etagen und validierte Zielpunkte."],["Distanzmatrix","Büro-zu-Büro-Distanzen und Entfernungsklassen."],["Präsenz & Orte","Präsenztage, Infrastruktur und Begegnungsorte."],["Metrisches Wegenetz","Kürzeste Fußwege und gemeinsame Wegabschnitte."]],
    "socio-spatial":[["Nähe und Austausch","Vergleich der Austauschquoten nach Distanzklasse und Fachbeziehung."],["Wegeüberschneidung","Austausch nach Überschneidungsklassen; abhängig vom Wegenetz."],["Präsenz","Gemeinsame Präsenztage in Beziehung zum Austausch."]],
    models:[["ERGM","Hauptmodell in R; Modellparameter und Ergebnisimport."],["MRQAP","Kontrollmodell und Permutationsverfahren."],["Robustheit & Modellgüte","Vorab definierte Varianten und Vergleich simulierter Netzwerke."]],
    quality:[["Datenvalidierung","Fehlende Angaben, Raumzuordnung und Konsistenz."],["Datenschutz","Pseudonymisierung, vorläufige Mindestgruppengröße und Exportkontrolle."],["Forschungsmatrizen","R-kompatible Datensätze, CSV und Excel; erst nach Datenschutzprüfung."]]
  };
  function modelAccess(page){
    const snapshot=state.data,generation=state.generation,id=state.userId;
    async function authorize(){
      const a=await checkMember();
      if(generation!==state.generation||state.data!==snapshot||state.userId!==id||state.signingOut)throw Error("Session changed");
      if(a.kind!=="ok"||a.userId!==id||a.role!=="admin"){
        clearProtected("denied","Die Freigabe für die Modellumgebung hat sich geändert.");
        throw Error("Membership revoked");
      }
    }
    const verifySnapshot=()=>authorizeResearchExport(snapshot,false,page);
    async function locations(){
      await verifySnapshot();
      const {data,error,count}=await state.db.from("analytics_v1_sites_16")
        .select(win.NXTJaccard.fields+",site_sources",{count:"exact"}).order("person_code").range(0,snapshot.persons.length-1);
      await authorize();
      const unavailable=message=>Object.assign(Error(message),{locationUnavailable:true});
      if(error||!data||count!==snapshot.persons.length||data.length!==count)throw unavailable("Ortsmatrix nicht vollständig verfügbar. Jaccard-Prüfungen erfordern eine Datenaktualisierung.");
      try{return win.NXTBinaryLocationMatrix.normalize(data);}
      catch(e){throw unavailable("Ortsmatrix nicht auswertbar: "+String(e.message).slice(0,200));}
    }
    return {authorize,locations,snapshot,verifySnapshot};
  }
  function attachLab(host){
    if(state.role!=="admin"){
      host.insertAdjacentHTML("afterbegin",'<p class="v2-note">Die Jaccard-Modelle erfordern den geschützten Zugriff auf die V1-Ortsmatrix. Nur aktive Administratorkonten können sie ausführen.</p>');
      return;
    }
    const {snapshot,authorize,locations,verifySnapshot}=modelAccess("models");
    state.lab??=win.NXTERGMLab.createSession();
    if(state.nextModel)state.lab.focusModel(state.nextModel);
    state.nextModel=null;
    state.lab.mount(host,snapshot,authorize,locations,state.mode,verifySnapshot);
  }
  function renderResults(){
    const host=doc.getElementById("v2-results");if(!host||!state.data)return;
    renderContext();
    const err=state.mode==="explore"&&!["models","quality","hypotheses"].includes(currentPage()[0])?getError():"";
    if(err){host.innerHTML=`<div class="panel v2-panel v2-status" role="alert"><h2>Filter prüfen</h2><p>${esc(err)}</p></div>`;return;}
    try{
      const p=currentPage();
      if(p[0]==="hypotheses"){
        const admin=state.role==="admin";
        state.hypotheses??={};
        const access=admin?modelAccess("hypotheses"):null;
        win.NXTHypothesisUI.mount(host,state.hypotheses,{
          admin,load:async()=>win.NXTERGMLab.prepareInput(access.snapshot,await access.locations()),
          session:h=>state.lab?.resultsFor(h),authorize:access?.authorize,
          focus:id=>{state.nextModel=id;win.location.hash="models";}
        });
        return;
      }
      if(p[0]==="quality"){
        if(!win.NXTAnalyticsQuality?.mount||!win.NXTAnalyticsModels)throw Error("Quality module missing");
        win.NXTAnalyticsQuality.mount(host,state.data,engine,win.NXTAnalyticsModels,authorizeResearchExport,state.mode);
        host.insertAdjacentHTML("afterbegin",win.NXTAnalyticsReview.html(state.data));return;
      }
      const a=engine.analyze(state.data,p[0]==="models"?{permutations:false}:{...analysisOptions(),permutations:p[0]==="social"});
      if(p[0]==="social"&&cohortAllowed(a)){
        if(!win.NXTAnalyticsSocial?.mount)throw Error("Social analytics module missing");
        const snapshot=state.data,cluster=state.mode==="standard"?state.modelPrefs.clusterResult:null;
        win.NXTAnalyticsSocial.mount(host,a,state.socialPrefs,cluster,snapshot,engine);
        const filters=state.mode==="explore"?activeEntries().flatMap(([key,value])=>{
          const f=fields.find(x=>x.key===key);
          return f?[[f.label,selectedNames(f,value).join(", ")]]:[];
        }):[];
        win.NXTSocialExport?.mount(host,a,{admin:state.role==="admin",mode:state.mode,cluster,filters,prefs:state.socialPrefs},async()=>{
          const fresh=await authorizeResearchExport(snapshot,false,"social");
          if(!win.NXTAnalyticsQuality.inspect(fresh,engine).ok)throw Error("quality");
        });
      }else if(p[0]==="spatial"&&cohortAllowed(a)){
        if(!win.NXTAnalyticsSpatial?.mount)throw Error("Spatial analytics module missing");
        win.NXTAnalyticsSpatial.mount(host,a,state.data,win.NXTCampusData,state.spatialPrefs);
      }else if(p[0]==="socio-spatial"&&cohortAllowed(a)){
        if(!win.NXTAnalyticsSocio?.mount)throw Error("Socio-spatial analytics module missing");
        win.NXTAnalyticsSocio.mount(host,a,state.data,p[0],state.socioPrefs);
      }else if(p[0]==="models"){
        if(!win.NXTAnalyticsModels?.mount)throw Error("Statistical model module missing");
        const keepOpen=host.querySelector(".hp-archive")?.open;
        host.innerHTML='<details class="panel hp-archive"><summary>Ergänzende Analysen · Distanzen, Wege, Cluster und frühere Importe</summary><p>Dieser Bereich verwendet das frühere Distanz- und Wegekonzept. Die dortigen H-Kürzel und Freigaben gelten nur für diesen Altbestand. Die aktuelle Hypothesenprüfung nutzt Jaccard A.</p><div data-legacy-models></div></details>';
        if(keepOpen)host.querySelector(".hp-archive").open=true;
        const legacy=host.querySelector("[data-legacy-models]");
        win.NXTAnalyticsModels.mount(legacy,state.data,engine,state.modelPrefs,state.mode);
        legacy.insertAdjacentHTML("afterbegin",win.NXTAnalyticsScience.statusHtml(state.data,engine,win.NXTAnalyticsSocio));
        if(win.NXTERGMLab&&win.NXTJaccard&&win.NXTRuntime&&win.NXTERGM)attachLab(host);
      }else if(!["overview","social","spatial","socio-spatial","hypotheses","models"].includes(p[0])){
        host.innerHTML=`<section class="panel v2-panel"><div class="eyebrow">${p[1]} | In Vorbereitung</div><h2>${esc(p[2])}</h2><p class="v2-panel-desc">Navigation und globale Filter sind eingerichtet. Die fachliche Detailansicht folgt im zugehörigen Arbeitspaket; es werden keine vorgetäuschten Ergebnisse angezeigt.</p>${cohortAllowed(a)?`<p class="v2-note">Aktiver Analysekontext: ${num(a.population.persons)} Personen · ${num(a.population.eligiblePairs)} zulässige Paare. Die Auswahl bleibt beim Wechsel der Analysebereiche erhalten.</p>`:suppressNote()}<div class="v2-plans">${plan[p[0]].map(([label,desc])=>`<article class="v2-plan"><h3>${esc(label)}</h3><p>${esc(desc)}</p></article>`).join("")}</div><p class="v2-footer"><a class="text-link" href="#overview">Zur funktionsfähigen Executive Overview</a></p></section>`;
      }else if(!cohortAllowed(a)){
        host.innerHTML='<section class="panel v2-panel v2-status"><h2>Keine ausreichend große Auswertungsgruppe</h2><p>Für die gewählte Kombination sind keine oder zu wenige Personen beziehungsweise zulässige Paare vorhanden. Kleine Gruppen und kleine verbleibende Restgruppen werden gemäß D02 nicht separat ausgewiesen.</p><button class="btn btn-light" type="button" data-action="reset">Filter zurücksetzen</button></section>';
      }else host.innerHTML=overview(a);
    }catch(_err){host.innerHTML='<section class="panel v2-panel v2-status" role="alert"><h2>Berechnung nicht verfügbar</h2><p>Die Auswahl konnte nicht konsistent ausgewertet werden. Bitte Daten aktualisieren oder Filter zurücksetzen.</p><button class="btn btn-light" type="button" data-action="refresh">Daten erneut laden</button></section>';}
  }
  function changeField(input){
    if(state.mode!=="explore"||!state.data)return;
    const f=fields.find(x=>x.key===input.dataset.field);
    if(!f||pending(f))return;
    if(f.type==="multi"){
      const value=JSON.parse(input.value),before=state.filters[f.key]||[];
      const next=input.checked?unique([...before,value]):before.filter(v=>v!==value);
      if(next.length)state.filters[f.key]=next;else delete state.filters[f.key];
    }else if(f.type==="number"){
      const val=input.value===""?undefined:Number(input.value);
      if(val===undefined||val===f.default)delete state.filters[f.key];else state.filters[f.key]=val;
    }else{
      const val=input.value===""?undefined:JSON.parse(input.value);
      if(val===undefined||val===f.default)delete state.filters[f.key];else state.filters[f.key]=val;
    }
    updateMultiSummaries();renderResults();
  }
  function reset(){
    state.filters={};state.preset="and";
    renderControls();renderResults();
  }
  async function logout(){
    if(!state.db||state.signingOut)return;
    state.signingOut=true;
    clearProtected("loading");
    try{const r=await state.db.auth.signOut();if(r.error)throw Error("Logout failed");renderAuth("login","Du bist abgemeldet.");}
    catch(_err){renderAuth("error","Die Abmeldung konnte nicht bestätigt werden. Geschützte Daten wurden aus der Ansicht entfernt. Bitte erneut prüfen oder in V1 abmelden.");}
    finally{state.signingOut=false;}
  }
  root.addEventListener("submit",async e=>{
    if(e.target.id!=="v2-login")return;e.preventDefault();
    if(state.signingIn||!state.db)return;
    state.signingIn=true;
    const form=e.target,btn=form.querySelector('button[type="submit"]'),err=doc.getElementById("v2-login-error");
    btn.disabled=true;err.hidden=true;
    try{
      const data=new win.FormData(form),r=await state.db.auth.signInWithPassword({email:config.AUTH_EMAIL||String(data.get("email")||"").trim(),password:String(data.get("password")||"")});
      if(r.error)throw Error("Sign in failed");
      await refresh();
    }catch(_err){err.textContent="Anmeldung fehlgeschlagen. Bitte Zugangsdaten prüfen.";err.hidden=false;btn.disabled=false;}
    finally{state.signingIn=false;}
  });
  root.addEventListener("change",e=>{
    if(e.target.dataset.field)changeField(e.target);
    if(e.target.dataset.action==="preset"&&state.mode==="robust"){state.preset=e.target.value;renderResults();}
  });
  root.addEventListener("click",e=>{
    const button=e.target.closest("[data-action],[data-mode]");
    if(!button)return;
    const action=button.dataset.action;
    if(action==="refresh"){refresh();return;}
    if(action==="logout"){logout();return;}
    if(!state.data)return;
    if(action==="skip"){e.preventDefault();doc.getElementById("v2-main-content")?.focus();return;}
    if(button.dataset.mode&&["standard","explore","robust"].includes(button.dataset.mode)){
      state.mode=button.dataset.mode;if(state.mode==="explore")state.filterOpen=true;
      renderControls();renderResults();root.querySelector('[data-mode="'+state.mode+'"]')?.focus();return;
    }
    if(action==="toggle-filters"){state.filterOpen=!state.filterOpen;const body=doc.getElementById("v2-filter-body");body.hidden=!state.filterOpen;button.setAttribute("aria-expanded",String(state.filterOpen));button.textContent=state.filterOpen?"Filter schließen":"Filter öffnen";return;}
    if(action==="reset"){reset();root.querySelector('[data-mode="'+state.mode+'"]')?.focus();return;}
    if(action==="remove-filter"||action==="clear-field"){
      const key=button.dataset.key;delete state.filters[key];
      if(action==="clear-field"){updateMultiSummaries();renderResults();}
      else{renderControls();renderResults();root.querySelector('[data-mode="explore"]')?.focus();}
    }
  });
  doc.addEventListener("click",e=>{root.querySelectorAll("details.v2-multi[open]").forEach(d=>{if(!d.contains(e.target))d.open=false;});});
  doc.addEventListener("keydown",e=>{if(e.key==="Escape"){const d=doc.activeElement?.closest("details.v2-multi[open]");if(d){d.open=false;d.querySelector("summary")?.focus();}}});
  win.addEventListener("hashchange",()=>{if(!state.data)return;renderPageHead();renderControls();renderResults();doc.getElementById("v2-main-content")?.focus({preventScroll:true});win.scrollTo(0,0);});
  boot();
})(window,document);
