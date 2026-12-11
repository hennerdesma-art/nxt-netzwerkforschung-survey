/* NXT V3 AP04 | perspective camera and world spacing. Geometry units are arbitrary, never research distances. */
(function(root){
function createCamera(){
 "use strict";
 const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
 const BASE=3.7;
 function spread(base,spacing){
   const ids=[...base.keys()].sort(),p=new Map(ids.map(id=>[id,base.get(id).map(v=>v*spacing)]));
   const min=.12; // world units; not physical meters
   for(let iteration=0;iteration<12;iteration++)for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
     const a=p.get(ids[i]),b=p.get(ids[j]);let d=a.map((v,k)=>v-b[k]);const actual=Math.hypot(...d);
     if(actual>=min)continue;
     let l=actual;if(l<1e-8){d=[Math.cos(i+j),Math.sin(i+j),.4];l=Math.hypot(...d);}
     const shift=(min-actual)/2;for(let k=0;k<3;k++){a[k]+=d[k]/l*shift;b[k]-=d[k]/l*shift;}
   }
   return p;
 }
 function project(world,camera,viewport){
   const [x0,y0,z0]=world.map((v,i)=>v-camera.target[i]),cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
   const x=x0*cy+z0*sy,z=-x0*sy+z0*cy,y=y0*cp-z*sp,depth=y0*sp+z*cp,dist=camera.distance-depth;
   const visible=dist>.08,focal=Math.min(viewport.w,viewport.h)*.4*BASE,s=BASE/Math.max(.08,dist);
   return {x:viewport.w/2+x*focal/Math.max(.08,dist),y:viewport.h/2+y*focal/Math.max(.08,dist),z:depth,s:clamp(s,.16,7),visible};
 }
 function pan(target,yaw,pitch,dx,dy,distance,viewport){
   const k=distance/(Math.min(viewport.w,viewport.h)*.4*BASE),cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
   const right=[cy,0,sy],down=[sy*sp,cp,-cy*sp];
   return target.map((v,i)=>v-k*(right[i]*dx+down[i]*dy));
 }
 return Object.freeze({BASE,spread,project,pan,clamp});
}
const api=createCamera();if(typeof module==='object'&&module.exports)module.exports=api;else root.NXTAnalyticsCamera=api;
})(typeof globalThis!=='undefined'?globalThis:this);
