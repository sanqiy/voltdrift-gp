'use strict';
/* VOLTDRIFT GP — simulation.
   The one mechanic: drifting charges the Volt meter; letting go of the
   drift discharges it as a boost, and a full meter overdrives and arcs
   lightning into the rival ahead. Everything else serves that sentence. */

const VD2 = window.VD;
const CFG = VD2.CONFIG;
const TAU = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
VD2.clamp = clamp; VD2.lerp = lerp; VD2.angDiff = angDiff;

/* ---- Track geometry: Catmull-Rom loop through polar control points ---- */
function buildTrack(def) {
  const rand = VD2.rng(def.seed);
  const ctrl = def.shape.map((m, i) => {
    const a = (i / def.shape.length) * TAU;
    const r = 1050 * m;
    return { x: Math.cos(a) * r * 1.28, y: Math.sin(a) * r * 0.92 };
  });
  const n = CFG.samples;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * ctrl.length;
    const i0 = Math.floor(t) % ctrl.length;
    const f = t - Math.floor(t);
    const p0 = ctrl[(i0 + ctrl.length - 1) % ctrl.length];
    const p1 = ctrl[i0];
    const p2 = ctrl[(i0 + 1) % ctrl.length];
    const p3 = ctrl[(i0 + 2) % ctrl.length];
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    pts.push({ x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y) });
  }
  let length = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.tx = dx / d; p.ty = dy / d;          // tangent
    p.nx = -p.ty; p.ny = p.tx;             // left normal
    p.s = length; length += d; p.seg = d;
  }
  for (let i = 0; i < n; i++) {            // curvature for AI braking/drift
    const a = pts[(i + n - 6) % n], b = pts[(i + 6) % n];
    pts[i].curve = Math.abs(angDiff(Math.atan2(b.ty, b.tx), Math.atan2(a.ty, a.tx)));
  }
  /* Scenery: deterministic props scattered off the racing surface. */
  const scenery = [];
  for (let i = 0; i < 270; i++) {
    const idx = Math.floor(rand() * n);
    const p = pts[idx];
    const side = rand() < 0.5 ? -1 : 1;
    const off = def.width + 86 + rand() * 320;
    scenery.push({
      x: p.x + p.nx * side * off + (rand() - 0.5) * 60,
      y: p.y + p.ny * side * off + (rand() - 0.5) * 60,
      kind: Math.floor(rand() * 3), size: 0.7 + rand() * 0.9, rot: rand() * TAU,
    });
  }
  return { def, pts, n, length, width: def.width, scenery,
           cup: VD2.CUPS[def.cup] };
}
VD2.buildTrack = buildTrack;

/* Nearest spline sample near a hint index (window search, wraps). */
function nearestSample(track, x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let k = -28; k <= 42; k++) {
    const i = ((hint + k) % track.n + track.n) % track.n;
    const p = track.pts[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/* ---- Race state ---- */
function makeRacer(name, paintIdx, isPlayer, skill) {
  return {
    name, paint: VD2.PAINTS[paintIdx], isPlayer, skill: skill || 1,
    x: 0, y: 0, heading: 0, vx: 0, vy: 0, speed: 0,
    sample: 0, progress: 0, lap: 1, place: 8,
    volt: 0, drifting: false, driftDir: 0, driftTime: 0,
    boostTime: 0, boostPower: 1, spinTime: 0, shieldTime: 0, starTime: 0,
    item: null, itemTimer: 0, finished: false, finishTime: 0,
    offroad: false, wrongWay: false, steerVis: 0, lapStart: 0, bestLap: 0,
    aiOffset: 0, aiPhase: Math.random() * TAU, arcFlash: 0,
  };
}

function createRace(trackDef, playerPaint) {
  const track = buildTrack(trackDef);
  const racers = [makeRacer('YOU', playerPaint, true, 1)];
  for (const r of VD2.RIVALS) {
    const k = makeRacer(r.name, r.paint, false, r.skill);
    k.nerve = r.nerve; k.spite = r.spite;
    racers.push(k);
  }
  /* Grid: two columns behind the start line, player starts 4th. */
  const gridOrder = [1, 2, 3, 0, 4, 5, 6, 7];
  gridOrder.forEach((ri, slot) => {
    const k = racers[ri];
    const row = Math.floor(slot / 2), col = slot % 2;
    const idx = ((track.n - 14 - row * 7) % track.n + track.n) % track.n;
    const p = track.pts[idx];
    const lat = (col === 0 ? -1 : 1) * track.width * 0.42;
    k.x = p.x + p.nx * lat; k.y = p.y + p.ny * lat;
    k.heading = Math.atan2(p.ty, p.tx);
    k.sample = idx;
    k.progress = idx - track.n;          // negative until first crossing
    k.place = slot + 1;
  });
  const boxes = [];
  for (let row = 0; row < CFG.itemRows; row++) {
    const idx = Math.floor(((row + 0.5) / CFG.itemRows) * track.n);
    for (let b = 0; b < CFG.boxesPerRow; b++) {
      const p = track.pts[idx];
      const lat = (b - (CFG.boxesPerRow - 1) / 2) * track.width * 0.46;
      boxes.push({ x: p.x + p.nx * lat, y: p.y + p.ny * lat,
                   sample: idx, cooldown: 0, spin: (row * 4 + b) * 0.7 });
    }
  }
  return {
    track, racers, boxes, hazards: [], sparks: [], particles: [],
    time: 0, phase: 'countdown', countT: 3.6, message: '', messageT: 0,
    standings: racers.slice().sort((a, b) => a.place - b.place), playerDone: false, results: null,
    rand: VD2.rng(trackDef.seed * 7 + 13),
  };
}
VD2.createRace = createRace;

function say(race, text, dur) { race.message = text; race.messageT = dur || 1.6; }
VD2.say = say;

function burst(race, x, y, color, count, speed, life, size) {
  for (let i = 0; i < count; i++) {
    const a = race.rand() * TAU, v = speed * (0.3 + race.rand() * 0.7);
    race.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + race.rand() * 0.8), maxLife: life, color,
      size: size * (0.6 + race.rand() * 0.8) });
  }
}
VD2.burst = burst;

/* Item draw weighted by place: 1st gets defence, 8th gets the fireworks. */
function rollItem(race, racer) {
  const back = (racer.place - 1) / 7;               // 0 leading, 1 last
  const table = [
    ['cell', 3 + back * 2], ['slick', 3 - back * 1.6],
    ['insulator', 2.4 - back * 1.2], ['spark', 1 + back * 3],
    ['mine', 1.2 + back * 1.4], ['overvolt', back * back * 2.6],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(w, 0.05);
  let roll = race.rand() * total;
  for (const [key, w] of table) {
    roll -= Math.max(w, 0.05);
    if (roll <= 0) return key;
  }
  return 'cell';
}

function spinOut(race, racer, cause) {
  if (racer.shieldTime > 0) {
    racer.shieldTime = 0;
    burst(race, racer.x, racer.y, '#5fd6a4', 16, 160, 0.5, 5);
    if (racer.isPlayer) say(race, 'INSULATOR ATE THE HIT!');
    return;
  }
  if (racer.starTime > 0 || racer.spinTime > 0) return;
  racer.spinTime = 1.15;
  racer.volt = Math.max(0, racer.volt - 45);
  burst(race, racer.x, racer.y, '#ffd23e', 18, 200, 0.6, 5);
  if (racer.isPlayer) say(race, cause || 'SPUN OUT!');
}

function useItem(race, racer) {
  if (!racer.item || racer.spinTime > 0) return;
  const key = racer.item;
  racer.item = null;
  const backX = racer.x - Math.cos(racer.heading) * 34;
  const backY = racer.y - Math.sin(racer.heading) * 34;
  if (key === 'cell') {
    racer.boostTime = Math.max(racer.boostTime, 1.15);
    racer.boostPower = Math.max(racer.boostPower, 1.42);
    burst(race, racer.x, racer.y, '#ffd23e', 14, 170, 0.45, 5);
    if (racer.isPlayer) say(race, 'CELL DISCHARGED!');
  } else if (key === 'slick' || key === 'mine') {
    race.hazards.push({ x: backX, y: backY, kind: key, age: 0,
                        owner: racer, radius: key === 'mine' ? 30 : 20 });
    if (racer.isPlayer) say(race, key === 'mine' ? 'CAP MINE DROPPED' : 'SLICK DROPPED');
  } else if (key === 'spark') {
    let target = null, bestGap = Infinity;
    for (const other of race.racers) {
      if (other === racer || other.finished) continue;
      const gap = other.progress - racer.progress;
      if (gap > 0 && gap < bestGap) { bestGap = gap; target = other; }
    }
    race.sparks.push({ x: racer.x, y: racer.y, heading: racer.heading,
                       target, owner: racer, life: 6, speed: 560 });
    if (racer.isPlayer) say(race, target ? 'SEEKER AWAY — ' + target.name + '!' : 'SEEKER AWAY!');
  } else if (key === 'insulator') {
    racer.shieldTime = 8;
    if (racer.isPlayer) say(race, 'INSULATOR UP — 8s');
  } else if (key === 'overvolt') {
    racer.starTime = 6;
    racer.boostTime = Math.max(racer.boostTime, 6);
    racer.boostPower = Math.max(racer.boostPower, 1.38);
    burst(race, racer.x, racer.y, '#ff5d47', 26, 240, 0.7, 6);
    if (racer.isPlayer) say(race, 'OVERVOLT! UNTOUCHABLE!');
  }
}
VD2.useItem = useItem;

/* Discharge the Volt meter when a drift ends. Full meter also arcs. */
function discharge(race, racer) {
  let tier = null;
  for (const t of CFG.voltTiers) if (racer.volt >= t.at) { tier = t; break; }
  if (tier) {
    racer.boostTime = Math.max(racer.boostTime, tier.time);
    racer.boostPower = Math.max(racer.boostPower, tier.boost);
    burst(race, racer.x, racer.y, tier.color, tier.at >= 100 ? 34 : 18,
          230, 0.55, 5);
    if (racer.isPlayer) say(race, tier.name + '!', 1.1);
    if (tier.at >= 100) {
      let victim = null, bestGap = 190;
      for (const other of race.racers) {
        if (other === racer || other.finished) continue;
        const gap = other.progress - racer.progress;
        if (gap > 0 && gap < bestGap) { bestGap = gap; victim = other; }
      }
      if (victim) {
        victim.arcFlash = 0.5;
        spinOut(race, victim, 'ARCED BY ' + racer.name + '!');
        if (racer.isPlayer) say(race, 'OVERDRIVE ARC → ' + victim.name + '!', 1.5);
      }
    }
  }
  racer.volt = 0;
}

/* ---- Per-kart physics. input = {throttle, brake, steer, drift, item} ---- */
function stepKart(race, k, input, dt) {
  const track = race.track;
  const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
  let fSpeed = k.vx * fx + k.vy * fy;
  let lSpeed = k.vx * -fy + k.vy * fx;

  const p = track.pts[k.sample];
  const lateral = (k.x - p.x) * p.nx + (k.y - p.y) * p.ny;
  k.offroad = Math.abs(lateral) > track.width;
  k.wrongWay = fSpeed > 40 && (fx * p.tx + fy * p.ty) < -0.35;

  if (k.spinTime > 0) {
    k.spinTime -= dt;
    k.heading += dt * 9;
    input = { throttle: 0, brake: 0, steer: 0, drift: false };
  }

  /* Steering: less lock at very low speed, drift sharpens the turn. */
  const speedFactor = clamp(Math.abs(fSpeed) / 130, 0, 1);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.15 &&
                    fSpeed > 185 && !k.offroad;
  if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftTime = 0; }
  if (k.drifting) {
    if (!input.drift || fSpeed < 120) {
      discharge(race, k);
      k.drifting = false;
    } else {
      k.driftTime += dt;
      const counter = Math.sign(input.steer) === k.driftDir ? 1 : 0.45;
      k.volt = clamp(k.volt + CFG.voltChargeRate * counter * dt, 0, 100);
      if (race.rand() < 0.75) {
        burst(race, k.x - fx * 16, k.y - fy * 16,
              k.volt >= 100 ? '#c792ff' : k.volt >= 70 ? '#ff9d3e' : '#7ee8fa',
              2, 90, 0.4, 4);
      }
    }
  }
  const steerAuthority = CFG.steerRate * speedFactor *
    (k.drifting ? 1.32 : 1) * (fSpeed < 0 ? -1 : 1);
  k.heading += input.steer * steerAuthority * dt;
  k.steerVis = lerp(k.steerVis, input.steer, 1 - Math.exp(-10 * dt));

  /* Engine, brakes, boost, surface. */
  let top = CFG.topSpeed * k.skill;
  if (k.offroad && k.starTime <= 0) top = Math.min(top, CFG.offroadTop);
  if (k.boostTime > 0) { k.boostTime -= dt; top *= k.boostPower; }
  else k.boostPower = 1;
  if (k.shieldTime > 0) k.shieldTime -= dt;
  if (k.starTime > 0) k.starTime -= dt;
  if (k.arcFlash > 0) k.arcFlash -= dt;

  if (input.throttle > 0) {
    const push = CFG.accel * input.throttle * (fSpeed < top ? 1 : 0.12);
    fSpeed += push * dt;
  }
  if (input.brake > 0) {
    fSpeed -= (fSpeed > 12 ? CFG.brake : CFG.accel * 0.55) * input.brake * dt;
    fSpeed = Math.max(fSpeed, -CFG.reverseTop);
  }
  const drag = k.drifting ? 0.32 : 0.16;
  fSpeed -= fSpeed * drag * dt;
  if (!input.throttle && !input.brake) fSpeed -= fSpeed * 0.55 * dt;
  fSpeed = clamp(fSpeed, -CFG.reverseTop, CFG.topSpeed * 1.75);

  const grip = k.drifting ? CFG.gripDrift :
               k.offroad ? CFG.gripOffroad : CFG.gripRoad;
  lSpeed *= Math.exp(-grip * dt);

  const nfx = Math.cos(k.heading), nfy = Math.sin(k.heading);
  k.vx = nfx * fSpeed + -nfy * lSpeed;
  k.vy = nfy * fSpeed + nfx * lSpeed;
  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.speed = fSpeed;

  /* Progress: unwrap sample index into total race distance. */
  const prev = k.sample;
  k.sample = nearestSample(track, k.x, k.y, k.sample);
  let delta = k.sample - prev;
  if (delta > track.n / 2) delta -= track.n;
  if (delta < -track.n / 2) delta += track.n;
  const beforeLap = Math.floor(k.progress / track.n);
  k.progress += delta;
  const afterLap = Math.floor(k.progress / track.n);
  k.lap = clamp(afterLap + 1, 1, CFG.laps);
  if (afterLap > beforeLap && race.phase === 'racing') {
    const lapTime = race.time - k.lapStart;
    if (k.lapStart > 0 && (!k.bestLap || lapTime < k.bestLap)) k.bestLap = lapTime;
    k.lapStart = race.time;
    if (k.isPlayer && afterLap >= 1 && afterLap < CFG.laps) {
      say(race, afterLap === CFG.laps - 1 ? 'FINAL LAP!' :
                'LAP ' + (afterLap + 1) + ' / ' + CFG.laps, 1.6);
    }
    if (afterLap >= CFG.laps && !k.finished) {
      k.finished = true;
      k.finishTime = race.time;
      if (k.isPlayer) {
        race.playerDone = true;
        say(race, k.place === 1 ? 'YOU WIN THE RACE!' :
                  'FINISHED ' + ordinal(k.place) + '!', 3);
        burst(race, k.x, k.y, '#ffd23e', 60, 320, 1.1, 6);
      }
    }
  }

  /* Item boxes. */
  if (!k.item && !k.finished) {
    for (const box of race.boxes) {
      if (box.cooldown > 0) continue;
      const dx = box.x - k.x, dy = box.y - k.y;
      if (dx * dx + dy * dy < 34 * 34) {
        box.cooldown = CFG.boxRespawn;
        k.item = rollItem(race, k);
        k.itemTimer = 0.6 + race.rand() * 2.4;
        burst(race, box.x, box.y, VD2.ITEMS[k.item].color, 12, 150, 0.45, 5);
        if (k.isPlayer) say(race, 'GOT ' + VD2.ITEMS[k.item].label + ' — press E', 1.4);
        break;
      }
    }
  }
  if (input.item) useItem(race, k);
}

function ordinal(n) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}
VD2.ordinal = ordinal;

/* ---- AI: chase a point up the spline, drift the fast corners ---- */
function aiInput(race, k, dt) {
  const track = race.track;
  const look = 26 + Math.floor(Math.abs(k.speed) / 14);
  const idx = ((k.sample + look) % track.n + track.n) % track.n;
  const p = track.pts[idx];
  k.aiOffset = Math.sin(race.time * 0.35 + k.aiPhase) * track.width * 0.38;
  const tx = p.x + p.nx * k.aiOffset, ty = p.y + p.ny * k.aiOffset;
  const want = Math.atan2(ty - k.y, tx - k.x);
  const diff = angDiff(want, k.heading);
  const steer = clamp(diff * 2.4, -1, 1);

  const ahead = track.pts[((k.sample + 46) % track.n + track.n) % track.n];
  const corner = ahead.curve;
  const player = race.racers[0];
  const gap = (player.progress - k.progress) / track.n;   // laps behind player
  const rubber = clamp(1 + gap * 0.16, 0.9, 1.1);         // gentle catch-up
  const cornerTop = CFG.topSpeed * (1.06 - corner * k.nerve * 0.62) * rubber;
  const throttle = k.speed < cornerTop ? 1 : 0.25;
  const brake = k.speed > cornerTop + 70 ? 0.8 : 0;
  const drift = corner > 0.34 && k.speed > 240 && Math.abs(steer) > 0.3;

  let item = false;
  if (k.item) {
    k.itemTimer -= dt;
    if (k.itemTimer <= 0 && race.rand() < 0.4 + k.spite * 0.6) item = true;
    if (k.itemTimer <= -3) item = true;
  }
  return { throttle, brake, steer, drift, item };
}

/* ---- Whole-race step ---- */
function stepRace(race, playerInput, dt) {
  if (race.messageT > 0) race.messageT -= dt;
  for (const box of race.boxes) {
    if (box.cooldown > 0) box.cooldown -= dt;
    box.spin += dt * 2.4;
  }
  race.particles = race.particles.filter(pt => {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-2.2 * dt); pt.vy *= Math.exp(-2.2 * dt);
    return pt.life > 0;
  });

  if (race.phase === 'countdown') {
    race.countT -= dt;
    if (race.countT <= 0) {
      race.phase = 'racing';
      for (const k of race.racers) k.lapStart = 0;
      say(race, 'GO! DRIFT TO CHARGE ⚡', 1.4);
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;

  for (const k of race.racers) {
    if (k.finished) {           // victory cruise so the field stays alive
      stepKart(race, k, aiInput(race, k, dt), dt);
      continue;
    }
    stepKart(race, k, k.isPlayer ? playerInput : aiInput(race, k, dt), dt);
  }

  /* Kart-to-kart bumps: soft push, star karts shove rivals into a spin. */
  for (let i = 0; i < race.racers.length; i++) {
    for (let j = i + 1; j < race.racers.length; j++) {
      const a = race.racers[i], b = race.racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = CFG.kartRadius * 2;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        if (a.starTime > 0 && b.starTime <= 0) spinOut(race, b, 'RAMMED!');
        if (b.starTime > 0 && a.starTime <= 0) spinOut(race, a, 'RAMMED!');
      }
    }
  }

  /* Hazards. */
  race.hazards = race.hazards.filter(h => {
    h.age += dt;
    if (h.age > 26) return false;
    for (const k of race.racers) {
      if (k === h.owner && h.age < 1.2) continue;
      const dx = k.x - h.x, dy = k.y - h.y;
      if (dx * dx + dy * dy < (h.radius + 14) * (h.radius + 14)) {
        burst(race, h.x, h.y, h.kind === 'mine' ? '#f5821f' : '#8a93a8',
              h.kind === 'mine' ? 30 : 14, 220, 0.6, 6);
        spinOut(race, k, h.kind === 'mine' ? 'CAP MINE!' : 'OIL SLICK!');
        return false;
      }
    }
    return true;
  });

  /* Seeker sparks home on their target. */
  race.sparks = race.sparks.filter(s => {
    s.life -= dt;
    if (s.life <= 0) return false;
    if (s.target && !s.target.finished) {
      const want = Math.atan2(s.target.y - s.y, s.target.x - s.x);
      s.heading += clamp(angDiff(want, s.heading), -3.4 * dt, 3.4 * dt);
    }
    s.x += Math.cos(s.heading) * s.speed * dt;
    s.y += Math.sin(s.heading) * s.speed * dt;
    burst(race, s.x, s.y, '#7ee8fa', 1, 30, 0.3, 4);
    for (const k of race.racers) {
      if (k === s.owner) continue;
      const dx = k.x - s.x, dy = k.y - s.y;
      if (dx * dx + dy * dy < 30 * 30) {
        burst(race, s.x, s.y, '#7ee8fa', 22, 240, 0.55, 5);
        spinOut(race, k, 'SEEKER HIT!');
        return false;
      }
    }
    return true;
  });

  /* Standings by progress; finishers keep their finishing order. */
  race.standings = race.racers.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  race.standings.forEach((k, i) => { k.place = i + 1; });

  if (race.playerDone && !race.results) {
    race.results = race.standings.map(k => ({
      name: k.name, isPlayer: k.isPlayer, place: k.place,
      time: k.finished ? k.finishTime : 0,
      points: VD2.POINTS[k.place - 1],
    }));
    race.phase = 'finished';
  }
}
VD2.stepRace = stepRace;

/* Reset a kart to the racing line (R key / off-track rescue). */
VD2.resetKart = function resetKart(race, k) {
  const p = race.track.pts[k.sample];
  k.x = p.x; k.y = p.y;
  k.heading = Math.atan2(p.ty, p.tx);
  k.vx = 0; k.vy = 0; k.speed = 0; k.spinTime = 0; k.drifting = false;
};
