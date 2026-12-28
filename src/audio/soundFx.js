/**
 * Creates a procedural Web Audio API sound effects synthesizer requiring zero external audio files.
 * @returns {object} Sound controller with mute state and game effect methods.
 */
export function createSoundFx() {
  let ctx = null;
  let muted = false;

  /**
   * Lazily initializes or resumes the browser AudioContext when audio is enabled.
   * @returns {AudioContext | null} Active audio context or null if muted/unsupported.
   */
  function ensureContext() {
    if (muted) {
      return null;
    }
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  /**
   * Plays a synthesized tonal oscillator envelope.
   * @param {number} freq Starting frequency in Hertz.
   * @param {OscillatorType} type Waveform type.
   * @param {number} duration Sound duration in seconds.
   * @param {number} [vol=0.14] Peak gain level.
   * @param {number} [delay=0] Start offset in seconds.
   * @param {number | null} [slideTo=null] Optional target frequency for exponential pitch glide.
   * @returns {void}
   */
  function playTone(freq, type, duration, vol = 0.14, delay = 0, slideTo = null) {
    const audioCtx = ensureContext();
    if (!audioCtx) {
      return;
    }
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Plays a bandpass-filtered white noise burst.
   * @param {number} duration Noise duration in seconds.
   * @param {number} [vol=0.12] Peak gain level.
   * @param {number} [delay=0] Start offset in seconds.
   * @param {number} [filterFreq=1200] Center frequency of the bandpass filter in Hertz.
   * @returns {void}
   */
  function playNoise(duration, vol = 0.12, delay = 0, filterFreq = 1200) {
    const audioCtx = ensureContext();
    if (!audioCtx) {
      return;
    }
    const now = audioCtx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      channelData[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(now);
    noise.stop(now + duration);
  }

  return {
    /**
     * Toggles muted audio state.
     * @returns {boolean} True when audio is now muted.
     */
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /**
     * Reports whether audio is currently muted.
     * @returns {boolean} True when muted.
     */
    isMuted() {
      return muted;
    },
    /**
     * Plays a card-dealing slide effect staggered by slot index.
     * @param {number} [index=0] Zero-based deal sequence offset.
     * @returns {void}
     */
    deal(index = 0) {
      playNoise(0.07, 0.08, index * 0.06, 2000);
      playTone(320 + index * 35, 'triangle', 0.06, 0.06, index * 0.06, 520);
    },
    /**
     * Plays a metallic ring when equipping a weapon.
     * @returns {void}
     */
    equip() {
      playTone(580, 'triangle', 0.12, 0.13, 0, 1180);
      playTone(880, 'sine', 0.24, 0.12, 0.05, 1320);
      playNoise(0.06, 0.07, 0, 3500);
    },
    /**
     * Plays a sword slash sound scaled for boss encounters.
     * @param {boolean} [isBoss=false] Whether the struck monster is a boss ace.
     * @returns {void}
     */
    slash(isBoss = false) {
      playNoise(0.14, isBoss ? 0.22 : 0.15, 0, 2200);
      playTone(isBoss ? 140 : 210, 'sawtooth', isBoss ? 0.28 : 0.18, isBoss ? 0.2 : 0.14, 0.02, 48);
      if (isBoss) {
        playTone(90, 'square', 0.32, 0.16, 0.04, 32);
      }
    },
    /**
     * Plays a heavy impact sound for bare-handed combat.
     * @returns {void}
     */
    punch() {
      playTone(150, 'square', 0.16, 0.18, 0, 42);
      playNoise(0.1, 0.14, 0, 600);
    },
    /**
     * Plays an ascending harmonic chime when healing.
     * @returns {void}
     */
    heal() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => playTone(freq, 'sine', 0.14, 0.11, idx * 0.055));
    },
    /**
     * Plays a dull fizzle when a second potion is wasted.
     * @returns {void}
     */
    fizzle() {
      playTone(220, 'sawtooth', 0.18, 0.1, 0, 110);
      playNoise(0.12, 0.07, 0.04, 700);
    },
    /**
     * Plays a rapid shuffle burst when fleeing a room.
     * @returns {void}
     */
    flee() {
      for (let i = 0; i < 4; i++) {
        playNoise(0.06, 0.09, i * 0.045, 1500 - i * 180);
      }
      playTone(300, 'triangle', 0.18, 0.1, 0.12, 180);
    },
    /**
     * Plays a triumphant fanfare on dungeon victory.
     * @returns {void}
     */
    victory() {
      const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.1, 0.2, 0.32, 0.48, 0.58];
      melody.forEach((freq, idx) => playTone(freq, 'square', 0.18, 0.1, times[idx]));
    },
    /**
     * Plays a descending defeat chord sequence.
     * @returns {void}
     */
    defeat() {
      const notes = [293.66, 261.63, 220, 146.83];
      notes.forEach((freq, idx) => playTone(freq, 'sawtooth', 0.28, 0.12, idx * 0.16, freq * 0.92));
    },
  };
}
