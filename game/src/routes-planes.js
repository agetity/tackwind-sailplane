// routes-planes.js — the counted inventory: 10 named routes (6 gates each = 60 gates),
// 6 named planes with different stats, and 3 flight modes. Pure data, no DOM.

export const GATES_PER_ROUTE = 6;

// windFromDeg: compass direction the wind blows FROM on the first leg.
// windShiftDeg: how far the wind veers on each following leg (the tacking puzzle).
// offsets: lateral gate offsets in metres from the route spine (east positive).
export const ROUTES = [
  { id: 'harbor-run',    name: 'Harbor Run',      from: 'Port Sable',   to: 'Kestrel Field', windFromDeg: 350, windShiftDeg: 18,  windSpeed: 7,  offsets: [0, 260, -240, 300, -180, 0],   seed: 11 },
  { id: 'river-bend',    name: 'River Bend',      from: 'Alder Strip',  to: 'Moss Landing',  windFromDeg: 300, windShiftDeg: 24,  windSpeed: 8,  offsets: [-200, 320, -320, 200, -120, 0], seed: 23 },
  { id: 'wheat-belt',    name: 'Wheat Belt',      from: 'Grainport',    to: 'Silo Town',     windFromDeg: 40,  windShiftDeg: -22, windSpeed: 8,  offsets: [240, -280, 280, -240, 140, 0],  seed: 37 },
  { id: 'cinder-coast',  name: 'Cinder Coast',    from: 'Ash Bay',      to: 'Ember Point',   windFromDeg: 270, windShiftDeg: 26,  windSpeed: 9,  offsets: [0, 340, -160, -340, 220, 0],    seed: 41 },
  { id: 'pine-ridge',    name: 'Pine Ridge',      from: 'Fern Hollow',  to: 'Ridgewatch',    windFromDeg: 20,  windShiftDeg: 30,  windSpeed: 9,  offsets: [-300, 180, 340, -260, -140, 0], seed: 53 },
  { id: 'salt-flats',    name: 'Salt Flats',      from: 'Brine Field',  to: 'White Pan',     windFromDeg: 120, windShiftDeg: -28, windSpeed: 10, offsets: [300, -200, -340, 260, 120, 0],  seed: 67 },
  { id: 'orchard-loop',  name: 'Orchard Loop',    from: 'Cider Row',    to: 'Pearmarket',    windFromDeg: 330, windShiftDeg: -18, windSpeed: 7,  offsets: [-140, -340, 240, 340, -220, 0], seed: 71 },
  { id: 'basalt-gap',    name: 'Basalt Gap',      from: 'Columnar',     to: 'Gap Town',      windFromDeg: 80,  windShiftDeg: 24,  windSpeed: 11, offsets: [200, 360, -300, -200, 260, 0],  seed: 83 },
  { id: 'lagoon-hop',    name: 'Lagoon Hop',      from: 'Reedwater',    to: 'Shell Cay',     windFromDeg: 200, windShiftDeg: 26,  windSpeed: 10, offsets: [-260, 300, -180, 320, -300, 0], seed: 97 },
  { id: 'summit-mail',   name: 'Summit Mail',     from: 'Low Pasture',  to: 'Summit Post',   windFromDeg: 10,  windShiftDeg: 34,  windSpeed: 12, offsets: [320, -340, 160, -320, 200, 0],  seed: 103 },
];

export const PLANES = [
  { id: 'tern',    name: 'Ternwing Trainer', topSpeed: 58, thrust: 0.30, turnRate: 0.62, stallSpeed: 17, glide: 0.90, color: '#e8b13c', trim: '#274b73' },
  { id: 'kestrel', name: 'Kestrel Scout',    topSpeed: 66, thrust: 0.36, turnRate: 0.72, stallSpeed: 19, glide: 0.82, color: '#c8432b', trim: '#f2e3c6' },
  { id: 'albatross', name: 'Albatross Hauler', topSpeed: 62, thrust: 0.27, turnRate: 0.48, stallSpeed: 16, glide: 1.15, color: '#3f7d8c', trim: '#eef3f0' },
  { id: 'swift',   name: 'Swift Dart',       topSpeed: 78, thrust: 0.44, turnRate: 0.84, stallSpeed: 23, glide: 0.70, color: '#5b4a9e', trim: '#ffd94d' },
  { id: 'pelican', name: 'Pelican Seaplane', topSpeed: 55, thrust: 0.32, turnRate: 0.55, stallSpeed: 15, glide: 1.02, color: '#2e8b6e', trim: '#fdf6d8' },
  { id: 'condor',  name: 'Condor Ridgewing', topSpeed: 70, thrust: 0.33, turnRate: 0.58, stallSpeed: 18, glide: 1.30, color: '#8c5a2b', trim: '#2b2b33' },
];

export const MODES = [
  { id: 'route', name: 'Route Run',   blurb: 'All 6 gates in order, then land at the far runway.', windScale: 1.0, shifting: false, gatesRequired: true },
  { id: 'free',  name: 'Free Flight', blurb: 'No gates — ride the wind, land at either runway.',  windScale: 0.8, shifting: false, gatesRequired: false },
  { id: 'gale',  name: 'Gale Run',    blurb: 'Strong wind veers every 20 seconds. Gates required.',       windScale: 1.8, shifting: true,  gatesRequired: true },
];

export const LEG_METRES = 850;
export const GATE_ALTS = [150, 190, 130, 210, 160, 120];

// Deterministic gate positions for a route: spine runs north, gates offset sideways.
export function routeGates(route) {
  return route.offsets.map((offset, i) => ({
    index: i,
    x: offset,
    y: LEG_METRES * (i + 1),
    alt: GATE_ALTS[i],
    radius: 140,
  }));
}

export function routeDestination(route) {
  return { x: 0, y: LEG_METRES * (GATES_PER_ROUTE + 1), name: route.to };
}

export function inventoryCounts() {
  return {
    routes: ROUTES.length,
    gates: ROUTES.reduce((sum, route) => sum + routeGates(route).length, 0),
    planes: PLANES.length,
    modes: MODES.length,
  };
}
