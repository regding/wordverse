// 零素材音效：全部由 WebAudio 实时合成。

export function createAudio(initialMuted = false) {
  let ctx = null;
  let master = null;
  let muted = Boolean(initialMuted);

  function ensure() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function note(frequency, start, duration, { type = 'sine', gain = 0.08, endFrequency = null } = {}) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    }
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function noise(start, duration, { gain = 0.1, cutoff = 900 } = {}) {
    if (!ctx || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(start);
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : 0.55;
    return muted;
  }

  return {
    unlock() {
      ensure();
    },
    isMuted: () => muted,
    setMuted,
    toggle() {
      return setMuted(!muted);
    },
    click() {
      if (!ensure() || muted) return;
      note(620, now(), 0.06, { type: 'triangle', gain: 0.04 });
    },
    correct(combo = 0) {
      if (!ensure() || muted) return;
      const t = now();
      const shift = Math.min(12, Math.floor(combo / 5) * 2);
      const ratio = 2 ** (shift / 12);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.slice(0, combo >= 10 ? 4 : 3).forEach((frequency, index) => {
        note(frequency * ratio, t + index * 0.055, 0.18, { type: 'triangle', gain: 0.07 });
      });
      if (combo >= 10) {
        note(1318.5 * ratio, t + 0.2, 0.28, { type: 'sine', gain: 0.05 });
      }
    },
    wrong() {
      if (!ensure() || muted) return;
      const t = now();
      note(180, t, 0.28, { type: 'sawtooth', gain: 0.08, endFrequency: 70 });
      note(120, t + 0.06, 0.3, { type: 'square', gain: 0.035, endFrequency: 55 });
      noise(t, 0.22, { gain: 0.08, cutoff: 500 });
    },
    explode() {
      if (!ensure() || muted) return;
      noise(now(), 0.26, { gain: 0.12, cutoff: 1300 });
    },
    freeze() {
      if (!ensure() || muted) return;
      const t = now();
      [1318.5, 1760, 2093].forEach((frequency, index) => {
        note(frequency, t + index * 0.06, 0.3, { type: 'sine', gain: 0.045 });
      });
      noise(t, 0.35, { gain: 0.04, cutoff: 2600 });
    },
    hint() {
      if (!ensure() || muted) return;
      const t = now();
      note(880, t, 0.1, { type: 'triangle', gain: 0.05 });
      note(1174.66, t + 0.08, 0.16, { type: 'triangle', gain: 0.05 });
    },
    boss() {
      if (!ensure() || muted) return;
      const t = now();
      note(110, t, 0.7, { type: 'sawtooth', gain: 0.07, endFrequency: 55 });
      note(82.4, t + 0.16, 0.9, { type: 'sine', gain: 0.08, endFrequency: 41.2 });
    },
    bossDown() {
      if (!ensure() || muted) return;
      const t = now();
      noise(t, 0.5, { gain: 0.14, cutoff: 900 });
      [261.63, 329.63, 392, 523.25, 659.25].forEach((frequency, index) => {
        note(frequency, t + index * 0.09, 0.4, { type: 'triangle', gain: 0.06 });
      });
    },
    gameOver() {
      if (!ensure() || muted) return;
      const t = now();
      [392, 329.63, 261.63, 196].forEach((frequency, index) => {
        note(frequency, t + index * 0.14, 0.34, { type: 'sine', gain: 0.06 });
      });
    },
    victory() {
      if (!ensure() || muted) return;
      const t = now();
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
        note(frequency, t + index * 0.1, 0.42, { type: 'triangle', gain: 0.06 });
      });
    },
  };
}
