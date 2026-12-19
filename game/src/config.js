// config.js — every tunable number for Tailwind Archipelago in one place.
//
// Design decision: the simulation works in metres, metres/second and radians
// everywhere; knots / feet / feet-per-minute exist only at the HUD boundary.
// That keeps the flight model honest (turn rate really is g*tan(bank)/speed)
// while the instruments still read like the ones in a real mail plane.

export const VIEW = { width: 1280, height: 720 };

export const PLANE = {
  maxSpeed: 92,          // m/s, ~179 kt flat out
  cruiseSpeed: 62,
  stallSpeed: 24,        // below this the wing stops cooperating
  rotateSpeed: 30,       // liftoff speed on the runway
  maxBank: 1.05,         // radians, ~60 degrees
  maxPitch: 0.42,
  fuelCapacity: 100,     // percent; routes are tuned against this
  hullMax: 100,
};

// Three routes over the same archipelago. Later routes add rings, cargo pads
// and storm cells and start with less fuel, so the island strips (land to
// refuel and repair) go from optional to mandatory.
export const ROUTES = [
  {
    id: 1, name: 'Route 1 · First Post', rings: 5, cargo: 2, storms: 1,
    startFuel: 100, parTime: 300,
    blurb: 'Five rings, two village drops, one lazy storm. Learn the Kestrel.',
  },
  {
    id: 2, name: 'Route 2 · Volcano Run', rings: 7, cargo: 3, storms: 3,
    startFuel: 82, parTime: 360,
    blurb: 'Thread the caldera, dodge three storm cells, watch the gauge.',
  },
  {
    id: 3, name: 'Route 3 · Last Light', rings: 9, cargo: 4, storms: 5,
    startFuel: 68, parTime: 420,
    blurb: 'Nine rings at dusk with a thirsty tank. The strips are your friends.',
  },
];

// Golden-hour palette. The renderer fogs distant geometry toward `haze`, so
// the whole scene shares one atmosphere instead of popping at draw distance.
export const PALETTE = {
  skyTop: '#1d3a6e', skyMid: '#5d7fb8', skyLow: '#f2a65a', horizon: '#ffd9a0',
  haze: '#e8b98a', seaDeep: '#14506e', seaShallow: '#2e8aa8', seaGlint: '#ffd9a0',
  beach: '#eed9a4', grass: '#4d8f4a', grassDry: '#8aa653', forest: '#2e6338',
  rock: '#7a6a5e', lava: '#ff7a33', village: '#f4e3c2', roof: '#b5542f',
  storm: '#2c3242', stormEdge: '#4a5268', cloud: '#fff4e0', cloudShade: '#d9b8a6',
  ink: '#10182b', panel: '#17203a', amber: '#ffb84d', mint: '#7df0c0',
  ringNext: '#ffd23e', ringLater: '#57d7ff', ringDone: '#69e58a',
  danger: '#ff5d5d', paper: '#fff7e8',
};

export const SCORE = {
  ring: 1000, cargoMax: 1500, cargoRadius: 260,
  landingMax: 1200, hullPerPoint: 8, timeBonusPerSecond: 4,
};

export const KEYS_HELP = [
  ['← → / A D', 'bank'], ['↑ ↓', 'climb / descend'], ['W / S', 'throttle'],
  ['Space', 'drop cargo'], ['Mouse drag', 'steer'], ['V', 'chase / cockpit'],
  ['P', 'pause'], ['M', 'mute'], ['R', 'restart'], ['1 2 3', 'route'],
];
