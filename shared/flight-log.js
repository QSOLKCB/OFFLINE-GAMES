// SPDX-License-Identifier: Apache-2.0
// One bounded track per port. Metres relative to launch, times in milliseconds.
export const targets = recovery => recovery ? [48000, 56000] : [50000, 65000];
export function medal(ms, recovery) {
  const [gold, silver] = targets(recovery);
  return !ms ? '' : ms <= gold ? 'Gold' : ms <= silver ? 'Silver' : 'Bronze';
}

export const newLog = () => ({splits: [], interval: 250, xyz: [0, 0, 0]});
const LIMIT = 512;
export function recordPosition(run, pos, finish = false) {
  const log = run.log, ms = Math.round(run.elapsed * 1000);
  // Fixed simulation ticks hit every quarter second. Halve the sample rate
  // on long flights, retaining the whole course, including its exact endpoint.
  const next = log.xyz.length / 3 * log.interval;
  if (finish && ms === next - log.interval) return;
  if (!finish && ms < next) return;
  if (!finish && log.xyz.length / 3 === LIMIT) {
    log.xyz = log.xyz.filter((_, i) => i % 6 < 3);
    log.interval *= 2;
  }
  // Normalise negative zero before JSON storage.
  for (let i = 0; i < 3; i++) log.xyz.push(Math.round(pos[i] - run.origin[i]) + 0);
}

export function ghostAt(run, seconds = run.elapsed) {
  const log = run.ghost, t = seconds * 1000;
  if (!log || t < 0 || t > run.best) return null;
  const {interval, xyz} = log;
  const n = Math.min(Math.floor(t / interval), xyz.length / 3 - 2);
  const span = Math.min(interval, run.best - n * interval);
  const mix = (t - n * interval) / span;
  return run.origin.map((v, i) => v + xyz[3*n+i] * (1-mix) + xyz[3*n+i+3] * mix);
}

export function validLogs(logs, records, recovery) {
  if (logs === undefined) return true;
  if (!logs || typeof logs !== 'object' || Array.isArray(logs) || !records) return false;
  return Object.entries(logs).every(([port, log]) => {
    if (!Object.hasOwn(records, port) || !log || Object.keys(log).length !== 3) return false;
    const {splits, interval, xyz} = log, best = records[port];
    return Array.isArray(splits) && splits.length === (recovery ? 4 : 5) &&
      splits.every((ms, i) => Number.isSafeInteger(ms) && ms > (splits[i-1] ?? 0)) &&
      splits.at(-1) === best && Number.isSafeInteger(interval) && interval >= 250 &&
      Number.isInteger(Math.log2(interval / 250)) && Array.isArray(xyz) &&
      xyz.length <= 3 * (LIMIT + 1) && xyz.length === 3 * (1 + Math.ceil(best / interval)) &&
      xyz.every((v, i) => Number.isInteger(v) && Math.abs(v) <= (i < 3 ? 0 : 3000));
  });
}
