// Synthesized subtle enterprise notification chime using Web Audio API.
// Respects browser autoplay policies, requires prior user gesture, and never throws.

let hasUserInteracted = false;
let audioCtxInstance: AudioContext | null = null;
let interactionListenersAttached = false;
let lastSoundPlayedAt = 0;

function markUserInteraction() {
  hasUserInteracted = true;
  if (audioCtxInstance && audioCtxInstance.state === 'suspended') {
    audioCtxInstance.resume().catch(() => {
      // Ignore autoplay resume errors
    });
  }
}

export function initNotificationSoundListeners(): void {
  if (interactionListenersAttached || typeof window === 'undefined') return;
  interactionListenersAttached = true;

  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'click'];
  events.forEach((evt) => {
    window.addEventListener(evt, markUserInteraction, { passive: true, capture: true });
  });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtxInstance) {
    audioCtxInstance = new AudioCtx();
  }
  return audioCtxInstance;
}

/**
 * Plays a short (~220ms), subtle, professional two-tone enterprise notification tone.
 * Returns true if playback was initiated, false if suppressed/blocked/unavailable.
 */
export function playNotificationSound(): boolean {
  try {
    if (!hasUserInteracted) {
      return false;
    }

    const nowMs = Date.now();
    if (nowMs - lastSoundPlayedAt < 500) {
      return false;
    }

    const ctx = getAudioContext();
    if (!ctx) return false;

    lastSoundPlayedAt = nowMs;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Ignore resume failure
      });
    }

    const now = ctx.currentTime;

    // Subtle master gain envelope
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.07, now + 0.015);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    masterGain.connect(ctx.destination);

    // Note 1: soft E5 (659.25 Hz)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    osc1.connect(masterGain);
    osc1.start(now);
    osc1.stop(now + 0.11);

    // Note 2: soft A5 (880 Hz) gentle resolution
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.08);
    osc2.connect(masterGain);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.24);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('zkc-notification-sound-played', {
          detail: { timestamp: Date.now() },
        })
      );
    }

    return true;
  } catch {
    // Notification failures must never break the HRMS
    return false;
  }
}
