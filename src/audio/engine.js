// Engine and boost sounds, synthesised with the Web Audio API (no files to
// download). One AudioContext is shared; browsers only let it play after the
// player has interacted with the page, so resumeAudio() is called from the
// start button's click.

let context = null;

export function getAudioContext() {
  if (!context) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
  }
  return context;
}

export function resumeAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
}

// A low two-oscillator hum whose pitch follows the kart's speed.
export function createEngineSound() {
  const ctx = getAudioContext();
  if (!ctx) return { update() {}, impact() {}, dispose() {} };

  const output = ctx.createGain();
  output.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 600;
  filter.connect(output);
  output.connect(ctx.destination);

  const low = ctx.createOscillator();
  low.type = "sawtooth";
  const high = ctx.createOscillator();
  high.type = "square";
  const highGain = ctx.createGain();
  highGain.gain.value = 0.3;
  low.connect(filter);
  high.connect(highGain);
  highGain.connect(filter);
  low.start();
  high.start();

  let wasBoosting = false;

  return {
    // speedRatio: 0..1 (more while boosting), volume: 0..1, active: playing or silent
    update(speedRatio, boosting, volume, active) {
      const now = ctx.currentTime;
      const ratio = Math.min(Math.abs(speedRatio), 1.6);
      const pitch = 45 + ratio * 95;
      low.frequency.setTargetAtTime(pitch, now, 0.05);
      high.frequency.setTargetAtTime(pitch * 2.02, now, 0.05);
      filter.frequency.setTargetAtTime(400 + ratio * 900, now, 0.05);
      const level = active ? volume * (0.035 + 0.045 * Math.min(ratio, 1)) : 0;
      output.gain.setTargetAtTime(level, now, 0.08);

      if (active && boosting && !wasBoosting) playBoost(ctx, volume);
      wasBoosting = boosting;
    },
    // A crash: strength 0..1
    impact(strength, volume) {
      playImpact(ctx, strength, volume);
    },
    dispose() {
      output.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => {
        low.stop();
        high.stop();
        output.disconnect();
      }, 300);
    },
  };
}

// A short rising whoosh of filtered noise.
function playBoost(ctx, volume) {
  const length = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.5;
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  filter.frequency.setValueAtTime(500, now);
  filter.frequency.exponentialRampToValueAtTime(3000, now + 0.5);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(volume * 0.25, 0.0002), now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
  source.stop(now + 0.6);
}

// A short low thud of filtered noise; louder and deeper for harder hits.
function playImpact(ctx, strength, volume) {
  if (volume <= 0) return;
  const length = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 300 + 900 * strength;
  const gain = ctx.createGain();
  gain.gain.value = volume * (0.15 + 0.45 * strength);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}
