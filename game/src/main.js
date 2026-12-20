// main.js — game shell: state machine (title, flying, result), keyboard and mouse
// input, engine/gate sounds, and deterministic screenshot scenes (?shot=cover etc.).

import { ROUTES, PLANES, MODES } from './routes-planes.js';
import { createFlight, stepFlight, tackingAutopilot, windZone } from './wind-engine.js';
import { earnedFeats, loadWindLog, loadOwnedFeats, recordFlight } from './feats-log.js';
import { drawFlightScene, VIEW_W, VIEW_H } from './render-terrain.js';
import { drawTitleScreen, drawResultScreen } from './screens.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');
const storage = (() => { try { return window.localStorage; } catch { return null; } })();

const selection = { route: 0, plane: 1, mode: 0 };
let screen = 'title';
let flight = null;
let regions = [];
let message = '';
let messageUntil = 0;
let bank = 0;
let muted = false;
let resultFeats = [];
let windLog = loadWindLog(storage);
let ownedFeats = loadOwnedFeats(storage);
const keys = new Set();
let dragSteer = null;
let throttle = 0;

function announce(text) { if (statusEl) statusEl.textContent = text; }

function startFlight() {
  flight = createFlight(ROUTES[selection.route], PLANES[selection.plane], MODES[selection.mode]);
  throttle = 0;
  screen = 'flying';
  message = 'Throttle up (Shift) — nose into the wind to take off';
  messageUntil = performance.now() + 4200;
  announce('Takeoff roll on ' + flight.route.name + '. Wind from ' + Math.round(flight.wind.fromDeg) + ' degrees.');
}

function finishFlight() {
  resultFeats = earnedFeats(flight);
  const recorded = recordFlight(storage, flight, resultFeats);
  windLog = recorded.log;
  ownedFeats = recorded.ownedFeats;
  screen = 'result';
  announce(flight.status === 'landed' ? 'Landed. Score ' + flight.score : 'Flight failed. ' + flight.failReason);
  playTone(flight.status === 'landed' ? 660 : 180, 0.35, 'triangle');
}

// --- Sound: a small WebAudio engine hum, gate chime and touchdown thud. ---
let audio = null;
let engineOsc = null;
let engineGain = null;
function ensureAudio() {
  if (audio || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audio.createOscillator();
    engineGain = audio.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineGain.gain.value = 0;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineOsc.connect(filter).connect(engineGain).connect(audio.destination);
    engineOsc.start();
  } catch { audio = null; }
}
function playTone(freq, seconds, type) {
  if (!audio || muted) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.16, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + seconds);
}

// --- Input ---
window.addEventListener('keydown', (event) => {
  ensureAudio();
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) event.preventDefault();
  keys.add(key);
  if (key === 'm') { muted = !muted; if (engineGain) engineGain.gain.value = 0; }
  if (screen === 'title') {
    if (key === 'arrowup') selection.route = (selection.route + ROUTES.length - 1) % ROUTES.length;
    if (key === 'arrowdown') selection.route = (selection.route + 1) % ROUTES.length;
    if (key === 'arrowleft') selection.plane = (selection.plane + PLANES.length - 1) % PLANES.length;
    if (key === 'arrowright') selection.plane = (selection.plane + 1) % PLANES.length;
    if (key === 'tab') selection.mode = (selection.mode + 1) % MODES.length;
    if (key === 'enter' || key === ' ') startFlight();
  } else if (screen === 'result') {
    if (key === 'n') { selection.route = (selection.route + 1) % ROUTES.length; startFlight(); }
    if (key === 'r') startFlight();
    if (key === 't') screen = 'title';
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW_W,
    y: (event.clientY - rect.top) / rect.height * VIEW_H,
  };
}
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  const point = canvasPoint(event);
  const hit = regions.find((r) => point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h);
  if (hit) {
    if (hit.action === 'route') selection.route = hit.index;
    else if (hit.action === 'plane') selection.plane = hit.index;
    else if (hit.action === 'mode') selection.mode = hit.index;
    else if (hit.action === 'start') startFlight();
    else if (hit.action === 'next') { selection.route = (selection.route + 1) % ROUTES.length; startFlight(); }
    else if (hit.action === 'again') startFlight();
    else if (hit.action === 'title') screen = 'title';
    return;
  }
  dragSteer = point;
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragSteer || screen !== 'flying') return;
  const point = canvasPoint(event);
  dragSteer.turn = Math.max(-1, Math.min(1, (point.x - dragSteer.x) / 130));
  dragSteer.pitch = Math.max(-1, Math.min(1, (dragSteer.y - point.y) / 110));
});
window.addEventListener('pointerup', () => { dragSteer = null; });

function readInput(dt) {
  let turn = 0, pitch = 0;
  if (keys.has('arrowleft') || keys.has('a')) turn -= 1;
  if (keys.has('arrowright') || keys.has('d')) turn += 1;
  if (keys.has('arrowup') || keys.has('w')) pitch += 1;
  if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
  if (dragSteer && dragSteer.turn !== undefined) { turn = dragSteer.turn; pitch = dragSteer.pitch; }
  if (keys.has('shift') || keys.has(' ')) throttle = Math.min(1, throttle + dt * 0.9);
  if (keys.has('c') || keys.has('control')) throttle = Math.max(0, throttle - dt * 0.9);
  return { turn, pitch, throttle };
}

// --- Deterministic screenshot scenes, staged from real simulation states. ---
function stageShotScene(name) {
  if (name === 'cover' || name === 'gale') {
    const gale = name === 'gale';
    selection.route = gale ? 7 : 0;
    selection.plane = 1;
    selection.mode = gale ? 2 : 0;
    flight = createFlight(ROUTES[selection.route], PLANES[selection.plane], MODES[selection.mode]);
    flight.x = gale ? -300 : -36; flight.y = gale ? 4460 : 4610; flight.alt = 152;
    flight.headingDeg = gale ? 40 : 9;
    flight.speed = gale ? 39 : 52;
    flight.throttle = 1;
    flight.airborne = true;
    flight.nextGate = 5;
    flight.stats.gatesFlown = 5;
    flight.score = 5000;
    flight.timeS = 168;
    flight.wind = gale ? { fromDeg: 338, speed: 19.8 } : { fromDeg: 14, speed: 8.6 };
    flight.zoneNow = windZone(flight.headingDeg, flight.wind.fromDeg);
    flight.thrustNow = gale ? 0.18 : 0.97;
    flight.climbRate = 2;
    screen = 'flying';
    message = gale ? 'GALE VEERING — TACK INTO THE NEW WIND' : 'GATE 6 AHEAD — RUNWAY BEYOND';
    messageUntil = performance.now() + 60000;
    bank = gale ? -0.16 : 0.07;
    return true;
  }
  if (name === 'title' || name === 'result') {
    // Fly a real route with the tacking autopilot, fast-forwarded, so the wind log
    // and feats on these screens come from an actual finished flight.
    selection.route = 0; selection.plane = 1; selection.mode = 0;
    flight = createFlight(ROUTES[0], PLANES[1], MODES[0]);
    let guard = 0;
    while (flight.status === 'flying' && guard++ < 12000) stepFlight(flight, tackingAutopilot(flight), 0.1);
    resultFeats = earnedFeats(flight);
    const memory = { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = v; } };
    const recorded = recordFlight(memory, flight, resultFeats);
    windLog = recorded.log;
    ownedFeats = recorded.ownedFeats;
    screen = name === 'title' ? 'title' : 'result';
    return true;
  }
  return false;
}

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const staged = shotMode ? stageShotScene(shotMode) : false;
if (!staged) {
  flight = createFlight(ROUTES[selection.route], PLANES[selection.plane], MODES[selection.mode]);
  flight.x = -20; flight.y = 900; flight.alt = 165; flight.headingDeg = 6;
  flight.speed = 48; flight.throttle = 1; flight.airborne = true; flight.thrustNow = 0.9;
  flight.wind = { fromDeg: 350, speed: 7 };
  flight.zoneNow = windZone(flight.headingDeg, flight.wind.fromDeg);
}

let lastTime = performance.now();
let lastGate = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (screen === 'flying' && !staged) {
    const input = readInput(dt);
    bank += ((input.turn * -0.42) - bank) * Math.min(1, dt * 5);
    stepFlight(flight, input, dt);
    if (flight.stats.gatesFlown > lastGate) {
      lastGate = flight.stats.gatesFlown;
      message = 'GATE ' + lastGate + '/6 — WIND VEERS, CHECK THE ARROW';
      messageUntil = now + 2600;
      playTone(880, 0.22, 'sine');
    }
    if (flight.status !== 'flying') finishFlight();
    if (engineOsc && !muted) {
      engineOsc.frequency.value = 48 + flight.thrustNow * 95;
      engineGain.gain.value = screen === 'flying' ? 0.015 + flight.thrustNow * 0.05 : 0;
    }
  }
  const extras = {
    logCount: windLog.length,
    message: now < messageUntil ? message : '',
    hideHud: screen !== 'flying',
  };
  drawFlightScene(ctx, flight, bank, staged ? 12.4 : now / 1000, extras);
  regions = [];
  if (screen === 'title') regions = drawTitleScreen(ctx, selection, windLog, ownedFeats);
  else if (screen === 'result') regions = drawResultScreen(ctx, flight, resultFeats, windLog, ownedFeats);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('Tackwind Sailplane. Choose a route, plane and mode, then press Enter to take off.');
