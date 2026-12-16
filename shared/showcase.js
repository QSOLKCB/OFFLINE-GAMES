// SPDX-License-Identifier: Apache-2.0
import {rotate,quatMultiply} from '../VAGRANT_STARS/vendor/vanillajs/modules/math/index.js';

// Only the title pose moves. Flight, contact positions and saves never see it.
export function showcase(cam, poses, world, aspect, seconds) {
  const capital=!!world.player.station, distance=(capital?51:15)*Math.max(1,1.7/aspect);
  const angle=(1.08+Math.sin(seconds*.19)*.23)/2;
  const roll=capital ? .27 : .37;
  const yaw=[0,Math.sin(angle),0,Math.cos(angle)];
  const bank=[0,0,Math.sin(roll),Math.cos(roll)];
  const pitch=[Math.sin(-.1),0,0,Math.cos(-.1)];
  const q=quatMultiply(cam.q,quatMultiply(yaw,quatMultiply(pitch,bank)));
  const offset=rotate(cam.q,[distance*Math.min(.52,.265*aspect),distance*(.03+.025*Math.sin(seconds*.6)),-distance]);
  poses.set(world.playerShip.id,{pos:cam.pos.map((x,i)=>x+offset[i]),q});
}
