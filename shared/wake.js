// SPDX-License-Identifier: Apache-2.0
// Presentation only. Keep a short history of the player's engine outlets so
// their light follows the actual curve through a boosted turn.
const lifetime = .55;
export class EngineWake {
  samples = [];
  draw(ship, time, outlets, eye, forward, beam) {
    const last = this.samples[0];
    if (last && (ship !== last.ship || time < last.time || time-last.time > .15)) this.samples.length = 0;
    while (this.samples.length && time-this.samples.at(-1).time >= lifetime) this.samples.pop();
    const active = ship.burning || ship.boosting;
    if (active && (!this.samples.length || time-this.samples[0].time >= 1/30)) {
      this.samples.unshift({ship,time,outlets});
    }
    if (!this.samples.length) return;
    // Avoid a flare if the rear camera is directly in the exhaust stream.
    const visible = p => forward.reduce((sum,v,i)=>sum+v*(p[i]-eye[i]),0) > ship.radius;
    const color = age => [.88,.37,.08].map(v=>v*(1-age/lifetime)**2);
    let prev = active ? {time,outlets} : this.samples[0];
    for (const sample of this.samples) {
      if (prev.time === sample.time) continue;
      for (let j=0; j<outlets.length; j++) {
        const a=prev.outlets[j], b=sample.outlets[j];
        if (visible(a) && visible(b)) {
          beam(a,b,ship.radius*.045,color(time-prev.time),color(time-sample.time));
        }
      }
      prev = sample;
    }
  }
}
