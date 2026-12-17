/* V3 social research download. Both formats use one allowlisted snapshot. */
(function(root){
  "use strict";
  const categories={building:"Gebäude",discipline:"Fachgruppe",status_group:"Statusgruppe"};
  const enough=(n,total)=>n>=3&&(n===total||total-n>=3);
  const rate=(n,d)=>d>=3&&(n===0||n>=3)&&(d===n||d-n>=3);
  const visible=(value,ok=true)=>ok&&Number.isFinite(value)?value:null;
  function allowed(a){
    return rate(a.population.edges,a.population.eligiblePairs)&&(!a.edges.length||
      new Set(a.edges.flatMap(e=>[e.person_a_id,e.person_b_id])).size>=3);
  }
  function tables(a,ctx,social,glossary){
    if(!allowed(a))throw Error("Small cell");
    const {metrics:m,population:p,settings:s}=a, tabs=[];
    const add=(name,headers,rows,widths,options={})=>tabs.push({name,headers,rows,widths,...options});
    const group={grouped:true,color:"173950"};
    const stats=[
      ["N","Personen",p.persons,"Personen"],
      ["P","Zulässige Paare",p.eligiblePairs,"Paare"],
      ["K2","Kanten",p.edges,"Kontakte"],
      ["K3","Dichte",m.K3.value,"%"],
      ["K4","Bestätigungsquote",visible(m.K4.value,rate(m.K4.numerator,m.K4.denominator)),"%"],
      ["K12","Transitivität",visible(m.K12.value,m.K12.triples>=3),"%"],
      ["K13","Degree-Zentralisierung",m.K13.value,"%"],
      ["K14","Komponenten",visible(m.K14.components,m.K14.components!==2),"Anzahl"],
      ["K14","Isolierte Personen",visible(m.K14.isolates,rate(m.K14.isolates,p.persons)),"Personen"],
      ["K15","Mittlere Pfadlänge",visible(m.K15.meanPath,m.K15.reachablePairs>=3),"Schritte"],
      ["K15","Durchmesser der größten Komponente",visible(m.K15.diameter,m.K14.componentSizes[0]>=3),"Schritte"],
      ["K15","Nicht erreichbare Paare",visible(m.K15.unreachableShare,rate(p.possiblePairs-m.K15.reachablePairs,p.possiblePairs)),"%"]
    ];
    for(const [id,title,total,unit] of [["K6","Kontaktzahl",p.persons,"Kontakte"],["K7","Austauschhäufigkeit",p.edges,"B3"],
      ["K16","Betweenness",p.persons,"0 bis 1"],["K17","Stärke",p.persons,"Summe B3"]]){
      const x=m[id],ok=enough(x.n,total);
      for(const [key,label] of [["mean","Mittelwert"],["min","Minimum"],["median","Median"],["max","Maximum"]])
        stats.push([id,title+" ("+label+")",visible(x[key],ok),unit]);
      stats.push([id,title+" (gültige Werte)",visible(x.n,ok),"Anzahl"]);
    }
    const incomplete=m.K17.nodesWithIncompleteWeights;
    stats.push(["K17","Unvollständige Gewichte",visible(incomplete,enough(m.K17.n,p.persons)&&rate(incomplete,p.persons)),"Personen"]);
    const metrics=(name,rows)=>add(name,["ID","Kennzahl","Wert","Einheit","Hinweis"],rows.map(r=>[...r,r[2]==null?"Nicht ausgewiesen":""]),[12,49,21,21,28],group);
    metrics("Network Metrics",stats);

    const binary=social.matrixData(a,ctx.sort,"binary"),weighted=social.matrixData(a,ctx.sort,"weighted");
    const ids=binary.people.map(x=>x.person_code);
    const markers={diagonal:"–",excluded:"×",unknown:"?"};
    function matrix(name,source,mode){
      const rows=source.cells.map((r,i)=>[ids[i],...r.map(c=>c.value??markers[c.state])]);
      add(name,["Person-ID",...ids],rows,[16,Math.max(7,...ids.map(id=>id.length+2))],{matrix:mode});
    }
    matrix("Adjazenzmatrix",binary,"binary");
    matrix("Gewichtete Adjazenzmatrix",weighted,"weighted");
    const nodes=new Map(a.nodes.map(n=>[n.person_id,n]));
    const labels=Object.keys(categories).map(k=>social.groupPalette(a.persons,k).labels);
    add("Netzwerkpersonen",["Person-ID",...Object.values(categories),"Kontakte (K6)","Stärke (K17)","Kontakte mit B3","Gewichtsabdeckung"],
      binary.people.map(x=>{
        const n=nodes.get(x.person_id);
        return [x.person_code,...labels.map(map=>map.get(x.person_id).label),n.degree,n.strength,n.knownWeights,
          !n.degree?"Keine Kontakte":n.knownWeights===n.degree?"Vollständig":n.knownWeights?"Teilweise":"Fehlt"];
      }),[18,24,24,24,19,19,22,25]);
    const pairs=[];
    binary.cells.forEach((row,i)=>row.forEach((c,j)=>{
      if(j<=i)return;
      const w=weighted.cells[i][j];
      pairs.push([ids[i],ids[j],c.value,w.value,({absent:"Kein Kontakt",excluded:"Ausgeschlossen",unknown:"B3 fehlt"})[w.state]||
        (w.strength==="strong"?"Stark":"Schwach")]);
    }));
    add("Personenpaare",["Person A","Person B","Kontakt (0/1)","Gewicht (B3)","Beziehung"],pairs,[18,18,21,21,26]);
    const distributions=[];
    for(const [id,h] of Object.entries(social.metricDistributions(a))){
      const show=enough(m[id].n,h.total);
      for(const bin of h.counts.concat(h.missing?[{label:"Unbekannt",n:h.missing}]:[])){
        const ok=show&&rate(bin.n,h.total);
        distributions.push([id,glossary.entries[id][0],bin.label,ok?bin.n:null,ok?bin.n/h.total:null,ok?"":"Nicht ausgewiesen"]);
      }
    }
    add("Verteilungen",["ID","Kennzahl","Klasse","Anzahl","Anteil","Hinweis"],distributions,[12,32,21,16,16,26],{percent:[4]});
    const k=m.K8,ei=m.K10,okEI=enough(ei.n,p.edges)&&Number.isFinite(ei.value);
    const both=k.sameBuilding.known>=3&&k.differentBuilding.known>=3;
    const cross=(x,ok)=>visible(x.share,ok&&rate(x.external,x.known));
    const homo=[
      ["K8","Fachübergreifend, alle Kontakte",cross(k,enough(k.known,p.edges)),"%"],
      ["K8","Fachübergreifend, gleiches Gebäude",cross(k.sameBuilding,both),"%"],
      ["K8","Fachübergreifend, verschiedene Gebäude",cross(k.differentBuilding,both),"%"],
      ...[["discipline","Fach"],["building","Gebäude"],["status","Status"]].map(([key,title])=>{
        const x=m.K9[key];return ["K9","Newman-Assortativität ("+title+")",visible(x.value,enough(x.n,p.edges)),"Koeffizient"];
      }),
      ["K10","E-I-Index",visible(ei.value,okEI),"Index"],
      ["K10","Mittlere Zufallserwartung",visible(ei.expected,okEI),"Index"],
      ["K10","Zufallswerte ≤ beobachteter Wert",visible(ei.lowerTail,okEI),"%"],
      ["K10","Permutationen",ei.iterations||null,"Anzahl"],
      ["K10","Startwert des Zufallsgenerators",ei.iterations?ei.seed:null,"Seed"]
    ];
    metrics("Homophilie",homo);
    const mix=[];
    for(const [key,label] of Object.entries(categories)){
      const {groups,cells}=social.mixingData(a,key);
      if(!groups.length)mix.push([label,null,null,null,"Nicht ausgewiesen"]);
      groups.forEach((x,i)=>groups.forEach((y,j)=>{
        if(i<=j)mix.push([label,x,y,cells[i][j],cells[i][j]==null?"Nicht ausgewiesen":""]);
      }));
    }
    add("Mischungsmatrizen",["Kategorie","Gruppe A","Gruppe B","Kanten","Hinweis"],mix,[24,24,24,16,27]);
    const r=ctx.mode==="standard"?ctx.cluster:null;
    const cluster=r?[
      ["K18","Modularität Q",r.modularity,"Koeffizient"],
      ["K18","ARI Gebäude",visible(r.ari_building,enough(r.ari_building_n,r.persons)),"Index"],
      ["K18","ARI Fachgruppe",visible(r.ari_discipline,enough(r.ari_discipline_n,r.persons)),"Index"],
      ["K18","Gradtreue Zufallsnetze",r.null_model.iterations,"Anzahl"],
      ["K18","Zufallsnetze mit Q ≥ beobachtet",r.null_model.share_at_least_observed,"%"]
    ]:[["K18","Gewichtetes Louvain-Verfahren",null,""]];
    add("Clusteranalyse",["ID","Kennzahl","Wert","Einheit","Hinweis"],cluster.map(row=>[...row,r?
      (row[2]==null?"Nicht ausgewiesen":"R-Import für das Standardnetz"):
      ctx.mode==="standard"?"R-Ergebnis ausstehend. Import unter Statistical Models.":"Nur für das vollständige Standardnetz verfügbar."]),
      [12,40,19,20,52]);
    add("Kennzahlenlexikon",["ID","Kennzahl","Definition","Nutzen","Grenzen"],Object.entries(glossary.entries).map(([id,e])=>[id,...e]),
      [11,33,56,46,48],{color:"57728B"});
    add("Analysekontext",["Merkmal","Angabe"],[
      ["Quelle","NXT Network Analytics V3, Social Network. Vertrauliche Forschungsdaten."],
      ["Exportzeit (UTC)",new Date().toISOString()],["Modus",({standard:"Standardanalyse",robust:"Robustheit",explore:"Explorativ"})[ctx.mode]],
      ["Kantenregel",s.rule==="and"?"Und-Regel":"Oder-Regel"],["B3-Gewicht",s.weight==="max"?"Maximum":"Mittelwert"],
      ["Starke Kontakte ab B3",s.strongThreshold],["Reine SV-Kontakte ausschließen",s.excludePureSv?"Ja":"Nein"],
      ["Auswahl","Globale Analysefilter gelten für alle Blätter. Lokale Ansichtsfilter bleiben unberücksichtigt."],
      ...ctx.filters,["Matrixreihenfolge",categories[ctx.sort]||(ctx.sort==="degree"?"Kontaktzahl":"Person-ID")],
      ["Matrixwerte","0 bedeutet kein Kontakt. 1 kennzeichnet einen Kontakt in der binären Matrix. Die gewichtete Matrix zeigt B3 von 1 bis 5."],
      ["Matrixzeichen","– Diagonale, × ausgeschlossenes Paar, ? Kontakt ohne B3-Angabe."],
      ["Personenpaare","Jedes ungerichtete Paar erscheint einmal. Fehlende Gewichte bleiben leer."],
      ["Mischungsmatrizen","Jedes Kategorienpaar erscheint einmal. Kleine Zellen bleiben geschützt."],
      ["Kennzahlen","Leere Werte mit Hinweis sind geschützt oder nicht berechenbar. Betweenness wird nur als Verteilung ausgewiesen."],
      ["Clusteranalyse","K18 enthält aggregierte R-Ergebnisse ohne individuelle Zuordnungen. Die zufällige Gewichtsverteilung ist eine Modellannahme."]
    ],[38,85],{color:"57728B"});
    return tabs;
  }
  // One rectangular CSV: identifiers and field names retain every sheet's structure.
  function longRows(tabs){
    const rows=[["Blatt","Zeile","Schlüssel","Feld","Zahl","Text"]];
    for(const t of tabs)t.rows.forEach((row,i)=>row.forEach((v,j)=>{
      if(!j)return;
      rows.push([t.name,i+1,row[0],t.headers[j],typeof v==="number"?v:null,typeof v==="string"?v:null]);
    }));
    return rows;
  }
  function mount(host,a,ctx,authorize){
    const doc=host.ownerDocument, panel=doc.createElement("section");
    panel.className="panel v2-panel social-section";
    panel.style.marginTop="18px";
    panel.innerHTML='<h2>Soziales Netzwerk herunterladen</h2>';
    host.append(panel);
    if(!ctx.admin||!allowed(a)){
      panel.insertAdjacentHTML("beforeend",'<p class="v2-panel-desc">'+(ctx.admin?"Die Auswahl ist für einen Export zu klein. Bitte globale Filter prüfen.":"Für den Forschungsexport sind Adminrechte erforderlich.")+'</p>');
      return;
    }
    panel.insertAdjacentHTML("beforeend",
      '<p class="v2-panel-desc">'+a.population.persons+' Personen mit den globalen Analysefiltern. Lokale Gruppen- und Graphansichten ändern den Export nicht.</p>'+
      '<p class="v2-note">Excel enthält farbige Matrizen und gegliederte Kennzahlen. Die CSV bündelt alle Blätter im Langformat.</p>'+
      '<label class="v2-field" style="margin:16px 0;line-height:1.55"><span><input type="checkbox" data-social-consent> Ich verwende die Daten nur in der freigegebenen Forschungsumgebung und schütze lokale Kopien.</span></label>'+
      '<div class="social-controls" style="max-width:480px;margin:0"><button type="button" class="btn btn-primary" data-social-download="xlsx" disabled>Excel herunterladen</button>'+
      '<button type="button" class="btn btn-light" data-social-download="csv" disabled>CSV herunterladen</button></div>'+
      '<div role="status" aria-live="polite"></div>');
    const confirm=panel.querySelector("input"),status=panel.querySelector('[role="status"]');
    const sync=()=>panel.querySelectorAll("button").forEach(b=>b.disabled=confirm.disabled||!confirm.checked);
    confirm.addEventListener("change",sync);
    panel.addEventListener("click",async e=>{
      const button=e.target.closest("[data-social-download]");
      if(!button||button.disabled||!confirm.checked||confirm.disabled)return;
      const format=button.dataset.socialDownload;
      confirm.disabled=true;sync();status.className="v2-note";status.textContent="Zugriff und Datenstand werden geprüft …";
      try{
        await authorize();
        if(!panel.isConnected||!confirm.checked)return;
        const tabs=tables(a,{...ctx,sort:ctx.prefs.matrixSort},root.NXTAnalyticsSocial,root.NXTAnalyticsGlossary);
        const blob=format==="xlsx"?root.NXTSocialWorkbook(tabs):
          new Blob([root.NXTAnalyticsQuality.csv(longRows(tabs))],{type:"text/csv;charset=utf-8"});
        const link=doc.createElement("a");
        link.download="NXT_V3_Soziales_Netzwerk_"+new Date().toISOString().slice(0,10)+"."+format;
        link.href=URL.createObjectURL(blob);
        try{panel.append(link);link.click();status.textContent="Download gestartet. "+link.download;}
        finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);}
      }catch(err){
        status.textContent=err.message==="quality"?"Die Datenprüfung ist fehlgeschlagen. Bitte Data Quality & Export prüfen.":
          "Download nicht möglich. Bitte Daten aktualisieren und Adminrechte prüfen.";
      }finally{confirm.disabled=false;sync();}
    });
  }
  const api=Object.freeze({mount,tables,longRows,allowed});
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.NXTSocialExport=api;
})(globalThis);
