// world.js — the deterministic archipelago.
//
// The whole island chain is generated from one seed (mulberry32), so
// ?seed=1 always builds the same world: same islands, villages, rings,
// storm cells and clouds. Screenshot scenes and replays therefore match
// exactly, and a player who shares a seed shares the exact route.
//
// Layout: six islands curve north from the home strip. Island 4 is the
// volcano. Runways sit on islands 1, 3 and 6 (home, refuel stop, finish);
// villages with cargo pads sit on the others. Rings hang over the water
// gaps so the route reads as a slalom between landmasses.

import { ROUTES } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ISLAND_PLAN = [
  { x: 0, z: 0, r: 1050, peak: 90, name: 'Kestrel Home', runway: true },
  { x: -1500, z: 2700, r: 900, peak: 150, name: 'Palm Village', village: true },
  { x: 1250, z: 5400, r: 980, peak: 120, name: 'Gull Strip', runway: true },
  { x: -850, z: 8100, r: 1350, peak: 640, name: 'Mount Ember', volcano: true },
  { x: 1550, z: 10800, r: 920, peak: 170, name: 'Lantern Village', village: true },
  { x: 150, z: 13600, r: 1100, peak: 100, name: 'Final Post', runway: true },
];

export function buildWorld(seed, routeId) {
  const rng = mulberry32(seed * 7919 + routeId * 104729);
  const route = ROUTES[routeId - 1];

  const islands = ISLAND_PLAN.map((plan, i) => {
    const island = {
      ...plan,
      x: plan.x + (rng() - 0.5) * 240,
      z: plan.z + (rng() - 0.5) * 240,
      wobble: Array.from({ length: 14 }, () => 0.82 + rng() * 0.36),
      seedPhase: rng() * Math.PI * 2,
    };
    if (i === 0 || i === 5) { island.x = plan.x; island.z = plan.z; } // keep strips predictable
    return island;
  });

  // Runways: heading roughly north, tilted a few degrees per island so the
  // final approach is a real alignment task, not a formality.
  const runways = islands.filter((i) => i.runway).map((island, idx) => ({
    island: island.name,
    x: island.x, z: island.z,
    heading: (idx - 1) * 0.09 + (rng() - 0.5) * 0.05,
    length: 1500, width: 96, alt: 14,
    final: idx === 2,
  }));

  // Villages: a cluster of houses plus one cargo pad with a beacon.
  const villages = islands.filter((i) => i.village || i.volcano).map((island) => {
    const houses = [];
    const count = island.volcano ? 10 : 16;
    for (let h = 0; h < count; h++) {
      const ang = rng() * Math.PI * 2;
      const dist = island.r * (0.34 + rng() * 0.3);
      houses.push({
        x: island.x + Math.cos(ang) * dist,
        z: island.z + Math.sin(ang) * dist,
        size: 26 + rng() * 30, rot: rng() * Math.PI,
        tone: rng(),
      });
    }
    const padAng = rng() * Math.PI * 2;
    return {
      name: island.name, houses,
      pad: {
        x: island.x + Math.cos(padAng) * island.r * 0.42,
        z: island.z + Math.sin(padAng) * island.r * 0.42,
      },
      lighthouse: island.name === 'Lantern Village'
        ? { x: island.x + island.r * 0.78, z: island.z - island.r * 0.3 } : null,
    };
  });

  // Trees are scenery only, but they sell altitude: a hillside of cones
  // rushing past reads as speed in a way flat shading never will.
  const trees = [];
  for (const island of islands) {
    const n = island.volcano ? 60 : 130;
    for (let t = 0; t < n; t++) {
      const ang = rng() * Math.PI * 2;
      const dist = island.r * (0.25 + rng() * 0.62);
      const x = island.x + Math.cos(ang) * dist;
      const z = island.z + Math.sin(ang) * dist;
      if (runways.some((r) => Math.hypot(x - r.x, z - r.z) < 260)) continue;
      trees.push({ x, z, h: 34 + rng() * 42, tone: rng() });
    }
  }

  const clouds = Array.from({ length: 46 }, () => ({
    x: (rng() - 0.5) * 9000, z: rng() * 15000 - 800,
    alt: 780 + rng() * 520, size: 320 + rng() * 620, tone: rng(),
  }));

  const storms = Array.from({ length: route.storms }, (_, i) => ({
    x: (rng() - 0.5) * 4200 + (i % 2 ? 900 : -900),
    z: 2200 + (i + 0.5) * (11200 / route.storms) + (rng() - 0.5) * 700,
    r: 780 + rng() * 420, alt: 620, phase: rng() * 10,
  }));

  const objectives = buildObjectives(islands, villages, runways, route, rng);
  return { seed, route, islands, runways, villages, trees, clouds, storms, objectives };
}

// Objective sequence: take off, then rings and cargo drops interleaved along
// the chain, then land at Final Post. Rings sit over the gaps between
// islands at alternating heights so the pilot climbs and dives, not cruises.
function buildObjectives(islands, villages, runways, route, rng) {
  const list = [{ kind: 'takeoff', label: 'Take off from Kestrel Home' }];
  const gaps = [];
  for (let i = 0; i < islands.length - 1; i++) {
    const a = islands[i]; const b = islands[i + 1];
    gaps.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, from: a, to: b });
  }
  const ringSpots = [];
  for (let i = 0; i < route.rings; i++) {
    const gap = gaps[i % gaps.length];
    const lap = Math.floor(i / gaps.length);
    ringSpots.push({
      x: gap.x + (rng() - 0.5) * 700 + lap * 260,
      z: gap.z + (i / route.rings) * 900 - 300 + lap * 420,
      alt: 380 + (i % 3) * 190 + rng() * 80,
      heading: Math.atan2(gap.to.x - gap.from.x, gap.to.z - gap.from.z),
    });
  }
  ringSpots.sort((a, b) => a.z - b.z);
  const pads = villages.map((v) => ({ ...v.pad, name: v.name }));
  let ringIdx = 0; let cargoIdx = 0;
  const total = route.rings + route.cargo;
  for (let step = 0; step < total; step++) {
    const wantCargo = cargoIdx < route.cargo
      && (step + 1) % Math.max(2, Math.round(total / route.cargo)) === 0;
    if (wantCargo && pads[cargoIdx % pads.length]) {
      const pad = pads[cargoIdx % pads.length]; cargoIdx++;
      list.push({
        kind: 'cargo', x: pad.x, z: pad.z, name: pad.name,
        label: `Drop cargo on ${pad.name} pad`,
      });
    } else if (ringIdx < ringSpots.length) {
      const ring = ringSpots[ringIdx]; ringIdx++;
      list.push({
        kind: 'ring', ...ring, radius: 150,
        label: `Fly through ring ${ringIdx} of ${route.rings}`,
      });
    }
  }
  while (ringIdx < ringSpots.length) {
    const ring = ringSpots[ringIdx]; ringIdx++;
    list.push({ kind: 'ring', ...ring, radius: 150, label: `Fly through ring ${ringIdx} of ${route.rings}` });
  }
  while (cargoIdx < route.cargo) {
    const pad = pads[cargoIdx % pads.length]; cargoIdx++;
    list.push({ kind: 'cargo', x: pad.x, z: pad.z, name: pad.name, label: `Drop cargo on ${pad.name} pad` });
  }
  const final = runways[runways.length - 1];
  list.push({
    kind: 'land', x: final.x, z: final.z, heading: final.heading,
    label: 'Land at Final Post to complete the route',
  });
  return list;
}

// Terrain height: a smooth dome per island (cosine falloff), with the
// volcano much taller and a flattened apron around each runway so the strip
// itself is level. Sea level is 0; anything below 2 is water.
export function terrainHeight(world, x, z) {
  let h = 0;
  for (const island of world.islands) {
    const d = Math.hypot(x - island.x, z - island.z) / island.r;
    if (d < 1) {
      const dome = island.peak * Math.pow(Math.cos(d * Math.PI * 0.5), 1.6);
      h = Math.max(h, dome);
    }
  }
  for (const r of world.runways) {
    const local = runwayLocal(r, x, z);
    if (Math.abs(local.along) < r.length * 0.72 && Math.abs(local.across) < 320) {
      const blend = Math.min(1, Math.abs(local.across) / 320);
      h = h * blend + r.alt * (1 - blend);
    }
  }
  return h;
}

// Coordinates in a runway's frame: `along` runs down the strip in the
// landing direction, `across` is sideways from the centreline.
export function runwayLocal(runway, x, z) {
  const dx = x - runway.x; const dz = z - runway.z;
  const fx = Math.sin(runway.heading); const fz = Math.cos(runway.heading);
  return {
    along: dx * fx + dz * fz,
    across: dx * fz - dz * fx,
  };
}

export function runwayAt(world, x, z, margin = 0) {
  for (const r of world.runways) {
    const local = runwayLocal(r, x, z);
    if (Math.abs(local.along) <= r.length / 2 + margin
      && Math.abs(local.across) <= r.width / 2 + margin) return r;
  }
  return null;
}

export function stormAt(world, x, z, alt) {
  for (const s of world.storms) {
    if (Math.hypot(x - s.x, z - s.z) < s.r && alt < s.alt + 420) return s;
  }
  return null;
}
