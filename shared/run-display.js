// SPDX-License-Identifier: Apache-2.0
import {offer, distanceTo, HOLD_SECONDS, MAX_DRIFT} from './runs.js';
import {medal, targets} from './flight-log.js';

const seconds = ms => (ms/1000).toFixed(3)+' s';
const delta = ms => (ms>0 ? '+' : '')+seconds(ms);
const colors = {Gold:'#ffd36c', Silver:'#c6e1f8', Bronze:'#f3ab86'};

export function runCard(player, ports) {
  if (player.modProfile) return ''; // Custom modes own their objectives and rewards.
  const {salvage, name, best, reward, port} = offer(player);
  const total = Object.keys(ports).length, done = Object.keys(player.records ?? {}).length;
  const [gold,silver] = targets(salvage);
  const prize = best ? medal(best,salvage)+' · '+seconds(best) : 'First clear +'+reward.toLocaleString('en-US')+' cr';
  const task = salvage ? 'Brake inside four amber buoys. Hold at or below '+MAX_DRIFT+' m/s for '+HOLD_SECONDS+' seconds.'
    : 'Cross five cyan relays in order. Use afterburners on the straights.';
  const rows = Object.entries(ports).map(([id,base]) => {
    const t=player.records?.[id], tier=medal(t,salvage);
    const title=base.name.replaceAll('&','&amp;').replaceAll('<','&lt;');
    return `<tr><td>${port===id?'▸ ':''}${title}</td><td class="tier-${tier}">${tier||'Open'}</td><td>${t?seconds(t):'—'}</td></tr>`;
  }).join('');
  return `<section class="card port-run"><div><h2>${name} · ${done}/${total} ports</h2>
    <p>${task} Stay within 3 km of launch. Dock to save.</p>
    <div class="run-tiers"><strong>${prize}</strong><span class="tier-Gold">◆ Gold ≤ ${gold/1000} s</span>
    <span class="tier-Silver">◆ Silver ≤ ${silver/1000} s</span><span class="tier-Bronze">◆ Bronze · Finish</span></div>
    <details><summary>Port records${player.flightLogs?.[port]?' · Race your violet ghost':''}</summary>
    <table class="grid"><thead><tr><th>Port</th><th>Medal</th><th>Best</th></tr></thead><tbody>${rows}</tbody></table></details></div>
    <button data-act="run">${best ? 'Beat record' : 'Start run'} ▸</button></section>`;
}

function panel(ctx,w,h,title,subtitle,color) {
  ctx.translate(w/2,h<540 ? 36 : 48);
  ctx.textAlign='center'; ctx.font='bold 12px monospace';
  ctx.fillStyle='#031220e8';ctx.fillRect(-120,-31,240,58);
  ctx.fillStyle=color;ctx.fillText(title,0,-14);
  ctx.fillStyle='#ecf6ff';ctx.fillText(subtitle,0,3);
}

export function drawRun(ctx, w, h, world, scene) {
  const run=world.run, result=world.runResult;
  if (!run) {
    if (!result || world.time>=result.until) return;
    ctx.save();
    const {ms,best,medal:tier}=result;
    const text=!best?'First clear':ms<best?'New best  '+delta(ms-best):'vs best  '+delta(ms-best);
    panel(ctx,w,h,'◆  '+tier.toUpperCase()+'   '+seconds(ms),text,colors[tier]);
    ctx.fillStyle='#9bcce7';ctx.fillText('Dock to save',0,19);
    ctx.restore();
    return;
  }
  const point=run.points[run.index], pos=world.playerShip.body.position;
  const dist=distanceTo(pos,point), salvage=run.salvage;
  const color=salvage ? '#ffbe61' : '#66ffec';
  const p=scene.project(point,w,h);
  ctx.save();
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.fillStyle=color;
  ctx.shadowColor='#000';ctx.shadowBlur=4;
  if (p && p.x>38 && p.x<w-38 && p.y>65 && p.y<h-65) {
    ctx.translate(p.x,p.y);
    for(const side of [-1,1]) {
      ctx.beginPath();ctx.moveTo(16*side,-6);ctx.lineTo(10*side,0);ctx.lineTo(16*side,6);ctx.stroke();
    }
  } else {
    const dot=axis=>axis.reduce((s,v,i)=>s+v*(point[i]-scene.cam.pos[i]),0);
    const angle=Math.atan2(-dot(scene.up),dot(scene.right));
    const x=Math.cos(angle), y=Math.sin(angle);
    const k=Math.min((w*.5-45)/Math.abs(x),(h*.5-100)/Math.abs(y));
    ctx.translate(w*.5+x*k,h*.5+y*k);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-7,-9);ctx.lineTo(-3,0);ctx.lineTo(-7,9);ctx.fill();
  }
  ctx.restore();
  ctx.save();
  const label=(salvage?'RECOVERY':'RELAY')+'  '+(run.index+1)+'/'+run.points.length+'   ·   '+run.elapsed.toFixed(2)+' s';
  const guidance=salvage && dist<=run.radius
    ? run.hold ? 'Recovering  '+Math.floor(100*run.hold/HOLD_SECONDS)+'%' : 'Brake to '+MAX_DRIFT+' m/s'
    : Math.round(dist)+' m  ·  '+(salvage?'Brake inside buoy':'Cross relay');
  panel(ctx,w,h,label,guidance,color);
  const split=run.log.splits.at(-1), [gold,silver]=targets(salvage);
  const diff=split-run.ghost?.splits[run.index-1];
  const tier=run.elapsed<=gold/1000?'Gold':run.elapsed<=silver/1000?'Silver':'Bronze';
  ctx.fillStyle=colors[tier];
  let pace=tier==='Bronze'?'Finish for bronze':tier+'  ≤  '+(tier==='Gold'?gold:silver)/1000+' s';
  if (Number.isFinite(diff)) {
    ctx.fillStyle=diff<=0?'#8dffc3':'#ffb091';
    pace='Split '+run.index+'   '+delta(diff)+' vs best';
  } else if (run.best) {
    ctx.fillStyle='#d7bfff';pace=(run.ghost?'Ghost  ':'Best  ')+seconds(run.best);
  }
  ctx.fillText(pace,0,19);
  for(let i=0;i<run.points.length;i++){
    const length=240/run.points.length;
    ctx.fillStyle=i<run.index ? color : '#50657d';
    ctx.fillRect(-120+i*length,27,length-2,3);
    if(i===run.index){ctx.fillStyle=color;ctx.fillRect(-120+i*length,27,(length-2)*(salvage?run.hold/HOLD_SECONDS:1),3);}
  }
  ctx.restore();
}
