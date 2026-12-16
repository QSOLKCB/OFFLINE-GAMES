// SPDX-License-Identifier: Apache-2.0
import {noiseField} from './nebula.js';
// Cosmetic meshes only: never return these to collision or hardpoint code.
const cache=new WeakMap();
export function detailedModel(model,station=false){
  let pair=cache.get(model);if(!pair){pair=[];cache.set(model,pair);}const slot=station?1:0;if(pair[slot])return pair[slot];
  const tris=Array.from(model.tris),normals=Array.from(model.normals),colors=Array.from(model.colors),glow=Array.from(model.glow);
  const limit=station?160:96;let added=0;
  for(let i=0;i<model.count&&added<limit;i++){
    if(model.glow[i])continue;
    const n=i*3,v=i*9, a=Array.from(model.tris.subarray(v,v+3)),b=Array.from(model.tris.subarray(v+3,v+6)),c=Array.from(model.tris.subarray(v+6,v+9));
    const cross=[(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])];
    if(Math.hypot(...cross)<model.radius*model.radius*(station?.002:.001))continue;
    const normal=Array.from(model.normals.subarray(n,n+3)),offset=model.radius*.0004;
    const paired=i+1<model.count && [0,1,2].every(j=>model.tris[v+9+j]===a[j]&&model.tris[v+12+j]===c[j]&&Math.abs(model.normals[n+3+j]-normal[j])<.001);
    const points=paired?[a,b,c,Array.from(model.tris.subarray(v+15,v+18))]:[a,b,c];
    const center=a.map((_,j)=>points.reduce((sum,p)=>sum+p[j],0)/points.length);
    const shade=.88+((i*37)%17)/100;
    for(let j=0;j<(paired?6:3);j++)colors[n+j]*=.68;
    const plate=points.map(point=>point.map((x,j)=>center[j]+(x-center[j])*.94+normal[j]*offset));
    for(const t of paired?[[0,1,2],[0,2,3]]:[[0,1,2]]){
      for(const k of t)tris.push(...plate[k]);
      normals.push(...normal);colors.push(...Array.from(model.colors.subarray(n,n+3),x=>x*shade));glow.push(0);added++;
    }
    if(station&&added<limit-2&&i%4===0){
      const at=(u,v)=>a.map((x,j)=>x+(b[j]-x)*u+(c[j]-x)*v+normal[j]*offset*2);
      const p=[at(.18,.28),at(.62,.28),at(.58,.31),at(.18,.31)];
      for(const t of [[0,1,2],[0,2,3]]){for(const k of t)tris.push(...p[k]);normals.push(...normal);colors.push(.3,.68,.82);glow.push(1);}added+=2;
    }
    if(paired)i++;
  }
  return pair[slot]={...model,tris:new Float32Array(tris),normals:new Float32Array(normals),colors:new Float32Array(colors),glow:new Float32Array(glow),count:glow.length};
}
// Bake coastlines, cloud bands and ice shelves once per palette.
export function bakePlanet(palette='gas',light=[-.55,.45,.7]){
  const canvas=document.createElement('canvas'), size=384;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size);
  const len=Math.hypot(...light)||1,L=light.map(x=>x/len);
  const noise=noiseField(203+palette.charCodeAt(0));
  const relief=(u,v)=>.48*noise(u,v)+.26*noise(2*u,2*v)+.14*noise(5*u,5*v)+
    .08*noise(13*u,13*v)+.04*noise(37*u,37*v);
  const tint=({rust:[.85,.31,.14],ice:[.58,.84,1],violet:[.55,.34,.85]})[palette];
  const rimColor=palette==='rust' || palette==='gas' ? [1,.57,.27] : [.23,.68,1];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const nx=(x+.5)*2/size-1,ny=1-(y+.5)*2/size,r2=nx*nx+ny*ny;
    if(r2>1)continue;
    const nz=Math.sqrt(1-r2),u=nx*5+nz*2,v=ny*5+nz;
    const terrain=relief(u,v);
    const clouds=relief(u*1.6+terrain*2,v*2+terrain*3);
    let c;
    if(palette==='gas'){
      const vortex=Math.exp(-((nx-.32)**2*48+(ny+.22)**2*115));
      const belts=noise(nx*.9,ny*34+clouds*1.4+vortex*3);
      c=[.45+.37*belts,.28+.4*belts-.15*vortex,.2+.36*belts-.13*vortex];
    }else if(tint) c=tint.map(v=>v*(.28+terrain*.95));
    else {
      const elevation=terrain-(palette==='garden'?.42:.53);
      const shallow=Math.exp(-Math.abs(elevation)*24);
      c=elevation>0 ? [.12+terrain*.23,.23+terrain*.29,.16] :
        [.025,.13+.24*shallow,.29+.23*shallow];
    }
    const sun=Math.max(0,nx*L[0]+ny*L[1]+nz*L[2]);
    const haze=Math.pow(1-nz,3)*(.19+.81*sun);
    const cloud=Math.min(.92,Math.max(0,(clouds-.49)*2.9));
    const i=(y*size+x)*4;
    for(let j=0;j<3;j++){
      const surface=c[j]+(1-c[j])*cloud;
      img.data[i+j]=255*(surface*(.055+sun*.95)+haze*rimColor[j]);
    }
    img.data[i+3]=255*Math.min(1,(1-r2)*size/3);
  }
  ctx.putImageData(img,0,0);return canvas;
}
