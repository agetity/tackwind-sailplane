// wind-engine.js — pure flight simulation, no DOM. The one rule of Tackwind Sailplane:
// the engine only thrusts when the nose points into the wind. Headwind (within 60 degrees
// of where the wind comes from) gives strong thrust, a crosswind gives partial thrust,
// and a tailwind gives exactly zero — the plane glides and its speed bleeds away, so the
// pilot must tack in zigzags like a sailboat to reach a gate that lies downwind.

import { routeGates, routeDestination, LEG_METRES } from './routes-planes.js';

export const HEADWIND_FULL_DEG = 60;   // inside this cone the engine pulls hard
export const THRUST_CUTOFF_DEG = 120;  // beyond this the engine produces nothing
export const TIME_LIMIT_S = 720;

const DEG = Math.PI / 180;

export function angleDiffDeg(a, b) {
  let d = Math.abs(((a - b) % 360 + 360) % 360);
  return d > 180 ? 360 - d : d;
}

// Thrust factor 0..1 for a nose heading against a wind coming FROM windFromDeg.
// 0 deg off the wind: 1. 60 deg: 0.65. 90 deg (pure crosswind): 0.325. 120+ deg: 0.
export function thrustFactor(headingDeg, windFromDeg) {
  const off = angleDiffDeg(headingDeg, windFromDeg);
  if (off <= HEADWIND_FULL_DEG) return 1 - 0.35 * (off / HEADWIND_FULL_DEG);
  if (off >= THRUST_CUTOFF_DEG) return 0;
  return 0.65 * (THRUST_CUTOFF_DEG - off) / (THRUST_CUTOFF_DEG - HEADWIND_FULL_DEG);
}

export function windZone(headingDeg, windFromDeg) {
  const off = angleDiffDeg(headingDeg, windFromDeg);
  if (off <= HEADWIND_FULL_DEG) return 'HEADWIND THRUST';
  if (off >= THRUST_CUTOFF_DEG) return 'TAILWIND GLIDE';
  return 'CROSSWIND';
}

// Wind for the current leg: each gate leg veers the wind by the route's shift.
// Gale mode also veers the wind with time, one swing every 20 seconds.
export function windAt(route, mode, leg, timeS) {
  let fromDeg = route.windFromDeg + route.windShiftDeg * leg;
  if (mode.shifting) fromDeg += 55 * Math.sin(timeS * Math.PI / 20);
  const speed = route.windSpeed * mode.windScale * (1 + 0.12 * Math.sin(leg * 1.7 + route.seed));
  return { fromDeg: ((fromDeg % 360) + 360) % 360, speed };
}

export function createFlight(route, plane, mode) {
  return {
    route, plane, mode,
    x: 0, y: -260, alt: 0, headingDeg: 0, speed: 0, climbRate: 0,
    throttle: 0, airborne: false, timeS: 0,
    gates: routeGates(route), nextGate: 0,
    destination: routeDestination(route),
    status: 'flying', failReason: '', score: 0,
    wind: windAt(route, mode, 0, 0), thrustNow: 0, zoneNow: 'HEADWIND THRUST',
    stats: {
      maxAlt: 0, topSpeed: 0, distance: 0, headwindTime: 0, glideTime: 0,
      crosswindTime: 0, tacks: 0, gatesFlown: 0, stallTime: 0,
      landSpeed: 0, minAirborneSpeed: 999, windShifts: 0,
    },
    lastTackSide: 0, lastWindFrom: windAt(route, mode, 0, 0).fromDeg,
  };
}

function headingVector(headingDeg) {
  const r = headingDeg * DEG;
  return { x: Math.sin(r), y: Math.cos(r) }; // 0 deg = north (+y), clockwise
}

function onRunway(state, cx, cy) {
  return Math.abs(state.x - cx) < 95 && Math.abs(state.y - cy) < 230;
}

// One simulation step. input: { turn: -1..1, pitch: -1..1, throttle: 0..1 }
export function stepFlight(state, input, dt) {
  if (state.status !== 'flying') return state;
  const plane = state.plane;
  state.timeS += dt;
  state.throttle = Math.max(0, Math.min(1, input.throttle));

  const leg = state.mode.gatesRequired ? Math.min(state.nextGate, 5)
    : Math.min(5, Math.floor(state.stats.distance / 1300));
  state.wind = windAt(state.route, state.mode, leg, state.timeS);
  if (angleDiffDeg(state.wind.fromDeg, state.lastWindFrom) > 25) {
    state.stats.windShifts += 1;
    state.lastWindFrom = state.wind.fromDeg;
  }

  // Steering: turn rate fades at very low speed, like a real rudder.
  const rudder = Math.min(1, state.speed / 22 + 0.15);
  state.headingDeg = ((state.headingDeg + input.turn * plane.turnRate / DEG * rudder * dt) % 360 + 360) % 360;

  // THE RULE: thrust exists only into the wind.
  const factor = thrustFactor(state.headingDeg, state.wind.fromDeg);
  state.thrustNow = state.throttle * factor;
  state.zoneNow = windZone(state.headingDeg, state.wind.fromDeg);
  // Equilibrium speed: full top speed head-on, about 45% in a pure crosswind, and in a
  // tailwind (thrustNow exactly 0) speed bleeds toward a slow, stalling glide.
  const poweredSpeed = state.throttle > 0
    ? plane.topSpeed * (0.30 + 0.70 * state.thrustNow / Math.max(state.throttle, 0.001)) * Math.min(1, state.throttle * 1.6)
    : 0;
  const response = plane.thrust * (state.thrustNow > 0 ? 1 : 0.34 / plane.glide);
  state.speed += (poweredSpeed - state.speed) * Math.min(1, response * dt);
  state.speed -= input.pitch * 3.2 * dt; // climbing bleeds speed, diving gains it
  state.speed = Math.max(0, Math.min(plane.topSpeed * 1.25, state.speed));

  // Vertical: pitch commands climb, a stall forces a sink.
  const stalled = state.airborne && state.speed < plane.stallSpeed;
  if (stalled) state.stats.stallTime += dt;
  let climb = input.pitch * 13 * Math.min(1, state.speed / 30);
  if (stalled) climb = -7;
  if (!state.airborne) climb = (input.pitch > 0.15 && state.speed > plane.stallSpeed * 0.92) ? 9 : 0;
  state.climbRate = climb;
  state.alt += climb * dt;
  if (state.alt > 420) { state.alt = 420; state.climbRate = Math.min(0, state.climbRate); }
  if (state.alt > 10) state.airborne = true;

  // Ground track: air velocity plus the wind pushing the plane downwind.
  const nose = headingVector(state.headingDeg);
  const windToward = headingVector(state.wind.fromDeg + 180);
  const windPush = state.airborne ? state.wind.speed : state.wind.speed * 0.15;
  const vx = nose.x * state.speed + windToward.x * windPush;
  const vy = nose.y * state.speed + windToward.y * windPush;
  state.x += vx * dt;
  state.y += vy * dt;
  state.stats.distance += Math.hypot(vx, vy) * dt;

  // Bookkeeping for score, feats and the wind log.
  if (state.airborne) {
    if (state.zoneNow === 'HEADWIND THRUST') state.stats.headwindTime += dt;
    else if (state.zoneNow === 'TAILWIND GLIDE') state.stats.glideTime += dt;
    else state.stats.crosswindTime += dt;
    state.stats.minAirborneSpeed = Math.min(state.stats.minAirborneSpeed, state.speed);
    const side = Math.sign(((state.headingDeg - state.wind.fromDeg + 540) % 360) - 180) || 1;
  if (state.lastTackSide !== 0 && side !== state.lastTackSide && factor > 0.3) {
        state.stats.tacks += 1;
        state.score += 25; // tack bonus: working the wind pays, drifting downwind does not
    }
    state.lastTackSide = side;
  }
  state.stats.maxAlt = Math.max(state.stats.maxAlt, state.alt);
  state.stats.topSpeed = Math.max(state.stats.topSpeed, state.speed);

  // Gates, in order. Generous ring: horizontal radius and an altitude band.
  if (state.mode.gatesRequired && state.nextGate < state.gates.length) {
    const gate = state.gates[state.nextGate];
    const dist = Math.hypot(state.x - gate.x, state.y - gate.y);
    if (dist < gate.radius && Math.abs(state.alt - gate.alt) < 115) {
      state.nextGate += 1;
      state.stats.gatesFlown += 1;
      state.score += 1000;
    }
  }

  // Touchdown, crash, timeout: every flight terminates.
  if (state.airborne && state.alt <= 0) {
    state.alt = 0;
    const atDest = onRunway(state, state.destination.x, state.destination.y);
    const atHome = onRunway(state, 0, 0);
    const gatesDone = !state.mode.gatesRequired || state.nextGate >= state.gates.length;
    if ((atDest && gatesDone) || (!state.mode.gatesRequired && atHome)) {
      if (state.speed <= 48) {
        state.status = 'landed';
        state.stats.landSpeed = state.speed;
        state.score += 1500 + Math.max(0, Math.round((TIME_LIMIT_S - state.timeS) * 2));
        state.score += Math.round(state.stats.headwindTime * 5);
      } else {
        state.status = 'failed';
        state.failReason = 'Touched down too fast at ' + Math.round(state.speed * 3.6) + ' km/h and overran the runway.';
      }
    } else if (atDest && !gatesDone) {
      state.status = 'failed';
      state.failReason = 'Landed at ' + state.destination.name + ' with gates still unflown.';
    } else {
      state.status = 'failed';
      state.failReason = stalled ? 'Stalled in a tailwind glide and put down in the fields.'
        : 'Put down off the runway, short of ' + state.destination.name + '.';
    }
  }
  if (state.status === 'flying' && !state.airborne && state.timeS > 75) {
    state.status = 'failed';
    state.failReason = 'Never left the ground: point the nose into the wind so the engine can pull.';
  }
  if (state.status === 'flying' && state.timeS >= TIME_LIMIT_S) {
    state.status = 'failed';
    state.failReason = 'Out of daylight: the route was not finished in ' + TIME_LIMIT_S + ' seconds.';
  }
  return state;
}

export function currentTarget(state) {
  if (state.mode.gatesRequired && state.nextGate < state.gates.length) {
    const gate = state.gates[state.nextGate];
    return { x: gate.x, y: gate.y, alt: gate.alt, label: 'GATE ' + (state.nextGate + 1) + '/6', isGate: true };
  }
  return { x: state.destination.x, y: state.destination.y, alt: 0, label: state.destination.name.toUpperCase(), isGate: false };
}

// A tacking autopilot: proves every route/plane/mode can be finished, and doubles as
// the demo pilot. When the direct line to the target gives no thrust, it sails zigzag
// legs at 50 degrees to the wind, choosing the side that still makes progress.
export function tackingAutopilot(state) {
  const target = currentTarget(state);
  const dx = target.x - state.x;
  const dy = target.y - state.y;
  const dist = Math.hypot(dx, dy);
  // Aim at a lookahead point on the leg line, so tacking legs flip sides naturally
  // as the plane crosses the line instead of sailing away on one board forever.
  const prevPoint = state.nextGate > 0 && state.mode.gatesRequired
    ? state.gates[state.nextGate - 1] : { x: 0, y: 0 };
  const legX = target.x - prevPoint.x, legY = target.y - prevPoint.y;
  const legLen = Math.hypot(legX, legY) || 1;
  const along = ((state.x - prevPoint.x) * legX + (state.y - prevPoint.y) * legY) / legLen;
  const aimAlong = Math.max(0, Math.min(legLen, along + 650));
  const aimX = prevPoint.x + legX / legLen * aimAlong;
  const aimY = prevPoint.y + legY / legLen * aimAlong;
  const aimDx = aimX - state.x, aimDy = aimY - state.y;
  const directDeg = ((Math.atan2(aimDx, aimDy) / DEG) + 360) % 360;

  let desiredDeg = directDeg;
  if (state.airborne && thrustFactor(directDeg, state.wind.fromDeg) < 0.38 && dist > 700) {
    const left = state.wind.fromDeg - 42;
    const right = state.wind.fromDeg + 42;
    const aimDist = Math.hypot(aimDx, aimDy) || 1;
    const progress = (deg) => {
      const v = headingVector(deg);
      return (v.x * aimDx + v.y * aimDy) / aimDist;
    };
    if (Math.max(progress(left), progress(right)) < 0.08) {
      // Target lies downwind: glide toward it while speed lasts, then turn back
      // into the wind to recharge thrust, and glide again. The sailplane porpoise.
      if (state.speed < state.plane.stallSpeed + 16) {
        desiredDeg = ((progress(left) > progress(right) ? left : right) % 360 + 360) % 360;
      }
    } else {
      // Cross-track error from the leg line (previous gate or start, to target).
      const prev = state.nextGate > 0 && state.mode.gatesRequired
        ? state.gates[state.nextGate - 1] : { x: 0, y: 0 };
      const legX = target.x - prev.x, legY = target.y - prev.y;
      const legLen = Math.hypot(legX, legY) || 1;
      const crossTrack = Math.abs((state.x - prev.x) * legY - (state.y - prev.y) * legX) / legLen;
      const currentSide = Math.sign(((state.headingDeg - state.wind.fromDeg + 540) % 360) - 180) || 1;
      let side = currentSide;
      if (crossTrack > 380) side = progress(left) > progress(right) ? -1 : 1;
      desiredDeg = ((state.wind.fromDeg + side * 42) % 360 + 360) % 360;
      if (progress(desiredDeg) < -0.1) desiredDeg = ((state.wind.fromDeg - side * 42) % 360 + 360) % 360;
    }
  }

  if (!target.isGate && state.airborne && dist < 1100) {
    const lineUpX = target.x, lineUpY = target.y - 520;
    const useLineUp = Math.abs(state.x - target.x) > 70 && state.y < target.y - 150;
    const aimFinalX = useLineUp ? lineUpX : target.x;
    const aimFinalY = useLineUp ? lineUpY : target.y;
    desiredDeg = ((Math.atan2(aimFinalX - state.x, aimFinalY - state.y) / DEG) + 360) % 360;
    const windTowardDeg = (state.wind.fromDeg + 180) * DEG;
    const crossWind = Math.sin(windTowardDeg - desiredDeg * DEG) * state.wind.speed;
    desiredDeg -= Math.atan2(crossWind, Math.max(state.speed, 18)) / DEG;
    desiredDeg = ((desiredDeg % 360) + 360) % 360;
  }
  if (!state.airborne) desiredDeg = state.wind.fromDeg; // take off into the wind
  let turnErr = ((desiredDeg - state.headingDeg + 540) % 360) - 180;
  const turn = Math.max(-1, Math.min(1, turnErr / 28));

  let targetAlt = target.isGate ? target.alt : Math.max(0, Math.min(160, dist * 0.2));
  if (!state.airborne) targetAlt = 60;
  const altErr = targetAlt - state.alt;
  let pitch = Math.max(-1, Math.min(1, altErr / 30));
  if (state.speed < state.plane.stallSpeed + 9 && state.airborne && state.alt > 30) pitch = Math.min(pitch, -0.65);

  let throttle = 1;
  const wantSpeed = dist < 380 ? 34 : state.plane.topSpeed * 0.95;
  const factorNow = thrustFactor(state.headingDeg, state.wind.fromDeg);
  if (factorNow > 0.5 && state.speed > wantSpeed + 6) throttle = 0.3;
  else if (factorNow > 0.5 && state.speed > wantSpeed) throttle = 0.6;
  if (!target.isGate && dist < 520 && state.alt < 70 && state.speed > 42) throttle = 0.35;
  if (!state.airborne) { throttle = 1; pitch = state.speed > state.plane.stallSpeed ? 0.5 : 0; }
  else if (state.alt < 30 && state.stats.gatesFlown === 0 && state.timeS < 30) pitch = Math.max(pitch, 0.4);
  // Commit to the touchdown once over the destination field.
  if (!target.isGate && state.airborne && dist < 320 && state.alt < 65 && Math.abs(state.x - target.x) < 88) { pitch = -0.55; throttle = 0.15; }
  return { turn, pitch, throttle };
}

export { LEG_METRES };
