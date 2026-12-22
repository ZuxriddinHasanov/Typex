let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (sharedAudioCtx === null) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Play crisp mechanical keyboard switch click via Web Audio API.
 */
export function playMechanicalClick(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Short filtered noise burst (tactile snap)
  const bufferSize = Math.floor(ctx.sampleRate * 0.018);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1600 + Math.random() * 350, now);
  filter.Q.setValueAtTime(1.4, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(safeVol * 0.35, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);

  // Subtle low mechanical body thock
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(210 + Math.random() * 25, now);
  osc.frequency.exponentialRampToValueAtTime(75, now + 0.025);
  oscGain.gain.setValueAtTime(safeVol * 0.18, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.03);
}

/**
 * Play distinct low buzz/thud sound on typo error.
 */
export function playTypingErrorSound(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(165, now);
  osc.frequency.exponentialRampToValueAtTime(92, now + 0.11);

  gain.gain.setValueAtTime(safeVol * 0.28, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.125);
}

/**
 * Play pleasant ascending chime on lesson/exam pass.
 */
export function playSuccessChime(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  const base = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = base + idx * 0.075;
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(safeVol * 0.18, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

/**
 * Play two-tone fail sound when exam score < 900.
 */
export function playFailTone(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const base = ctx.currentTime;
  [240, 175].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = base + idx * 0.14;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(safeVol * 0.22, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.24);
  });
}


/**
 * Play crisp futuristic plasma/laser strike sound when hitting target in 3D games.
 */
export function playLaserHit(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(760, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.075);
  gain.gain.setValueAtTime(safeVol * 0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.085);
}

/**
 * Play heavy shield/heart loss impact sound in 3D survival mode.
 */
export function playDamageHeart(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
  gain.gain.setValueAtTime(safeVol * 0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.25);
}

/**
 * Play turbo boost whoosh in 3D race game.
 */
export function playBoostWhoosh(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
  gain.gain.setValueAtTime(safeVol * 0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.19);
}

/**
 * Play victory fanfare on Boss defeat or 3D Race win.
 */
export function playVictoryFanfare(volume = 0.7): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  const base = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = base + idx * 0.08;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(safeVol * 0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}
