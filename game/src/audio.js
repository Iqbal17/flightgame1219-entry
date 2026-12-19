// audio.js — engine, wind and chimes, synthesised with WebAudio.
//
// No audio files ship with the game: the engine is a detuned sawtooth pair
// through a lowpass, the wind is filtered noise, and the ring/cargo chimes
// are two sine notes each. Everything stays silent until the first user
// interaction (browser autoplay policy, and good manners), and M mutes.

export function createAudio() {
  let ctx = null;
  let engineOsc = null; let engineGain = null;
  let windGain = null; let windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); engineOsc2.start();
    engineOsc2.detune.value = 9;
    createAudio._osc2 = engineOsc2;

    // Wind: looping white-noise buffer through a bandpass that opens with
    // airspeed, so a dive sounds like a dive.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = seed / 0x40000000 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function chime(notes, spacing = 0.13, volume = 0.16) {
    if (!ctx || muted) return;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * spacing;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.7);
    });
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain) { engineGain.gain.value = 0; windGain.gain.value = 0; }
      return muted;
    },
    // Called every frame with the flight state; cheap parameter ramps only.
    update(state) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const rpm = 52 + state.throttle * 88 + (state.grounded ? 0 : state.speed * 0.22);
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      if (createAudio._osc2) createAudio._osc2.frequency.setTargetAtTime(rpm * 0.5, t, 0.08);
      engineGain.gain.setTargetAtTime(state.mode === 'playing' ? 0.028 + state.throttle * 0.05 : 0, t, 0.1);
      windFilter.frequency.setTargetAtTime(380 + state.speed * 13, t, 0.12);
      windGain.gain.setTargetAtTime(state.mode === 'playing' ? Math.min(0.11, state.speed * 0.0015) : 0, t, 0.12);
    },
    ring() { chime([880, 1318.5]); },
    cargo() { chime([659.3, 880, 1174.7]); },
    thud() { chime([110, 82], 0.05, 0.3); },
    fanfare() { chime([523.3, 659.3, 784, 1046.5], 0.16, 0.18); },
  };
}
