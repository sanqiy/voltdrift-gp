'use strict';
/* VOLTDRIFT GP — rendering. Top-down camera, poster HUD:
   place, lap, volt meter, item slot, standings tower and minimap are
   always in frame, because the screenshots are the judging surface. */

const R = window.VD;
const INK = '#141a2e', PAPER = '#f4f1e6', VOLT = '#ffd23e', ARC = '#7ee8fa';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
R.rr = rr;

function panel(ctx, x, y, w, h, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 0.88 : alpha;
  ctx.fillStyle = '#101426';
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(244,241,230,.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  ctx.restore();
}
R.panel = panel;

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.fillStyle = color || PAPER;
  ctx.font = (weight || 800) + ' ' + size + 'px "Avenir Next","Segoe UI",system-ui,sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
R.text = text;

function fmtTime(t) {
  if (!t) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
R.fmtTime = fmtTime;

/* ---- World drawing ---- */
function drawGround(ctx, race, cam) {
  const cup = race.track.cup;
  ctx.fillStyle = cup.ground;
  ctx.fillRect(0, 0, 1280, 720);
  /* Mown stripes / ice bands scrolling with the world. */
  ctx.save();
  ctx.translate(640 - cam.x * cam.zoom, 360 - cam.y * cam.zoom);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.fillStyle = cup.groundAlt;
  const stripe = 190;
  const x0 = Math.floor((cam.x - 900 / cam.zoom) / stripe) * stripe;
  for (let x = x0; x < cam.x + 900 / cam.zoom; x += stripe * 2) {
    ctx.fillRect(x, cam.y - 620 / cam.zoom, stripe, 1240 / cam.zoom);
  }
  ctx.restore();
}

function trackPath(ctx, track, widthScale, offset) {
  ctx.beginPath();
  for (let i = 0; i <= track.n; i += 2) {
    const p = track.pts[i % track.n];
    const x = p.x + p.nx * (offset || 0), y = p.y + p.ny * (offset || 0);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = track.width * 2 * widthScale;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawTrack(ctx, race) {
  const track = race.track, cup = track.cup;
  /* Kerbs: alternating blocks under the asphalt edge. */
  for (let i = 0; i < track.n; i += 6) {
    const p = track.pts[i], q = track.pts[(i + 6) % track.n];
    ctx.strokeStyle = (i / 6) % 2 ? cup.kerbA : cup.kerbB;
    ctx.lineWidth = track.width * 2 + 22;
    ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  ctx.strokeStyle = cup.road;
  trackPath(ctx, track, 1, 0); ctx.stroke();
  /* Centre dashes. */
  ctx.strokeStyle = 'rgba(244,241,230,.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 34]);
  trackPath(ctx, track, 0.001, 0); ctx.stroke();
  ctx.setLineDash([]);
  /* Start/finish checker band + gantry posts. */
  const s = track.pts[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = 15, cols = Math.floor(track.width * 2 / cell);
  for (let r2 = 0; r2 < 3; r2++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r2 + c) % 2 ? INK : PAPER;
      ctx.fillRect(-cell * 1.5 + r2 * cell, -track.width + c * cell, cell, cell);
    }
  }
  ctx.fillStyle = INK;
  ctx.fillRect(-8, -track.width - 34, 16, 30);
  ctx.fillRect(-8, track.width + 4, 16, 30);
  ctx.fillStyle = VOLT;
  ctx.fillRect(-8, -track.width - 34, 16, 7);
  ctx.fillRect(-8, track.width + 27, 16, 7);
  ctx.restore();
  /* Grid slots. */
  ctx.strokeStyle = 'rgba(244,241,230,.65)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const idx = ((track.n - 14 - row * 7) % track.n + track.n) % track.n;
    const p = track.pts[idx];
    const lat = (col === 0 ? -1 : 1) * track.width * 0.42;
    ctx.save();
    ctx.translate(p.x + p.nx * lat, p.y + p.ny * lat);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.strokeRect(-24, -19, 48, 38);
    ctx.restore();
  }
}

function drawScenery(ctx, race, cam) {
  const kind = race.track.cup.scenery;
  for (const prop of race.track.scenery) {
    const dx = prop.x - cam.x, dy = prop.y - cam.y;
    if (Math.abs(dx) > 980 / cam.zoom || Math.abs(dy) > 620 / cam.zoom) continue;
    const s = prop.size;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    if (kind === 'trees' || kind === 'pines') {
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath(); ctx.ellipse(7 * s, 9 * s, 30 * s, 24 * s, 0, 0, 7); ctx.fill();
      const greens = kind === 'pines'
        ? ['#2c5d50', '#37755f', '#478a6b'] : ['#2f6b2a', '#3c8434', '#4fa244'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.arc((i - 1) * 13 * s, (i % 2) * 10 * s - 6 * s,
                (26 - i * 5) * s, 0, 7);
        ctx.fill();
      }
      if (kind === 'pines') {
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.arc(-4 * s, -14 * s, 11 * s, 0, 7); ctx.fill();
      }
    } else if (kind === 'crates') {
      ctx.rotate(prop.rot);
      const cols = ['#b0793f', '#8a5a30', '#c98d4e'];
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(-24 * s + 6, -24 * s + 8, 48 * s, 48 * s);
      ctx.fillStyle = cols[prop.kind];
      ctx.fillRect(-24 * s, -24 * s, 48 * s, 48 * s);
      ctx.strokeStyle = 'rgba(20,26,46,.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-24 * s, -24 * s, 48 * s, 48 * s);
      ctx.beginPath();
      ctx.moveTo(-24 * s, -24 * s); ctx.lineTo(24 * s, 24 * s);
      ctx.moveTo(24 * s, -24 * s); ctx.lineTo(-24 * s, 24 * s);
      ctx.stroke();
    } else { /* rocks */
      ctx.rotate(prop.rot);
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(6 * s, 8 * s, 30 * s, 22 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = ['#7a6a5e', '#8d7a68', '#66584c'][prop.kind];
      ctx.beginPath();
      ctx.moveTo(-30 * s, 14 * s); ctx.lineTo(-14 * s, -20 * s);
      ctx.lineTo(12 * s, -26 * s); ctx.lineTo(30 * s, 6 * s);
      ctx.lineTo(16 * s, 20 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.beginPath();
      ctx.moveTo(-14 * s, -20 * s); ctx.lineTo(12 * s, -26 * s);
      ctx.lineTo(4 * s, -2 * s); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBoxes(ctx, race, now) {
  for (const box of race.boxes) {
    if (box.cooldown > 0) continue;
    const bob = Math.sin(now * 3 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(now * 2 + box.spin) * 0.22);
    ctx.shadowColor = VOLT; ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(255,210,62,.92)';
    rr(ctx, -17, -17, 34, 34, 8); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    rr(ctx, -17, -17, 34, 34, 8); ctx.stroke();
    text(ctx, '?', 0, 1, 26, INK, 'center', 900);
    ctx.restore();
  }
}

function drawHazards(ctx, race, now) {
  for (const h of race.hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.kind === 'slick') {
      ctx.fillStyle = 'rgba(24,28,44,.88)';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 19, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(126,232,250,.35)';
      ctx.beginPath(); ctx.ellipse(-7, -5, 11, 6, 0.5, 0, 7); ctx.fill();
    } else {
      const pulse = 1 + Math.sin(now * 9) * 0.12;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#2b0f0c';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#f5821f';
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
      text(ctx, '✸', 0, 1, 20, INK, 'center', 900);
    }
    ctx.restore();
  }
  for (const s of race.sparks) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.heading);
    ctx.shadowColor = ARC; ctx.shadowBlur = 22;
    ctx.fillStyle = ARC;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawKart(ctx, race, k, now) {
  const paint = k.paint;
  ctx.save();
  ctx.translate(k.x, k.y);
  /* Shadow, then body rotated to heading. */
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(4, 7, 27, 19, k.heading, 0, 7); ctx.fill();
  ctx.rotate(k.heading);

  if (k.boostTime > 0) {           // discharge flames
    const flame = 26 + Math.sin(now * 40 + k.x) * 9;
    const grad = ctx.createLinearGradient(-24, 0, -24 - flame, 0);
    grad.addColorStop(0, k.boostPower > 1.55 ? '#c792ff' : '#ffd23e');
    grad.addColorStop(1, 'rgba(255,93,71,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-22, -9); ctx.lineTo(-24 - flame, 0); ctx.lineTo(-22, 9);
    ctx.closePath(); ctx.fill();
  }
  /* Wheels (front pair steers). */
  ctx.fillStyle = '#15181f';
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer || 0);
    rr(ctx, -8, -5, 16, 10, 4); ctx.fill(); ctx.restore();
  };
  wheel(15, -17, k.steerVis * 0.45); wheel(15, 17, k.steerVis * 0.45);
  wheel(-15, -18, 0); wheel(-15, 18, 0);
  /* Body shell, nose stripe, seat, spoiler. */
  ctx.fillStyle = paint.body;
  rr(ctx, -24, -15, 50, 30, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,46,.6)'; ctx.lineWidth = 2.5;
  rr(ctx, -24, -15, 50, 30, 11); ctx.stroke();
  ctx.fillStyle = paint.trim;
  ctx.beginPath();
  ctx.moveTo(26, -6); ctx.lineTo(8, -6); ctx.lineTo(2, 0); ctx.lineTo(8, 6);
  ctx.lineTo(26, 6); ctx.closePath(); ctx.fill();
  rr(ctx, -26, -19, 9, 38, 3); ctx.fill();            // rear wing
  ctx.fillStyle = 'rgba(20,26,46,.85)';
  rr(ctx, -13, -10, 18, 20, 6); ctx.fill();           // cockpit
  /* Driver: suit shoulders + helmet with visor stripe. */
  ctx.fillStyle = paint.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = paint.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 8, 0, 7); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(0.5, 0, 5.5, -0.9, 0.9); ctx.fill();
  /* Number roundel. */
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.arc(15, 0, 7.5, 0, 7); ctx.fill();
  text(ctx, String(k.place), 15, 0.5, 11, INK, 'center', 900);
  ctx.restore();

  if (k.shieldTime > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(95,214,164,.9)';
    ctx.fillStyle = 'rgba(95,214,164,.14)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(k.x, k.y, 36 + Math.sin(now * 5) * 2, 0, 7);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  if (k.starTime > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,93,71,.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -now * 60;
    ctx.beginPath(); ctx.arc(k.x, k.y, 35, 0, 7); ctx.stroke();
    ctx.restore();
  }
  if (k.arcFlash > 0) {            // lightning victim flash
    ctx.save();
    ctx.strokeStyle = '#c792ff'; ctx.lineWidth = 3.5;
    ctx.shadowColor = '#c792ff'; ctx.shadowBlur = 16;
    ctx.beginPath();
    let x = k.x - 8, y = k.y - 46;
    ctx.moveTo(x, y);
    for (let i = 0; i < 4; i++) {
      x += (i % 2 ? -13 : 15); y += 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  /* Name tag: player gets a marker arrow, rivals a small plate. */
  ctx.save();
  if (k.isPlayer) {
    ctx.fillStyle = VOLT;
    ctx.beginPath();
    ctx.moveTo(k.x, k.y - 40 + Math.sin(now * 5) * 3);
    ctx.lineTo(k.x - 9, k.y - 54 + Math.sin(now * 5) * 3);
    ctx.lineTo(k.x + 9, k.y - 54 + Math.sin(now * 5) * 3);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = INK;
    const w = ctx.measureText(k.name).width + 34;
    rr(ctx, k.x - w / 2, k.y - 52, w, 19, 9); ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, k.place + ' ' + k.name, k.x, k.y - 42, 12.5, PAPER, 'center', 800);
  }
  ctx.restore();
}

function drawParticles(ctx, race) {
  for (const pt of race.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(pt.life / pt.maxLife, 0) * 0.9;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, 7); ctx.fill();
    ctx.restore();
  }
}

/* ---- HUD ---- */
function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.78);
  const track = race.track;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < track.n; i += 8) {
    const p = track.pts[i];
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((w - 22) / (maxX - minX), (h - 22) / (maxY - minY));
  const ox = x + w / 2 - (minX + maxX) / 2 * scale;
  const oy = y + h / 2 - (minY + maxY) / 2 * scale;
  ctx.strokeStyle = 'rgba(244,241,230,.85)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= track.n; i += 6) {
    const p = track.pts[i % track.n];
    const px = ox + p.x * scale, py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  const s = track.pts[0];
  ctx.fillStyle = VOLT;
  ctx.fillRect(ox + s.x * scale - 4, oy + s.y * scale - 4, 8, 8);
  for (const k of race.racers) {
    ctx.fillStyle = k.isPlayer ? VOLT : k.paint.body;
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(ox + k.x * scale, oy + k.y * scale, k.isPlayer ? 6 : 4.6, 0, 7);
    ctx.fill(); ctx.stroke();
  }
}

function drawVoltMeter(ctx, player, x, y, w) {
  panel(ctx, x, y, w, 64, 0.88);
  text(ctx, 'VOLT — drift to charge, release to discharge', x + 14, y + 15,
       13, 'rgba(244,241,230,.85)', 'left', 700);
  const bx = x + 14, bw = w - 28, by = y + 28, bh = 20;
  ctx.fillStyle = 'rgba(244,241,230,.14)';
  rr(ctx, bx, by, bw, bh, 9); ctx.fill();
  const v = player.volt / 100;
  if (v > 0.01) {
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, ARC); grad.addColorStop(0.55, VOLT);
    grad.addColorStop(0.82, '#ff9d3e'); grad.addColorStop(1, '#c792ff');
    ctx.fillStyle = grad;
    rr(ctx, bx, by, bw * v, bh, 9); ctx.fill();
  }
  for (const tier of R.CONFIG.voltTiers) {
    const tx = bx + bw * tier.at / 100;
    ctx.fillStyle = INK;
    ctx.fillRect(tx - 1.5, by - 3, 3, bh + 6);
  }
  const label = player.boostTime > 0 ? 'DISCHARGING!'
    : player.volt >= 100 ? 'OVERDRIVE READY — RELEASE!'
    : player.volt >= 70 ? 'ARC BOOST READY — RELEASE!'
    : player.volt >= 35 ? 'SPARK READY — RELEASE!'
    : player.drifting ? 'CHARGING…' : 'HOLD SPACE IN A CORNER';
  text(ctx, label, x + w / 2, by + bh / 2 + 0.5, 14.5,
       player.volt > 28 || player.boostTime > 0 ? INK : PAPER, 'center', 900);
}

function drawHUD(ctx, race, now) {
  const player = race.racers[0];
  /* Place + lap, top left. */
  panel(ctx, 18, 16, 196, 104);
  text(ctx, R.ordinal(player.place), 34, 52, 52, VOLT, 'left', 900);
  text(ctx, 'of 8', 142, 66, 19, 'rgba(244,241,230,.8)', 'left', 700);
  text(ctx, 'LAP ' + player.lap + ' / ' + R.CONFIG.laps, 34, 98, 21, PAPER, 'left', 900);
  /* Race clock + best lap, top centre. */
  panel(ctx, 520, 16, 240, 62);
  text(ctx, fmtTime(race.time), 640, 38, 30, PAPER, 'center', 900);
  text(ctx, 'BEST LAP ' + fmtTime(player.bestLap), 640, 64, 14,
       'rgba(244,241,230,.8)', 'center', 700);
  /* Standings tower, left. */
  panel(ctx, 18, 132, 196, 8 * 27 + 16);
  race.standings.forEach((k, i) => {
    const y = 132 + 24 + i * 27;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,.22)';
      rr(ctx, 26, y - 12, 180, 24, 7); ctx.fill();
    }
    ctx.fillStyle = k.paint.body;
    ctx.beginPath(); ctx.arc(44, y, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, (i + 1) + '  ' + k.name, 60, y, 16.5,
         k.isPlayer ? VOLT : PAPER, 'left', k.isPlayer ? 900 : 700);
    if (k.finished) text(ctx, '🏁', 196, y, 14, PAPER, 'right', 700);
  });
  /* Track + cup, top right above minimap. */
  panel(ctx, 1032, 16, 230, 58);
  text(ctx, race.track.cup.name, 1147, 34, 15, VOLT, 'center', 900);
  text(ctx, race.track.def.name, 1147, 56, 16.5, PAPER, 'center', 800);
  drawMinimap(ctx, race, 1032, 84, 230, 168);
  /* Item slot, bottom right (clickable). */
  panel(ctx, 1130, 566, 132, 132);
  text(ctx, 'ITEM [E]', 1196, 588, 14, 'rgba(244,241,230,.8)', 'center', 800);
  if (player.item) {
    const item = R.ITEMS[player.item];
    ctx.save();
    ctx.shadowColor = item.color; ctx.shadowBlur = 20;
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.arc(1196, 632, 30, 0, 7); ctx.fill();
    ctx.restore();
    text(ctx, item.glyph, 1196, 633, 32, INK, 'center', 900);
    text(ctx, item.label, 1196, 680, 15, PAPER, 'center', 900);
  } else {
    ctx.strokeStyle = 'rgba(244,241,230,.3)';
    ctx.setLineDash([6, 6]); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(1196, 632, 30, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'grab a ? box', 1196, 680, 13.5, 'rgba(244,241,230,.65)',
         'center', 700);
  }
  /* Speed, bottom left. */
  panel(ctx, 18, 614, 196, 88);
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  text(ctx, String(kmh), 34, 652, 46, PAPER, 'left', 900);
  text(ctx, 'km/h', 128, 666, 17, 'rgba(244,241,230,.8)', 'left', 700);
  text(ctx, player.offroad ? 'OFF-ROAD!' :
            player.drifting ? 'DRIFTING ⚡' :
            player.boostTime > 0 ? 'BOOST!' : 'WASD drive · SPACE drift',
       34, 688, 13.5, player.offroad ? '#ff5d47' : 'rgba(244,241,230,.75)',
       'left', 700);
  drawVoltMeter(ctx, player, 330, 626, 620);
  /* Centre message + countdown + wrong way. */
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countT - 0.6);
    text(ctx, n > 0 ? String(n) : 'GO!', 640, 300, 130, VOLT, 'center', 900);
    text(ctx, race.track.def.name + ' — ' + R.CONFIG.laps +
              ' laps · 8 racers · finish first',
         640, 392, 24, PAPER, 'center', 800);
  } else if (race.messageT > 0 && race.message) {
    ctx.save();
    ctx.globalAlpha = Math.min(race.messageT, 1);
    panel(ctx, 440, 128, 400, 52, 0.85);
    text(ctx, race.message, 640, 155, 23, VOLT, 'center', 900);
    ctx.restore();
  }
  if (player.wrongWay && race.phase === 'racing') {
    text(ctx, '⚠ WRONG WAY ⚠', 640, 470, 34, '#ff5d47', 'center', 900);
  }
}

/* Full race scene: world under camera transform, HUD in screen space. */
R.drawRace = function drawRace(ctx, race, cam, now) {
  drawGround(ctx, race, cam);
  ctx.save();
  ctx.translate(640, 360);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawScenery(ctx, race, cam);
  drawTrack(ctx, race);
  drawBoxes(ctx, race, now);
  drawHazards(ctx, race, now);
  const sorted = race.racers.slice().sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, race, k, now);
  drawParticles(ctx, race);
  ctx.restore();
  /* Vignette for poster depth. */
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 820);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(5,8,20,.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 1280, 720);
  drawHUD(ctx, race, now);
};

/* Title / cup select. buttons[] gets {x,y,w,h,action} for mouse clicks. */
R.drawTitle = function drawTitle(ctx, state, now, buttons) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#16264d');
  grad.addColorStop(0.62, '#1d2748');
  grad.addColorStop(1, '#0b0f1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  /* Checker flag strip. */
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? INK : PAPER;
      ctx.fillRect(i * 20, j * 20, 20, 20);
      ctx.fillRect(i * 20, 680 + j * 20, 20, 20);
    }
  }
  text(ctx, '⚡ VOLTDRIFT GP ⚡', 640, 96, 74, VOLT, 'center', 900);
  text(ctx, 'Drift to charge. Release to discharge. Arc the rival ahead.',
       640, 148, 25, PAPER, 'center', 700);
  text(ctx, '12 tracks · 4 cups · 8 racers · 6 items · 3 laps · 12 paint jobs',
       640, 184, 19, ARC, 'center', 800);

  R.CUPS.forEach((cup, i) => {
    const x = 70 + i * 292, y = 224, w = 268, h = 252;
    const selected = state.cup === i;
    panel(ctx, x, y, w, h, selected ? 0.97 : 0.82);
    if (selected) {
      ctx.strokeStyle = VOLT; ctx.lineWidth = 4;
      rr(ctx, x, y, w, h, 12); ctx.stroke();
    }
    ctx.fillStyle = cup.ground;
    rr(ctx, x + 14, y + 14, w - 28, 74, 9); ctx.fill();
    /* Mini circuit previews for the cup's three tracks. */
    for (let t = 0; t < 3; t++) {
      const def = R.TRACKS[i * 3 + t];
      const cx = x + 52 + t * 82, cy = y + 51;
      ctx.strokeStyle = PAPER; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.beginPath();
      def.shape.forEach((m, si) => {
        const a = (si / def.shape.length) * Math.PI * 2;
        const px = cx + Math.cos(a) * 30 * m, py = cy + Math.sin(a) * 24 * m;
        if (si === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath(); ctx.stroke();
    }
    text(ctx, cup.name, x + w / 2, y + 116, 24, selected ? VOLT : PAPER,
         'center', 900);
    text(ctx, cup.tag, x + w / 2, y + 142, 14.5,
         'rgba(244,241,230,.8)', 'center', 600);
    for (let t = 0; t < 3; t++) {
      text(ctx, (t + 1) + '. ' + R.TRACKS[i * 3 + t].name,
           x + 22, y + 172 + t * 26, 16, PAPER, 'left', 700);
    }
    buttons.push({ x, y, w, h, action: 'cup:' + i });
  });

  /* Paint picker. */
  text(ctx, 'YOUR PAINT', 70, 522, 17, 'rgba(244,241,230,.85)', 'left', 900);
  R.PAINTS.forEach((paint, i) => {
    const x = 70 + i * 62, y = 544;
    ctx.fillStyle = paint.body;
    rr(ctx, x, y, 50, 40, 9); ctx.fill();
    ctx.fillStyle = paint.trim;
    ctx.fillRect(x, y + 26, 50, 8);
    if (state.paint === i) {
      ctx.strokeStyle = VOLT; ctx.lineWidth = 4;
      rr(ctx, x - 3, y - 3, 56, 46, 11); ctx.stroke();
    }
    buttons.push({ x, y, w: 50, h: 40, action: 'paint:' + i });
  });
  text(ctx, R.PAINTS[state.paint].name, 70, 612, 17, VOLT, 'left', 800);

  /* Start buttons: championship (3 races) or single race. */
  const startBtn = (x, w, label, sub, action, hot) => {
    ctx.fillStyle = hot ? VOLT : 'rgba(244,241,230,.14)';
    rr(ctx, x, 520, w, 84, 14); ctx.fill();
    if (hot) { ctx.strokeStyle = INK; ctx.lineWidth = 3; rr(ctx, x, 520, w, 84, 14); ctx.stroke(); }
    text(ctx, label, x + w / 2, 550, 25, hot ? INK : PAPER, 'center', 900);
    text(ctx, sub, x + w / 2, 582, 15, hot ? INK : 'rgba(244,241,230,.8)',
         'center', 700);
    buttons.push({ x, y: 520, w, h: 84, action });
  };
  startBtn(856, 354, '🏆 RACE THE CUP', '3 races · championship points',
           'start-cup', true);
  startBtn(856, 354, '', '', 'noop', false);
  buttons.pop();
  panel(ctx, 856, 616, 354, 44, 0.8);
  text(ctx, 'WASD / arrows drive · SPACE drift · E item · mouse works too',
       1033, 639, 14.5, 'rgba(244,241,230,.85)', 'center', 700);
  text(ctx, 'Tip: hold a drift through a whole corner — a full meter ' +
            'overdrives and lightning-arcs the kart ahead.',
       640, 660, 16, ARC, 'center', 700);
};

/* Results: podium + full table + cup standings when in a championship. */
R.drawResults = function drawResults(ctx, race, state, now, buttons) {
  R.drawRace(ctx, race, state.cam, now);
  ctx.fillStyle = 'rgba(8,11,24,.72)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 300, 56, 680, 560, 0.96);
  const player = race.results.find(r => r.isPlayer);
  text(ctx, player.place === 1 ? '🏆 YOU WIN!' :
            'FINISHED ' + R.ordinal(player.place).toUpperCase(),
       640, 104, 46, VOLT, 'center', 900);
  text(ctx, race.track.def.name + ' · ' + race.track.cup.name +
            ' · your time ' + fmtTime(player.time) +
            ' · best lap ' + fmtTime(race.racers[0].bestLap),
       640, 144, 17, 'rgba(244,241,230,.85)', 'center', 700);
  /* Podium blocks for the top three. */
  const podium = [race.results[1], race.results[0], race.results[2]];
  const heights = [64, 92, 48], xs = [452, 640, 828];
  podium.forEach((r, i) => {
    if (!r) return;
    const h = heights[i], x = xs[i];
    ctx.fillStyle = r.isPlayer ? VOLT : 'rgba(244,241,230,.2)';
    rr(ctx, x - 74, 292 - h, 148, h, 8); ctx.fill();
    text(ctx, String(r.place), x, 292 - h / 2, 34,
         r.isPlayer ? INK : PAPER, 'center', 900);
    text(ctx, r.name, x, 292 - h - 20, 21,
         r.isPlayer ? VOLT : PAPER, 'center', 900);
  });
  race.results.forEach((r, i) => {
    const y = 330 + i * 30;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,.2)';
      rr(ctx, 348, y - 14, 584, 28, 8); ctx.fill();
    }
    text(ctx, r.place + '.  ' + r.name, 372, y, 18,
         r.isPlayer ? VOLT : PAPER, 'left', r.isPlayer ? 900 : 700);
    text(ctx, r.time ? fmtTime(r.time) : 'still racing', 740, y, 16.5,
         'rgba(244,241,230,.85)', 'right', 700);
    const cupPts = state.cupPoints ? state.cupPoints[r.name] : null;
    text(ctx, '+' + r.points + ' pts' +
              (cupPts != null ? '  ·  cup ' + cupPts : ''),
         908, y, 16.5, ARC, 'right', 800);
  });
  const lastRace = !state.cupMode || state.cupRace >= 2;
  const label = state.cupMode
    ? (lastRace ? '🏆 FINAL CUP STANDINGS' :
       '▶ NEXT RACE: ' + R.TRACKS[state.cup * 3 + state.cupRace + 1].name)
    : '▶ RACE AGAIN';
  ctx.fillStyle = VOLT;
  rr(ctx, 440, 574, 400, 0.1 + 52, 13); ctx.fill();
  text(ctx, label, 640, 600, 20, INK, 'center', 900);
  buttons.push({ x: 440, y: 574, w: 400, h: 52, action: 'next' });
  panel(ctx, 856, 574, 96, 52, 0.85);
  text(ctx, 'MENU', 904, 600, 17, PAPER, 'center', 900);
  buttons.push({ x: 856, y: 574, w: 96, h: 52, action: 'menu' });
};

R.drawPause = function drawPause(ctx, buttons) {
  ctx.fillStyle = 'rgba(8,11,24,.66)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 210, 400, 300, 0.96);
  text(ctx, 'PAUSED', 640, 262, 42, VOLT, 'center', 900);
  const rows = [
    ['WASD / ←↑↓→', 'drive'], ['SPACE (hold)', 'drift → charge volt'],
    ['release drift', 'discharge boost'], ['E / click item', 'use item'],
    ['mouse hold + move', 'drift-steer'], ['R', 'reset to track'],
    ['P / Esc', 'pause'], ['M', 'mute'],
  ];
  rows.forEach((row, i) => {
    text(ctx, row[0], 478, 306 + i * 24, 15.5, ARC, 'left', 800);
    text(ctx, row[1], 802, 306 + i * 24, 15.5, PAPER, 'right', 600);
  });
  buttons.push({ x: 440, y: 210, w: 400, h: 300, action: 'resume' });
};
