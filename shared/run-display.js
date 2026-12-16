// SPDX-License-Identifier: Apache-2.0
import {offer, distanceTo, HOLD_SECONDS, MAX_DRIFT} from './runs.js';

export function runCard(player, ports) {
  if (player.modProfile) return ''; // Custom modes own their objectives and rewards.
  const {salvage, name, best, reward} = offer(player);
  const total = Object.keys(ports).length, done = Object.keys(player.records ?? {}).length;
  const prize = best ? 'Best here '+(best/1000).toFixed(2)+' s' : 'First clear +'+reward.toLocaleString('en-US')+' cr';
  const task = salvage ? 'Brake inside each of four amber buoys. Hold at or below '+MAX_DRIFT+' m/s for '+HOLD_SECONDS+' seconds.'
    : 'Fly through five cyan relay zones in sequence. Use afterburners on the straights.';
  return `<section class="card port-run"><div><h2>${name} · ${done}/${total} ports</h2>
    <p>${task} Stay within 3 km of launch. Dock to save. ${prize}.</p></div>
    <button data-act="run">${best ? 'Beat record' : 'Start run'} ▸</button></section>`;
}

export function drawRun(ctx, w, h, world, scene) {
  const run=world.run;
  if (!run) return;
  const point=run.points[run.index], pos=world.playerShip.body.position;
  const dist=distanceTo(pos,point), salvage=run.salvage;
  const color=salvage ? '#ffbe61' : '#66ffec';
  const p=scene.project(point,w,h);
  ctx.save();
  ctx.lineWidth=2; ctx.lineJoin='round'; ctx.strokeStyle=color; ctx.fillStyle=color;
  ctx.shadowColor='#000'; ctx.shadowBlur=4;
  if (p && p.x>38 && p.x<w-38 && p.y>65 && p.y<h-65) {
    // Project the actual capture radius. Each mark is a volume, approachable from any side.
    const radius=run.radius*h/(2*Math.tan(Math.PI/5.2)*p.w);
    const r=Math.max(15,Math.min(h*.38,radius));
    ctx.translate(p.x,p.y);
    for(let i=0;i<8;i++){
      ctx.rotate(Math.PI/4);
      ctx.beginPath(); ctx.arc(0,0,r,-.26,.26); ctx.stroke();
      ctx.fillRect(r-4,-1,9,2);
    }
    ctx.beginPath();ctx.arc(0,0,6,0,2*Math.PI);ctx.stroke();
    ctx.textAlign='center';ctx.font='bold 12px monospace';
    ctx.fillText(Math.round(dist)+' m',0,-Math.min(52,r+10));
  } else {
    const dot=axis=>axis.reduce((s,v,i)=>s+v*(point[i]-scene.cam.pos[i]),0);
    const dx=dot(scene.right), dy=-dot(scene.up);
    const angle=Math.atan2(dy,dx);
    const x=Math.cos(angle), y=Math.sin(angle);
    const k=Math.min((w*.5-45)/Math.abs(x),(h*.5-80)/Math.abs(y));
    ctx.translate(w*.5+x*k,h*.5+y*k);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-7,-9);ctx.lineTo(-3,0);ctx.lineTo(-7,9);ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(w/2,h<540 ? 35 : 64);
  ctx.textAlign='center'; ctx.font='bold 12px monospace';
  const label=(salvage?'RECOVERY':'RELAY')+'  '+(run.index+1)+'/'+run.points.length+'   ·   '+(run.elapsed).toFixed(1)+' s';
  const guidance=salvage && dist<=run.radius
    ? run.hold ? 'Recovering  '+Math.floor(100*run.hold/HOLD_SECONDS)+'%' : 'Brake to '+MAX_DRIFT+' m/s'
    : Math.round(dist)+' m  ·  '+(salvage?'Brake inside buoy':'Cross relay');
  ctx.fillStyle='#031220e8';ctx.fillRect(-113,-22,226,45);
  ctx.fillStyle=color;ctx.fillText(label,0,-5);
  ctx.fillStyle='#ecf6ff';ctx.fillText(guidance,0,12);
  for(let i=0;i<run.points.length;i++){
    const length=226/run.points.length;
    ctx.fillStyle=i<run.index ? color : '#50657d';
    ctx.fillRect(-113+i*length,21,length-2,3);
    if(i===run.index){ctx.fillStyle=color;ctx.fillRect(-113+i*length,21,(length-2)*(salvage?run.hold/HOLD_SECONDS:1),3);}
  }
  ctx.restore();
}
