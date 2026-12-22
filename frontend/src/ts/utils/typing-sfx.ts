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


function connectWithPan(
  ctx: AudioContext,
  node: AudioNode,
  pan = 0,
): void {
  const clampedPan = Math.max(-1, Math.min(1, pan));
  if (typeof ctx.createStereoPanner === "function") {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
    node.connect(panner);
    panner.connect(ctx.destination);
  } else {
    node.connect(ctx.destination);
  }
}

/**
 * Play crisp futuristic 8D spatial plasma/laser strike sound when hitting target.
 */
export function playLaserHit(volume = 0.7, pan = 0): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(840 + Math.random() * 140, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.085);
  gain.gain.setValueAtTime(safeVol * 0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(gain);
  connectWithPan(ctx, gain, pan);
  osc.start(now);
  osc.stop(now + 0.095);
}

/**
 * Play heavy sub-bass shield/heart loss impact sound with 8D stereo shudder.
 */
export function playDamageHeart(volume = 0.7, pan = 0): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
  sub.type = "sine";
  sub.frequency.setValueAtTime(90, now);
  sub.frequency.exponentialRampToValueAtTime(36, now + 0.26);

  gain.gain.setValueAtTime(safeVol * 0.26, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  osc.connect(gain);
  sub.connect(gain);
  connectWithPan(ctx, gain, pan);
  osc.start(now);
  sub.start(now);
  osc.stop(now + 0.29);
  sub.stop(now + 0.29);
}

/**
 * Play 8D sweeping turbo boost / supersonic pass whoosh in 3D race game.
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
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(960, now + 0.22);
  gain.gain.setValueAtTime(safeVol * 0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

  osc.connect(gain);
  if (typeof ctx.createStereoPanner === "function") {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(-0.8, now);
    panner.pan.linearRampToValueAtTime(0.8, now + 0.22);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }
  osc.start(now);
  osc.stop(now + 0.25);
}

/**
 * Play 8D spatial meteor / enemy explosion burst.
 */
export function playExplosion8D(volume = 0.7, pan = 0): void {
  const safeVol = Math.max(0, Math.min(1, volume));
  if (safeVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const bufferSize = Math.floor(ctx.sampleRate * 0.28);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(950, now);
  filter.frequency.exponentialRampToValueAtTime(110, now + 0.26);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(safeVol * 0.35, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

  noise.connect(filter);
  filter.connect(gain);
  connectWithPan(ctx, gain, pan);
  noise.start(now);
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


type EngineHumState = {
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  panner: StereoPannerNode | null;
  gain: GainNode;
};

let activeEngine: EngineHumState | null = null;

/**
 * Start continuous 8D spatial turbine / engine harmonic hum for 3D games.
 */
export function startEngine8D(volume = 0.5): void {
  stopEngine8D();
  const ctx = getAudioContext();
  if (!ctx) return;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const panner =
    typeof ctx.createStereoPanner === "function"
      ? ctx.createStereoPanner()
      : null;

  osc1.type = "sawtooth";
  osc1.frequency.setValueAtTime(58, ctx.currentTime);

  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(116, ctx.currentTime);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(240, ctx.currentTime);
  filter.Q.setValueAtTime(2.5, ctx.currentTime);

  const safeVol = Math.max(0, Math.min(1, volume));
  gain.gain.setValueAtTime(safeVol * 0.055, ctx.currentTime);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  if (panner) {
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }

  osc1.start();
  osc2.start();
  activeEngine = { osc1, osc2, panner, gain };
}

/**
 * Dynamically modulate engine RPM pitch and 8D left-right sweep by speed/turn.
 */
export function updateEngine8D(
  wpm: number,
  nitro: boolean,
  turnPan: number,
  volume: number,
): void {
  if (!activeEngine) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const baseFreq = 54 + Math.min(115, wpm * 0.95) + (nitro ? 28 : 0);
  activeEngine.osc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
  activeEngine.osc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.08);
  const safeVol = Math.max(0, Math.min(1, volume));
  activeEngine.gain.gain.setTargetAtTime(safeVol * (nitro ? 0.085 : 0.05), now, 0.1);
  if (activeEngine.panner) {
    const pan = Math.max(-0.75, Math.min(0.75, turnPan));
    activeEngine.panner.pan.setTargetAtTime(pan, now, 0.1);
  }
}

export function stopEngine8D(): void {
  if (!activeEngine) return;
  try {
    activeEngine.osc1.stop();
    activeEngine.osc2.stop();
    activeEngine.osc1.disconnect();
    activeEngine.osc2.disconnect();
    activeEngine.gain.disconnect();
  } catch {
    // ignore stopped nodes
  }
  activeEngine = null;
}
