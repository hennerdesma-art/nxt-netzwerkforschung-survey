/* NXT V3 | Approved accessible scientific category colors. */
(function(root){
function createVisualSystem(){
 "use strict";
 const VERSION="v3-ap03-1",freeze=Object.freeze;
 const token=(color,shape,ink)=>freeze({color,shape,ink});
 const masked=token("#879AA3","cross","#000000");
 const buildings=freeze({"5":token("#222222","square","#FFFFFF"),"16":token("#009E73","circle","#000000"),"17":token("#0072B2","diamond","#FFFFFF"),"21":token("#E69F00","triangle","#000000"),"D":token("#CC79A7","hexagon","#000000")});
 const categories=freeze([buildings["17"],buildings["21"],buildings["16"],token("#D55E00","pentagon","#000000"),buildings.D,token("#56B4E9","down-triangle","#000000"),buildings["5"]]);
 const building=v=>buildings[String(v??"").startsWith("D")?"D":String(v??"")]||masked;
 function category(field,value){
  if(field==="building")return building(value);
  const m=String(value??"").match(field==="discipline"?/^Fachgruppe 0([1-7])$/:/^Statusgruppe 0([1-4])$/);
  return m?categories[Number(m[1])-1]:masked;
 }
 const polygon=(n,rotation)=>{
  const radius=Math.sqrt(2*Math.PI/(n*Math.sin(2*Math.PI/n)));
  return Array.from({length:n},(_,i)=>[radius*Math.cos(rotation+i*2*Math.PI/n),radius*Math.sin(rotation+i*2*Math.PI/n)]);
 };
 const crossBase=[[-.34,-1],[.34,-1],[.34,-.34],[1,-.34],[1,.34],[.34,.34],[.34,1],[-.34,1],[-.34,.34],[-1,.34],[-1,-.34],[-.34,-.34]];
 const crossScale=Math.sqrt(Math.PI/(2*1.36-.68*.68));
 const points=freeze({square:polygon(4,Math.PI/4),diamond:polygon(4,0),triangle:polygon(3,-Math.PI/2),"down-triangle":polygon(3,Math.PI/2),hexagon:polygon(6,0),pentagon:polygon(5,-Math.PI/2),cross:crossBase.map(p=>p.map(x=>x*crossScale))});
 const path=shape=>shape==="circle"?"M -1 0 A 1 1 0 1 0 1 0 A 1 1 0 1 0 -1 0 Z":"M "+(points[shape]||points.cross).map(p=>p.map(x=>x.toFixed(5)).join(" ")).join(" L ")+" Z";
 const extent=shape=>shape==="circle"?1:Math.max(...(points[shape]||points.cross).map(p=>Math.hypot(...p)));
 const swatch=t=>`<svg class="v3-symbol" viewBox="-1.85 -1.85 3.7 3.7" aria-hidden="true"><path d="${path(t.shape)}" fill="${t.color}" stroke="#182D35" stroke-width=".15"/></svg>`;
 function luminance(hex){return hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);}
 function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
 return freeze({VERSION,buildings,masked,categories,building,category,points,path,extent,swatch,contrast});
}
const api=createVisualSystem();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTVisualSystem=api;
})(typeof globalThis!=='undefined'?globalThis:this);
