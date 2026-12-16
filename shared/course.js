// SPDX-License-Identifier: Apache-2.0
// World-space lights in the existing additive passes on every renderer.
import {ghostAt} from './flight-log.js';
import {distanceTo} from './runs.js';

const unit = v => {
  const length = Math.hypot(...v);
  return length ? v.map(n => n/length) : [0,0,-1];
};
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
const direction = (a,b) => unit(b.map((x,i) => x-a[i]));
const tint = (rgb,k) => rgb.map(v => v*k);

export function drawCourse(run, eye, beam, light, player = eye) {
  const {points, index, origin, radius, salvage, elapsed} = run;
  const color = salvage ? [1,.46,.055] : [.055,.92,.82];
  for (let j=index; j<=index+1 && j<points.length; j++) {
    const center = points[j], active = j===index;
    // Buoys lie on the sailing plane. Relay rings face the incoming leg.
    const normal = salvage ? [0,1,0] : direction(points[j-1] ?? origin, center);
    const right = salvage ? [1,0,0] : unit(cross(normal,[0,1,0]));
    const up = cross(right,normal);
    const at = (a, r=radius, height=0) => center.map((v,i) =>
      v + r*(right[i]*Math.cos(a) + up[i]*Math.sin(a)) + normal[i]*height);
    const base = tint(color, active ? .83 : .23);
    const divisions = active ? 32 : 16, arc = 2*Math.PI/divisions;
    for (let i=0; i<divisions; i++) {
      const a = i*arc, node = i%(divisions/8)===0;
      const pulse = .52+.48*Math.cos(4*a-elapsed*4);
      beam(at(a),at(a+arc*.91),active ? 2 : 1.6,base);
      if (!active || !node) continue;
      const cap = at(a,radius+12,salvage ? 44 : 0);
      beam(at(a,radius-6),cap,3,base);
      light(cap,13,tint(color,.5+pulse));
      if (salvage) {
        beam(at(a),at(a,radius,-25),1.5,tint(base,.5));
      } else {
        beam(at(a-.1,radius+8),cap,2,base);
        beam(cap,at(a+.1,radius+8),2,base);
      }
    }
    if (salvage && active) {
      beam(at(0,0,-25),at(0,0,52),3,base);
      light(at(0,0,52),18,color);
    }
    if (distanceTo(eye,center)>55) light(center,active ? 15 : 9,base);
  }

  // Ghosts have no simulation body. Trace a violet delta wing and fading wake.
  const point = ghostAt(run);
  if (!point || distanceTo(point,eye)<12) return;
  const separation = distanceTo(point,player);
  if (separation < 15) return;
  const violet = tint([.68,.38,1], Math.min(1,(separation-15)/55));
  let last = point;
  for (let i=1;i<=8;i++) {
    const prev = ghostAt(run,elapsed-i*.18);
    if (!prev) break;
    beam(last,prev,1.8,tint(violet,1-i/9));
    last = prev;
  }
  const forward = direction(last,point), right = unit(cross(forward,[0,1,0]));
  const vertex = (x,z) => point.map((v,i) => v+right[i]*x+forward[i]*z);
  const nose = vertex(0,15);
  for (const x of [-11,11]) {
    const wing = vertex(x,-9);
    beam(nose,wing,1.25,violet);
    beam(wing,point,1.25,violet);
  }
  light(point,6,violet);
}
