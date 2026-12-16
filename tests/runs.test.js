// SPDX-License-Identifier: Apache-2.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startRun,stepRun,crossed,offer} from '../shared/runs.js';
import {ghostAt, medal, newLog, recordPosition, validLogs} from '../shared/flight-log.js';
import {drawCourse} from '../shared/course.js';
import {EngineWake} from '../shared/wake.js';
import {steerToward} from '../VAGRANT_STARS/js/sim/ai.js';
import {BASES} from '../VAGRANT_STARS/js/sim/data.js';
import {STATIONS} from '../IRONWAKE/js/sim/data.js';
import {World as Fighter} from '../VAGRANT_STARS/js/sim/world.js';
import {World as Warship} from '../IRONWAKE/js/sim/world.js';
import * as pilot from '../VAGRANT_STARS/js/sim/player.js';
import * as captain from '../IRONWAKE/js/sim/player.js';

test('swept contact includes fast crossings, tangencies and stationary starts',()=>{
  const hit=(a,b)=>crossed(a,b,[0,0,0],1);
  assert.ok(hit([-50,0,0],[50,0,0]));
  assert.ok(hit([-10,1,0],[20,1,0]));
  assert.ok(hit([0,0,0],[0,0,0]));
  assert.ok(!hit([2,0,0],[2,0,0]));
  assert.ok(!hit([-2,0,0],[-1.1,0,0]));
  assert.ok(!hit([-50,1.01,0],[50,1.01,0]));
});

function fly(world,boosted) {
  const ship=world.playerShip, p=world.player;
  let before, earned;
  const route=world.run;
  const id=route.port, salvage=route.salvage;
  // Only use the real helm inputs. No teleport, collision override or direct velocity writes.
  for(let i=0;world.run && i<60*145;i++){
    // Automatic turrets can collect unrelated bounties en route.
    before=p.credits; earned=p.stats.earned;
    const delta=route.points[route.index].map((x,j)=>x-ship.body.position[j]);
    const d=Math.hypot(...delta), direction=delta.map(v=>v/(d||1));
    if (salvage) {
      const bearing=world.bearingTo(ship,[direction[0],direction[2]]);
      world.step(1/60,{rudder:bearing*2,brake:d<145 || Math.abs(bearing)>.8,throttle:1,
        boost:boosted && d>375 && Math.abs(bearing)<.2});
    } else {
      const turn=steerToward(ship,direction);
      world.step(1/60,{turn,throttle:1,burn:boosted && d>250 && Math.hypot(...turn)<.14});
    }
  }
  assert.equal(route.index,route.points.length);
  assert.equal(world.run,null);
  assert.equal(p.credits,before+route.reward);
  assert.equal(p.stats.earned,earned+route.reward);
  assert.equal(p.records[id],Math.round(route.elapsed*1000));
  return route;
}

for(const [Game,ports,career] of [[Fighter,BASES,pilot],[Warship,STATIONS,captain]]) {
  const salvage=Game===Warship;
  test(offer(career.newPlayer()).name+' validates legacy and updated dock records',()=>{
    const p=career.newPlayer(), port=offer(p).port;
    assert.deepEqual(career.sanitizeSave(p),p);
    const legacy={...p,records:{[port]:57000}};
    assert.deepEqual(career.sanitizeSave(legacy),legacy);
    for(const flightLogs of [null,[],{[port]:{}},{missing:newLog()}]){
      assert.equal(career.sanitizeSave({...legacy,flightLogs}),null);
    }
    for(const records of [null,[],{missing:1},{[port]:0},{[port]:1.5},{[port]:Infinity}]){
      assert.equal(career.sanitizeSave({...p,records}),null);
    }
  });
  for(const [id,port] of Object.entries(ports)) test('fly the complete route at '+id,()=>{
    const p=career.newPlayer(44);
    if (salvage) p.station=id;
    else {p.base=id;p.system=port.system;}
    const world=new Game(p,{traffic:true});
    if (!salvage) world.launch(true);
    else { world.launch(); startRun(world); }
    const route=fly(world,false), balance=p.credits;
    assert.equal(route.port,id);
    assert.deepEqual(career.sanitizeSave(JSON.stringify(p)).records,p.records);
    const log=structuredClone(p.flightLogs[id]);
    assert.equal(log.splits.length,route.points.length);
    assert.equal(log.splits.at(-1),p.records[id]);
    assert.deepEqual(career.sanitizeSave(JSON.stringify(p)).flightLogs[id],log);
    assert.equal(world.runResult.medal,medal(p.records[id],salvage));
    assert.equal(offer(p).reward,0);
    world.launch();
    startRun(world);
    assert.deepEqual(world.run.points,route.points);
    assert.deepEqual(ghostAt(world.run),route.origin);
    assert.deepEqual(ghostAt(world.run,1),route.origin.map((x,i)=>x+log.xyz[12+i]));
    assert.equal(ghostAt(world.run,route.elapsed+1),null);
    let beams=0;
    drawCourse({...world.run,elapsed:4},route.origin,(a,b,width,color)=>{
      assert.ok([...a,...b,width,...color].every(Number.isFinite));
      beams++;
    },()=>{});
    assert.ok(beams>48);
    world.run.elapsed=route.elapsed+1;
    for(const point of world.run.points){
      world.playerShip.body.position=[...point];
      for(let t=0;t<(salvage?120:1);t++) stepRun(world,1/60);
    }
    assert.equal(world.run,null);
    assert.equal(p.credits,balance);
    assert.equal(p.records[id],Math.round(route.elapsed*1000));
    assert.deepEqual(p.flightLogs[id],log);
    startRun(world);world.launch();assert.equal(world.run,null);
    // A stock ship can earn gold at every port. A faster run replaces only
    // the log and time, even when launched from a reloaded captain.
    const retry=new Game(career.sanitizeSave(JSON.stringify(p)),{traffic:true});
    if (salvage) { retry.launch(); startRun(retry); }
    else retry.launch(true);
    const improved=fly(retry,true);
    assert.equal(improved.reward,0);
    assert.equal(retry.runResult.medal,'Gold');
    assert.ok(improved.elapsed<route.elapsed);
    assert.deepEqual(retry.player.flightLogs[id],improved.log);
    assert.deepEqual(improved.ghost,log);
  });
}

test('salvage requires uninterrupted low drift and resets when leaving the zone',()=>{
  const world=new Warship(captain.newPlayer(),{traffic:false});
  startRun(world);
  const run=world.run, ship=world.playerShip;
  ship.body.position=[...run.points[0]];
  stepRun(world,1.9);
  ship.body.velocity[0]=29;stepRun(world,.1);
  assert.equal(run.hold,0);
  ship.body.velocity[0]=0;stepRun(world,1.9);
  ship.body.position[0]+=run.radius+1;stepRun(world,.1);
  assert.equal(run.hold,0);
  assert.equal(run.index,0);
});

test('a relay defers random enemies only inside the local course',()=>{
  const p=pilot.newPlayer(44);
  p.system=BASES.reliquary.system;p.base='reliquary';
  const world=new Fighter(p);
  world.launch(true);
  const ship=world.playerShip;
  assert.ok(world.ships.every(s=>!world.hostile(s,ship)));
  ship.body.position[0]+=3100;
  world.step(1/60);
  assert.equal(world.run,null);
  assert.equal(p.records,undefined);
  for(let i=0;i<60*60 && !world.ships.some(s=>world.hostile(s,ship));i++) world.step(1/60);
  assert.ok(world.ships.some(s=>world.hostile(s,ship)));
});

test('medals use inclusive millisecond thresholds',()=>{
  for(const [recovery,gold,silver] of [[true,48000,56000],[false,50000,65000]]){
    assert.equal(medal(undefined,recovery),'');
    assert.equal(medal(gold,recovery),'Gold');
    assert.equal(medal(gold+1,recovery),'Silver');
    assert.equal(medal(silver,recovery),'Silver');
    assert.equal(medal(silver+1,recovery),'Bronze');
  }
});

test('a long flight stays bounded and interpolates the last partial sample',()=>{
  const run={origin:[0,1,2],log:newLog(),best:540100};
  for(let ms=250;ms<run.best;ms+=250){
    run.elapsed=ms/1000;
    recordPosition(run,[run.elapsed,1,2]);
  }
  run.elapsed=run.best/1000;
  recordPosition(run,[542,1,2],true);
  run.ghost=run.log;
  run.log.splits=[1000,2000,3000,4000,run.best];
  assert.equal(run.log.interval,2000);
  assert.ok(run.log.xyz.length<=513*3);
  assert.deepEqual(ghostAt(run,15.5),[15.5,1,2]);
  assert.deepEqual(ghostAt(run,540.05),[541,1,2]);
  assert.deepEqual(ghostAt(run),[542,1,2]);
  const valid=patch=>validLogs({calder:{...run.log,...patch}},{calder:run.best},false);
  assert.ok(valid({}));
  for(const patch of [{interval:0},{interval:2001},{splits:[1,2,2,3,run.best]},
      {splits:[1,2,3,4,5]},{xyz:run.log.xyz.slice(3)},{xyz:[...run.log.xyz.slice(0,-1),3100]}]){
    assert.equal(valid(patch),false);
  }
});

test('boost trails follow turns, stop at the camera and clear after launch',()=>{
  const wake=new EngineWake(), beams=[];
  const ship={burning:true,radius:10};
  const draw=(t,s=ship)=>wake.draw(s,t,[[t*t,0,-t*50]],[0,0,0],[0,0,-1],(...args)=>beams.push(args));
  for(let tick=0;tick<=15;tick++) draw(tick/60);
  assert.equal(beams.length,0);
  for(let tick=16;tick<=180;tick++) draw(tick/60);
  assert.ok(beams.length>50);
  assert.ok(wake.samples.length<=17);
  assert.ok(beams.every(([a,b])=>a[2]<-10 && b[2]<-10 && a[0]>=b[0]));
  const count=beams.length;
  draw(3.01,{...ship});
  assert.equal(beams.length,count);
  draw(4,{...ship,burning:false});
  assert.equal(wake.samples.length,0);
});
