// input.js — keyboard and mouse, normalised into one intent object.
//
// The flight model only ever sees {bank, pitch, throttleDelta, drop}, so
// keyboard and mouse-drag steering compose instead of fighting: whichever
// the pilot touched last wins, and both ease back to neutral on release.
// One-shot keys (pause, mute, restart, route select) are reported through a
// callback so main.js owns every mode change in one place.

export function createInput(canvas, onAction) {
  const keys = new Set();
  const mouse = { down: false, startX: 0, startY: 0, bank: 0, pitch: 0 };

  const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyP', 'KeyM', 'KeyR', 'KeyV',
    'Enter', 'Digit1', 'Digit2', 'Digit3',
  ]);

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'Space') onAction('drop');
      else if (event.code === 'KeyP') onAction('pause');
      else if (event.code === 'KeyM') onAction('mute');
      else if (event.code === 'KeyR') onAction('restart');
      else if (event.code === 'KeyV') onAction('view');
      else if (event.code === 'Enter') onAction('confirm');
      else if (event.code.startsWith('Digit')) onAction(`route${event.code.slice(-1)}`);
    }
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true;
    mouse.startX = event.clientX; mouse.startY = event.clientY;
    mouse.bank = 0; mouse.pitch = 0;
    onAction('interact');
  });
  window.addEventListener('pointermove', (event) => {
    if (!mouse.down) return;
    mouse.bank = clamp((event.clientX - mouse.startX) / 190, -1, 1);
    mouse.pitch = clamp((mouse.startY - event.clientY) / 170, -1, 1);
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false; mouse.bank = 0; mouse.pitch = 0;
  });

  return {
    // Sampled once per simulation step. `drop` is edge-triggered through
    // onAction instead, so holding Space cannot empty the hold at 60 Hz.
    sample() {
      let bank = 0; let pitch = 0; let throttleDelta = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
      if (keys.has('ArrowUp')) pitch += 1;
      if (keys.has('ArrowDown')) pitch -= 1;
      if (keys.has('KeyW')) throttleDelta += 1;
      if (keys.has('KeyS')) throttleDelta -= 1;
      if (mouse.down) { bank = mouse.bank; pitch = mouse.pitch; }
      return { bank, pitch, throttleDelta, drop: false };
    },
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
