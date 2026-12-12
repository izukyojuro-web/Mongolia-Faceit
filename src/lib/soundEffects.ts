const SOUND_STORAGE_KEY = 'mf_sound_enabled';

let audioCtx: AudioContext | null = null;
let listenersAttached = false;

export function isSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function ensureAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;
  const handleGesture = () => {
    unlockAudioContext();
  };
  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });
}

interface ToneOptions {
  freq: number;
  endFreq?: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  gain?: number;
}

function playTone(ctx: AudioContext, opts: ToneOptions): void {
  const now = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }

  const peak = opts.gain ?? 0.14;
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peak, now + 0.015);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

function withUnlockedAudio(fn: (ctx: AudioContext) => void): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => fn(ctx))
      .catch(() => {});
    return;
  }
  fn(ctx);
}

/**
 * High-impact FACEIT-style Ready Check / Match Found chime.
 */
export function playMatchFoundSound(): void {
  withUnlockedAudio((ctx) => {
    // Sub impact + crisp ascending esports chime
    playTone(ctx, { freq: 110, endFreq: 55, duration: 0.35, delay: 0, type: 'sine', gain: 0.22 });
    playTone(ctx, { freq: 659.25, duration: 0.16, delay: 0.0, type: 'triangle', gain: 0.16 }); // E5
    playTone(ctx, { freq: 830.61, duration: 0.16, delay: 0.09, type: 'triangle', gain: 0.16 }); // G#5
    playTone(ctx, { freq: 987.77, duration: 0.22, delay: 0.18, type: 'triangle', gain: 0.18 }); // B5
    playTone(ctx, { freq: 1318.51, duration: 0.45, delay: 0.28, type: 'sine', gain: 0.19 }); // E6
  });
}

/**
 * Tactile confirmation cue when clicking Accept or receiving readiness confirmation.
 */
export function playAcceptClickSound(): void {
  withUnlockedAudio((ctx) => {
    playTone(ctx, { freq: 880, duration: 0.09, delay: 0, type: 'sine', gain: 0.13 });
    playTone(ctx, { freq: 1174.66, duration: 0.16, delay: 0.06, type: 'triangle', gain: 0.14 });
  });
}

/**
 * Subtle urgent tick for the final 5 seconds of Ready Check.
 */
export function playCountdownTickSound(urgent: boolean): void {
  withUnlockedAudio((ctx) => {
    playTone(ctx, {
      freq: urgent ? 1046.5 : 783.99,
      duration: urgent ? 0.09 : 0.07,
      delay: 0,
      type: 'sine',
      gain: urgent ? 0.13 : 0.08,
    });
  });
}

/**
 * Resonant fanfare when a lobby transitions into a live match / map ready / match in progress.
 */
export function playMatchStartSound(): void {
  withUnlockedAudio((ctx) => {
    playTone(ctx, { freq: 98, endFreq: 65, duration: 0.4, delay: 0, type: 'sine', gain: 0.22 });
    playTone(ctx, { freq: 523.25, duration: 0.18, delay: 0, type: 'sawtooth', gain: 0.08 }); // C5
    playTone(ctx, { freq: 659.25, duration: 0.18, delay: 0.1, type: 'triangle', gain: 0.14 }); // E5
    playTone(ctx, { freq: 783.99, duration: 0.22, delay: 0.2, type: 'triangle', gain: 0.16 }); // G5
    playTone(ctx, { freq: 1046.5, duration: 0.5, delay: 0.31, type: 'triangle', gain: 0.19 }); // C6
  });
}

/**
 * Soft ping when entering or filling a matchmaking lobby slot.
 */
export function playLobbyJoinSound(): void {
  withUnlockedAudio((ctx) => {
    playTone(ctx, { freq: 587.33, duration: 0.1, delay: 0, type: 'sine', gain: 0.09 });
    playTone(ctx, { freq: 783.99, duration: 0.14, delay: 0.07, type: 'sine', gain: 0.1 });
  });
}

/**
 * Descending alert when a ready check fails or player is removed.
 */
export function playErrorOrKickSound(): void {
  withUnlockedAudio((ctx) => {
    playTone(ctx, { freq: 392.0, duration: 0.16, delay: 0, type: 'sawtooth', gain: 0.1 });
    playTone(ctx, { freq: 261.63, duration: 0.26, delay: 0.14, type: 'sawtooth', gain: 0.11 });
  });
}
