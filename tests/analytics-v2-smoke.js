/* Synthetic tests; no research participant data. */
const engine=require('../js/analytics-v2.js');
function runSyntheticTests(engine){
  const assert=(cond,msg)=>{if(!cond)throw Error(msg);};
  const p=["A","B","C","D"].map((id,i)=>({person_id:id,person_code:id,discipline:i<2?"X":i===2?"Sonstiges":null,discipline_key:i<2?"X":i===2?"Sonstiges:C":null,status_group:"S",building:i<3?"16":"17",floor:"EG",presence_days:i===3?null:["Mo","Di"],presence_day_count:i===3?null:2}));
  const map=new Map(p.map(x=>[x.person_id,x])),pairs=[];
  for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){
    const a=p[i],b=p[j],k=a.person_id+b.person_id,tie=["AB","AC","BC"].includes(k),f=k==="AB"?3:k==="AC"?null:k==="BC"?2:null;
    pairs.push({person_a_id:a.person_id,person_b_id:b.person_id,tie_or:tie,tie_and:k==="AB",frequency_mean:f,frequency_max:f==null?null:k==="AB"?4:f,topics:tie?["F"]:null,pure_sv:tie?false:null,exchange_mode:tie?"S":null,exchange_medium:tie?"P":null,known_before_nxt:k==="AB"?"conflict":null,distance_m:10+i+j,distance_class:1,log_distance_m:Math.log(11+i+j),same_building:a.building===b.building,same_room:false,same_floor:a.building===b.building,same_discipline:a.discipline_key==null||b.discipline_key==null?null:a.discipline_key===b.discipline_key,common_presence_days:b.person_id==="D"?null:2,path_overlap_m:null,path_overlap_per_100m:null,path_overlap_class:null});
  }
  const data={persons:p,pairs,places:[]},result=engine.analyze(data),m=result.metrics;
  assert(result.population.possiblePairs===6&&m.K2.value===3&&m.K3.value===0.5,"K2/K3");
  assert(m.K4.value===1/3&&m.K6.min===0&&m.K6.max===2,"K4/K6");
  assert(m.K7.n===2&&m.K7.missing===1&&m.K7.strong===1&&m.K7.weak===1,"K7 missing/strength");
  assert(m.K8.known===3&&m.K8.external===2&&m.K12.value===1&&m.K12.triangles===1,"K8/K12");
  assert(m.K14.components===2&&m.K14.isolates===1&&m.K15.meanPath===1&&m.K15.diameter===1&&m.K15.unreachableShare===0.5,"K14/K15");
  assert(m.K16.max===0&&m.R3.status==="routing_pending"&&m.R8.commonPresence.missing===3,"K16/R3/R8");
  assert(engine.analyze(data,{rule:"and",permutations:false}).metrics.K2.value===1,"AND rule");
  assert(engine.analyze(data,{topics:["SV"],permutations:false}).metrics.K3.denominator===6&&engine.analyze(data,{topics:["SV"],permutations:false}).metrics.K3.numerator===0,"Edge filter denominator");
  assert(engine.analyze(data,{personIds:["A","B"],permutations:false}).metrics.K3.denominator===1,"Population filter");
  assert(engine.analyze(data,{weight:"max",permutations:false}).metrics.K7.mean===3,"Maximum robustness");
  const matrix=engine.buildMatrices(data);assert(matrix.adjacency[0][1]===matrix.adjacency[1][0]&&matrix.adjacency[0][3]===0&&matrix.frequency[0][2]===null&&matrix.path_overlap_m[0][1]===null,"R matrices");
  assert(engine.safeCell(2,3).suppressed&&engine.safeCell(3,2).suppressed&&!engine.safeCell(3,3).suppressed,"Small cell suppression");
  const cuts=engine.overlapThresholds([0,10,20,30]);assert(engine.overlapClass(0,cuts)===0&&engine.overlapClass(null,cuts)===null&&engine.overlapClass(30,cuts)===3,"Overlap classes");
  assert(JSON.stringify(m.K10)===JSON.stringify(engine.analyze(data).metrics.K10),"Seed reproducibility");
  const pathData={...data,pairs:pairs.map(e=>({...e,tie_or:["A|B","B|C","C|D"].includes([e.person_a_id,e.person_b_id].join("|")),tie_and:false,frequency_mean:null,frequency_max:null,topics:null}))};
  const path=engine.analyze(pathData,{permutations:false});assert(Math.abs(path.metrics.K16.max-2/3)<1e-12&&path.metrics.K15.diameter===3&&path.metrics.K12.value===0,"Brandes/path graph");
  return {passed:true,assertionGroups:16};
}
console.log(runSyntheticTests(engine));
