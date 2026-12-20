// screens.js — title / mode-select and the landed-or-failed result screen.
// Both draw over the live flight scene and report clickable regions to main.js.

import { ROUTES, PLANES, MODES, inventoryCounts } from './routes-planes.js';
import { FEATS } from './feats-log.js';
import { VIEW_W } from './render-terrain.js';

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(8,22,36,' + (alpha || 0.86) + ')';
  ctx.strokeStyle = 'rgba(160,205,240,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}

function heading(ctx, text, x, y) {
  ctx.fillStyle = '#ffd873';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

export function drawTitleScreen(ctx, selection, log, ownedFeats) {
  const counts = inventoryCounts();
  const regions = [];
  ctx.fillStyle = 'rgba(5,14,24,0.45)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  // Title block with the rule and the counted inventory.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 10;
  ctx.fillText('TACKWIND SAILPLANE', VIEW_W / 2, 74);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd873';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('Your engine only thrusts into the headwind — tack like a sailboat', VIEW_W / 2, 106);
  ctx.fillStyle = '#e8f3fc';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(counts.routes + ' routes · ' + counts.gates + ' gates · ' + counts.planes + ' planes · '
    + FEATS.length + ' feats · ' + counts.modes + ' modes · wind log', VIEW_W / 2, 134);

  // Routes column.
  panel(ctx, 28, 154, 318, 452);
  heading(ctx, 'ROUTE  (↑↓)', 48, 184);
  ROUTES.forEach((route, i) => {
    const y = 214 + i * 38;
    if (i === selection.route) {
      ctx.fillStyle = 'rgba(255,181,46,0.24)';
      ctx.beginPath(); ctx.roundRect(40, y - 24, 294, 36, 8); ctx.fill();
    }
    ctx.fillStyle = i === selection.route ? '#ffe08a' : '#e8f3fc';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(route.name, 52, y);
    ctx.fillStyle = '#9fc6e4';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(route.from + ' → ' + route.to + ' · wind ' + route.windFromDeg + '°', 52, y + 15);
    regions.push({ x: 40, y: y - 24, w: 294, h: 36, action: 'route', index: i });
  });

  // Planes and modes column.
  panel(ctx, 366, 154, 368, 452);
  heading(ctx, 'PLANE  (←→)', 386, 184);
  PLANES.forEach((plane, i) => {
    const y = 214 + i * 38;
    if (i === selection.plane) {
      ctx.fillStyle = 'rgba(255,181,46,0.24)';
      ctx.beginPath(); ctx.roundRect(378, y - 24, 344, 36, 8); ctx.fill();
    }
    ctx.fillStyle = plane.color;
    ctx.beginPath(); ctx.roundRect(390, y - 15, 26, 14, 4); ctx.fill();
    ctx.fillStyle = i === selection.plane ? '#ffe08a' : '#e8f3fc';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(plane.name, 426, y);
    ctx.fillStyle = '#9fc6e4';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('top ' + Math.round(plane.topSpeed * 3.6) + ' km/h · stall ' + Math.round(plane.stallSpeed * 3.6)
      + ' km/h · glide ' + plane.glide.toFixed(2), 426, y + 15);
    regions.push({ x: 378, y: y - 24, w: 344, h: 36, action: 'plane', index: i });
  });
  heading(ctx, 'MODE  (Tab)', 386, 458);
  MODES.forEach((mode, i) => {
    const y = 484 + i * 38;
    if (i === selection.mode) {
      ctx.fillStyle = 'rgba(255,181,46,0.24)';
      ctx.beginPath(); ctx.roundRect(378, y - 24, 344, 36, 8); ctx.fill();
    }
    ctx.fillStyle = i === selection.mode ? '#ffe08a' : '#e8f3fc';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(mode.name, 390, y);
    ctx.fillStyle = '#9fc6e4';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText(mode.blurb, 390, y + 15);
    regions.push({ x: 378, y: y - 24, w: 344, h: 36, action: 'mode', index: i });
  });

  // How to fly, feats tally and the wind log.
  panel(ctx, 754, 154, 498, 452);
  heading(ctx, 'HOW THE WIND RULE WORKS', 774, 184);
  ctx.fillStyle = '#e8f3fc';
  ctx.font = '600 15.5px system-ui, sans-serif';
  const lines = [
    'Nose within 60° of the wind source: full thrust.',
    'Crosswind: partial thrust. Tailwind: engine dead,',
    'you glide and speed bleeds away. Zigzag (tack)',
    'into the wind to recharge, then glide downwind',
    'to the next gate. Land on the far runway.',
    '',
    'Steer ←→/AD · pitch ↑↓/WS · throttle Shift/Space',
    'Mouse drag steers too · M mute · Enter take off',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 774, 212 + i * 23));
  heading(ctx, 'FEATS  ' + ownedFeats.size + '/' + FEATS.length + ' EARNED', 774, 412);
  ctx.font = '600 14px system-ui, sans-serif';
  FEATS.slice(0, 6).forEach((feat, i) => {
    ctx.fillStyle = ownedFeats.has(feat.id) ? '#2ee66b' : '#7d97ad';
    ctx.fillText((ownedFeats.has(feat.id) ? '★ ' : '☆ ') + feat.name + ' — ' + feat.hint, 774, 436 + i * 20);
  });
  heading(ctx, 'WIND LOG', 774, 572);
  ctx.font = '600 14px system-ui, sans-serif';
  if (log.length === 0) {
    ctx.fillStyle = '#9fc6e4';
    ctx.fillText('No flights logged yet. Your wind story starts now.', 774, 596);
  } else {
    log.slice(0, 1).forEach((entry) => {
      ctx.fillStyle = '#e8f3fc';
      ctx.fillText(entry.route + ' · ' + entry.plane + ' · ' + entry.result
        + ' · score ' + entry.score, 774, 596);
    });
  }

  // Take-off button.
  ctx.fillStyle = '#1d7a3a';
  ctx.strokeStyle = '#2ee66b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(490, 626, 300, 56, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAKE OFF  (Enter)', VIEW_W / 2, 662);
  regions.push({ x: 490, y: 626, w: 300, h: 56, action: 'start', index: 0 });
  return regions;
}

export function drawResultScreen(ctx, state, feats, log, ownedFeats) {
  const regions = [];
  const landed = state.status === 'landed';
  ctx.fillStyle = 'rgba(5,14,24,0.5)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  panel(ctx, 240, 58, 800, 560, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = landed ? '#2ee66b' : '#ff7a5c';
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText(landed ? 'LANDED AT ' + state.destination.name.toUpperCase() : 'FLIGHT FAILED', VIEW_W / 2, 122);
  ctx.fillStyle = '#e8f3fc';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(landed
    ? state.route.name + ' complete in the ' + state.plane.name + ' · ' + state.mode.name
    : state.failReason, VIEW_W / 2, 152);
  ctx.fillStyle = '#ffd873';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('SCORE ' + state.score, VIEW_W / 2, 198);

  const stats = [
    ['Gates flown', state.stats.gatesFlown + '/6'],
    ['Flight time', Math.round(state.timeS) + ' s'],
    ['Headwind thrust', Math.round(state.stats.headwindTime) + ' s'],
    ['Tailwind glide', Math.round(state.stats.glideTime) + ' s'],
    ['Tacks across wind', String(state.stats.tacks)],
    ['Top speed', Math.round(state.stats.topSpeed * 3.6) + ' km/h'],
    ['Highest altitude', Math.round(state.stats.maxAlt) + ' m'],
    ['Ground track', (state.stats.distance / 1000).toFixed(1) + ' km'],
  ];
  stats.forEach(([label, value], i) => {
    const x = 300 + (i % 2) * 360;
    const y = 240 + Math.floor(i / 2) * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fc6e4';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(value, x + 190, y);
  });

  heading(ctx, 'FEATS EARNED THIS FLIGHT  (' + ownedFeats.size + '/' + FEATS.length + ' total)', 300, 424);
  ctx.font = '700 16px system-ui, sans-serif';
  if (feats.length === 0) {
    ctx.fillStyle = '#9fc6e4';
    ctx.fillText('None this time — the wind keeps its secrets.', 300, 452);
  } else {
    feats.slice(0, 8).forEach((feat, i) => {
      ctx.fillStyle = '#2ee66b';
      ctx.fillText('★ ' + feat.name, 300 + (i % 2) * 360, 450 + Math.floor(i / 2) * 24);
    });
  }

  heading(ctx, 'WIND LOG — LATEST FLIGHTS', 300, 548);
  ctx.font = '600 14.5px system-ui, sans-serif';
  log.slice(0, 2).forEach((entry, i) => {
    ctx.fillStyle = '#e8f3fc';
    ctx.fillText(entry.route + ' · ' + entry.mode + ' · ' + entry.result + ' · gates ' + entry.gates
      + '/6 · headwind ' + entry.headwindS + 's · glide ' + entry.glideS + 's · score ' + entry.score,
      300, 574 + i * 22);
  });

  const buttons = [
    ['NEXT ROUTE (N)', 'next', '#1d7a3a'],
    ['FLY AGAIN (R)', 'again', '#274b73'],
    ['TITLE (T)', 'title', '#4a4a55'],
  ];
  buttons.forEach(([label, action, color], i) => {
    const x = 300 + i * 238;
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, 622, 218, 48, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 109, 652);
    regions.push({ x, y: 622, w: 218, h: 48, action, index: 0 });
  });
  return regions;
}
