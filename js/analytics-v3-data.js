/* V3 AP02 | Keep the exact V2 analysis engine, but restrict its browser queries to the five minimized V3 views. */
(function(root){
  "use strict";
  const core=root.NXTAnalyticsV2;
  const tables=Object.freeze({
    analytics_v2_persons:"analytics_v3_persons",analytics_v2_pairs:"analytics_v3_pairs",analytics_v2_presence:"analytics_v3_presence",analytics_v2_places:"analytics_v3_places",analytics_v2_distance_classes:"analytics_v3_distance_classes"
  });
  const code=v=>typeof v==="string"&&/^P[0-9]{1,10}$/.test(v);
  const optional=(v,re)=>v==null||typeof v==="string"&&re.test(v);
  root.NXTAnalyticsV2=Object.freeze({...core,async load(db){
    const data=await core.load({from(name){if(!Object.hasOwn(tables,name))throw Error("Non-allowlisted analytics source");return db.from(tables[name]);}});
    if(data.persons.some(p=>!code(p.person_id)||p.person_id!==p.person_code||!optional(p.discipline,/^Fachgruppe 0[1-7]$/)||!optional(p.discipline_key,/^Fachgruppe 0[1-7](:P[0-9]{1,10})?$/)||!optional(p.status_group,/^Statusgruppe 0[1-4]$/)||!optional(p.room,/^O[0-9]+$/))||
      data.pairs.some(p=>!code(p.person_a_id)||!code(p.person_b_id)||p.person_a_code!==p.person_a_id||p.person_b_code!==p.person_b_id)||
      data.places.some(p=>!code(p.person_id)||p.person_id!==p.person_code||p.room!=null||!optional(p.place_key,/^L[0-9]+$/)))throw Error("Unminimized research response");
    return data;
  }});
})(globalThis);
