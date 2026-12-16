// SPDX-License-Identifier: Apache-2.0
// Seeded, multi-octave cloud bands. Bake once with the system sky, never per tick.
import {seededRandom} from '../VAGRANT_STARS/vendor/vanillajs/modules/math/index.js';

export function noiseField(seed) {
  const random=seededRandom(seed || 1);
  const grid=Float32Array.from({length:256*256},random);
  const blend=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const a=(j&255)*256,b=((j+1)&255)*256,l=i&255,r=(i+1)&255;
    return blend(blend(grid[a+l],grid[a+r],u),blend(grid[b+l],grid[b+r],u),v);
  }
  return noise;
}
export function bakeNebula(ctx, seed, palette) {
  const noise=noiseField(seed);
  const {width:w,height:h}=ctx.canvas, pixels=ctx.createImageData(w,h);
  const [cold,warm,dust]=palette;
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4) {
    const u=x/w, v=y/h, a=u*5,b=v*3;
    const warp=noise(a,b)*.55+noise(2*a,2*b)*.24;
    const f=a+warp,g=b+warp;
    const gas=noise(f*3,g*3)*.47+noise(f*7,g*7)*.26+noise(f*15,g*15)*.14+
      noise(f*33,g*33)*.08+noise(f*73,g*73)*.05;
    const band=v+u*.53-1.12+warp*.8+(gas-.5)*.33;
    const body=Math.exp(-band*band*14)*gas*gas;
    const vein=Math.exp(-Math.abs(band)*40)*gas;
    const haze=noise(a*.7,b*.7)*.28;
    for(let c=0;c<3;c++) pixels.data[i+c]=4+4*c+255*(cold[c]*(haze+body*.85)+
      warm[c]*body*u*1.45+dust[c]*vein*.62);
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
}
