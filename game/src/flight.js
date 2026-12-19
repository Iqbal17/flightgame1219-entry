// flight.js — the Kestrel's flight model and the route rules.
//
// A deliberately honest arcade model: bank really turns you (rate =
// g*tan(bank)/speed), pitch trades speed for height, the wing stalls below
// 24 m/s, storms shake the airframe and eat hull, and fuel is a budget you
// refill by landing on island strips. Everything is a pure function of
// (state, input, dt) plus the seeded world, so a shot scene can stage any
// moment by writing the state directly.

import { PLANE, SCORE } from './config.js';
import { buildWorld, terrainHeight, runwayAt, stormAt } from './world.js';

const G = 9.81;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createGame(seed, routeId) {
  const world = buildWorld(seed, routeId);
  const home = world.runways[0];
  const state = {
    world, seed, routeId,
    mode: 'title',           // title | playing | paused | complete | crashed
    view: 'chase',           // chase | cockpit
    time: 0, routeTime: 0,
    // Aircraft state. Heading 0 = north (+z), positive bank = right wing down.
    x: home.x - Math.sin(home.heading) * 520,
    z: home.z - Math.cos(home.heading) * 520,
    alt: home.alt + 2, heading: home.heading,
    pitch: 0, bank: 0, speed: 0, vspeed: 0,
    throttle: 0, fuel: world.route.startFuel, hull: PLANE.hullMax,
    grounded: true, stalled: false, inStorm: false, turbulence: 0,
    objectiveIndex: 0, ringsDone: 0, cargoDone: 0,
    parcels: world.route.cargo + 2, parcelsDropped: [],
    score: 0, scoreEvents: [], message: '', messageUntil: 0,
    landingGrade: '', crashReason: '', shake: 0, propPhase: 0,
    lastTouchdown: null, refuelling: false,
  };
  return state;
}

export function currentObjective(state) {
  return state.world.objectives[state.objectiveIndex] || null;
}

function award(state, points, label) {
  state.score += points;
  state.scoreEvents.push({ points, label, at: state.time });
  if (state.scoreEvents.length > 5) state.scoreEvents.shift();
}

function say(state, text, seconds = 4) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function advance(state) {
  state.objectiveIndex++;
  const next = currentObjective(state);
  if (next) say(state, next.label, 5);
}

// One simulation step. `input` is {bank, pitch, throttleDelta, drop} with
// bank/pitch in [-1, 1] (positive pitch = climb). Returns nothing; all
// outcomes land on the state for the renderer and HUD to read.
export function step(state, input, dt) {
  if (state.mode !== 'playing') return;
  const world = state.world;
  state.time += dt;
  state.routeTime += dt;
  state.propPhase += dt * (6 + state.throttle * 46);

  // --- controls ---------------------------------------------------------
  const bankTarget = input.bank * PLANE.maxBank;
  state.bank += (bankTarget - state.bank) * Math.min(1, dt * 3.2);
  const pitchTarget = input.pitch * PLANE.maxPitch;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 2.6);
  state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (state.fuel <= 0) state.throttle = 0;

  // --- storm turbulence: deterministic wobble, no Math.random -----------
  const storm = stormAt(world, state.x, state.z, state.alt);
  state.inStorm = Boolean(storm) && !state.grounded;
  if (state.inStorm) {
    const t = state.time;
    state.turbulence = Math.sin(t * 7.3) * 0.5 + Math.sin(t * 13.7) * 0.35;
    state.bank += state.turbulence * dt * 0.55;
    state.pitch += Math.sin(t * 9.1) * dt * 0.22;
    state.hull = Math.max(0, state.hull - dt * 2.4);
    state.shake = Math.min(1, state.shake + dt * 2);
    if (state.hull <= 0) return crash(state, 'The storm tore the Kestrel apart.');
  } else {
    state.turbulence *= Math.max(0, 1 - dt * 2);
    state.shake = Math.max(0, state.shake - dt * 1.6);
  }

  // --- speed: thrust, drag, and gravity along the flight path -----------
  const thrust = state.throttle * 13.5;
  const drag = 0.0016 * state.speed * state.speed + (state.grounded ? 1.1 : 0.25);
  state.speed = clamp(
    state.speed + (thrust - drag - G * Math.sin(state.pitch) * 0.82) * dt,
    0, PLANE.maxSpeed,
  );
  // Burn tuned against route length: full throttle empties a full tank in
  // ~5.7 minutes, cruise (0.65) in ~8 — Route 1 is comfortable, Route 3's
  // 68% start makes one refuel stop genuinely necessary.
  state.fuel = Math.max(0, state.fuel - dt * (0.05 + state.throttle * 0.24));
  if (state.fuel === 0 && !state.grounded) say(state, 'Tank dry — glide to a strip!', 3);

  // --- turning and climbing ---------------------------------------------
  if (!state.grounded && state.speed > 4) {
    state.heading = wrapAngle(
      state.heading + (G * Math.tan(state.bank) / Math.max(18, state.speed)) * dt,
    );
  } else if (state.grounded && state.speed > 6) {
    state.heading = wrapAngle(state.heading + input.bank * dt * 0.35);
  }

  state.stalled = !state.grounded && state.speed < PLANE.stallSpeed;
  // Trim sink: hands-off level pitch still settles ~1 m/s, so altitude is
  // something the pilot actively holds, and a dead engine really glides down.
  let climb = Math.sin(state.pitch) * state.speed - (state.grounded ? 0 : 1.1);
  if (state.stalled) climb -= (PLANE.stallSpeed - state.speed) * 0.55;
  if (state.inStorm) climb += state.turbulence * 7;
  state.vspeed += (climb - state.vspeed) * Math.min(1, dt * 2.2);

  const fx = Math.sin(state.heading); const fz = Math.cos(state.heading);
  state.x += fx * state.speed * dt;
  state.z += fz * state.speed * dt;
  if (!state.grounded) state.alt += state.vspeed * dt;
  state.alt = Math.min(state.alt, 2400);

  // --- ground contact -----------------------------------------------------
  const ground = terrainHeight(world, state.x, state.z);
  const strip = runwayAt(world, state.x, state.z, 6);
  const floor = strip ? strip.alt + 2 : ground + 2;
  if (state.grounded) {
    state.alt = floor;
    state.vspeed = 0;
    if (state.speed >= PLANE.rotateSpeed && state.pitch > 0.05) {
      state.grounded = false;
      state.vspeed = 3.5;
      say(state, 'Airborne. The archipelago is yours.', 3.5);
    }
  } else if (state.alt <= floor) {
    touchdown(state, strip, ground);
    if (state.mode !== 'playing') return;
  }

  // --- refuel / repair while parked on a strip ---------------------------
  state.refuelling = false;
  if (state.grounded && strip && state.speed < 3) {
    if (state.fuel < 100 || state.hull < PLANE.hullMax) {
      state.refuelling = true;
      state.fuel = Math.min(100, state.fuel + dt * 16);
      state.hull = Math.min(PLANE.hullMax, state.hull + dt * 10);
      say(state, `Refuelling at ${strip.island}…`, 1.2);
    }
  }

  if (input.drop) dropCargo(state);
  updateParcels(state, dt);
  checkObjective(state);
}

function touchdown(state, strip, ground) {
  const gentle = state.vspeed > -6.5;
  const level = Math.abs(state.bank) < 0.38;
  state.lastTouchdown = { vspeed: state.vspeed, speed: state.speed, onStrip: Boolean(strip) };
  if (ground < 2 && !strip) return crash(state, 'You ditched in the sea. The post is soggy.');
  if (!gentle || !level || state.speed > 58) {
    return crash(state, strip
      ? 'Too hard, too fast, or too banked — the strip wins.'
      : 'You flew into the island. The island wins.');
  }
  state.grounded = true;
  state.alt = (strip ? strip.alt : ground) + 2;
  state.vspeed = 0;
  state.pitch = Math.max(0, state.pitch * 0.3);
  if (!strip) {
    state.hull = Math.max(0, state.hull - 14);
    say(state, 'Rough field landing. Throttle up to leave.', 4);
  } else if (strip.final) {
    const obj = currentObjective(state);
    if (obj && obj.kind === 'land') finishRoute(state);
    else say(state, 'Final Post — but the route is not done yet.', 4);
  } else {
    say(state, `Down at ${strip.island}. Stop to refuel and repair.`, 4);
  }
}

function dropCargo(state) {
  if (state.grounded) return;
  if (state.parcels <= 0) { say(state, 'No parcels left in the hold.', 3); return; }
  state.parcels--;
  state.parcelsDropped.push({
    x: state.x, z: state.z, alt: state.alt - 4,
    vx: Math.sin(state.heading) * state.speed,
    vz: Math.cos(state.heading) * state.speed,
    vy: state.vspeed - 1, landed: false, scored: false,
  });
  say(state, `Parcel away! ${state.parcels} left.`, 2.5);
}

function updateParcels(state, dt) {
  for (const p of state.parcelsDropped) {
    if (p.landed) continue;
    p.vy -= G * dt;
    p.vx *= (1 - dt * 0.35); p.vz *= (1 - dt * 0.35); // parachute drag
    p.x += p.vx * dt; p.z += p.vz * dt; p.alt += p.vy * dt;
    const ground = Math.max(0, terrainHeight(state.world, p.x, p.z));
    if (p.alt <= ground + 2) {
      p.alt = ground + 2;
      p.landed = true;
      scoreParcel(state, p);
    }
  }
}

function scoreParcel(state, parcel) {
  const obj = currentObjective(state);
  if (!obj || obj.kind !== 'cargo' || parcel.scored) return;
  parcel.scored = true;
  const dist = Math.hypot(parcel.x - obj.x, parcel.z - obj.z);
  if (dist <= SCORE.cargoRadius) {
    const points = Math.round(SCORE.cargoMax * (1 - dist / SCORE.cargoRadius)) + 250;
    state.cargoDone++;
    award(state, points, dist < 70 ? 'Bullseye drop!' : 'Cargo delivered');
    say(state, `Delivered to ${obj.name} — ${Math.round(dist)} m from the pad.`, 4.5);
    advance(state);
  } else if (state.parcels <= 0) {
    say(state, `Missed ${obj.name} and the hold is empty. Moving on.`, 4.5);
    advance(state);
  } else {
    say(state, `${Math.round(dist)} m off the pad. Circle back and drop again.`, 4.5);
  }
}

function checkObjective(state) {
  const obj = currentObjective(state);
  if (!obj) return;
  if (obj.kind === 'takeoff' && !state.grounded && state.alt > 150) {
    award(state, 250, 'Clean takeoff');
    advance(state);
  } else if (obj.kind === 'ring') {
    const dist = Math.hypot(state.x - obj.x, state.z - obj.z, state.alt - obj.alt);
    if (dist < obj.radius) {
      state.ringsDone++;
      award(state, SCORE.ring, `Ring ${state.ringsDone} threaded`);
      advance(state);
    }
  }
  // Cargo and landing objectives resolve in scoreParcel / touchdown.
}

function finishRoute(state) {
  const touch = state.lastTouchdown || { vspeed: -3 };
  const smoothness = Math.max(0, 1 - Math.abs(touch.vspeed) / 6.5);
  award(state, Math.round(SCORE.landingMax * smoothness), 'Landing smoothness');
  award(state, Math.round(state.hull * SCORE.hullPerPoint), 'Hull remaining');
  const par = state.world.route.parTime;
  if (state.routeTime < par) {
    award(state, Math.round((par - state.routeTime) * SCORE.timeBonusPerSecond), 'Ahead of schedule');
  }
  const maxPossible = 250 + state.world.route.rings * SCORE.ring
    + state.world.route.cargo * (SCORE.cargoMax + 250) + SCORE.landingMax + 800;
  const ratio = state.score / maxPossible;
  state.landingGrade = ratio > 0.82 ? 'S' : ratio > 0.64 ? 'A' : ratio > 0.44 ? 'B' : 'C';
  state.mode = 'complete';
}

function crash(state, reason) {
  state.mode = 'crashed';
  state.crashReason = reason;
  state.shake = 1;
}

export function gradeLabel(grade) {
  return {
    S: 'Postmaster General material', A: 'A route flown with pride',
    B: 'The mail got through', C: 'Mostly intact, mostly on time',
  }[grade] || '';
}
