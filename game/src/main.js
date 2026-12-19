// main.js — boot, fixed-step loop, mode changes, sound cues.
//
// The simulation runs at a fixed 120 Hz step decoupled from the display
// refresh, so the Kestrel handles identically on a 60 Hz laptop and a
// 144 Hz monitor. Query parameters: ?seed=N picks the archipelago,
// ?route=1..3 the route, and ?shot=cover|rings|storm|landing stages a
// frozen screenshot scene (see shots.js) instead of starting the loop.

import { VIEW } from './config.js';
import { createGame, step } from './flight.js';
import { drawScene } from './render.js';
import { drawHud, drawTitle, drawPaused, drawDebrief } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');
let routeId = clamp(Number.parseInt(params.get('route') || '1', 10) || 1, 1, 3);
if (shot === 'storm') routeId = 2; // more cells to skirt

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

let state = createGame(seed, routeId);
const audio = createAudio();
let dropQueued = false;
let lastObjective = state.objectiveIndex;
let lastMode = state.mode;

function restart(nextRoute = routeId) {
  routeId = nextRoute;
  state = createGame(seed, routeId);
  lastObjective = 0;
  lastMode = state.mode;
}

const input = createInput(canvas, (action) => {
  audio.unlock();
  if (action === 'drop') dropQueued = true;
  else if (action === 'pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
  } else if (action === 'mute') audio.toggleMute();
  else if (action === 'restart') { restart(); state.mode = 'playing'; }
  else if (action === 'view') state.view = state.view === 'chase' ? 'cockpit' : 'chase';
  else if (action === 'confirm') {
    if (state.mode === 'title') state.mode = 'playing';
    else if (state.mode === 'complete' || state.mode === 'crashed') {
      restart(); state.mode = 'playing';
    }
  } else if (action.startsWith('route')) {
    restart(Number(action.slice(-1)));
    if (state.mode !== 'title') state.mode = 'title';
  }
});
window.addEventListener('keydown', () => audio.unlock(), { once: true });

function render() {
  drawScene(ctx, state, VIEW.width, VIEW.height);
  drawHud(ctx, state, VIEW.width, VIEW.height);
  if (state.mode === 'title') drawTitle(ctx, state, VIEW.width, VIEW.height);
  else if (state.mode === 'paused') drawPaused(ctx, VIEW.width, VIEW.height);
  else if (state.mode === 'complete' || state.mode === 'crashed') {
    drawDebrief(ctx, state, VIEW.width, VIEW.height);
  }
}

// Sound cues are derived from state transitions, so flight.js stays silent
// and pure: objective advanced = chime, mode flipped = thud or fanfare.
function cueSounds() {
  if (state.objectiveIndex > lastObjective) {
    const done = state.world.objectives[lastObjective];
    if (done && done.kind === 'cargo') audio.cargo();
    else audio.ring();
    lastObjective = state.objectiveIndex;
  }
  if (state.mode !== lastMode) {
    if (state.mode === 'crashed') audio.thud();
    if (state.mode === 'complete') audio.fanfare();
    lastMode = state.mode;
  }
}

if (shot) {
  // Screenshot mode: stage once, paint once, freeze. The parent renders
  // these frames headlessly; determinism beats animation here.
  stageShot(state, shot);
  render();
  document.title = `Tailwind Archipelago — ${shot}`;
  window.__shotReady = true;
} else {
  const STEP = 1 / 120;
  let accumulator = 0;
  let previous = performance.now();
  const frame = (now) => {
    accumulator += Math.min(0.25, (now - previous) / 1000);
    previous = now;
    while (accumulator >= STEP) {
      const intent = input.sample();
      if (dropQueued) { intent.drop = true; dropQueued = false; }
      if (state.mode === 'title') state.time += STEP; // plume + lights breathe
      step(state, intent, STEP);
      accumulator -= STEP;
    }
    cueSounds();
    audio.update(state);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
