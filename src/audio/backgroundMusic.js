export const TOTAL_DECK_CARDS = 44;
const BASE_BPM = 62;
const MAX_BPM_BOOST = 32;

export const DUNGEON_PHASES = Object.freeze({
  calm: Object.freeze({
    id: 'calm',
    name: 'Catacumbas Silenciosas',
    chordRoots: Object.freeze([73.42, 73.42, 65.41, 73.42]),
    harpPattern: Object.freeze([146.83, 0, 220.0, 0, 0, 155.56, 0, 0]),
    bellNotes: Object.freeze([293.66, 0, 0, 0, 0, 0, 220.0, 0]),
  }),
  rising: Object.freeze({
    id: 'rising',
    name: 'Corredor das Sombras',
    chordRoots: Object.freeze([73.42, 58.27, 65.41, 55.0]),
    harpPattern: Object.freeze([146.83, 174.61, 220.0, 0, 155.56, 174.61, 207.65, 0]),
    bellNotes: Object.freeze([293.66, 0, 0, 311.13, 0, 0, 220.0, 0]),
  }),
  tense: Object.freeze({
    id: 'tense',
    name: 'Santuário Profanado',
    chordRoots: Object.freeze([73.42, 58.27, 46.25, 55.0]),
    harpPattern: Object.freeze([146.83, 207.65, 220.0, 174.61, 155.56, 220.0, 207.65, 146.83]),
    bellNotes: Object.freeze([293.66, 0, 277.18, 0, 220.0, 0, 207.65, 0]),
  }),
  climax: Object.freeze({
    id: 'climax',
    name: 'Câmara do Chefe',
    chordRoots: Object.freeze([73.42, 77.78, 51.91, 55.0]),
    harpPattern: Object.freeze([146.83, 220.0, 155.56, 207.65, 146.83, 233.08, 220.0, 155.56]),
    bellNotes: Object.freeze([293.66, 311.13, 0, 207.65, 293.66, 0, 277.18, 220.0]),
  }),
});

/**
 * Calculates normalized musical tension in [0, 1] from remaining dungeon cards.
 * Tension starts at 0 with a full 44-card deck and approaches 1 as the deck nears empty.
 * @param {number} remainingCards Number of cards left in deck plus active room.
 * @param {number} [totalCards=TOTAL_DECK_CARDS] Initial total deck size.
 * @returns {number} Clamped tension value from 0 (calm) to 1 (maximum urgency).
 */
export function calculateTensionLevel(remainingCards, totalCards = TOTAL_DECK_CARDS) {
  if (totalCards <= 0) {
    return 1;
  }
  const clampedRemaining = Math.max(0, Math.min(totalCards, remainingCards));
  const rawProgress = 1 - clampedRemaining / totalCards;
  return Math.round(rawProgress * 1000) / 1000;
}

/**
 * Maps a normalized tension value to a dungeon soundtrack phase tier.
 * @param {number} tension Normalized tension value in [0, 1].
 * @returns {'calm' | 'rising' | 'tense' | 'climax'} Intensity tier label.
 */
export function calculateTensionTier(tension) {
  if (tension >= 0.78) {
    return 'climax';
  }
  if (tension >= 0.5) {
    return 'tense';
  }
  if (tension >= 0.25) {
    return 'rising';
  }
  return 'calm';
}

/**
 * Computes the eighth-note scheduler interval in milliseconds for the given tension level.
 * @param {number} tension Normalized tension value in [0, 1].
 * @returns {number} Step duration in milliseconds.
 */
export function getStepIntervalMs(tension) {
  const clamped = Math.max(0, Math.min(1, tension));
  const bpm = BASE_BPM + MAX_BPM_BOOST * clamped;
  return Math.round((60000 / bpm) / 2);
}

/**
 * Generates a synthetic stereo impulse response modeling a vaulted stone catacomb reverb.
 * @param {AudioContext} audioCtx Active Web Audio context.
 * @param {number} [durationSec=2.6] Impulse tail length in seconds.
 * @returns {AudioBuffer} Stereo impulse response buffer for a ConvolverNode.
 */
function createCatacombImpulse(audioCtx, durationSec = 2.6) {
  const length = Math.max(1, Math.floor(audioCtx.sampleRate * durationSec));
  const buffer = audioCtx.createBuffer(2, length, audioCtx.sampleRate);

  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.4);
      const white = Math.random() * 2 - 1;
      last = last * 0.62 + white * 0.38;
      samples[i] = last * decay * 0.85;
    }
  }
  return buffer;
}

/**
 * Creates a procedural Web Audio Dungeon Synth soundtrack that automatically scales
 * harmony, instrumentation, drone depth, percussion, and tempo as the deck empties.
 * Gracefully degrades to a no-op when AudioContext is unavailable.
 * @returns {object} Music controller for unlock, tension updates, mute, pause, and status.
 */
export function createBackgroundMusic() {
  let ctx = null;
  let masterGain = null;
  let dryBus = null;
  let wetBus = null;
  let lowpassFilter = null;
  let droneGain = null;
  let droneSubOsc = null;
  let noiseBuffer = null;
  let timerId = null;
  let step = 0;
  let tension = 0;
  let muted = false;
  let paused = false;
  let active = false;

  /**
   * Lazily builds the AudioContext, catacomb reverb bus, master filter, and continuous drone bed.
   * @returns {AudioContext | null} Active AudioContext or null if unsupported.
   */
  function ensureGraph() {
    if (typeof window === 'undefined') {
      return null;
    }
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      ctx = new AudioCtx();

      lowpassFilter = ctx.createBiquadFilter();
      lowpassFilter.type = 'lowpass';
      lowpassFilter.frequency.value = 820;
      lowpassFilter.Q.value = 0.8;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted || paused ? 0.0001 : 0.22;

      dryBus = ctx.createGain();
      dryBus.gain.value = 0.58;

      wetBus = ctx.createGain();
      wetBus.gain.value = 0.52;

      const convolver = ctx.createConvolver();
      convolver.buffer = createCatacombImpulse(ctx, 2.8);

      lowpassFilter.connect(dryBus);
      lowpassFilter.connect(convolver);
      convolver.connect(wetBus);
      dryBus.connect(masterGain);
      wetBus.connect(masterGain);
      masterGain.connect(ctx.destination);

      startDroneBed(ctx, lowpassFilter);

      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        samples[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  /**
   * Starts the continuous low cello/pipe-organ drone bed in D minor (D1, D2, A2).
   * @param {AudioContext} audioCtx Active AudioContext.
   * @param {AudioNode} destination Target bus node.
   * @returns {void}
   */
  function startDroneBed(audioCtx, destination) {
    droneGain = audioCtx.createGain();
    droneGain.gain.value = 0.14;
    droneGain.connect(destination);

    const droneFilter = audioCtx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;
    droneFilter.connect(droneGain);

    const rootSaw = audioCtx.createOscillator();
    rootSaw.type = 'sawtooth';
    rootSaw.frequency.value = 73.42;
    rootSaw.detune.value = -6;
    const rootGain = audioCtx.createGain();
    rootGain.gain.value = 0.34;
    rootSaw.connect(rootGain);
    rootGain.connect(droneFilter);

    const fifthSaw = audioCtx.createOscillator();
    fifthSaw.type = 'triangle';
    fifthSaw.frequency.value = 110.0;
    fifthSaw.detune.value = 5;
    const fifthGain = audioCtx.createGain();
    fifthGain.gain.value = 0.22;
    fifthSaw.connect(fifthGain);
    fifthGain.connect(droneFilter);

    droneSubOsc = audioCtx.createOscillator();
    droneSubOsc.type = 'sine';
    droneSubOsc.frequency.value = 36.71;
    const subGain = audioCtx.createGain();
    subGain.gain.value = 0.36;
    droneSubOsc.connect(subGain);
    subGain.connect(droneGain);

    const lfo = audioCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoDepth = audioCtx.createGain();
    lfoDepth.gain.value = 95;
    lfo.connect(lfoDepth);
    lfoDepth.connect(droneFilter.frequency);

    rootSaw.start();
    fifthSaw.start();
    droneSubOsc.start();
    lfo.start();
  }

  /**
   * Plays a warm plucked harp/lute note with a fast attack and natural decay.
   * @param {number} freq Frequency in Hertz.
   * @param {number} duration Decay duration in seconds.
   * @param {number} volume Peak amplitude before master gain.
   * @returns {void}
   */
  function playHarpPluck(freq, duration, volume) {
    if (!ctx || !lowpassFilter || freq <= 0) {
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const pluckFilter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    harmonic.type = 'sawtooth';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    pluckFilter.type = 'lowpass';
    pluckFilter.frequency.setValueAtTime(1900 + tension * 900, now);
    pluckFilter.frequency.exponentialRampToValueAtTime(320, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(pluckFilter);
    harmonic.connect(pluckFilter);
    pluckFilter.connect(gain);
    gain.connect(lowpassFilter);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + duration + 0.04);
    harmonic.stop(now + duration + 0.04);
  }

  /**
   * Plays a resonant dark medieval bell tone with inharmonic upper partial.
   * @param {number} freq Fundamental frequency in Hertz.
   * @param {number} duration Ring duration in seconds.
   * @param {number} volume Peak amplitude before master gain.
   * @returns {void}
   */
  function playCatacombBell(freq, duration, volume) {
    if (!ctx || !lowpassFilter || freq <= 0) {
      return;
    }
    const now = ctx.currentTime;
    const fund = ctx.createOscillator();
    const partial = ctx.createOscillator();
    const gain = ctx.createGain();
    const partialGain = ctx.createGain();

    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, now);
    partial.type = 'sine';
    partial.frequency.setValueAtTime(freq * 2.41, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    partialGain.gain.setValueAtTime(volume * 0.28, now);
    partialGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.45);

    fund.connect(gain);
    partial.connect(partialGain);
    gain.connect(lowpassFilter);
    partialGain.connect(lowpassFilter);

    fund.start(now);
    partial.start(now);
    fund.stop(now + duration + 0.05);
    partial.stop(now + duration * 0.5);
  }

  /**
   * Plays a slow pipe-organ minor-fifth swell aligned to chord roots.
   * @param {number} rootFreq Root frequency in Hertz.
   * @param {number} duration Swell duration in seconds.
   * @param {number} volume Peak amplitude before master gain.
   * @returns {void}
   */
  function playOrganSwell(rootFreq, duration, volume) {
    if (!ctx || !lowpassFilter || rootFreq <= 0) {
      return;
    }
    const now = ctx.currentTime;
    const ratios = tension >= 0.78 ? [1, 1.0595, 1.498] : [1, 1.189, 1.498];

    for (const ratio of ratios) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * ratio, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume / ratios.length, now + duration * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(lowpassFilter);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }
  }

  /**
   * Plays a deep muffled dungeon war-drum beat.
   * @param {number} volume Peak amplitude before master gain.
   * @returns {void}
   */
  function playWarDrum(volume) {
    if (!ctx || !lowpassFilter) {
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain);
    gain.connect(lowpassFilter);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * Plays a subtle metallic chain/stone shaker pulse during high tension.
   * @param {number} volume Peak amplitude before master gain.
   * @returns {void}
   */
  function playShaker(volume) {
    if (!ctx || !lowpassFilter || !noiseBuffer) {
      return;
    }
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(lowpassFilter);
    source.start(now);
    source.stop(now + 0.055);
  }

  /**
   * Cancels the currently scheduled step timer.
   * @returns {void}
   */
  function stopTimer() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  }

  /**
   * Updates master filter, drone intensity, and volume according to tension and mute state.
   * @returns {void}
   */
  function syncMix() {
    if (!ctx || !lowpassFilter || !masterGain) {
      return;
    }
    const now = ctx.currentTime;
    const targetCutoff = 760 + tension * 1850;
    const targetGain = muted || paused ? 0.0001 : 0.19 + tension * 0.1;
    lowpassFilter.frequency.setTargetAtTime(targetCutoff, now, 0.3);
    masterGain.gain.setTargetAtTime(targetGain, now, 0.18);
    if (droneGain) {
      droneGain.gain.setTargetAtTime(0.14 + tension * 0.12, now, 0.35);
    }
    if (droneSubOsc && tension >= 0.78) {
      droneSubOsc.frequency.setTargetAtTime(38.89, now, 0.8);
    } else if (droneSubOsc) {
      droneSubOsc.frequency.setTargetAtTime(36.71, now, 0.8);
    }
  }

  /**
   * Executes one eighth-note step of the current dungeon phase and schedules the next.
   * @returns {void}
   */
  function tick() {
    if (muted || paused || !active) {
      timerId = null;
      return;
    }
    if (!ctx || ctx.state !== 'running') {
      timerId = window.setTimeout(tick, 220);
      return;
    }
    syncMix();

    const tier = calculateTensionTier(tension);
    const phase = DUNGEON_PHASES[tier];
    const barStep = step % 8;
    const barIndex = Math.floor(step / 8) % phase.chordRoots.length;
    const rootFreq = phase.chordRoots[barIndex];
    const harpFreq = phase.harpPattern[barStep];
    const bellFreq = phase.bellNotes[barStep];
    const stepSeconds = getStepIntervalMs(tension) / 1000;

    if (barStep === 0 && (tier === 'tense' || tier === 'climax' || barIndex % 2 === 0)) {
      playOrganSwell(rootFreq * 2, stepSeconds * 6.5, tier === 'climax' ? 0.24 : 0.16);
    }

    if (harpFreq > 0) {
      playHarpPluck(harpFreq, stepSeconds * 2.6, 0.22 + tension * 0.08);
    }

    if (bellFreq > 0 && (tier !== 'calm' || barIndex % 2 === 0)) {
      playCatacombBell(bellFreq, stepSeconds * 4.8, 0.12 + tension * 0.08);
    }

    if (tier !== 'calm' && (barStep === 0 || (tier === 'climax' && (barStep === 3 || barStep === 6)))) {
      playWarDrum(0.28 + tension * 0.26);
    }

    if ((tier === 'tense' || tier === 'climax') && barStep % 2 === 1) {
      playShaker(tier === 'climax' ? 0.09 : 0.05);
    }

    step++;
    timerId = window.setTimeout(tick, getStepIntervalMs(tension));
  }

  /**
   * Starts the step scheduler if active, unmuted, and not paused.
   * @returns {void}
   */
  function startScheduler() {
    if (timerId !== null || muted || paused || !active) {
      return;
    }
    tick();
  }

  return {
    /**
     * Initializes or resumes Web Audio playback and reports whether the context is running.
     * @returns {boolean} True when audio is actively running.
     */
    unlock() {
      active = true;
      const audioCtx = ensureGraph();
      if (!audioCtx) {
        return false;
      }
      if (audioCtx.state === 'suspended' && !muted && !paused) {
        audioCtx
          .resume()
          .then(() => {
            syncMix();
            startScheduler();
          })
          .catch(() => {});
      }
      syncMix();
      startScheduler();
      return audioCtx.state === 'running';
    },
    /**
     * Synchronizes global mute state with the background music engine.
     * @param {boolean} isMuted Whether global audio should be muted.
     * @returns {void}
     */
    setMuted(isMuted) {
      muted = Boolean(isMuted);
      if (muted) {
        stopTimer();
      }
      syncMix();
      if (!muted && active && !paused) {
        startScheduler();
      }
    },
    /**
     * Pauses or resumes background music playback without altering phrase position.
     * @param {boolean} shouldPause True to pause playback, false to resume.
     * @returns {void}
     */
    setPaused(shouldPause) {
      paused = Boolean(shouldPause);
      if (paused) {
        stopTimer();
      }
      syncMix();
      if (!paused && active && !muted) {
        startScheduler();
      }
    },
    /**
     * Updates dynamic musical tension and phase based on remaining dungeon cards.
     * @param {number} remainingCards Cards left in deck plus active room.
     * @param {number} [totalCards=TOTAL_DECK_CARDS] Total deck size.
     * @returns {{ tension: number, tier: 'calm' | 'rising' | 'tense' | 'climax', name: string }} Computed tension state.
     */
    setProgress(remainingCards, totalCards = TOTAL_DECK_CARDS) {
      tension = calculateTensionLevel(remainingCards, totalCards);
      const tier = calculateTensionTier(tension);
      syncMix();
      return { tension, tier, name: DUNGEON_PHASES[tier].name };
    },
    /**
     * Returns metadata about the active dungeon soundtrack phase and tension level.
     * @returns {{ phase: 'calm' | 'rising' | 'tense' | 'climax', name: string, tension: number, playing: boolean }} Active music snapshot.
     */
    getStatus() {
      const tier = calculateTensionTier(tension);
      return {
        phase: tier,
        name: DUNGEON_PHASES[tier].name,
        tension,
        playing: active && !muted && !paused,
      };
    },
  };
}
