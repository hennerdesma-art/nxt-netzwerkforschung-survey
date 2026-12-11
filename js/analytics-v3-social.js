/* NXT | AP03 social analysis presentation. No participant data in source. */
(function(root){
function createSocialAnalytics(){
  "use strict";
  const VERSION="v3-group-layout-2",MIN=3;
  const camera=typeof module==="object"&&module.exports?require("./analytics-v3-camera.js"):root.NXTAnalyticsCamera;
  const visual=typeof module==="object"&&module.exports?require("./analytics-v3-visual.js"):root.NXTVisualSystem;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num=(v,d=0)=>Number.isFinite(v)?v.toLocaleString("de-DE",{minimumFractionDigits:d,maximumFractionDigits:d}):"–";
  const pct=v=>Number.isFinite(v)?num(v*100,2)+" %":"–";
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),pairKey=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  const personKeys={building:"Gebäude",discipline:"Fachgruppe",status_group:"Statusgruppe"};

  const weight=(a,e)=>a.settings.weight==="max"?e.frequency_max:e.frequency_mean;
  const strength=(a,e)=>Number.isFinite(weight(a,e))?(weight(a,e)>=(a.settings.strongThreshold??3)?"strong":"weak"):"unknown";
  const enough=(n,total)=>Number.isInteger(n)&&n>=MIN&&Number.isInteger(total)&&total>=n&&(total-n===0||total-n>=MIN);
  const knownRate=(n,d)=>d>=MIN&&Number.isInteger(n)&&n>=0&&n<=d&&(n===0||n>=MIN)&&(d-n===0||d-n>=MIN);
  const support=edges=>new Set(edges.flatMap(e=>[e.person_a_id,e.person_b_id])).size;
  const keys=(rows,field)=>[...new Set(rows.map(r=>r[field]).filter(v=>v!=null))].sort((a,b)=>String(a).localeCompare(String(b),"de"));
  function groupPalette(persons,field){
    const labels=new Map(),count=new Map();
    for(const p of persons)if(p[field]!=null)count.set(p[field],(count.get(p[field])||0)+1);
    const groups=new Map();
    for(const p of persons){
      const value=p[field],visible=value!=null&&enough(count.get(value),persons.length),group=visible?String(value):"__masked__";
      const style=group==="__masked__"?visual.masked:visual.category(field,value);
      const label=group==="__masked__"?"Nicht ausgewiesen":field==="building"?"Gebäude "+(String(value).startsWith("D")?"D":value):String(value);
      const entry={key:group,label,...style};
      groups.set(group,entry);labels.set(p.person_id,entry);
    }
    return {labels,groups:[...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,"de"))};
  }
  function matrixData(a,sort="code",mode="binary"){
    const byId=new Map(a.nodes.map(n=>[n.person_id,n]));
    const group=personKeys[sort]?groupPalette(a.persons,sort).labels:null;
    const people=a.persons.slice().sort((x,y)=>{
      if(sort==="degree"){const d=(byId.get(y.person_id)?.degree??0)-(byId.get(x.person_id)?.degree??0);if(d)return d;}
      if(group){const d=group.get(x.person_id).label.localeCompare(group.get(y.person_id).label,"de",{numeric:true});if(d)return d;}
      return String(x.person_code).localeCompare(String(y.person_code),"de",{numeric:true});
    });
    const eligible=new Set(a.eligiblePairs.map(e=>pairKey(e.person_a_id,e.person_b_id))),edges=new Map(a.edges.map(e=>[pairKey(e.person_a_id,e.person_b_id),e]));
    const cells=people.map(p=>people.map(q=>{
      if(p.person_id===q.person_id)return {state:"diagonal",value:null};
      const k=pairKey(p.person_id,q.person_id);
      if(!eligible.has(k))return {state:"excluded",value:null};
      const edge=edges.get(k);
      if(!edge)return {state:"absent",value:0};
      if(mode==="binary")return {state:"present",value:1,strength:strength(a,edge)};
      const value=weight(a,edge);
      return Number.isFinite(value)?{state:"present",value,strength:strength(a,edge)}:{state:"unknown",value:null,strength:"unknown"};
    }));
    return {people,cells};
  }
  function mixingData(a,field){
    if(!personKeys[field])throw Error("Invalid mixing category");
    const persons=new Map(a.persons.map(p=>[p.person_id,p]));
    const labels=groupPalette(a.persons,field).labels;
    const groups=keys(a.persons,field).filter(g=>a.persons.some(p=>p[field]===g&&labels.get(p.person_id).key!=="__masked__"));
    const counts=new Map(),key=(x,y)=>JSON.stringify([x,y]);
    let validEdges=0,hiddenEdges=0;
    for(const e of a.edges){
      const p=persons.get(e.person_a_id),q=persons.get(e.person_b_id);
      if(!p||!q||p[field]==null||q[field]==null)continue;
      validEdges++;
      if(!groups.includes(p[field])||!groups.includes(q[field])){hiddenEdges++;continue;}
      // Distinct unordered edges are counted once in every displayed upper-triangle cell.
      const k=key(...[p[field],q[field]].sort());
      counts.set(k,(counts.get(k)||0)+1);
    }
    return {groups,validEdges,hiddenEdges,cells:groups.map(x=>groups.map(y=>{
      const n=counts.get(key(...[x,y].sort()))||0;
      return n>=MIN&&knownRate(n,validEdges)?n:null;
    }))};
  }
  function histogram(values,bins){
    const counts=bins.map(b=>({label:b.label,n:0}));let missing=0;
    for(const v of values){
      if(!Number.isFinite(v)){missing++;continue;}
      const i=bins.findIndex(b=>v>=b.lo&&(b.last?v<=b.hi:v<b.hi));
      if(i<0){missing++;continue;}counts[i].n++;
    }
    return {counts,missing,total:values.length};
  }
  function layout(nodes,edges,mode,groupBuildings=false){
    const n=nodes.length,byId=new Map(nodes.map((p,i)=>[p.person_id,i])),is3d=mode==="3d",circle=mode==="circle";
    const xyz=nodes.map((_,i)=>{
      const theta=circle?2*Math.PI*i/Math.max(1,n)-Math.PI/2:(i+1)*2.399963229728653;
      const z=is3d?1-2*(i+.5)/Math.max(1,n):0;
      const radial=is3d?Math.sqrt(Math.max(0,1-z*z)):circle?1:.45+.5*Math.sqrt((i+.5)/Math.max(1,n));
      return [radial*Math.cos(theta),radial*Math.sin(theta),z];
    });
    if(!circle&&n>1){
      // In 2D force mode retain the original graph simulation, adding only
      // category cohesion. The anchors are visual, not physical coordinates.
      const grouping=groupBuildings&&!is3d?groupPalette(nodes,"building"):null;
      const groupKeys=grouping?nodes.map(p=>grouping.labels.get(p.person_id).key):[];
      const anchors=new Map();
      if(grouping?.groups.length>1){
        grouping.groups.forEach((g,i)=>{
          const angle=grouping.groups.length===2?i*Math.PI:2*Math.PI*i/grouping.groups.length-Math.PI/2;
          anchors.set(g.key,[.85*Math.cos(angle),.85*Math.sin(angle),0]);
        });
        xyz.forEach((p,i)=>{const a=anchors.get(groupKeys[i]);xyz[i]=p.map((v,k)=>a[k]+v*.28);});
      }
      const grouped=anchors.size>0;
      const links=edges.map(e=>[byId.get(e.person_a_id),byId.get(e.person_b_id)]).filter(([a,b])=>a!==undefined&&b!==undefined);
      const k=Math.pow(4/Math.max(2,n),1/(is3d?3:2));
      for(let t=0;t<110;t++){
        const d=xyz.map(()=>[0,0,0]),temp=.09*(1-t/115);
        for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
          const delta=xyz[i].map((x,z)=>x-xyz[j][z]),dist=Math.max(.015,Math.hypot(...delta)),f=k*k/(dist*dist)*(grouped?(groupKeys[i]===groupKeys[j]?.65:1.15):1);
          for(let z=0;z<3;z++){d[i][z]+=delta[z]*f;d[j][z]-=delta[z]*f;}
        }
        for(const [i,j] of links){
          const delta=xyz[i].map((x,z)=>x-xyz[j][z]),dist=Math.max(.015,Math.hypot(...delta)),f=dist/k*(grouped?(groupKeys[i]===groupKeys[j]?1.2:.35):1);
          for(let z=0;z<3;z++){d[i][z]-=delta[z]*f;d[j][z]+=delta[z]*f;}
        }
        for(let i=0;i<n;i++){
          for(let z=0;z<3;z++){
            d[i][z]-=xyz[i][z]*.18;
            if(grouped)d[i][z]+=(anchors.get(groupKeys[i])[z]-xyz[i][z])*(5+n*.45);
          }
          const mag=Math.max(.0001,Math.hypot(...d[i]));
          xyz[i]=xyz[i].map((x,z)=>x+d[i][z]/mag*Math.min(temp,mag));
        }
      }
      const center=[0,1,2].map(z=>xyz.reduce((s,p)=>s+p[z],0)/n);
      xyz.forEach((p,i)=>xyz[i]=p.map((x,z)=>x-center[z]));
      const scale=Math.max(.1,...xyz.map(p=>Math.hypot(...p)));
      xyz.forEach((p,i)=>xyz[i]=p.map(x=>x/scale));
    }
    return new Map(nodes.map((p,i)=>[p.person_id,xyz[i]]));
  }
  // Visual grouping only. Group labels use the same disclosure rules as
  // building colors; small/unknown categories share one masked cluster.
  // Circle: reorder the existing ring slots. 2D force: preserve edge forces
  // and add group cohesion. 3D: retain the existing compact spatial clusters.
  // None of these arrangements are geographic or statistical communities.
  function buildingLayout(nodes,mode,edges=[]){
    const palette=groupPalette(nodes,"building"),buckets=new Map();
    for(const p of nodes){const k=palette.labels.get(p.person_id).key;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p);}
    const groups=palette.groups.map(g=>({key:g.key,nodes:buckets.get(g.key).slice().sort((a,b)=>String(a.person_code).localeCompare(String(b.person_code),"de",{numeric:true})||String(a.person_id).localeCompare(String(b.person_id)))}));
    const k=groups.length,xyz=new Map();if(!k)return xyz;
    const ordered=groups.flatMap(g=>g.nodes);
    if(mode==="circle")return layout(ordered,[],"circle");
    if(mode==="force"){
      const links=edges.slice().sort((a,b)=>pairKey(a.person_a_id,a.person_b_id).localeCompare(pairKey(b.person_a_id,b.person_b_id)));
      return layout(ordered,links,"force",true);
    }
    const radii=groups.map(g=>g.nodes.length===1?.085:.15*Math.sqrt(g.nodes.length));
    const orbit=k>1?(2*Math.max(...radii)+.24)/(2*Math.sin(Math.PI/k)):0;
    groups.forEach((g,i)=>{
      const theta=k===2?i*Math.PI:2*Math.PI*i/k-Math.PI/2,center=[orbit*Math.cos(theta),orbit*Math.sin(theta),0];
      g.nodes.forEach((p,j)=>{
        const n=g.nodes.length,angle=j*2.399963229728653,rad=n===1?0:radii[i]*Math.sqrt(j/(n-1));
        const z=mode==="3d"&&n>1?radii[i]*.32*Math.sin((j+1)*2.399963229728653):0;
        xyz.set(p.person_id,[center[0]+rad*Math.cos(angle),center[1]+rad*Math.sin(angle),z]);
      });
    });
    const limit=Math.max(.35,...[...xyz.values()].map(p=>Math.hypot(...p)));
    // Keep the entire layout within the existing camera's normal fit radius.
    const scale=(k===1?.72:.90)/limit;
    return new Map([...xyz].map(([id,p])=>[id,p.map(v=>v*scale)]));
  }
  const row=(label,value)=>`<div class="v2-metric-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  const panel=(title,desc,body)=>`<section class="panel v2-panel social-section"><h2>${esc(title)}</h2><p class="v2-panel-desc">${esc(desc)}</p>${body}${(title.match(/\bK\d+\b/g)||[]).map(id=>root.NXTAnalyticsGlossary?.detail(id)||"").join("")}</section>`;
  const note=text=>`<p class="v2-note">${esc(text)}</p>`;
  const unavailable=()=>note("Nicht ausgewiesen: fehlende Werte, kleine Zellen oder kleine Restgruppen. „–“ ist nicht mit null gleichzusetzen.");
  function selectField(key,label,opts,value){
    return `<label class="v2-field social-field"><span>${esc(label)}</span><select data-social-control="${key}">${opts.map(([k,l])=>`<option value="${esc(k)}" ${k===value?"selected":""}>${esc(l)}</option>`).join("")}</select></label>`;
  }
  function binsHtml(hist){
    if(hist.total<MIN)return unavailable();
    const counts=hist.counts.concat(hist.missing?[{label:"Unbekannt",n:hist.missing}]:[]);
    return `<div class="v2-bars social-bars">${counts.map(b=>{
      const visible=knownRate(b.n,hist.total);
      return `<div><div class="v2-bar-label"><span>${esc(b.label)}</span><strong>${visible?num(b.n)+" · "+pct(b.n/hist.total):"–"}</strong></div><div class="v2-track" aria-hidden="true">${visible?`<span class="v2-fill" style="width:${100*b.n/hist.total}%"></span>`:""}</div></div>`;
    }).join("")}</div>`;
  }
  function statsHtml(s,validTotal,digits=2){
    const allowed=s.n>=MIN&&enough(s.n,validTotal);
    return `<div class="v2-metric-list">${row("Minimum",allowed?num(s.min,digits):"–")}${row("Median",allowed?num(s.median,digits):"–")}${row("Maximum",allowed?num(s.max,digits):"–")}${row("Mittelwert",allowed?num(s.mean,digits):"–")}</div>`;
  }
  function networkMetrics(a){
    const m=a.metrics,p=a.population,validEdges=knownRate(p.edges,p.eligiblePairs)&&(!p.edges||support(a.edges)>=MIN);
    const f=m.K7,validFreq=validEdges&&enough(f.n,p.edges),validDegree=validEdges&&a.nodes.length>=MIN;
    const b3=[1,1.5,2,2.5,3,3.5,4,4.5,5].map(v=>({label:num(v,v%1?1:0),lo:v,hi:v+.5}));
    const maxDegree=Math.max(0,...a.nodes.map(n=>n.degree));
    const step=Math.max(1,Math.ceil((maxDegree+1)/6)),degreeBins=Array.from({length:Math.max(1,Math.ceil((maxDegree+1)/step))},(_,i)=>({label:i*step===i*step+step-1?num(i*step):num(i*step)+"–"+num(i*step+step-1),lo:i*step,hi:(i+1)*step}));
    const betweenBins=Array.from({length:5},(_,i)=>({label:num(i/5,1)+"–"+num((i+1)/5,1),lo:i/5,hi:(i+1)/5,last:i===4}));
    const strengthMax=Math.max(1,...a.nodes.map(n=>Number.isFinite(n.strength)?n.strength:0));
    const sw=Math.max(1,Math.ceil(strengthMax/6));
    const strengthBins=Array.from({length:Math.ceil(strengthMax/sw)},(_,i)=>({label:num(i*sw)+"–"+num((i+1)*sw),lo:i*sw,hi:(i+1)*sw,last:i===Math.ceil(strengthMax/sw)-1}));
    const summary=panel("Netzwerkstruktur · K2–K4, K12–K15","Ungerichtetes Netz gemäß aktiver Analyseauswahl. Erreichbare Pfade werden ungewichtet berechnet.",`<div class="v2-metric-list">${row("K2 · Kanten",validEdges?num(p.edges):"–")}${row("K3 · Dichte",validEdges?pct(m.K3.value):"–")}${row("K4 · Bestätigungsquote",knownRate(m.K4.numerator,m.K4.denominator)?pct(m.K4.value):"–")}${row("K12 · Transitivität",validEdges&&m.K12.triples>=MIN?pct(m.K12.value):"–")}${row("K13 · Degree-Zentralisierung",validDegree?pct(m.K13.value):"–")}${row("K14 · Komponenten",validDegree&&(m.K14.components===1||m.K14.components>=MIN)?num(m.K14.components):"–")}${row("K14 · Isolierte",validDegree&&knownRate(m.K14.isolates,p.persons)?num(m.K14.isolates):"–")}${row("K15 · Mittlere Pfadlänge",validDegree&&m.K15.reachablePairs>=MIN?num(m.K15.meanPath,2)+" Schritte":"–")}${row("K15 · Durchmesser größte Komponente",validDegree&&m.K14.componentSizes[0]>=MIN?num(m.K15.diameter)+" Schritte":"–")}${row("K15 · Nicht erreichbare Paare",validDegree&&knownRate(p.possiblePairs-m.K15.reachablePairs,p.possiblePairs)?pct(m.K15.unreachableShare):"–")}</div>`);
    const degree=panel("Kontaktzahl · K6","Anzahl ungerichteter Kontakte je Person; isolierte Personen bleiben enthalten.",validDegree?binsHtml(histogram(a.nodes.map(n=>n.degree),degreeBins))+statsHtml(m.K6,p.persons,1):unavailable());
    const freq=panel("Austauschhäufigkeit · K7","Mittelwert oder Maximum gemäß Analysemodus. Fehlende B3-Werte werden nicht als 0 gewertet.",validFreq?binsHtml(histogram(a.edges.map(e=>weight(a,e)),b3))+statsHtml(f,p.edges,2):unavailable());
    const between=panel("Betweenness · K16","Anteil kürzester Wege durch eine Person, normiert auf 0–1. Nur Verteilung, keine personenbezogene Rangliste.",validDegree?binsHtml(histogram(a.nodes.map(n=>n.betweenness),betweenBins))+statsHtml(m.K16,p.persons,3):unavailable());
    const st=panel("Stärke · K17","Summe beobachteter B3-Kantengewichte je Person. Kanten ohne B3 werden nur für diese gewichtete Auswertung ausgelassen; Teilwerte sind keine vollständige Stärke.",validDegree&&enough(m.K17.n,p.persons)?binsHtml(histogram(a.nodes.map(n=>n.strength),strengthBins))+statsHtml(m.K17,p.persons,2)+row("Knoten mit unvollständiger Gewichtsabdeckung",knownRate(m.K17.nodesWithIncompleteWeights,p.persons)?num(m.K17.nodesWithIncompleteWeights):"–"):unavailable());
    return `<div class="v2-grid">${summary}${degree}${freq}${between}${st}</div>${note("K12: 3 × Dreiecke / verbundene Zweierketten. K13: normierte Degree-Abweichungen. K15: kürzeste Wege nur über vorhandene Kanten. Kleine Zellen werden nicht einzeln ausgewiesen.")}`;
  }
  function homophily(a,field){
    const m=a.metrics,info=m.K8,eligible=a.edges.length;
    const coverage=stat=>stat.known>=MIN&&enough(stat.known,eligible)&&knownRate(stat.external,stat.known);
    const groupRate=stat=>stat.known>=MIN&&knownRate(stat.external,stat.known);
    const coverageInfo=coverage(info),subgroupSafe=info.sameBuilding.known>=MIN&&info.differentBuilding.known>=MIN;
    const ei=m.K10,validEI=ei.n>=MIN&&enough(ei.n,eligible)&&Number.isFinite(ei.value);
    const assort=m.K9;
    const mixing=mixingData(a,field),labels=mixing.groups;
    const label=v=>field==="building"?"Gebäude "+(String(v).startsWith("D")?"D":v):v;
    const table=labels.length?`<div class="v2-table-wrap" tabindex="0" role="region" aria-label="Mischungsmatrix"><table class="v2-table social-mixing"><caption class="sr-only">Ungeordnete Kanten nach Kategorienpaar. Symmetrische Darstellung; keine Summen bilden.</caption><thead><tr><th scope="col">${esc(personKeys[field])}</th>${labels.map(g=>`<th scope="col">${esc(label(g))}</th>`).join("")}</tr></thead><tbody>${labels.map((g,i)=>`<tr><th scope="row">${esc(label(g))}</th>${labels.map((_,j)=>`<td>${mixing.cells[i][j]==null?'<span class="v2-cell-muted">–</span>':`<span class="v2-cell">${num(mixing.cells[i][j])}</span>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:unavailable();
    return `<div class="v2-grid">${panel("Fachübergreifender Austausch · K8","Fachfremde Kanten / Kanten mit bekanntem Fach beider Personen.",`<div class="v2-metric-list">${row("Alle Kontakte",coverageInfo?pct(info.share):"–")}${row("Gleiches Gebäude",subgroupSafe&&groupRate(info.sameBuilding)?pct(info.sameBuilding.share):"–")}${row("Verschiedene Gebäude",subgroupSafe&&groupRate(info.differentBuilding)?pct(info.differentBuilding.share):"–")}</div>${note("„Sonstiges“ wird nach E2 je Person als eigene Fachkategorie gewertet.")}`)}
    ${panel("Newman-Assortativität · K9","Nominale Homophilie: positive Werte bedeuten mehr Kontakte innerhalb der gleichen Kategorie als nach den Kantenenden zu erwarten.",`<div class="v2-metric-list">${[["discipline","Fach"],["building","Gebäude"],["status","Status"]].map(([key,l])=>row(l,assort[key].n>=MIN&&enough(assort[key].n,eligible)?num(assort[key].value,3):"–")).join("")}</div>${note("0 entspricht der Mischungserwartung, +1 vollständig gleichartigen Kontakten. Negative Werte zeigen überproportional kategorienübergreifende Kontakte; das erreichbare Minimum hängt von der Kategorienverteilung ab.")}`)}
    ${panel("E-I-Index · K10","(Externe − interne Kanten) / alle fachlich klassifizierbaren Kanten. Zufallserwartung aus 1.000 Permutationen der Fachzuordnung.",`<div class="v2-metric-list">${row("Beobachteter E-I-Index",validEI?num(ei.value,3):"–")}${row("Mittlere Zufallserwartung",validEI?num(ei.expected,3):"–")}${row("Anteil Zufallswerte ≤ beobachteter Wert",validEI?pct(ei.lowerTail):"–")}${row("Permutationen / Seed",ei.iterations?num(ei.iterations)+" / "+String(ei.seed):"–")}</div>${note("−1 = nur fachinterne, +1 = nur fachfremde Kanten. Kein Kausalnachweis.")}`)}</div>
    ${panel("Mischungsmatrix","Kantenanzahl nach Kategorienpaar. Spiegelung der Zellen zur Lesbarkeit; keine Zeilen- oder Spaltensummen. Kleine Kategorien und Zellen sind unterdrückt.",`<div class="social-controls">${selectField("mixField","Kategorien",[["discipline","Fach"],["building","Gebäude"],["status_group","Statusgruppe"]],field)}</div>${table}${note(field==="discipline"?"Die angezeigte Kategorie „Sonstiges“ bündelt Personen nur für die Lesbarkeit. Kontakte in dieser Diagonalzelle gelten rechnerisch nicht als fachgleich.":"Jede ungerichtete Kante wird je Kategorienpaar einmal gezählt. Der K9-Koeffizient nutzt dagegen beide Kantenenden und alle bekannten Kategorien.")}`)}`;
  }
  function matrixHtml(a,sort,mode,cellSize){
    const {people,cells}=matrixData(a,sort,mode);
    const shade=(c)=>c.state==="present"?` data-level="${mode==="weighted"?Math.round(c.value*2):10}"`:"";
    const cellLabel=c=>c.state==="diagonal"?"–":c.state==="excluded"?"·":c.state==="unknown"?"?":num(c.value,c.value%1?1:0);
    const cellTitle=(c,i,j)=>`${people[i].person_code} / ${people[j].person_code}: ${c.state==="diagonal"?"keine Selbstbeziehung":c.state==="excluded"?"Paar nicht Teil der Auswahl":c.state==="unknown"?"Kante, Häufigkeit unbekannt":c.state==="absent"?"keine Kante gemäß Auswahl":mode==="binary"?"Kante vorhanden":"B3 = "+num(c.value,c.value%1?1:0)}`;
    return panel("Adjazenzmatrix","Personen × Personen, symmetrisch. Sortierung und Zoom ändern ausschließlich die Darstellung.",`<div class="social-controls">${selectField("matrixMode","Wert",[["binary","Binär (0 / 1)"],["weighted","Gewichtet (B3)"]],mode)}${selectField("matrixSort","Sortierung",[["code","Personen-ID"],["building","Gebäude"],["discipline","Fachgruppe"],["status_group","Statusgruppe"],["degree","Kontaktzahl"]],sort)}${selectField("matrixSize","Zellgröße",[["compact","Kompakt"],["normal","Normal"],["large","Groß"]],cellSize)}</div><div class="v2-table-wrap social-matrix-wrap ${esc(cellSize)}" tabindex="0" role="region" aria-label="Adjazenzmatrix mit horizontalem und vertikalem Scrollen"><table class="social-matrix" data-social-matrix="${mode}"><caption class="sr-only">Pseudonymisierte Adjazenzmatrix. 0 bedeutet keine Kante, Punkt bedeutet nicht ausgewähltes Paar, Fragezeichen fehlende Häufigkeit.</caption><thead><tr><th scope="col">ID</th>${people.map(p=>`<th scope="col">${esc(p.person_code)}</th>`).join("")}</tr></thead><tbody>${people.map((p,i)=>`<tr><th scope="row">${esc(p.person_code)}</th>${cells[i].map((c,j)=>`<td class="${esc(c.state)}"${shade(c)} title="${esc(cellTitle(c,i,j))}" aria-label="${esc(cellTitle(c,i,j))}">${cellLabel(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="social-legend"><span>0 · keine ausgewählte Kante</span><span>${mode==="binary"?"1 · Kante":"1–5 · B3"}</span><span>? · B3 fehlt</span><span>· · Paar außerhalb Auswahl</span><span>– · Diagonale</span></div>${note("Interne pseudonymisierte Einzeldaten. Die Matrix dient der Analyse und ist nicht für eine Veröffentlichung bestimmt. Export wird in AP 07 gesondert geregelt.")}`);
  }
  function mount(host,a,prefs={},clusterResult=null,data=null,engine=null){
    const doc=host.ownerDocument,win=doc.defaultView;
    const people=a.persons.slice().sort((x,y)=>String(x.person_code).localeCompare(String(y.person_code),"de",{numeric:true})),byId=new Map(people.map(p=>[p.person_id,p])),metricById=new Map(a.nodes.map(n=>[n.person_id,n]));
    const local=Object.assign(prefs,{tab:"graph",layout:"circle",clusterBuildings:false,color:"building",size:"degree",ties:"all",confirmed:false,hideIsolates:false,labels:true,hideEdges:false,focus:"",groupFocus:"",zoom:1,spacing:1,camTarget:[0,0,0],camDistance:3.7,history:[],panX:0,panY:0,yaw:-.38,pitch:.25,matrixSort:"code",matrixMode:"binary",matrixSize:"normal",mixField:"discipline",employeeGroup:"",...prefs,expanded:false,matrixExpanded:false});
    const graphAllowed=knownRate(a.population.edges,a.population.eligiblePairs)&&(!a.edges.length||support(a.edges)>=MIN);
    const threshold=a.settings.strongThreshold??3;
    const tabs=[["graph","Netzwerkgraph"],["matrix","Adjazenzmatrix"],["metrics","Network Metrics"],["homophily","Homophilie"],["clusters","Clusteranalyse"],["glossary","Kennzahlenlexikon"]];
    host.innerHTML=`<div data-social="true"><p class="v2-scope">Aktiver Analysekontext: ${num(a.population.persons)} Personen · ${num(a.population.eligiblePairs)} zulässige Paare · ${knownRate(a.population.edges,a.population.eligiblePairs)?num(a.population.edges)+" Kanten":"Kantenzahl nicht ausgewiesen"}. Unveränderte wissenschaftliche Grundgesamtheit für die Darstellungsfilter.</p><div class="panel social-tabbar" role="group" aria-label="Soziale Analysebereiche">${tabs.map(([k,l])=>`<button type="button" class="btn" data-social-tab="${k}" aria-pressed="${k==="graph"}">${l}</button>`).join("")}</div><div data-social-content></div></div>`;
    const scope=host.querySelector("[data-social]"),content=scope.querySelector("[data-social-content]");
    let positions=null,world=null,lastSpacing=null,lastLayout=null,drag=null,svg=null,graphPanel=null,frame=0,flight=0,groupFrame=0,groupMotion=null,resize=null,nativeFullscreen=false;
    let viewport={w:900,h:560};
    const reduced=()=>win.matchMedia?.("(prefers-reduced-motion: reduce)").matches===true;
    const code=id=>byId.get(id)?.person_code||"";
    const visibleGraph=()=>{
      let edges=a.edges.filter(e=>(local.ties==="all"||strength(a,e)===local.ties)&&(!local.confirmed||e.tie_and));
      const ids=new Set(edges.flatMap(e=>[e.person_a_id,e.person_b_id]));
      const nodes=people.filter(p=>!local.hideIsolates||ids.has(p.person_id));
      return {edges,nodes};
    };
    function graphHtml(){
      return `<section class="panel v2-panel social-graph"><div class="social-heading"><div><h2>Fachliches Netzwerk</h2><p class="v2-panel-desc">Ungerichtet · ${a.settings.rule==="and"?"Und-Regel":"Oder-Regel"} · Pseudonymisierte Personen · Kantengewicht B3</p></div><div class="v3-window-actions"><button type="button" class="btn btn-light v3-tools-toggle" data-social-action="toggle-tools" aria-pressed="false">Bedienelemente ausblenden</button><button type="button" class="btn btn-light" data-social-action="fullscreen" aria-pressed="${local.expanded}">${local.expanded?"Vollbild schließen":"Vollbild"}</button></div></div><div class="social-controls">${selectField("layout","Layout",[["circle","2D · Kreis"],["force","2D · Kräftebasiert"],["3d","3D · Kräftebasiert"]],local.layout)}${selectField("color","Knotenkodierung",[["building","Gebäude"],["discipline","Fachgruppe"],["status_group","Statusgruppe"]],local.color)}${selectField("size","Knotengröße",[["degree","Degree"],["flat","Einheitlich"]],local.size)}${selectField("ties","Sichtbare Kanten",[["all","Alle"],["strong","Strong Ties"],["weak","Weak Ties"],["unknown","B3 unbekannt"]],local.ties)}</div><div class="social-checks"><label><input type="checkbox" data-social-control="confirmed" ${local.confirmed?"checked":""}> Nur gegenseitig genannte Kontakte</label><label><input type="checkbox" data-social-control="hideIsolates" ${local.hideIsolates?"checked":""}> Isolierte ausblenden</label><label><input type="checkbox" data-social-control="labels" ${local.labels?"checked":""}> Personen-IDs anzeigen</label><label title="Blendet ausschließlich die Verbindungslinien aus; Personen, Layout und Kennzahlen bleiben unverändert."><input type="checkbox" data-social-control="hideEdges" ${local.hideEdges?"checked":""}> Alle Kanten ausblenden</label></div><div class="v3-explorer-controls"><label class="v3-building-toggle"><input type="checkbox" data-social-control="clusterBuildings" ${local.clusterBuildings?"checked":""}> <span>Nach Gebäude gruppieren</span></label><label class="v2-field"><span>Knotenabstand <strong data-spacing-value>${local.spacing.toLocaleString("de-DE")}×</strong></span><input aria-label="Knotenabstand" type="range" min="0.5" max="4" step="0.25" value="${local.spacing}" data-social-control="spacing"></label>${selectField("groupFocus","Gruppe hervorheben",[["","Alle Gruppen"],...groupPalette(people,local.color).groups.filter(g=>g.key!=="__masked__").map(g=>[g.key,g.label])],local.groupFocus)}<button type="button" class="btn btn-light" data-social-action="fit">Gesamtnetz</button></div><div class="social-viewport"><svg data-social-svg viewBox="0 0 900 560" tabindex="0" role="group" aria-label="Interaktives ungerichtetes Netzwerk. Pfeiltasten verschieben oder drehen. Plus und Minus zoomen. Personen über die Auswahl fokussieren."><g data-social-edges aria-hidden="true"${local.hideEdges?' display="none"':""}></g><g data-social-nodes></g></svg><div class="social-zoom"><button type="button" class="btn btn-light" data-social-action="zoom-in" aria-label="Hineinzoomen">+</button><button type="button" class="btn btn-light" data-social-action="zoom-out" aria-label="Herauszoomen">−</button><button type="button" class="btn btn-light" data-social-action="reset-view">Reset</button></div></div><div class="social-graph-info"><div data-social-visible></div>${selectField("focus","Person fokussieren",[["","Keine Auswahl"],...people.map(p=>[p.person_id,p.person_code])],local.focus)}</div><div class="v3-focus-navigation"><button class="btn btn-light" type="button" data-social-action="back-node">← Zurück</button><button class="btn btn-light" type="button" data-social-action="next-node">Nächster Kontakt →</button><label class="v2-field"><span>Direkten Kontakt wählen</span><select data-social-control="neighbor"><option value="">Kontakt auswählen</option></select></label></div><div data-social-focus class="v2-note" aria-live="polite"></div><div class="social-legend" data-social-colors></div><div class="social-legend"><span><i class="social-line strong"></i> Strong · B3 ≥ ${num(threshold,threshold%1?1:0)}</span><span><i class="social-line weak"></i> Weak · darunter</span><span><i class="social-line unknown"></i> B3 unbekannt</span></div>${note("Knoten = Personen; Kanten = vorhandene Beziehungen. Strichstärke = B3. Größe = Degree der aktiven wissenschaftlichen Auswahl. Scrollen bewegt die Kamera; Ziehen verschiebt (2D) bzw. dreht frei um das Kameraziel (3D); Umschalt+Ziehen verschiebt auch in 3D. Knotenabstand verändert die Weltkoordinaten, nicht das Kantengewicht. Bei Personenauswahl fliegt die Kamera zum Knoten. Die Anordnung ist algorithmisch und kein Campusplan. Nach Gebäude gruppieren bündelt Personen am Bildschirm; alle Beziehungen bleiben erhalten. Es ist keine statistische Clusteranalyse (K18). Lokale Darstellungsfilter ändern keine Kennzahlen.")}</section>`;
    }
    function updateViewport(){
      if(!svg||!svg.isConnected)return;
      const rect=svg.getBoundingClientRect();
      viewport=local.expanded&&rect.width>0&&rect.height>0?{w:rect.width,h:rect.height}:{w:900,h:560};
      svg.setAttribute("viewBox",`0 0 ${viewport.w} ${viewport.h}`);
      redraw();
    }
    function project(pos){
      if(local.layout==="3d")return camera.project(pos,{target:local.camTarget,yaw:local.yaw,pitch:local.pitch,distance:local.camDistance},viewport);
      const s=local.zoom*Math.min(viewport.w,viewport.h)*.4;
      return {x:viewport.w/2+local.panX+pos[0]*s,y:viewport.h/2+local.panY+pos[1]*s,z:0,s:1,visible:true};
    }
    function graphData(){
      const layoutKey=local.layout+"|"+(local.clusterBuildings?"building":"free");
      if(!positions||lastLayout!==layoutKey){positions=local.clusterBuildings?buildingLayout(people,local.layout,a.edges):layout(people,a.edges,local.layout);lastLayout=layoutKey;lastSpacing=null;}
      if(!world||lastSpacing!==local.spacing){
        // A circle has equal angular slots at every spacing. Do not apply a
        // collision relaxation that would deform its circumference.
        world=local.layout==="circle"?new Map([...positions].map(([id,p])=>[id,p.map(v=>v*local.spacing)])):camera.spread(positions,local.spacing);lastSpacing=local.spacing;
      }
      const {edges,nodes}=visibleGraph(),group=groupPalette(people,local.color),nodeIds=new Set(nodes.map(p=>p.person_id));
      if(local.focus&&!nodeIds.has(local.focus)){local.focus="";local.camTarget=[0,0,0];}
      if(local.groupFocus&&!group.groups.some(g=>g.key===local.groupFocus&&g.key!=="__masked__"))local.groupFocus="";
      return {edges,nodes,group};
    }
    function updateGraph(rebuild=false){
      if(!svg||!svg.isConnected)return;
      const {edges,nodes,group}=graphData(),coords=new Map(nodes.map(n=>[n.person_id,project(world.get(n.person_id))]));
      const neighbors=new Set([local.focus]);
      edges.forEach(e=>{if(e.person_a_id===local.focus)neighbors.add(e.person_b_id);if(e.person_b_id===local.focus)neighbors.add(e.person_a_id);});
      const lineHost=svg.querySelector("[data-social-edges]"),nodeHost=svg.querySelector("[data-social-nodes]");
      // Display only: keep edges, neighbors, filters, world coordinates and scientific graph unchanged.
      if(local.hideEdges)lineHost.setAttribute("display","none");else lineHost.removeAttribute("display");
      if(rebuild||lineHost.children.length!==edges.length||nodeHost.children.length!==nodes.length){
        lineHost.innerHTML=edges.map(e=>`<line data-edge-key="${esc(pairKey(e.person_a_id,e.person_b_id))}" class="social-edge ${strength(a,e)}" vector-effect="non-scaling-stroke" stroke-width="${Number.isFinite(weight(a,e))?.65+weight(a,e)*.40:1}" />`).join("");
        nodeHost.innerHTML=nodes.map(p=>`<g data-social-node="${esc(p.person_id)}" class="social-node" role="button" tabindex="0" aria-label="Person ${esc(p.person_code)} fokussieren"><circle class="social-node-ring"/><path class="social-node-circle" data-shape="${group.labels.get(p.person_id).shape}" d="${visual.path(group.labels.get(p.person_id).shape)}" fill="${group.labels.get(p.person_id).color}" vector-effect="non-scaling-stroke"/><text class="social-node-label" text-anchor="middle" ${local.labels?"":"visibility=\"hidden\""}>${esc(p.person_code)}</text><title>Person ${esc(p.person_code)}</title></g>`).join("");
      }
      edges.forEach((e,i)=>{
        const l=lineHost.children[i],p=coords.get(e.person_a_id),q=coords.get(e.person_b_id);
        for(const [k,v] of Object.entries({x1:p.x,y1:p.y,x2:q.x,y2:q.y}))l.setAttribute(k,String(v));
        const active=local.focus&&(e.person_a_id===local.focus||e.person_b_id===local.focus),groupActive=local.groupFocus&&(group.labels.get(e.person_a_id).key===local.groupFocus||group.labels.get(e.person_b_id).key===local.groupFocus);
        l.setAttribute("visibility",p.visible&&q.visible?"visible":"hidden");
        l.setAttribute("opacity",active||groupActive?"0.92":local.focus||local.groupFocus?"0.035":strength(a,e)==="strong"?"0.72":"0.78");
      });
      const nodeElements=new Map([...nodeHost.children].map(g=>[g.dataset.socialNode,g]));
      const ordered=nodes.slice().sort((x,y)=>coords.get(x.person_id).z-coords.get(y.person_id).z);
      ordered.forEach(p=>{
        const el=nodeElements.get(p.person_id),pos=coords.get(p.person_id),n=metricById.get(p.person_id),r=(local.size==="flat"?8:5.5+Math.sqrt(Math.max(0,n?.degree??0))*1.6)*pos.s;
        el.setAttribute("transform",`translate(${pos.x} ${pos.y})`);
        el.setAttribute("visibility",pos.visible?"visible":"hidden");el.setAttribute("tabindex",pos.visible?"0":"-1");
        el.setAttribute("opacity",local.focus&&!neighbors.has(p.person_id)||local.groupFocus&&group.labels.get(p.person_id).key!==local.groupFocus?"0.22":"1");
        el.setAttribute("aria-pressed",String(local.focus===p.person_id));
        const outer=r*visual.extent(group.labels.get(p.person_id).shape);
        el.querySelector(".social-node-circle").setAttribute("transform",`scale(${r})`);
        el.querySelector(".social-node-ring").setAttribute("r",String(outer+4));
        el.querySelector(".social-node-ring").setAttribute("visibility",local.focus===p.person_id?"visible":"hidden");
        const label=el.querySelector(".social-node-label");label.setAttribute("y",String(outer+14));
        label.setAttribute("visibility",local.labels&&(!local.focus||neighbors.has(p.person_id))?"visible":"hidden");
      });
      {const active=doc.activeElement;ordered.forEach(p=>{const el=nodeElements.get(p.person_id);if(active!==el)nodeHost.append(el);});}
      graphPanel.querySelector("[data-social-colors]").innerHTML=group.groups.map(g=>`<span>${visual.swatch(g)}${esc(g.label)}</span>`).join("");
      graphPanel.querySelector("[data-social-visible]").textContent="Darstellung: "+(enough(nodes.length,people.length)?num(nodes.length)+" Knoten":"kleine Auswahl")+" · "+(local.hideEdges?"Alle Kanten ausgeblendet":knownRate(edges.length,a.edges.length)?num(edges.length)+" sichtbare Kanten":"Kantenzahl nicht ausgewiesen");
      const focusControl=graphPanel.querySelector('[data-social-control="focus"]');if(focusControl.value!==local.focus)focusControl.value=local.focus;
      const details=graphPanel.querySelector("[data-social-focus]");
      const available=[...neighbors].filter(id=>id&&id!==local.focus).sort((a,b)=>code(a).localeCompare(code(b),"de",{numeric:true}));
      const neighbor=graphPanel.querySelector('[data-social-control="neighbor"]');
      const options='<option value="">Kontakt auswählen</option>'+available.map(id=>`<option value="${esc(id)}">${esc(code(id))}</option>`).join("");
      if(neighbor.innerHTML!==options)neighbor.innerHTML=options;neighbor.disabled=!available.length;
      graphPanel.querySelector('[data-social-action="next-node"]').disabled=!available.length;
      graphPanel.querySelector('[data-social-action="back-node"]').disabled=!local.history.some(id=>byId.has(id));
      const groupControl=graphPanel.querySelector('[data-social-control="groupFocus"]');const groupOptions='<option value="">Alle Gruppen</option>'+group.groups.filter(g=>g.key!=="__masked__").map(g=>`<option value="${esc(g.key)}">${esc(g.label)}</option>`).join("");if(groupControl.innerHTML!==groupOptions)groupControl.innerHTML=groupOptions;groupControl.value=local.groupFocus;
      if(local.focus){
        const n=metricById.get(local.focus),k=neighbors.size-1;
        details.textContent="Fokus: "+code(local.focus)+" · Degree der Analyse: "+num(n?.degree)+" · "+(local.hideEdges?"Nachbarn (Kanten ausgeblendet): ":"sichtbare Nachbarn: ")+(knownRate(k,Math.max(k,n?.degree??0))?num(k):"nicht ausgewiesen")+". Betweenness und Stärke werden ausschließlich als Verteilung ausgewertet.";
      }else details.textContent=local.hideEdges?"Alle Verbindungslinien sind ausgeblendet. Personen können weiterhin fokussiert werden.":"Person auswählen oder anklicken, um ihre sichtbaren Beziehungen hervorzuheben.";
    }
    function redraw(rebuild=false){if(frame)win.cancelAnimationFrame(frame);frame=win.requestAnimationFrame(()=>{frame=0;updateGraph(rebuild);});}
    function cancelFlight(){if(flight){win.cancelAnimationFrame(flight);flight=0;}}
    function resetView(){finishGrouping();cancelFlight();local.zoom=1/Math.max(1,local.spacing);local.panX=0;local.panY=0;local.yaw=-.38;local.pitch=.25;local.camTarget=[0,0,0];local.camDistance=3.7*Math.max(1,local.spacing);}
    function flyTo(id){
      cancelFlight();graphData();const target=world.get(id);if(!target||local.layout!=="3d"){updateGraph(false);return;}
      const from=local.camTarget.slice(),d0=local.camDistance,d1=Math.max(.65,Math.min(2.2,local.spacing*.7+0.45)),start=win.performance.now(),duration=reduced()?0:550;
      function step(now){if(!svg||!svg.isConnected){flight=0;return;}const t=duration?Math.min(1,(now-start)/duration):1,q=t*t*(3-2*t);
        local.camTarget=from.map((x,i)=>x+(target[i]-x)*q);local.camDistance=d0+(d1-d0)*q;local.zoom=3.7/local.camDistance;updateGraph(false);
        if(t<1)flight=win.requestAnimationFrame(step);else flight=0;}
      step(start+(!duration?1:0));
    }
    function focusNode(id,force=false,history=true){
      finishGrouping();const next=byId.has(id)&&(force||local.focus!==id)?id:"";
      if(history&&local.focus&&local.focus!==next)local.history=[...local.history.slice(-99),local.focus];
      local.focus=next;local.groupFocus="";
      if(next&&local.layout==="3d")flyTo(next);else {cancelFlight();updateGraph(false);}
    }
    function setZoom(v){cancelFlight();local.zoom=clamp(v,local.layout==="3d"?.15:.25,local.layout==="3d"?12:8);if(local.layout==="3d")local.camDistance=3.7/local.zoom;redraw();}
    function setSpacing(v){finishGrouping();cancelFlight();local.spacing=clamp(Number(v)||1,.5,4);lastSpacing=null;graphData();
      if(local.focus&&local.layout==="3d"&&world.has(local.focus))local.camTarget=world.get(local.focus).slice();
      graphPanel.querySelector("[data-spacing-value]").textContent=local.spacing.toLocaleString("de-DE")+"×";updateGraph(false);}

    function moveGroupedWorld(next){
      // Keep yaw/pitch, camera distance and pan. If focused, follow that node's
      // movement by the same offset rather than restarting the camera.
      if(local.layout==="3d"&&local.focus&&world?.has(local.focus)&&next.has(local.focus)){
        const before=world.get(local.focus),after=next.get(local.focus);
        local.camTarget=local.camTarget.map((v,i)=>v+after[i]-before[i]);
      }
      world=next;
    }
    function finishGrouping(){
      if(groupFrame){win.cancelAnimationFrame(groupFrame);groupFrame=0;}
      if(groupMotion){moveGroupedWorld(groupMotion.to);groupMotion=null;}
      svg?.removeAttribute("data-layout-transition");
    }
    function transitionGrouping(){
      finishGrouping();cancelFlight();
      const from=world;lastLayout=null;graphData();const to=world;world=from;
      if(!from||reduced()){moveGroupedWorld(to);updateGraph(false);return;}
      groupMotion={from,to};svg.setAttribute("data-layout-transition","true");
      const start=win.performance.now(),duration=250;
      function step(now){
        if(!svg?.isConnected||!groupMotion){groupFrame=0;groupMotion=null;return;}
        const t=Math.max(0,Math.min(1,(now-start)/duration)),q=t*t*(3-2*t);
        if(t===1){finishGrouping();updateGraph(false);return;}
        const next=new Map([...to].map(([id,b])=>{
          const a=from.get(id)||b;
          if(local.layout==="circle"){
            const angle=Math.atan2(a[1],a[0]),end=Math.atan2(b[1],b[0]),delta=Math.atan2(Math.sin(end-angle),Math.cos(end-angle)),r=Math.hypot(b[0],b[1]);
            return [id,[r*Math.cos(angle+delta*q),r*Math.sin(angle+delta*q),0]];
          }
          return [id,a.map((v,i)=>v+(b[i]-v)*q)];
        }));
        moveGroupedWorld(next);updateGraph(false);groupFrame=win.requestAnimationFrame(step);
      }
      groupFrame=win.requestAnimationFrame(step);
    }

    function graphEvents(){
      svg.addEventListener("pointerdown",e=>{
        if(e.button!==0&&e.pointerType==="mouse")return;
        cancelFlight();drag={id:e.pointerId,x:e.clientX,y:e.clientY,panX:local.panX,panY:local.panY,target:local.camTarget.slice(),yaw:local.yaw,pitch:local.pitch,node:e.target.closest("[data-social-node]")?.dataset.socialNode||"",moved:false,shift:e.shiftKey};
        svg.setPointerCapture?.(e.pointerId);
      });
      svg.addEventListener("pointermove",e=>{
        if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(!drag.moved)return;
        if(local.layout==="3d"&&!drag.shift){local.yaw=drag.yaw+dx*.009;local.pitch=clamp(drag.pitch+dy*.008,-1.45,1.45);}
        else if(local.layout==="3d"){const scale=viewport.w/Math.max(1,svg.getBoundingClientRect().width);local.camTarget=camera.pan(drag.target,local.yaw,local.pitch,dx*scale,dy*scale,local.camDistance,viewport);}
        else{const scale=viewport.w/Math.max(1,svg.getBoundingClientRect().width);local.panX=clamp(drag.panX+dx*scale,-2600,2600);local.panY=clamp(drag.panY+dy*scale,-2600,2600);}
        redraw();
      });
      const end=(e,cancel)=>{if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;if(!cancel&&!d.moved)focusNode(d.node);};
      svg.addEventListener("pointerup",e=>end(e,false));svg.addEventListener("pointercancel",e=>end(e,true));
      svg.addEventListener("wheel",e=>{e.preventDefault();setZoom(local.zoom*(e.deltaY<0?1.12:.89));},{passive:false});
      svg.addEventListener("keydown",e=>{
        const n=e.target.closest("[data-social-node]")?.dataset.socialNode;
        if(n&&(e.key==="Enter"||e.key===" ")){e.preventDefault();focusNode(n);return;}
        if(e.key==="+"||e.key==="="){e.preventDefault();setZoom(local.zoom*1.12);return;}
        if(e.key==="-"){e.preventDefault();setZoom(local.zoom*.89);return;}
        if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){
          e.preventDefault();const dx=e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0,dy=e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0;
          cancelFlight();if(local.layout==="3d"&&!e.shiftKey){local.yaw+=dx*.13;local.pitch=clamp(local.pitch+dy*.13,-1.45,1.45);}else if(local.layout==="3d"){local.camTarget=camera.pan(local.camTarget,local.yaw,local.pitch,dx*24,dy*24,local.camDistance,viewport);}else{local.panX+=dx*24;local.panY+=dy*24;}redraw();
        }
      });
    }
    function setExpanded(value,requestNative=false){
      local.expanded=value;
      if(!graphPanel)return;
      if(!value){graphPanel.classList.remove("v3-tools-hidden");const t=graphPanel.querySelector(".v3-tools-toggle");if(t){t.setAttribute("aria-pressed","false");t.textContent="Bedienelemente ausblenden";}}
      graphPanel.classList.toggle("social-expanded",value);
      if(value){graphPanel.setAttribute("role","dialog");graphPanel.setAttribute("aria-modal","true");graphPanel.setAttribute("aria-label","Netzwerkgraph im Vollbild");}
      else{graphPanel.removeAttribute("role");graphPanel.removeAttribute("aria-modal");graphPanel.removeAttribute("aria-label");}
      const b=graphPanel.querySelector('[data-social-action="fullscreen"]');b.setAttribute("aria-pressed",String(value));b.textContent=value?"Vollbild schließen":"Vollbild";
      if(value){b.focus();if(requestNative&&graphPanel.requestFullscreen)graphPanel.requestFullscreen().then(()=>{nativeFullscreen=true;updateViewport();}).catch(()=>{});}
      else{nativeFullscreen=false;if(doc.fullscreenElement===graphPanel)doc.exitFullscreen?.().catch(()=>{});}
      updateViewport();
    }
    function clusterHtml(){
      if(clusterResult){
        const r=clusterResult,ari=(v,n)=>n>=3&&(r.persons-n===0||r.persons-n>=3)?num(v,3):"–";
        return panel("Clusteranalyse · K18","Importiertes R-Ergebnis zum vollständigen Standardnetz (B3-Mittelwert). Keine individuellen Clusterzuordnungen.",`<div class="v2-metric-list">${row("Modularität Q",num(r.modularity,3))}${row("ARI · Gebäude",ari(r.ari_building,r.ari_building_n))}${row("ARI · Fach",ari(r.ari_discipline,r.ari_discipline_n))}${row("Gradtreue Zufallsnetze",num(r.null_model.iterations))}${row("Anteil Q ≥ beobachtet",pct(r.null_model.share_at_least_observed))}</div>${note("Methodische Annahme der zufälligen Gewichtsverteilung vor Veröffentlichung bestätigen.")}<p class="v2-note"><a class="text-link" href="#models">Ergebnisimport im Bereich Statistical Models</a></p>`);
      }
      return panel("Clusteranalyse · K18","Gewichtetes Louvain-Verfahren gemäß E6 und K18. Die bereits beschlossene R-Auswertung liefert die wissenschaftlichen Ergebnisse.",`<div class="v2-metric-list">${row("Modularität Q","R-Ergebnis ausstehend")}${row("ARI · Gebäude","Ausstehend")}${row("ARI · Fach","Ausstehend")}${row("Gradtreue Zufallsnetze","1.000 vorgesehen")}</div>${note("Kanten mit fehlendem B3 bleiben im ungewichteten Netz erhalten und werden nur aus dem gewichteten Graphen ausgeschlossen. Ohne passendes R-Ergebnis wird keine Clusterstatistik angezeigt. Der Import des Standardnetzes erfolgt unter Statistical Models → Louvain · K18.")}${note("K19 · Gould–Fernandez-Broker: optional, methodische Entscheidung zur gerichteten bzw. ungerichteten Umsetzung noch ausstehend.")}`);
    }
    function matrixContext(){
      const counts=new Map();for(const p of a.persons)if(p.status_group)counts.set(p.status_group,(counts.get(p.status_group)||0)+1);
      const opts=[["","Alle Statusgruppen"],...[...counts].filter(([,n])=>n>=MIN&&knownRate(n,a.persons.length)).sort(([x],[y])=>x.localeCompare(y,"de")).map(([k])=>[k,k])];
      if(!opts.some(([k])=>k===local.employeeGroup))local.employeeGroup="";
      const sub=data&&engine?root.NXTAnalyticsGlossary.subgroup(data,a,engine,local.employeeGroup):a;
      const allowed=sub&&knownRate(sub.population.edges,sub.population.eligiblePairs)&&(!sub.edges.length||support(sub.edges)>=MIN);
      const controls=`<section class="panel v2-panel"><h2>Gemeinsamer Matrix- und Homophilie-Kontext</h2><div class="social-controls">${selectField("employeeGroup","Mitarbeiter-/Statusgruppe",opts,local.employeeGroup)}</div><p class="v2-note">${allowed?`${num(sub.population.persons)} Personen · ${num(sub.population.eligiblePairs)} zulässige Paare. Adjazenz, Newman und E-I werden im identischen induzierten Teilnetz berechnet. Globale Filter bleiben bestehen.`:"Nicht ausreichend große Auswahl. Keine Auswertung."}</p></section>`;
      return {sub,allowed,controls};
    }
    function renderTab(){
      if(frame){win.cancelAnimationFrame(frame);frame=0;}finishGrouping();cancelFlight();resize?.disconnect();resize=null;
      svg=null;graphPanel=null;
      scope.querySelectorAll("[data-social-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.socialTab===local.tab)));
      if(local.tab==="graph"&&!graphAllowed){content.innerHTML=panel("Auswahl nicht ausgewiesen","Die Auswahl enthält eine zu kleine Anzahl an Kanten, beteiligten Personen oder verbleibenden Paaren. Bitte Filter anpassen.",unavailable());return;}
      if(local.tab==="graph"){
        content.innerHTML=graphHtml();graphPanel=content.querySelector(".social-graph");svg=content.querySelector("[data-social-svg]");setExpanded(local.expanded);updateGraph(true);graphEvents();
        graphPanel.addEventListener("fullscreenchange",()=>{if(nativeFullscreen&&doc.fullscreenElement!==graphPanel)setExpanded(false);else updateViewport();});
        if(win.ResizeObserver){resize=new win.ResizeObserver(()=>{if(!svg?.isConnected){resize?.disconnect();return;}updateViewport();});resize.observe(svg);}
      }else if(local.tab==="matrix"||local.tab==="homophily"){const {sub,allowed,controls}=matrixContext();content.innerHTML=controls+(allowed?(local.tab==="matrix"?matrixHtml(sub,local.matrixSort,local.matrixMode,local.matrixSize):homophily(sub,local.mixField)):unavailable());if(allowed&&local.tab==="matrix"){const section=content.lastElementChild;section.classList.add("v3-matrix-panel");section.insertAdjacentHTML("afterbegin",`<div class="v3-matrix-actions"><button class="btn btn-light" data-social-action="matrix-fullscreen">${local.matrixExpanded?"Vollbild schließen":"Matrix-Vollbild"}</button></div>`);if(local.matrixExpanded){section.classList.add("v3-matrix-expanded");section.setAttribute("role","dialog");section.setAttribute("aria-modal","true");section.setAttribute("aria-label","Adjazenzmatrix Vollbild");}}}
      else if(local.tab==="metrics")content.innerHTML=networkMetrics(a);
      else if(local.tab==="glossary")content.innerHTML=panel("Kennzahlenlexikon","Definition, Nutzen und Grenzen für alle K- und R-Kennzahlen.",root.NXTAnalyticsGlossary.glossary());
      else content.innerHTML=clusterHtml();
    }
    scope.addEventListener("click",e=>{
      const tab=e.target.closest("[data-social-tab]");if(tab){local.tab=tab.dataset.socialTab;local.expanded=false;local.matrixExpanded=false;renderTab();return;}
      const b=e.target.closest("[data-social-action]");if(!b)return;
      switch(b.dataset.socialAction){
        case "matrix-fullscreen":local.matrixExpanded=!local.matrixExpanded;renderTab();content.querySelector('[data-social-action="matrix-fullscreen"]')?.focus();break;
        case "fullscreen":setExpanded(!local.expanded,true);break;
        case "toggle-tools":{const hidden=graphPanel.classList.toggle("v3-tools-hidden");b.setAttribute("aria-pressed",String(hidden));b.textContent=hidden?"Bedienelemente anzeigen":"Bedienelemente ausblenden";break;}
        case "zoom-in":setZoom(local.zoom*1.2);break;
        case "zoom-out":setZoom(local.zoom/1.2);break;
        case "reset-view":case "fit":resetView();local.focus="";local.groupFocus="";local.history=[];updateGraph(false);break;
        case "back-node":{const id=local.history.pop();if(id)focusNode(id,true,false);break;}
        case "next-node":{const ids=[...graphPanel.querySelector('[data-social-control="neighbor"]').options].map(o=>o.value).filter(Boolean);const previous=local.history.at(-1),id=ids.find(x=>x!==previous)||ids[0];if(id)focusNode(id,true);break;}
      }
    });
    scope.addEventListener("input",e=>{if(e.target.dataset.socialControl==="spacing"&&graphPanel)setSpacing(e.target.value);});
    scope.addEventListener("change",e=>{
      const el=e.target,k=el.dataset.socialControl;
      if(k==="spacing"){setSpacing(el.value);return;}
      if(k==="focus"||k==="neighbor"){focusNode(el.value,true);return;}
      if(k==="groupFocus"){cancelFlight();local.groupFocus=el.value;local.focus="";updateGraph(false);return;}
      if(!Object.prototype.hasOwnProperty.call(local,k))return;
      local[k]=el.type==="checkbox"?el.checked:el.value;
      if(local.tab==="graph"){
        if(k==="clusterBuildings"){transitionGrouping();return;}
        if(k==="layout"){resetView();lastLayout=null;local.focus="";local.groupFocus="";local.history=[];}
        if(k==="color")local.groupFocus="";
        if(["ties","confirmed","hideIsolates","color"].includes(k))updateGraph(true);else updateGraph(false);
      }else{
        renderTab();content.querySelector('[data-social-control="'+k+'"]')?.focus();
      }
    });
    scope.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&local.matrixExpanded){e.preventDefault();local.matrixExpanded=false;renderTab();content.querySelector('[data-social-action="matrix-fullscreen"]')?.focus();return;}
      if(e.key==="Tab"&&local.matrixExpanded){const els=[...content.querySelectorAll(".v3-matrix-expanded button,.v3-matrix-expanded select,.v3-matrix-expanded [tabindex=\"0\"]")];if(e.shiftKey&&doc.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus();return;}if(!e.shiftKey&&doc.activeElement===els.at(-1)){e.preventDefault();els[0]?.focus();return;}}
      if(e.key==="Escape"&&local.expanded){e.preventDefault();setExpanded(false);graphPanel?.querySelector('[data-social-action="fullscreen"]')?.focus();return;}
      if(e.key==="Tab"&&local.expanded&&graphPanel){const items=[...graphPanel.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=items[0],last=items[items.length-1];if(e.shiftKey&&doc.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&doc.activeElement===last){e.preventDefault();first?.focus();}}
    });
    renderTab();
  }
  return Object.freeze({VERSION,groupPalette,matrixData,mixingData,histogram,layout,buildingLayout,mount});
}
const api=createSocialAnalytics();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsSocial=api;
})(typeof globalThis!=='undefined'?globalThis:this);
