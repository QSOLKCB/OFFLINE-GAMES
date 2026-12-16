// SPDX-License-Identifier: Apache-2.0
// Optional port trials. Keep the in-flight route out of the dock save.
import {newLog, recordPosition, medal} from './flight-log.js';
import {rotate, seededRandom} from '../VAGRANT_STARS/vendor/vanillajs/modules/math/index.js';

export function validRecords(records, ports) {
  return records === undefined || (records !== null && typeof records === 'object' &&
    !Array.isArray(records) && Object.entries(records).every(([id, ms]) =>
      Object.hasOwn(ports, id) && Number.isSafeInteger(ms) && ms > 0));
}

export function offer(player) {
  const salvage = !!player.station, port = player.station ?? player.base;
  const best = player.records?.[port];
  return {port, salvage, best, reward: best ? 0 : salvage ? 2600 : 1200,
    name: salvage ? 'Black box recovery' : 'Relay sprint'};
}

export function startRun(world) {
  const run = offer(world.player), ship = world.playerShip;
  const f = rotate(ship.body.orientation, [0, 0, -1]), origin = ship.body.position;
  // Layout is tied to the port, independent of captain seed, frame rate and traffic.
  let seed = 17;
  for (const c of run.port) seed = Math.imul(31, seed) + c.charCodeAt(0);
  const random = seededRandom(seed >>> 0);
  const side = (random() < .5 ? -1 : 1) * (.86 + random() * .32);
  const climb = (random() < .5 ? -1 : 1) * (.7 + random() * .6);
  const layout = run.salvage
    ? [[670,0,0], [1020,720,0], [300,1030,0], [-110,490,0]]
    : [[800,0,0], [1650,530,300], [1380,1550,-200], [260,960,80], [-80,320,0]];
  run.points = layout.map(([ahead,right,up]) => [
    origin[0] + f[0]*ahead - f[2]*right*side, origin[1] + up*climb,
    origin[2] + f[2]*ahead + f[0]*right*side]);
  world.runResult = null;
  world.run = {...run, log:newLog(), ghost:world.player.flightLogs?.[run.port], origin:[...origin], index:0, elapsed:0, hold:0, radius:run.salvage ? 165 : 115};
}

// Adapted from Free-Vector src/contact.js. Stable entry root using scalar
// components so CPU flight doesn't load Three.js or allocate Vector3s per tick.
export function crossed(a, b, centre, radius) {
  const x=a[0]-centre[0], y=a[1]-centre[1], z=a[2]-centre[2];
  const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2];
  const c=x*x+y*y+z*z-radius*radius;
  if (c<=0) return true;
  const p=x*dx+y*dy+z*dz;
  if (p>=0) return false;
  const disc=p*p-(dx*dx+dy*dy+dz*dz)*c;
  return disc>=0 && c/(-p+Math.sqrt(disc))<=1;
}

export const HOLD_SECONDS=2, MAX_DRIFT=28;
export const distanceTo = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function stepRun(world, dt) {
  const run=world.run, ship=world.playerShip;
  if (!run || world.docked || world.over || !ship.alive) return;
  const pos=ship.body.position, target=run.points[run.index];
  if (ship.lane || distanceTo(pos,run.origin)>3000) {
    world.run=null;
    world.note('Left the course. Run cancelled.', 'warn');
    return;
  }
  run.elapsed+=dt;
  recordPosition(run,pos);
  if (run.salvage) {
    const steady=distanceTo(pos,target)<=run.radius && Math.hypot(...ship.body.velocity)<=MAX_DRIFT;
    run.hold=steady ? run.hold+dt : 0;
    if (run.hold+1e-9<HOLD_SECONDS) return;
    run.hold=0;
  } else if (!crossed(ship.prevPos,pos,target,run.radius)) return;
  const ms=Math.max(1,Math.round(run.elapsed*1000));
  run.log.splits.push(ms);
  run.index++;
  world.events.push({type:'checkpoint'});
  if (run.index<run.points.length) return;
  world.run=null;
  const p=world.player;
  p.records ??= {};
  if (!run.best || ms<run.best || (ms===run.best && !run.ghost)) {
    recordPosition(run,pos,true);
    p.records[run.port]=ms;
    p.flightLogs ??= {};
    p.flightLogs[run.port]=run.log;
  }
  world.runResult={ms, best:run.best, medal:medal(ms,run.salvage), until:world.time+7};
  p.credits+=run.reward;
  p.stats.earned+=run.reward;
  const result=run.reward ? '+'+run.reward+' cr' : ms<run.best ? 'New record' : 'Best '+(run.best/1000).toFixed(2)+' s';
  world.note(run.name+' · '+(ms/1000).toFixed(2)+' s · '+result+'. Dock to save.', 'good');
}
