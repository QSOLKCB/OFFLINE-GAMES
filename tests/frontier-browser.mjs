// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createStaticServer} from '../scripts/serve.mjs';
import {root} from '../scripts/site.mjs';

const server=createStaticServer(root);
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
  for (const [game,handle,count] of [['VAGRANT_STARS','__vagrant',5],['IRONWAKE','__ironwake',4]]) {
    const context=await browser.newContext({viewport:{width:880,height:580},reducedMotion:'reduce'});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith(base))errors.push(r.url());});
    await page.goto(base);
    await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto(base+game+'/');
    const backend=name=>page.waitForFunction(([h,n])=>globalThis[h]?.scene.renderer.backend===n,[handle,name]);
    await backend('cpu');
    await page.click('[data-three]');
    await backend('three');
    await page.waitForFunction(h=>globalThis[h].scene.renderer.gpu?.objects.size>0,handle);
    // Capture the overlay while its drawing buffer is still valid.
    const lit=await page.evaluate(h=>new Promise(resolve=>{
      const gpu=globalThis[h].scene.renderer.gpu, original=gpu.end;
      gpu.end=function(){
        original.call(this);this.end=original;
        const gl=this.renderer.getContext(),pixels=new Uint8Array(this.canvas.width*this.canvas.height*4);
        gl.readPixels(0,0,this.canvas.width,this.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        resolve(pixels.filter((v,i)=>i%4===3 && v>128).length);
      };
    }),handle);
    assert.ok(lit>1000,game+' draws visible geometry');
    await page.click('[data-cpu]');
    await backend('cpu');
    assert.equal(await page.locator('.gpu-scene').count(),0);
    await page.click('[data-three]');
    await backend('three');
    await page.click('#btn-new');
    await page.click('[data-act="run"]');
    await page.waitForFunction(h=>globalThis[h].world?.run?.elapsed>0,handle);
    assert.equal(await page.evaluate(h=>globalThis[h].world.run.points.length,handle),count);
    // This fixture checks browser persistence. The simulation suite flies all
    // 18 courses with helm inputs. Here, advance one tick at a time at each mark.
    const best=await page.evaluate(async h=>{
      const {stepRun}=await import('../shared/runs.js');
      const {world}=globalThis[h], run=world.run, ship=world.playerShip;
      for (const point of run.points) {
        ship.body.position=[...point];
        ship.body.velocity=[0,0,0];
        for(let tick=0; tick<(run.salvage?120:1); tick++) stepRun(world,1/60);
      }
      ship.body.position=[...run.origin];
      world.use();
      return world.player.records[run.port];
    },handle);
    await page.waitForSelector('.port-run');
    await page.reload();
    await backend('cpu');
    await page.click('[data-three]');
    await backend('three');
    await page.click('#btn-continue');
    await page.click('.port-run summary');
    assert.equal(await page.locator('.port-run tbody tr').count(),count===5?13:5);
    assert.ok((await page.locator('.port-run tbody').innerText()).includes((best/1000).toFixed(3)+' s'));
    await page.click('[data-act="run"]');
    await page.waitForFunction(h=>globalThis[h].world?.run?.elapsed>0,handle);
    assert.equal(await page.evaluate(h=>globalThis[h].world.run.ghost.splits.at(-1),handle),best);
    await backend('three');
    await page.keyboard.press('Escape');
    await page.click('#btn-cancel-run');
    assert.equal(await page.evaluate(h=>globalThis[h].world.run,handle),null);
    await page.evaluate(h=>globalThis[h].scene.renderer.gpu.renderer.forceContextLoss(),handle);
    await backend('cpu');
    assert.equal(await page.locator('.gpu-scene').count(),0);
    assert.deepEqual(errors,[]);
    console.log(game,'offline Three.js, dock, ghost reload, cancellation and CPU fallback PASS',lit,'opaque pixels');
    await context.close();
  }
} finally {await browser.close();server.close();}
