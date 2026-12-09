/* NXT Network Analytics V2 | AP 01. No participant data in this source. */
(function(root){
function createAnalyticsV2(){
  "use strict";
  const VERSION="ap01-v1";
  const MIN_CELL=3, SEED=20261209;
  const validNumber=x=>typeof x==="number"&&Number.isFinite(x);
  const average=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
  const rate=(a,b)=>b>0?a/b:null;
  const unique=a=>[...new Set(a)];
  const stats=values=>{
    const a=values.filter(validNumber).slice().sort((x,y)=>x-y), n=a.length;
    return {n,missing:values.length-n,min:n?a[0]:null,median:n?(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2:null,max:n?a[n-1]:null,mean:average(a)};
  };
  const pairKey=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  function validate(data){
    const persons=data.persons||[],pairs=data.pairs||[],ids=new Set(persons.map(p=>p.person_id)),keys=new Set();
    if(ids.size!==persons.length||persons.some(p=>!p.person_id))throw Error("Duplicate or missing person IDs");
    for(const p of pairs){
      const a=p.person_a_id,b=p.person_b_id,k=pairKey(a,b);
      if(!ids.has(a)||!ids.has(b)||a===b||keys.has(k))throw Error("Invalid or duplicate dyad");
      if(typeof p.tie_or!=="boolean"||typeof p.tie_and!=="boolean"||p.tie_and&&!p.tie_or)throw Error("Invalid tie rule");
      if(p.frequency_mean!=null&&(!validNumber(p.frequency_mean)||p.frequency_mean<1||p.frequency_mean>5||!p.tie_or))throw Error("Invalid B3");
      if(p.frequency_max!=null&&(!validNumber(p.frequency_max)||p.frequency_max<1||p.frequency_max>5||p.frequency_max<p.frequency_mean))throw Error("Invalid B3 maximum");
      if(p.distance_m!=null&&(!validNumber(p.distance_m)||p.distance_m<0))throw Error("Invalid distance");
      keys.add(k);
    }
    if(keys.size!==persons.length*(persons.length-1)/2)throw Error("Incomplete unordered dyad population");
    return true;
  }
  async function load(db){
    async function read(table,order){
      const rows=[]; let offset=0;
      for(let page=0;page<10000;page++){
        let q=db.from(table).select("*");
        for(const column of order)q=q.order(column,{ascending:true});
        const {data,error}=await q.range(offset,offset+199);
        if(error)throw Error("Could not load "+table+": "+error.message);
        if(!Array.isArray(data))throw Error("Invalid response for "+table);
        if(!data.length)return rows;
        rows.push(...data);offset+=data.length;
      }
      throw Error("Pagination limit reached: "+table);
    }
    const [persons,pairs,presence,places,distanceClasses]=await Promise.all([
      read("analytics_v2_persons",["person_id"]),
      read("analytics_v2_pairs",["person_a_id","person_b_id"]),
      read("analytics_v2_presence",["person_id","day_number"]),
      read("analytics_v2_places",["person_id","question_key","occurrence"]),
      read("analytics_v2_distance_classes",["dataset_date"])
    ]);
    if(!persons.length)throw Error("No permitted or completed participants");
    const result={persons,pairs,presence,places,distanceClasses,methodVersion:VERSION};
    validate(result);
    return result;
  }
  const contains=(selected,value)=>!Array.isArray(selected)||selected.length===0||selected.includes(value);
  function select(data,options={}){
    const o={rule:"or",weight:"mean",strongThreshold:3,excludePureSv:false,topicMatch:"any",...options};
    if(!["or","and"].includes(o.rule)||!["mean","max"].includes(o.weight)||!["any","all"].includes(o.topicMatch)||!validNumber(o.strongThreshold)||o.strongThreshold<1||o.strongThreshold>5)throw Error("Invalid analysis settings");
    const persons=data.persons.filter(p=>contains(o.personIds,p.person_id)&&contains(o.buildings,p.building)&&contains(o.disciplines,p.discipline)&&contains(o.statusGroups,p.status_group)&&contains(o.ageGroups,p.age_group)&&contains(o.floors,p.floor)&&(!o.presenceDay||p.presence_days?.includes(o.presenceDay)));
    const ids=new Set(persons.map(p=>p.person_id));
    const populationPairs=data.pairs.filter(p=>ids.has(p.person_a_id)&&ids.has(p.person_b_id));
    const eligiblePairs=populationPairs.filter(p=>
      (o.sameRoom==null||p.same_room===o.sameRoom)&&
      (o.sameBuilding==null||p.same_building===o.sameBuilding)&&
      (o.sameFloor==null||p.same_floor===o.sameFloor)&&
      (o.sameDiscipline==null||p.same_discipline===o.sameDiscipline)&&
      contains(o.distanceClasses,p.distance_class)&&contains(o.overlapClasses,p.path_overlap_class)&&contains(o.commonPresenceDays,p.common_presence_days)&&
      (o.distanceMin==null||validNumber(p.distance_m)&&p.distance_m>=o.distanceMin)&&
      (o.distanceMax==null||validNumber(p.distance_m)&&p.distance_m<=o.distanceMax));
    const weight=p=>o.weight==="max"?p.frequency_max:p.frequency_mean;
    const strength=p=>weight(p)==null?"unknown":weight(p)>=o.strongThreshold?"strong":"weak";
    const edgeFilter=p=>{
      if(o.excludePureSv&&p.pure_sv===true)return false;
      if(Array.isArray(o.topics)&&o.topics.length){
        const themes=p.topics||[];
        if(o.topicMatch==="all"?!o.topics.every(t=>themes.includes(t)):!o.topics.some(t=>themes.includes(t)))return false;
      }
      return contains(o.exchangeModes,p.exchange_mode)&&contains(o.media,p.exchange_medium)&&contains(o.knownBefore,p.known_before_nxt)&&contains(o.tieStrengths,strength(p))&&
      (o.frequencyMin==null||validNumber(weight(p))&&weight(p)>=o.frequencyMin)&&
      (o.frequencyMax==null||validNumber(weight(p))&&weight(p)<=o.frequencyMax);
    };
    const orEdges=eligiblePairs.filter(p=>p.tie_or&&edgeFilter(p)),andEdges=orEdges.filter(p=>p.tie_and),edges=o.rule==="and"?andEdges:orEdges;
    return {options:o,persons,populationPairs,eligiblePairs,orEdges,andEdges,edges,weight,strength,places:(data.places||[]).filter(p=>ids.has(p.person_id))};
  }
  function graph(persons,edges,weight){
    const ids=persons.map(p=>p.person_id).slice().sort(),adj=new Map(ids.map(id=>[id,new Set()])),degree=new Map(),strength=new Map(),knownWeights=new Map();
    for(const id of ids){degree.set(id,0);strength.set(id,0);knownWeights.set(id,0);}
    for(const e of edges){
      const a=e.person_a_id,b=e.person_b_id,w=weight(e);
      adj.get(a).add(b);adj.get(b).add(a);degree.set(a,degree.get(a)+1);degree.set(b,degree.get(b)+1);
      if(validNumber(w)){strength.set(a,strength.get(a)+w);strength.set(b,strength.get(b)+w);knownWeights.set(a,knownWeights.get(a)+1);knownWeights.set(b,knownWeights.get(b)+1);}
    }
    const components=[],seen=new Set();
    for(const id of ids){
      if(seen.has(id))continue;
      const c=[id];seen.add(id);
      for(let i=0;i<c.length;i++)for(const v of adj.get(c[i]))if(!seen.has(v)){seen.add(v);c.push(v);}
      components.push(c.sort());
    }
    components.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
    let triangles=0,triples=0;
    for(const id of ids){
      const ns=[...adj.get(id)].sort(),d=ns.length;triples+=d*(d-1)/2;
      for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++)if(id<ns[i]&&adj.get(ns[i]).has(ns[j]))triangles++;
    }
    const between=new Map(ids.map(id=>[id,0])),largest=new Set(components[0]||[]);
    let sumPath=0,reachable=0,diameter=largest.size?0:null;
    for(const s of ids){
      const dist=new Map(ids.map(id=>[id,-1])),sigma=new Map(ids.map(id=>[id,0])),pred=new Map(ids.map(id=>[id,[]])),queue=[s];
      dist.set(s,0);sigma.set(s,1);
      for(let qi=0;qi<queue.length;qi++){
        const v=queue[qi];
        for(const w of adj.get(v)){
          if(dist.get(w)<0){dist.set(w,dist.get(v)+1);queue.push(w);}
          if(dist.get(w)===dist.get(v)+1){sigma.set(w,sigma.get(w)+sigma.get(v));pred.get(w).push(v);}
        }
      }
      for(const t of queue)if(s<t){sumPath+=dist.get(t);reachable++;if(largest.has(s)&&largest.has(t))diameter=Math.max(diameter,dist.get(t));}
      const delta=new Map(ids.map(id=>[id,0]));
      for(let i=queue.length-1;i>=0;i--){
        const w=queue[i];
        for(const v of pred.get(w))delta.set(v,delta.get(v)+sigma.get(v)/sigma.get(w)*(1+delta.get(w)));
        if(w!==s)between.set(w,between.get(w)+delta.get(w));
      }
    }
    const n=ids.length,totalPairs=n*(n-1)/2,maxDegree=n?Math.max(...degree.values()):null;
    const degrees=ids.map(id=>degree.get(id));
    // Brandes accumulates each unordered path twice; divide by (n-1)(n-2).
    const normalized=ids.map(id=>n>=3?between.get(id)/((n-1)*(n-2)):null);
    const strengths=ids.map(id=>degree.get(id)===0?0:knownWeights.get(id)?strength.get(id):null);
    return {K6:stats(degrees),K12:{value:rate(3*triangles,triples),triangles,triples},
      K13:{value:n>=3?degrees.reduce((s,d)=>s+maxDegree-d,0)/((n-1)*(n-2)):null},
      K14:{components:components.length,isolates:degrees.filter(d=>d===0).length,componentSizes:components.map(c=>c.length)},
      K15:{meanPath:rate(sumPath,reachable),diameter,reachablePairs:reachable,unreachableShare:rate(totalPairs-reachable,totalPairs)},
      K16:stats(normalized),K17:{...stats(strengths),nodesWithIncompleteWeights:ids.filter(id=>knownWeights.get(id)<degree.get(id)).length},
      nodes:ids.map((id,i)=>({person_id:id,degree:degrees[i],betweenness:normalized[i],strength:strengths[i],knownWeights:knownWeights.get(id)}))};
  }
  function assortativity(edges,labels){
    let n=0,same=0;const ends=new Map();
    for(const e of edges){
      const a=labels.get(e.person_a_id),b=labels.get(e.person_b_id);
      if(a==null||b==null)continue;
      n++;if(a===b)same++;
      ends.set(a,(ends.get(a)||0)+1);ends.set(b,(ends.get(b)||0)+1);
    }
    if(!n)return {value:null,n:0};
    const expected=[...ends.values()].reduce((s,c)=>s+(c/(2*n))**2,0);
    return {value:1-expected>1e-12?(same/n-expected)/(1-expected):null,n};
  }
  function ei(edges,labels){
    let ext=0,int=0;
    for(const e of edges){
      const a=labels.get(e.person_a_id),b=labels.get(e.person_b_id);
      if(a==null||b==null)continue;
      if(a===b)int++;else ext++;
    }
    return {value:rate(ext-int,ext+int),n:ext+int};
  }
  function random(seed){
    let s=seed>>>0;
    return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function eiPermutation(edges,labels,iterations=1000,seed=SEED){
    const obs=ei(edges,labels);
    if(obs.value==null)return {...obs,iterations:0,expected:null,lowerTail:null,seed};
    const known=[...labels.entries()].filter(x=>x[1]!=null).sort((a,b)=>a[0].localeCompare(b[0])),ids=known.map(x=>x[0]),values=known.map(x=>x[1]),rng=random(seed);
    let sum=0,lower=0;
    for(let i=0;i<iterations;i++){
      const shuffled=values.slice();
      for(let j=shuffled.length-1;j>0;j--){const k=Math.floor(rng()*(j+1));[shuffled[j],shuffled[k]]=[shuffled[k],shuffled[j]];}
      const v=ei(edges,new Map(ids.map((id,j)=>[id,shuffled[j]]))).value;
      sum+=v;if(v<=obs.value+1e-12)lower++;
    }
    return {...obs,iterations,expected:sum/iterations,lowerTail:lower/iterations,seed};
  }
  const support=rows=>new Set(rows.flatMap(r=>r.person_a_id?[r.person_a_id,r.person_b_id]:[r.person_id])).size;
  function safeCell(count,persons,values={},minimum=MIN_CELL){
    if(!Number.isInteger(minimum)||minimum<3)throw Error("Minimum reporting cell must be at least 3");
    return count<minimum||persons<minimum?{suppressed:true}:{suppressed:false,count,...values};
  }
  function exchangeCell(pairs,edges,weight,minimum){
    const ids=new Set(pairs.map(p=>pairKey(p.person_a_id,p.person_b_id))),es=edges.filter(p=>ids.has(pairKey(p.person_a_id,p.person_b_id)));
    const valid=es.filter(p=>validNumber(weight(p)));
    const cell=safeCell(pairs.length,support(pairs),{possiblePairs:pairs.length},minimum);
    if(cell.suppressed)return cell;
    // Do not expose a small edge count or its complementary non-edge count via a rate.
    const showRate=(es.length===0||es.length>=minimum)&&(pairs.length-es.length===0||pairs.length-es.length>=minimum)&&(!es.length||support(es)>=minimum);
    return {...cell,exchange:showRate?{count:es.length,rate:rate(es.length,pairs.length)}:{suppressed:true},
      frequency:safeCell(valid.length,support(valid),{mean:average(valid.map(weight))},minimum)};
  }
  function spontaneousCell(edges,minimum){
    const valid=edges.filter(p=>["S","G","B"].includes(p.exchange_mode)),n=valid.length,k=valid.filter(p=>p.exchange_mode!=="G").length;
    const c=safeCell(n,support(valid),{},minimum);
    if(c.suppressed)return c;
    if((k>0&&k<minimum)||(n-k>0&&n-k<minimum))return {suppressed:true};
    return {...c,spontaneous:k,share:rate(k,n)};
  }
  function groupRows(rows,key){
    const groups=new Map();
    for(const r of rows){const k=key(r);if(k==null)continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
    return groups;
  }
  function analyze(data,options={}){
    validate(data);
    const s=select(data,options),{persons,eligiblePairs,edges,orEdges,andEdges,weight,strength}=s,minimum=options.minCell??MIN_CELL;
    const n=persons.length,labels=field=>new Map(persons.map(p=>[p.person_id,p[field]??null]));
    const g=graph(persons,edges,weight),knownDiscipline=edges.filter(p=>p.same_discipline!=null);
    const fachShare=es=>({known:es.length,external:es.filter(p=>p.same_discipline===false).length,share:rate(es.filter(p=>p.same_discipline===false).length,es.length)});
    const booleanShare=(rows,key)=>{const a=rows.filter(p=>typeof p[key]==="boolean");return {known:a.length,missing:rows.length-a.length,count:a.filter(p=>p[key]).length,share:rate(a.filter(p=>p[key]).length,a.length)};};
    const k11=[];const buildings=unique(persons.map(p=>p.building).filter(Boolean)).sort(),disciplines=unique(persons.map(p=>p.discipline).filter(Boolean)).sort();
    for(const b of buildings)for(const d of disciplines){const count=persons.filter(p=>p.building===b&&p.discipline===d).length;k11.push({building:b,discipline:d,...safeCell(count,count,{},minimum)});}
    // No row or column totals in the cross-table: avoid direct reconstruction of small cells.
    const r4=[];
    for(const c of [1,2,3,4])for(const same of [true,false]){
      const ps=eligiblePairs.filter(p=>p.distance_class===c&&p.same_discipline===same);
      r4.push({distance_class:c,same_discipline:same,...exchangeCell(ps,edges,weight,minimum)});
    }
    const r5=[];
    for(const c of [0,1,2,3])r5.push({path_overlap_class:c,...exchangeCell(eligiblePairs.filter(p=>p.path_overlap_class===c),edges,weight,minimum)});
    const r6={distance:[1,2,3,4].map(c=>({class:c,...spontaneousCell(edges.filter(p=>p.distance_class===c),minimum)})),
      overlap:[0,1,2,3].map(c=>({class:c,...spontaneousCell(edges.filter(p=>p.path_overlap_class===c),minimum)}))};
    const r7=[];
    for(const [key,rows] of groupRows(s.places.filter(p=>["C2","C6","C7","C8"].includes(p.source_question)&&p.place_key),p=>p.source_question+"|"+p.place_key)){
      const p=rows[0];r7.push({source_question:p.source_question,place_key:p.place_key,label:p.place_label,...safeCell(rows.length,support(rows),{persons:support(rows)},minimum)});
    }
    const frequency=stats(edges.map(weight)),weights=edges.filter(p=>validNumber(weight(p)));
    const metrics={
      K2:{value:edges.length},K3:{value:rate(edges.length,eligiblePairs.length),numerator:edges.length,denominator:eligiblePairs.length},K4:{value:rate(andEdges.length,orEdges.length),numerator:andEdges.length,denominator:orEdges.length},
      K6:g.K6,K7:{...frequency,weak:weights.filter(p=>strength(p)==="weak").length,strong:weights.filter(p=>strength(p)==="strong").length},
      K8:{...fachShare(knownDiscipline),missing:edges.length-knownDiscipline.length,sameBuilding:fachShare(knownDiscipline.filter(p=>p.same_building===true)),differentBuilding:fachShare(knownDiscipline.filter(p=>p.same_building===false))},
      K9:{discipline:assortativity(edges,labels("discipline_key")),building:assortativity(edges,labels("building")),status:assortativity(edges,labels("status_group"))},
      K10:options.permutations===false?{...ei(edges,labels("discipline_key")),permutationPending:true}:eiPermutation(edges,labels("discipline_key")),
      K11:k11,K12:g.K12,K13:g.K13,K14:g.K14,K15:g.K15,K16:g.K16,K17:g.K17,
      K18:{status:"r_result_pending",method:"weighted Louvain; fixed seed; missing B3 excluded only for weighted graph"},K19:{status:"method_pending"},
      R1:{all:stats(eligiblePairs.map(p=>p.distance_m)),ties:stats(edges.map(p=>p.distance_m)),basis:"imported_office_matrix"},
      R2:{sameBuilding:booleanShare(eligiblePairs,"same_building"),sameFloor:booleanShare(eligiblePairs,"same_floor"),sameRoom:booleanShare(eligiblePairs,"same_room")},
      R3:{...stats(eligiblePairs.map(p=>p.path_overlap_m)),status:eligiblePairs.some(p=>validNumber(p.path_overlap_m))?"available":"routing_pending"},
      R4:r4,R5:{status:eligiblePairs.some(p=>p.path_overlap_class!=null)?"available":"routing_pending",classes:r5},
      R6:r6,R7:{cells:r7,unresolvedMentions:s.places.filter(p=>["C2","C6","C7","C8"].includes(p.source_question)&&!p.place_key).length},
      R8:{presence:stats(persons.map(p=>p.presence_day_count)),commonPresence:stats(eligiblePairs.map(p=>p.common_presence_days))}
    };
    // These are confidential research computations, not a public release.
    return {version:VERSION,settings:s.options,population:{persons:n,possiblePairs:s.populationPairs.length,eligiblePairs:eligiblePairs.length,edges:edges.length,orEdges:orEdges.length,andEdges:andEdges.length},
      metrics,nodes:g.nodes,edges,eligiblePairs,persons};
  }
  function quantile(values,p){
    const a=values.filter(validNumber).slice().sort((a,b)=>a-b);
    if(!a.length)return null;
    const i=(a.length-1)*p,j=Math.floor(i);return a[j]+(a[Math.min(j+1,a.length-1)]-a[j])*(i-j);
  }
  function overlapThresholds(values){const a=values.filter(v=>validNumber(v)&&v>0);return {q1:quantile(a,1/3),q2:quantile(a,2/3),positiveCount:a.length};}
  function overlapClass(value,thresholds){if(!validNumber(value)||value<0)return null;if(value===0)return 0;if(thresholds.q1==null||thresholds.q2==null)return null;return value<=thresholds.q1?1:value<=thresholds.q2?2:3;}
  function buildMatrices(data,options={}){
    validate(data);const s=select(data,options);
    const persons=s.persons.slice().sort((a,b)=>a.person_code.localeCompare(b.person_code)),ids=persons.map(p=>p.person_id),codes=persons.map(p=>p.person_code);
    const rows=new Map(s.eligiblePairs.map(p=>[pairKey(p.person_a_id,p.person_b_id),p])),active=new Set(s.edges.map(p=>pairKey(p.person_a_id,p.person_b_id)));
    const matrix=(f,diagonal)=>ids.map(a=>ids.map(b=>a===b?diagonal:rows.has(pairKey(a,b))?f(rows.get(pairKey(a,b)),active.has(pairKey(a,b))):null));
    return {version:VERSION,settings:s.options,person_codes:codes,
      attributes:persons.map(p=>({person_code:p.person_code,status_group:p.status_group,discipline:p.discipline,discipline_key:p.discipline_key,age_group:p.age_group,building:p.building,floor:p.floor,before_nxt:p.before_nxt,presence_day_count:p.presence_day_count})),
      adjacency:matrix((p,e)=>Number(e),0),frequency:matrix((p,e)=>e?s.weight(p):null,0),
      distance_m:matrix(p=>p.distance_m,0),log_distance_m:matrix(p=>p.log_distance_m,0),
      same_building:matrix(p=>p.same_building==null?null:Number(p.same_building),1),
      same_discipline:matrix(p=>p.same_discipline==null?null:Number(p.same_discipline),1),
      same_floor:matrix(p=>p.same_floor==null?null:Number(p.same_floor),1),
      common_presence_days:matrix(p=>p.common_presence_days,null),
      path_overlap_m:matrix(p=>p.path_overlap_m,0),path_overlap_per_100m:matrix(p=>p.path_overlap_per_100m,0),
      distance_class:matrix(p=>p.distance_class,0),
      warning:"Confidential pseudonymised research matrices; not an anonymised publication export. Missing off-diagonal values are null, not zero."};
  }
  const catalog=Object.freeze({
    K2:["Kanten","Muss","Ungerichtete Kanten nach gewählter Regel"],K3:["Dichte","Muss","Kanten / zulässige mögliche Paare"],K4:["Bestätigungsquote","Muss","Und-Kanten / Oder-Kanten, unabhängig vom ausgewählten Regelmodus"],
    K6:["Degree","Muss","Verteilung über alle ausgewählten Knoten, inklusive Isolierter"],K7:["Häufigkeit","Muss","B3-Mittelwert pro Kante; fehlende Werte nicht nullsetzen"],
    K8:["Fachübergreifende Kanten","Muss","Fachfremde / Kanten mit bekanntem Fach, Sonstiges individuell"],K9:["Assortativität","Muss","Newman nominal, doppelt gezählte Kantenenden, fehlende Kategorien ausgeschlossen"],
    K10:["E-I-Index","Soll","(extern−intern)/gültige Kanten; 1000 feste Permutationen"],K11:["Gebäude × Fach","Muss","Personen je Zelle, intern, Mindestgröße 3"],K12:["Transitivität","Muss","3×Dreiecke / verbundene Zweierketten"],K13:["Degree-Zentralisierung","Soll","Freeman / ((n−1)(n−2))"],
    K14:["Komponenten","Muss","Anzahl Komponenten, Isolierte"],K15:["Pfadlänge","Soll","Erreichbare ungeordnete Paare, Durchmesser größte Komponente"],K16:["Betweenness","Soll","Normierte ungewichtete kürzeste Wege, Verteilung"],K17:["Stärke","Kann","Summe beobachteter B3-Gewichte, Abdeckung beachten"],
    K18:["Cluster","Soll","Gewichtetes ungerichtetes Louvain, feste Seed, Modularität, ARI, gradtreue Nullnetze"],K19:["Broker","Kann","Gerichtete Gould-Fernandez-Definition noch fachlich klären"],
    R1:["Gehdistanz","Muss","Derzeit importierte Modelldistanz, alle Paare / Kanten"],R2:["Gleicher Ort","Muss","Anteil bekannter Werte, unbekannte gesondert"],R3:["Wegeüberschneidung","Muss","Gemeinsame eindeutige Wegabschnitte; Wegenetz erforderlich"],
    R4:["Austausch je Distanzklasse","Muss","Alle zulässigen Paare der festen Klasse; fachgleich/fachfremd"],R5:["Austausch je Überschneidungsklasse","Muss","0 und Tertile positiver Werte"],R6:["Spontane Kontakte","Muss","B4 S oder B / Kanten mit gültigem B4"],R7:["Genutzte Orte","Soll","Nennungen C2/C6/C7/C8; ungelöste Zuordnung getrennt"],R8:["Präsenztage","Soll","C3-Tage pro Person und gemeinsame Tage pro Paar"]
  });
  return Object.freeze({VERSION,MIN_CELL,SEED,catalog,load,validate,select,analyze,buildMatrices,safeCell,overlapThresholds,overlapClass,quantile});
}
const api=createAnalyticsV2();
if(typeof module==='object'&&module.exports)module.exports=api;
else root.NXTAnalyticsV2=api;
})(typeof globalThis!=='undefined'?globalThis:this);
