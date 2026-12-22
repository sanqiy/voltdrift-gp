'use strict';
/* VOLTDRIFT GP — shell: screens, input (keyboard + mouse), sound,
   camera, championship flow, and deterministic screenshot staging. */

(function main() {
  const VD = window.VD;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);

  const state = {
    screen: 'title',           // title | race | results
    cup: 0, paint: 0,
    cupMode: false, cupRace: 0, cupPoints: null,
    race: null, cam: { x: 0, y: 0, zoom: 0.85 },
    paused: false, muted: false, buttons: [],
    keys: {}, mouse: { x: 640, y: 360, down: false },
    itemQueued: false, shot: params.get('shot') || '',
  };

  /* ---- tiny synth: beeps and discharge zaps, no assets ---- */
  let audio = null;
  function beep(freq, dur, type, gain) {
    if (state.muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audio.createOscillator(), g = audio.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, audio.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(freq * 0.5, 40), audio.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.05, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      osc.connect(g).connect(audio.destination);
      osc.start(); osc.stop(audio.currentTime + dur);
    } catch (err) { /* sound is optional */ }
  }

  function startRace(trackIdx) {
    state.race = VD.createRace(VD.TRACKS[trackIdx], state.paint);
    state.screen = 'race';
    state.paused = false;
    const p = state.race.racers[0];
    state.cam.x = p.x; state.cam.y = p.y; state.cam.zoom = 0.8;
  }

  function startCup() {
    state.cupMode = true;
    state.cupRace = 0;
    state.cupPoints = { YOU: 0 };
    for (const r of VD.RIVALS) state.cupPoints[r.name] = 0;
    startRace(state.cup * 3);
  }

  function finishToResults() {
    if (state.cupMode && state.race.results) {
      for (const r of state.race.results) {
        state.cupPoints[r.name] = (state.cupPoints[r.name] || 0) + r.points;
      }
    }
    state.screen = 'results';
    beep(880, 0.35, 'triangle', 0.07);
  }

  /* ---- input ---- */
  const DRIVE_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '];
  addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (DRIVE_KEYS.includes(key)) e.preventDefault();
    state.keys[key] = true;
    if (key === 'e' || key === 'enter') state.itemQueued = true;
    if (key === 'm') state.muted = !state.muted;
    if ((key === 'p' || key === 'escape') && state.screen === 'race') {
      state.paused = !state.paused;
    }
    if (key === 'r' && state.screen === 'race' && state.race) {
      VD.resetKart(state.race, state.race.racers[0]);
    }
    if (state.screen === 'title') {
      if (key >= '1' && key <= '4') state.cup = Number(key) - 1;
      if (key === 'enter') startCup();
    }
  });
  addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * 1280,
      y: (e.clientY - rect.top) / rect.height * 720,
    };
  }
  canvas.addEventListener('pointermove', e => {
    const pos = canvasPos(e);
    state.mouse.x = pos.x; state.mouse.y = pos.y;
  });
  canvas.addEventListener('pointerdown', e => {
    const pos = canvasPos(e);
    state.mouse.x = pos.x; state.mouse.y = pos.y;
    state.mouse.down = true;
    for (const b of state.buttons) {
      if (pos.x >= b.x && pos.x <= b.x + b.w &&
          pos.y >= b.y && pos.y <= b.y + b.h) {
        handleAction(b.action);
        return;
      }
    }
    /* Clicking the item slot fires the item. */
    if (state.screen === 'race' && pos.x > 1130 && pos.y > 566) {
      state.itemQueued = true;
    }
  });
  addEventListener('pointerup', () => { state.mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  function handleAction(action) {
    beep(660, 0.08, 'square', 0.04);
    if (action.startsWith('cup:')) state.cup = Number(action.slice(4));
    else if (action.startsWith('paint:')) state.paint = Number(action.slice(6));
    else if (action === 'start-cup') startCup();
    else if (action === 'resume') state.paused = false;
    else if (action === 'menu') { state.screen = 'title'; state.cupMode = false; }
    else if (action === 'next') {
      if (state.cupMode && state.cupRace < 2) {
        state.cupRace += 1;
        startRace(state.cup * 3 + state.cupRace);
      } else if (state.cupMode) {
        state.screen = 'title'; state.cupMode = false;
      } else {
        startRace(state.cup * 3 + state.cupRace);
      }
    }
  }

  function playerInput() {
    const k = state.keys;
    let steer = 0;
    if (k['a'] || k['arrowleft']) steer -= 1;
    if (k['d'] || k['arrowright']) steer += 1;
    let drift = !!(k[' '] || k['shift']);
    /* Mouse drive: hold the button and lean left/right of centre to
       drift-steer; the kart always accelerates while held. */
    let throttle = (k['w'] || k['arrowup']) ? 1 : 0;
    if (state.mouse.down && state.screen === 'race') {
      throttle = 1;
      const lean = (state.mouse.x - 640) / 320;
      if (Math.abs(lean) > 0.12) {
        steer = VD.clamp(lean, -1, 1);
        drift = Math.abs(lean) > 0.45;
      }
    }
    const input = {
      throttle,
      brake: (k['s'] || k['arrowdown']) ? 1 : 0,
      steer, drift,
      item: state.itemQueued,
    };
    state.itemQueued = false;
    return input;
  }

  /* ---- deterministic screenshot staging (?shot=...) ----
     Real race state, placed mid-action so each frame shows the mechanic:
     grid countdown, full-volt drift discharge, item chaos, finish win. */
  function stageShot(name) {
    state.cup = name === 'items' ? 1 : name === 'finish' ? 3 : 0;
    state.paint = 0;
    startRace(state.cup * 3 + (name === 'finish' ? 2 : 0));
    const race = state.race, track = race.track, player = race.racers[0];
    const place = (kart, sampleOffset, lat, progressLaps) => {
      const idx = ((sampleOffset % track.n) + track.n) % track.n;
      const p = track.pts[idx];
      kart.x = p.x + p.nx * lat; kart.y = p.y + p.ny * lat;
      kart.heading = Math.atan2(p.ty, p.tx);
      kart.sample = idx;
      kart.progress = progressLaps * track.n + sampleOffset;
      kart.lap = Math.min(3, Math.floor(progressLaps) + 1);
      kart.vx = p.tx * 380; kart.vy = p.ty * 380; kart.speed = 380;
    };
    if (name === 'grid') {
      race.countT = 3.4;
      state.cam.zoom = 0.8;
      state.cam.x = player.x + Math.cos(player.heading) * 30;
      state.cam.y = player.y + Math.sin(player.heading) * 30;
      return;
    }
    race.phase = 'racing';
    race.time = 74.6;
    if (name === 'drift') {
      const base = 300;
      place(player, base, -26, 1.42);
      player.volt = 96; player.drifting = true; player.driftDir = 1;
      player.heading += 0.5;
      player.item = 'spark';
      player.bestLap = 31.4;
      const spots = [[26, 40], [12, -52], [-16, 48], [-34, -40],
                     [44, -18], [-58, 22], [64, 34]];
      race.racers.slice(1).forEach((kart, i) => {
        place(kart, base + spots[i][0], spots[i][1], 1.42);
      });
      VD.burst(race, player.x - 30, player.y + 16, '#ff9d3e', 26, 150, 0.7, 6);
      VD.burst(race, player.x - 52, player.y + 30, '#7ee8fa', 18, 120, 0.8, 5);
      VD.say(race, 'ARC BOOST READY — RELEASE!', 3);
    } else if (name === 'items') {
      const base = 470;
      place(player, base, 18, 2.65);
      player.volt = 58; player.item = 'overvolt'; player.shieldTime = 5;
      player.bestLap = 29.8;
      const spots = [[30, -44], [8, 52], [-22, -30], [-44, 40],
                     [52, 16], [-66, -48], [74, -26]];
      race.racers.slice(1).forEach((kart, i) => {
        place(kart, base + spots[i][0], spots[i][1], 2.65);
      });
      race.racers[2].starTime = 4;
      race.racers[4].arcFlash = 0.5;
      const ahead = race.racers[1];
      race.sparks.push({ x: player.x + 64, y: player.y - 58,
                         heading: player.heading, target: ahead,
                         owner: player, life: 5, speed: 560 });
      race.hazards.push({ x: player.x - 120, y: player.y + 44,
                          kind: 'mine', age: 2, owner: race.racers[3], radius: 30 });
      race.hazards.push({ x: player.x - 74, y: player.y + 30,
                          kind: 'slick', age: 2, owner: race.racers[5], radius: 20 });
      VD.say(race, 'FINAL LAP — SEEKER AWAY!', 3);
    } else if (name === 'finish') {
      place(player, track.n - 6, 0, 2.99);
      player.volt = 100; player.boostTime = 1.2; player.boostPower = 1.65;
      player.bestLap = 28.9;
      const spots = [[-22, 48], [-34, -44], [-52, 32], [-68, -28],
                     [-88, 46], [-108, -40], [-130, 20]];
      race.racers.slice(1).forEach((kart, i) => {
        place(kart, track.n - 6 + spots[i][0], spots[i][1], 2.99);
      });
      for (const color of ['#ffd23e', '#7ee8fa', '#ff5d47', '#5fd6a4']) {
        VD.burst(race, player.x + 30, player.y - 20, color, 26, 340, 1.4, 8);
        VD.burst(race, player.x - 30, player.y + 30, color, 18, 280, 1.4, 7);
      }
      VD.say(race, 'OVERDRIVE TO THE LINE!', 3);
    }
    race.standings = race.racers.slice()
      .sort((a, b) => b.progress - a.progress);
    race.standings.forEach((k, i) => { k.place = i + 1; });
    if (name === 'drift') { /* player visibly hunting 1st */
      race.standings = [race.racers[7], player, race.racers[1],
        race.racers[2], race.racers[3], race.racers[4],
        race.racers[5], race.racers[6]];
      race.standings.forEach((k, i) => { k.place = i + 1; });
    }
    const camAhead = name === 'finish' ? -150 : 90;
    state.cam.x = player.x + Math.cos(player.heading) * camAhead;
    state.cam.y = player.y + Math.sin(player.heading) * camAhead;
    state.cam.zoom = name === 'finish' ? 0.82 : 0.92;
  }

  /* ---- main loop ---- */
  let last = performance.now();
  let resultsDelay = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    let dt = Math.min((nowMs - last) / 1000, 0.05);
    last = nowMs;
    state.buttons = [];

    if (state.screen === 'title') {
      VD.drawTitle(ctx, state, now, state.buttons);
      return;
    }
    const race = state.race;
    if (!race) { state.screen = 'title'; return; }

    if (state.screen === 'race' && !state.paused && !state.shot) {
      /* Fixed-step physics at 120 Hz for stable drift feel. */
      const input = playerInput();
      const steps = Math.max(1, Math.round(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) VD.stepRace(race, input, dt / steps);
      if (race.phase === 'finished') {
        resultsDelay += dt;
        if (resultsDelay > 1.6) { resultsDelay = 0; finishToResults(); }
      }
    }
    /* Camera: chase with lookahead, widen slightly at boost speed. */
    const player = race.racers[0];
    if (!state.shot) {
      const lookX = player.x + player.vx * 0.32;
      const lookY = player.y + player.vy * 0.32;
      const ease = 1 - Math.exp(-4.5 * dt);
      state.cam.x += (lookX - state.cam.x) * ease;
      state.cam.y += (lookY - state.cam.y) * ease;
      const targetZoom = player.boostTime > 0 ? 0.8 : 0.9;
      state.cam.zoom += (targetZoom - state.cam.zoom) * ease;
    }
    if (state.screen === 'results') {
      VD.drawResults(ctx, race, state, now, state.buttons);
    } else {
      VD.drawRace(ctx, race, state.cam, now);
      if (state.paused) VD.drawPause(ctx, state.buttons);
    }
  }

  if (state.shot) stageShot(state.shot);
  requestAnimationFrame(frame);
})();
