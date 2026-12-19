// shots.js — deterministic screenshot scenes (?shot=cover|rings|storm|landing).
//
// Each scene writes a complete, plausible flight state directly (position,
// heading, bank, instruments, objective progress, frozen clock) and lets the
// real renderer and HUD paint it. Nothing is faked with overlay art: what
// the screenshot shows is what a player at that moment would see. Time is
// frozen, so prop blur, smoke plume, lightning and ring pulse land on the
// same pixels on every render.

export function stageShot(state, shot) {
  const world = state.world;
  state.view = 'chase';
  state.mode = 'playing';
  state.scoreEvents = [];

  if (shot === 'cover') {
    // Title over the home strip: plane lined up on the runway, archipelago
    // and the volcano ahead, instruments lit, briefing card on top.
    const home = world.runways[0];
    state.mode = 'title';
    state.x = home.x - Math.sin(home.heading) * 430;
    state.z = home.z - Math.cos(home.heading) * 430;
    state.alt = home.alt + 2;
    state.heading = home.heading + 0.05;
    state.speed = 0; state.throttle = 0.32; state.bank = 0; state.pitch = 0.02;
    state.grounded = true; state.fuel = 100; state.hull = 100;
    state.time = 12.4; state.routeTime = 0; state.propPhase = 0.7;
    state.objectiveIndex = 0; state.score = 0;
    state.message = ''; state.messageUntil = 0;
    return;
  }

  if (shot === 'rings') {
    // Mid-route: banked right toward the next glowing ring over the water
    // gap, Palm Village below-left, Mount Ember smoking beyond it.
    // Staging is geometric, not eyeballed: 875 m back along the ring's
    // axis, 310 m left of it and 104 m below its centre puts the ring at
    // screen (819, 249) with a 106 px radius at 1280x720 — large, right of
    // the nose, its rim clear of the fuselage box by ~26 px and of the
    // wing by ~99 px, so neither plane nor (now wispy) cloud can hide it.
    const ringIndex = world.objectives.findIndex((o) => o.kind === 'ring');
    const ring = world.objectives[ringIndex];
    state.objectiveIndex = ringIndex;
    const fx = Math.sin(ring.heading); const fz = Math.cos(ring.heading);
    state.x = ring.x - fx * 875 - fz * 310;
    state.z = ring.z - fz * 875 + fx * 310;
    state.alt = ring.alt - 104;
    state.heading = ring.heading + 0.05;
    state.bank = 0.39; state.pitch = 0.01;
    state.speed = 63; state.vspeed = 5.6; state.throttle = 0.78;
    state.grounded = false; state.fuel = 74; state.hull = 96;
    state.time = 47.3; state.routeTime = 96; state.propPhase = 2.1;
    state.ringsDone = 0; state.score = 250;
    state.message = 'Ring ahead — line her up with the chevrons.';
    state.messageUntil = state.time + 10;
    return;
  }

  if (shot === 'storm') {
    // Skirting a storm cell at dusk: lightning mid-strike, rain curtain,
    // turbulence shake, warning lit, volcano beyond the murk.
    const storm = world.storms[0];
    const volcano = world.islands.find((i) => i.volcano);
    state.x = storm.x - 1750;
    state.z = storm.z - 1500;
    state.alt = 560;
    state.heading = Math.atan2(volcano.x - state.x, volcano.z - state.z) + 0.34;
    state.bank = -0.52; state.pitch = -0.05;
    state.speed = 71; state.vspeed = -5.2; state.throttle = 0.92;
    state.grounded = false; state.fuel = 46; state.hull = 81;
    state.inStorm = true; state.shake = 0.55; state.turbulence = 0.6;
    // Land the frozen clock inside the lightning duty cycle of cell 0.
    state.time = (0.08 - storm.phase % 1 + 1) / 0.45 + 40;
    state.routeTime = 188; state.propPhase = 4.4;
    state.objectiveIndex = Math.min(4, world.objectives.length - 2);
    state.ringsDone = 3; state.cargoDone = 1; state.score = 4450;
    state.message = 'Storm cell — hull is taking a beating. Break away!';
    state.messageUntil = state.time + 10;
    return;
  }

  if (shot === 'landing') {
    // Final approach to Final Post, offset left of the centreline and
    // banked gently toward the strip: threshold keys and edge lights
    // ahead-right, gentle descent, grade on the line. The offset is the
    // point — on the centreline the strip projects straight behind the
    // fuselage and vanishes. Staged 625 m short of the threshold, 310 m
    // left of it and 92 m above it, the threshold lands at screen
    // (939, 385), 93 px wide, and the far end at (724, 329), both clear
    // of the wing and fuselage boxes at 1280x720.
    const final = world.runways[world.runways.length - 1];
    state.objectiveIndex = world.objectives.length - 1;
    const fx = Math.sin(final.heading); const fz = Math.cos(final.heading);
    const thrX = final.x - fx * (final.length / 2);
    const thrZ = final.z - fz * (final.length / 2);
    state.x = thrX - fx * 625 - fz * 310;
    state.z = thrZ - fz * 625 + fx * 310;
    state.alt = final.alt + 92;
    state.heading = final.heading + 0.02;
    state.bank = 0.26; state.pitch = -0.04;
    state.speed = 41; state.vspeed = -4.6; state.throttle = 0.34;
    state.grounded = false; state.fuel = 29; state.hull = 88;
    state.time = 83.6; state.routeTime = 264; state.propPhase = 1.3;
    state.ringsDone = world.route.rings; state.cargoDone = world.route.cargo;
    state.parcels = 1; state.score = 7850;
    state.message = 'Final Post ahead — gentle hands, grease her on.';
    state.messageUntil = state.time + 10;
  }
}
