// feats-log.js — 18 earnable feats judged from a finished flight's stats, plus the
// persistent wind log (every finished flight is recorded with its wind story).

export const FEATS = [
  { id: 'first-landing', name: 'First Landing',    hint: 'Land at the destination runway',        test: (s) => s.status === 'landed' },
  { id: 'all-gates',     name: 'Six Ring Circus',  hint: 'Fly all 6 gates in one route',          test: (s) => s.stats.gatesFlown >= 6 },
  { id: 'headwind-60',   name: 'Into the Teeth',   hint: '60s of headwind thrust in one flight',  test: (s) => s.stats.headwindTime >= 60 },
  { id: 'headwind-120',  name: 'Windward Soul',    hint: '120s of headwind thrust in one flight', test: (s) => s.stats.headwindTime >= 120 },
  { id: 'glide-30',      name: 'Silent Glide',     hint: '30s of tailwind glide, engine dead',    test: (s) => s.stats.glideTime >= 30 },
  { id: 'glide-60',      name: 'Dead-Stick Poet',  hint: '60s of tailwind glide, engine dead',    test: (s) => s.stats.glideTime >= 60 },
  { id: 'tacks-4',       name: 'Zigzag Sailor',    hint: 'Tack across the wind 4 times',          test: (s) => s.stats.tacks >= 4 },
  { id: 'tacks-10',      name: 'Tacking Master',   hint: 'Tack across the wind 10 times',         test: (s) => s.stats.tacks >= 10 },
  { id: 'high-300',      name: 'Thin Air',         hint: 'Climb above 300 m',                     test: (s) => s.stats.maxAlt >= 300 },
  { id: 'fast-65',       name: 'Gale Rider',       hint: 'Reach 65 m/s airspeed',                 test: (s) => s.stats.topSpeed >= 65 },
  { id: 'slow-touch',    name: 'Feather Touch',    hint: 'Land at 25 m/s or slower',              test: (s) => s.status === 'landed' && s.stats.landSpeed <= 25 },
  { id: 'no-stall',      name: 'Never Stalled',    hint: 'Land without ever stalling',            test: (s) => s.status === 'landed' && s.stats.stallTime === 0 },
  { id: 'stall-save',    name: 'Stall Survivor',   hint: 'Stall, recover, and still land',        test: (s) => s.status === 'landed' && s.stats.stallTime > 0.5 },
  { id: 'cross-45',      name: 'Crosswind Crab',   hint: '45s crabbing in a crosswind',           test: (s) => s.stats.crosswindTime >= 45 },
  { id: 'distance-8k',   name: 'Long Haul',        hint: 'Cover 8 km of ground track',            test: (s) => s.stats.distance >= 8000 },
  { id: 'quick-180',     name: 'Tailwind Express', hint: 'Land within 180 seconds',               test: (s) => s.status === 'landed' && s.timeS <= 180 },
  { id: 'gale-land',     name: 'Storm Lantern',    hint: 'Land a Gale Run route',                 test: (s) => s.status === 'landed' && s.mode.id === 'gale' },
  { id: 'wind-shifts',   name: 'Veering Wind',     hint: 'Ride through 3 wind shifts and land',   test: (s) => s.status === 'landed' && s.stats.windShifts >= 3 },
];

export function earnedFeats(state) {
  return FEATS.filter((feat) => {
    try { return feat.test(state); } catch { return false; }
  });
}

const LOG_KEY = 'tackwind-sailplane-wind-log-v1';
const FEAT_KEY = 'tackwind-sailplane-feats-v1';

function readJson(storage, key, fallback) {
  try {
    const raw = storage && storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

function writeJson(storage, key, value) {
  try { if (storage) storage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

// The wind log: one line per finished flight, newest first, kept across sessions.
export function loadWindLog(storage) {
  const log = readJson(storage, LOG_KEY, []);
  return Array.isArray(log) ? log : [];
}

export function recordFlight(storage, state, feats) {
  const entry = {
    route: state.route.name,
    plane: state.plane.name,
    mode: state.mode.name,
    result: state.status,
    score: state.score,
    gates: state.stats.gatesFlown,
    headwindS: Math.round(state.stats.headwindTime),
    glideS: Math.round(state.stats.glideTime),
    tacks: state.stats.tacks,
    windFrom: Math.round(state.wind.fromDeg),
    windSpeed: Math.round(state.wind.speed * 3.6),
    feats: feats.map((f) => f.name),
  };
  const log = [entry, ...loadWindLog(storage)].slice(0, 12);
  writeJson(storage, LOG_KEY, log);
  const owned = new Set(readJson(storage, FEAT_KEY, []));
  for (const feat of feats) owned.add(feat.id);
  writeJson(storage, FEAT_KEY, [...owned]);
  return { log, ownedFeats: owned };
}

export function loadOwnedFeats(storage) {
  return new Set(readJson(storage, FEAT_KEY, []));
}
