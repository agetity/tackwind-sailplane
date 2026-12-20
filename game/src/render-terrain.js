// render-terrain.js — chase-view rendering: sky, mountains, patchwork fields, river,
// towns, runways, gate rings, the plane in frame, and the instrument HUD.
// Everything is drawn from the simulation state; there are no image assets.

import { currentTarget } from './wind-engine.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const DEG = Math.PI / 180;
const FIELD_COLORS = ['#7fae4c', '#a9bd55', '#d9b95c', '#5d9448', '#c98f3d', '#8fbf6a', '#e3cf7a', '#6a9e57'];

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function riverXAt(y, seed) {
  return 460 * Math.sin(y * 0.00085 + seed * 0.7) + 180 * Math.sin(y * 0.0021 + seed);
}

function makeProjector(state) {
  const h = state.headingDeg * DEG;
  const sinH = Math.sin(h), cosH = Math.cos(h);
  const horizon = 292 - state.climbRate * 4;
  const focal = 720;
  return function project(x, y, alt) {
    const dx = x - state.x, dy = y - state.y;
    const forward = dx * sinH + dy * cosH;
    const right = dx * cosH - dy * sinH;
    if (forward < 18) return null;
    const scale = focal / forward;
    return { x: VIEW_W / 2 + right * scale, y: horizon + (state.alt - alt) * scale, scale, forward };
  };
}

function drawSky(ctx, state, timeS) {
  const storm = state.mode.id === 'gale';
  const grad = ctx.createLinearGradient(0, 0, 0, 430);
  grad.addColorStop(0, storm ? '#3d4a63' : '#2e6db4');
  grad.addColorStop(0.55, storm ? '#7d8aa0' : '#7db8dd');
  grad.addColorStop(1, storm ? '#b8b4a4' : '#f6d9a8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun with a warm halo, fixed to the north-east sky.
  const sunX = 1010 - ((state.headingDeg + 320) % 360) * 1.1;
  const sunGrad = ctx.createRadialGradient(sunX, 96, 8, sunX, 96, 120);
  sunGrad.addColorStop(0, 'rgba(255,244,200,0.95)');
  sunGrad.addColorStop(0.25, 'rgba(255,220,150,0.55)');
  sunGrad.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - 130, -30, 260, 260);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, 96, 30, 0, Math.PI * 2); ctx.fill();
  // Clouds drift with the wind and parallax against the heading.
  ctx.fillStyle = storm ? 'rgba(70,80,98,0.75)' : 'rgba(255,255,255,0.88)';
  for (let i = 0; i < 14; i++) {
    const seed = hash2(i, 7, state.route.seed);
    const cx = ((seed * 1800 - state.headingDeg * 3.2 - timeS * state.wind.speed * 1.4) % 1500 + 1500) % 1500 - 110;
    const cy = 36 + hash2(i, 13, state.route.seed) * 150;
    const w = 90 + seed * 150;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, w * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.4, cy + 8, w * 0.65, w * 0.19, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - w * 0.42, cy + 10, w * 0.55, w * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mountain ranges on the horizon, snow caps on the far ridge.
  for (const [base, amp, color, snow] of [[318, 120, '#5b7290', true], [336, 74, '#47684f', false]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= VIEW_W; x += 64) {
      const world = x + state.headingDeg * (snow ? 4.5 : 7);
      const peak = amp * (0.35 + 0.65 * Math.abs(Math.sin(world * 0.004 + state.route.seed)));
      ctx.lineTo(x, base - peak);
    }
    ctx.lineTo(VIEW_W, base);
    ctx.closePath(); ctx.fill();
    if (snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let x = 32; x <= VIEW_W; x += 128) {
        const world = x + state.headingDeg * 4.5;
        const peak = amp * (0.35 + 0.65 * Math.abs(Math.sin(world * 0.004 + state.route.seed)));
        if (peak > amp * 0.78) {
          ctx.beginPath();
          ctx.moveTo(x - 17, base - peak + 20);
          ctx.lineTo(x, base - peak);
          ctx.lineTo(x + 17, base - peak + 20);
          ctx.lineTo(x + 6, base - peak + 13);
          ctx.lineTo(x, base - peak + 19);
          ctx.lineTo(x - 7, base - peak + 12);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }
}

function drawTerrain(ctx, state, project) {
  const cell = 210;
  const range = 2600;
  const quads = [];
  const x0 = Math.floor((state.x - range) / cell), x1 = Math.floor((state.x + range) / cell);
  const y0 = Math.floor((state.y - range) / cell), y1 = Math.floor((state.y + range) / cell);
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const wx = gx * cell, wy = gy * cell;
      const corners = [
        project(wx, wy, 0), project(wx + cell, wy, 0),
        project(wx + cell, wy + cell, 0), project(wx, wy + cell, 0),
      ];
      if (corners.some((c) => !c)) continue;
      const forward = corners.reduce((sum, c) => sum + c.forward, 0) / 4;
      if (forward > 3400) continue;
      quads.push({ gx, gy, wx, wy, corners, forward });
    }
  }
  quads.sort((a, b) => b.forward - a.forward);
  for (const quad of quads) {
    const centreX = quad.wx + cell / 2, centreY = quad.wy + cell / 2;
    const riverDist = Math.abs(centreX - riverXAt(centreY, state.route.seed));
    let color;
    if (riverDist < 120) color = '#2f7fa8';
    else if (riverDist < 175) color = '#d9c98a';
    else color = FIELD_COLORS[Math.floor(hash2(quad.gx, quad.gy, state.route.seed) * FIELD_COLORS.length)];
    // Distance haze so far fields melt into the horizon light.
    ctx.globalAlpha = Math.max(0.55, 1 - quad.forward / 5200);
    ctx.fillStyle = color;
    ctx.beginPath();
    quad.corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#24351c';
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Tree clumps and hedgerows on some fields.
    if (riverDist >= 175 && hash2(quad.gx, quad.gy, 99) > 0.62 && quad.forward < 1900) {
      ctx.fillStyle = '#2e5d33';
      for (let t = 0; t < 5; t++) {
        const tx = quad.wx + hash2(quad.gx * 3 + t, quad.gy, 5) * cell;
        const ty = quad.wy + hash2(quad.gx, quad.gy * 3 + t, 6) * cell;
        const p = project(tx, ty, 0);
        if (!p) continue;
        const r = Math.max(2, 13 * p.scale);
        ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.7, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Towns beside both runways: little houses with lit windows and a water tower.
  for (const townY of [0, state.destination.y]) {
    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const bx = side * (170 + hash2(i, townY, 3) * 420);
      const by = townY - 260 + hash2(i, townY, 4) * 560;
      const base = project(bx, by, 0);
      if (!base || base.forward > 2600) continue;
      const w = Math.max(3, 34 * base.scale);
      const hgt = Math.max(4, (26 + hash2(i, townY, 8) * 42) * base.scale);
      ctx.fillStyle = ['#b8a88e', '#9c7b5e', '#c4b49a', '#8a6f57'][i % 4];
      ctx.fillRect(base.x - w / 2, base.y - hgt, w, hgt);
      ctx.fillStyle = '#6e4630';
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.62, base.y - hgt);
      ctx.lineTo(base.x, base.y - hgt - w * 0.34);
      ctx.lineTo(base.x + w * 0.62, base.y - hgt);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a3';
      ctx.fillRect(base.x - w * 0.22, base.y - hgt * 0.62, Math.max(2, w * 0.16), Math.max(2, hgt * 0.18));
      ctx.fillRect(base.x + w * 0.1, base.y - hgt * 0.4, Math.max(2, w * 0.16), Math.max(2, hgt * 0.18));
    }
  }
}

function drawRunway(ctx, state, project, centreY, label) {
  const corners = [
    project(-48, centreY - 235, 0), project(48, centreY - 235, 0),
    project(48, centreY + 235, 0), project(-48, centreY + 235, 0),
  ];
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = '#3a3f46';
  ctx.beginPath();
  corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f4f1e4'; ctx.lineWidth = 3; ctx.stroke();
  // Centreline dashes and threshold bars.
  ctx.fillStyle = '#f7f3df';
  for (let i = -4; i <= 4; i++) {
    const a = project(-3, centreY + i * 52 - 14, 0);
    const b = project(3, centreY + i * 52 + 14, 0);
    if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
  }
  for (const endY of [centreY - 215, centreY + 215]) {
    for (let i = -2; i <= 2; i++) {
      const p = project(i * 17, endY, 0);
      if (p) ctx.fillRect(p.x - 4 * p.scale, p.y - 3, Math.max(2, 8 * p.scale), 5);
    }
  }
  const labelAt = project(0, centreY + 300, 0);
  if (labelAt && labelAt.forward < 3000) {
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,22,34,0.72)';
    const w = ctx.measureText(label).width + 20;
    ctx.beginPath(); ctx.roundRect(labelAt.x - w / 2, labelAt.y - 15, w, 26, 7); ctx.fill();
    ctx.fillStyle = '#fff7dd';
    ctx.fillText(label, labelAt.x, labelAt.y + 4);
  }
}

function drawGates(ctx, state, project) {
  if (!state.mode.gatesRequired) return;
  const sorted = [...state.gates].sort((a, b) =>
    Math.hypot(b.x - state.x, b.y - state.y) - Math.hypot(a.x - state.x, a.y - state.y));
  for (const gate of sorted) {
    if (gate.index < state.nextGate) continue;
    const p = project(gate.x, gate.y, gate.alt);
    if (!p || p.forward > 3400) continue;
    const isNext = gate.index === state.nextGate;
    const r = Math.max(13, Math.min(230, gate.radius * p.scale));
    ctx.save();
    ctx.globalAlpha = isNext ? 1 : 0.42;
    ctx.strokeStyle = isNext ? '#ffb52e' : '#dfe9f2';
    ctx.lineWidth = Math.max(3, r * 0.075);
    ctx.shadowColor = isNext ? 'rgba(255,170,30,0.85)' : 'transparent';
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.84, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isNext ? '#fff3cf' : '#ffffff';
    ctx.lineWidth = Math.max(1.5, r * 0.028);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.9, r * 0.76, 0, 0, Math.PI * 2); ctx.stroke();
    // Ring lights around the hoop.
    ctx.fillStyle = isNext ? '#ffe08a' : '#cfe0ee';
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.84, Math.max(2, r * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    if (isNext) {
      const dist = Math.round(Math.hypot(gate.x - state.x, gate.y - state.y));
      const text = 'GATE ' + (gate.index + 1) + '/6 · ' + dist + ' m';
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(text).width + 24;
      ctx.fillStyle = 'rgba(30,20,4,0.78)';
      ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - r * 0.84 - 42, w, 30, 8); ctx.fill();
      ctx.fillStyle = '#ffd873';
      ctx.fillText(text, p.x, p.y - r * 0.84 - 21);
    }
    ctx.restore();
  }
}

export function drawPlane(ctx, state, bank, timeS) {
  const cx = VIEW_W / 2, cy = 492;
  const plane = state.plane;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  // Ground shadow far below, shrinking with altitude.
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = Math.max(0.08, 0.34 - state.alt / 900);
  ctx.fillStyle = '#10240f';
  ctx.beginPath(); ctx.ellipse(cx + 26, 668, 150 - Math.min(70, state.alt * 0.22), 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  // Wings with dihedral, aileron lines and navigation lights.
  for (const side of [-1, 1]) {
    ctx.fillStyle = plane.color;
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 196, -34);
    ctx.lineTo(side * 208, -14);
    ctx.lineTo(side * 30, 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = plane.trim;
    ctx.beginPath();
    ctx.moveTo(side * 150, -27);
    ctx.lineTo(side * 196, -34);
    ctx.lineTo(side * 208, -14);
    ctx.lineTo(side * 154, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,26,34,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 60, 8); ctx.lineTo(side * 168, -16); ctx.stroke();
    ctx.fillStyle = side < 0 ? '#ff3b30' : '#2ee66b';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(side * 204, -22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Tailplane and fin.
  ctx.fillStyle = plane.color;
  ctx.beginPath();
  ctx.moveTo(-72, 108); ctx.lineTo(72, 108); ctx.lineTo(58, 128); ctx.lineTo(-58, 128);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = plane.trim;
  ctx.beginPath();
  ctx.moveTo(-7, 62); ctx.lineTo(0, 18); ctx.lineTo(9, 62); ctx.lineTo(12, 124); ctx.lineTo(-12, 124);
  ctx.closePath(); ctx.fill();
  // Fuselage: a tapered body seen from behind and above.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, plane.trim);
  body.addColorStop(0.5, '#ffffff');
  body.addColorStop(1, plane.color);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -92, 36, -30, 28, 44);
  ctx.bezierCurveTo(22, 96, 12, 128, 0, 134);
  ctx.bezierCurveTo(-12, 128, -22, 96, -28, 44);
  ctx.bezierCurveTo(-36, -30, -30, -92, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,34,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Cockpit canopy with lit instruments inside.
  const glass = ctx.createLinearGradient(0, -86, 0, -8);
  glass.addColorStop(0, '#bfe6ff');
  glass.addColorStop(0.6, '#2c5f86');
  glass.addColorStop(1, '#173650');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -46, 21, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#12222f'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ['#ffd94d', '#2ee66b', '#ff8a3d'][i % 3];
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(-11 + (i % 3) * 11, -30 + Math.floor(i / 3) * 13, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-8, -64, 6, 18, 0.25, 0, Math.PI * 2); ctx.fill();
  // Propeller disc, blurred by thrust; still and visible in a tailwind glide.
  const propAlpha = 0.1 + state.thrustNow * 0.3;
  ctx.fillStyle = 'rgba(240,246,250,' + propAlpha + ')';
  ctx.beginPath(); ctx.ellipse(0, -122, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,44,0.75)'; ctx.lineWidth = 5;
  const bladeAngle = timeS * (4 + state.thrustNow * 46);
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(0, -122);
    ctx.lineTo(Math.cos(bladeAngle + off) * 72, -122 + Math.sin(bladeAngle + off) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = '#22282f';
  ctx.beginPath(); ctx.ellipse(0, -122, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  // Exhaust puffs only while the engine truly thrusts.
  if (state.thrustNow > 0.12) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 4; i++) {
      const t = (timeS * 2.4 + i * 0.25) % 1;
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.beginPath(); ctx.arc(16 + t * 22, 96 + t * 58, 5 + t * 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(9,24,38,0.78)';
  ctx.strokeStyle = 'rgba(160,205,240,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}

export function drawHud(ctx, state, extras) {
  // Rule banner across the top, clear of both instrument panels.
  ctx.fillStyle = 'rgba(24,16,4,0.85)';
  ctx.strokeStyle = '#ffb52e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(238, 16, 804, 46, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd873';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENGINE ONLY THRUSTS INTO THE HEADWIND — TACK LIKE A SAILBOAT', VIEW_W / 2, 46);

  // Left instruments: altitude, speed, heading, throttle and true thrust.
  panel(ctx, 16, 76, 238, 252);
  ctx.textAlign = 'left';
  const rows = [
    ['ALT', Math.round(state.alt) + ' m'],
    ['SPD', Math.round(state.speed * 3.6) + ' km/h'],
    ['HDG', String(Math.round(state.headingDeg)).padStart(3, '0') + '°'],
  ];
  rows.forEach(([label, value], i) => {
    const y = 122 + i * 58;
    ctx.fillStyle = '#8fc3e8';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(label, 34, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(value, 92, y + 2);
  });
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#8fc3e8';
  ctx.fillText('THROTTLE', 34, 306);
  ctx.fillText('THRUST', 140, 306);
  for (const [x, value, color] of [[34, state.throttle, '#ffd94d'], [140, state.thrustNow, '#2ee66b']]) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x, 312, 92, 10, 5); ctx.fill();
    ctx.fillStyle = color;
    if (value > 0.01) { ctx.beginPath(); ctx.roundRect(x, 312, 92 * Math.min(1, value), 10, 5); ctx.fill(); }
  }

  // Right wind panel: compass arrow, wind readout, thrust zone chip, gate progress.
  panel(ctx, 1026, 76, 238, 252);
  const cx = 1092, cy = 142;
  ctx.strokeStyle = 'rgba(160,205,240,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 50);
  // Arrow points where the wind blows TO, relative to the nose (up = ahead).
  const relWind = (state.wind.fromDeg + 180 - state.headingDeg) * DEG;
  const ax = cx + Math.sin(relWind) * 34, ay = cy - Math.cos(relWind) * 34;
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx - Math.sin(relWind) * 26, cy + Math.cos(relWind) * 26); ctx.lineTo(ax, ay); ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(relWind);
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 5); ctx.lineTo(-8, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Nose marker at the top of the compass.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(cx, cy - 44); ctx.lineTo(cx - 6, cy - 32); ctx.lineTo(cx + 6, cy - 32); ctx.closePath(); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('WIND FROM', 1150, 122);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(String(Math.round(state.wind.fromDeg)).padStart(3, '0') + '°', 1150, 150);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(Math.round(state.wind.speed * 3.6) + ' km/h', 1150, 174);
  const zoneColor = state.zoneNow === 'HEADWIND THRUST' ? '#1d7a3a'
    : state.zoneNow === 'TAILWIND GLIDE' ? '#a3271e' : '#9a6a12';
  ctx.fillStyle = zoneColor;
  ctx.beginPath(); ctx.roundRect(1042, 196, 206, 38, 9); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.zoneNow, 1145, 221);
  // Gate progress dots and the current target.
  const target = currentTarget(state);
  const targetDist = Math.round(Math.hypot(target.x - state.x, target.y - state.y));
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fc3e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(state.mode.gatesRequired ? 'GATES' : 'TARGET', 1042, 258);
  if (state.mode.gatesRequired) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i < state.nextGate ? '#2ee66b' : i === state.nextGate ? '#ffb52e' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(1112 + i * 24, 252, 8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(target.label + ' · ' + targetDist + ' m', 1042, 288);
  // Direction arrow to the target, relative to the nose.
  const bearing = Math.atan2(target.x - state.x, target.y - state.y);
  const relBearing = bearing - state.headingDeg * DEG;
  ctx.save();
  ctx.translate(1224, 282); ctx.rotate(relBearing);
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 7); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Bottom strips: controls on the left, score and wind-log tally on the right.
  panel(ctx, 16, 664, 470, 42);
  ctx.fillStyle = '#d7e9f7';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('←→ / A D steer · ↑↓ / W S pitch · Shift/Space throttle · M mute', 30, 690);
  panel(ctx, 884, 664, 380, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('SCORE ' + state.score + '   ·   WIND LOG ' + extras.logCount + ' flights', 902, 690);
  if (extras.message) {
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(extras.message).width + 36;
    ctx.fillStyle = 'rgba(9,24,38,0.85)';
    ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - w / 2, 596, w, 42, 10); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(extras.message, VIEW_W / 2, 625);
  }
}

export function drawFlightScene(ctx, state, bank, timeS, extras) {
  const project = makeProjector(state);
  drawSky(ctx, state, timeS);
  drawTerrain(ctx, state, project);
  drawRunway(ctx, state, project, 0, state.route.from.toUpperCase());
  drawRunway(ctx, state, project, state.destination.y, state.destination.name.toUpperCase() + ' RUNWAY');
  drawGates(ctx, state, project);
  // Wind streaks streaming past the canopy, faster in a gale.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  const relWind = (state.wind.fromDeg + 180 - state.headingDeg) * DEG;
  for (let i = 0; i < 22; i++) {
    const seed = hash2(i, Math.floor(timeS * 2), 31);
    const sx = 180 + hash2(i, 3, 17) * 920;
    const sy = 120 + seed * 430;
    const len = 16 + state.wind.speed * 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.sin(relWind) * len, sy - Math.cos(relWind) * len * 0.35 + len * 0.55);
    ctx.stroke();
  }
  drawPlane(ctx, state, bank, timeS);
  if (!extras.hideHud) drawHud(ctx, state, extras);
}
