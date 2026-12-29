import type { SoundEffects } from '../types/game';

const MUTE_STORAGE_KEY = 'boom_duelo_muted_v1';

interface SoundEngine extends SoundEffects {
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  toggleMute: () => boolean;
}

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function readStoredMute(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredMute(value: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(MUTE_STORAGE_KEY, value ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private mode errors
  }
}

class WebAudioSoundEngine implements SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = readStoredMute();

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredMute(muted);
  }

  public toggleMute(): boolean {
    const next = !this.muted;
    this.setMuted(next);
    return next;
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const Ctor = getAudioContextConstructor();
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay resume rejection until next user gesture
        });
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const durationSeconds = 1.2;
    const length = Math.floor(ctx.sampleRate * durationSeconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Crisp short tactile mechanical switch click
   */
  public playClick(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // High mechanical snap transient
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.setValueAtTime(2.2, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.18, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.025);

      // Subtle tactile body thump
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.026);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.12, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Sharp metallic wire-cutters snip (high-pass noise transient + metallic ping)
   */
  public playWireSnip(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // High-pass metallic blade shear noise
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2800, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      noise.connect(hp);
      hp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.06);

      // Metallic jaw ping (inharmonic pair)
      const freqs = [1920, 3260];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.075);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(idx === 0 ? 0.09 : 0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.085);
      });
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Dry mechanical clock tick; when urgent is true, sharper tense high-pitched detonator beep
   */
  public playTick(urgent = false): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (urgent) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1240, now);
        osc.frequency.setValueAtTime(1180, now + 0.045);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2800, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
        return;
      }

      // Dry subtle mechanical clock tick
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, now);
      bp.Q.setValueAtTime(3.0, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.065, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

      noise.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.02);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.016);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.04, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.02);
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Relieving dual-tone analog confirmation chime
   */
  public playSafeCut(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.045;

      const notes = [
        { freq: 659.25, start: 0, duration: 0.14 }, // E5
        { freq: 880.0, start: 0.085, duration: 0.24 }, // A5
      ];

      notes.forEach(({ freq, start, duration }) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);

        const overtone = ctx.createOscillator();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, now + start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.linearRampToValueAtTime(0.15, now + start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.035, now + start);
        overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + start + duration * 0.6);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + duration + 0.01);
        overtone.start(now + start);
        overtone.stop(now + start + duration + 0.01);
      });
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Heavy low-frequency sub-bass boom + filtered white noise crackle/rumble
   */
  public playExplosion(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Sub-bass boom sweep
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.65);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.42, now + 0.015);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.8);

      // Low-mid punch wave
      const punch = ctx.createOscillator();
      punch.type = 'sawtooth';
      punch.frequency.setValueAtTime(92, now);
      punch.frequency.exponentialRampToValueAtTime(34, now + 0.28);

      const punchFilter = ctx.createBiquadFilter();
      punchFilter.type = 'lowpass';
      punchFilter.frequency.setValueAtTime(320, now);

      const punchGain = ctx.createGain();
      punchGain.gain.setValueAtTime(0.22, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      punch.connect(punchFilter);
      punchFilter.connect(punchGain);
      punchGain.connect(ctx.destination);
      punch.start(now);
      punch.stop(now + 0.32);

      // Filtered white noise rumble + crackle
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, now);
      lp.frequency.exponentialRampToValueAtTime(130, now + 0.82);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.38, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);

      noise.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.9);
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Uplifting 3-note analog triumph sequence
   */
  public playDefuse(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.05;

      const sequence = [
        { freq: 523.25, start: 0, duration: 0.14 }, // C5
        { freq: 659.25, start: 0.11, duration: 0.14 }, // E5
        { freq: 783.99, start: 0.22, duration: 0.16 }, // G5
        { freq: 1046.5, start: 0.34, duration: 0.36 }, // C6
      ];

      sequence.forEach(({ freq, start, duration }) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);

        const body = ctx.createOscillator();
        body.type = 'sine';
        body.frequency.setValueAtTime(freq * 0.5, now + start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.linearRampToValueAtTime(0.16, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

        osc.connect(gain);
        body.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + duration + 0.02);
        body.start(now + start);
        body.stop(now + start + duration + 0.02);
      });
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Celebratory indie game show final fanfare chord progression
   */
  public playFanfare(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const chords: Array<{ freqs: number[]; start: number; duration: number }> = [
        { freqs: [261.63, 329.63, 392.0, 523.25], start: 0.0, duration: 0.2 }, // C major
        { freqs: [293.66, 369.99, 440.0, 587.33], start: 0.18, duration: 0.2 }, // D major
        { freqs: [329.63, 392.0, 493.88, 659.25], start: 0.36, duration: 0.22 }, // E minor
        { freqs: [261.63, 392.0, 523.25, 659.25, 783.99], start: 0.56, duration: 0.72 }, // C major finale
      ];

      chords.forEach(({ freqs, start, duration }) => {
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.001, now + start);
        master.gain.linearRampToValueAtTime(0.14, now + start + 0.025);
        master.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now + start);
        filter.frequency.exponentialRampToValueAtTime(1100, now + start + duration);

        filter.connect(master);
        master.connect(ctx.destination);

        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freq, now + start);

          const voiceGain = ctx.createGain();
          voiceGain.gain.setValueAtTime(1 / freqs.length, now + start);

          osc.connect(voiceGain);
          voiceGain.connect(filter);

          osc.start(now + start);
          osc.stop(now + start + duration + 0.03);
        });
      });
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Mechanical cartridge-click / latch clunk for round transitions
   */
  public playModuleSwap(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Cartridge seat clunk
      const clunk = ctx.createOscillator();
      clunk.type = 'triangle';
      clunk.frequency.setValueAtTime(170, now);
      clunk.frequency.exponentialRampToValueAtTime(58, now + 0.085);

      const clunkGain = ctx.createGain();
      clunkGain.gain.setValueAtTime(0.22, now);
      clunkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      clunk.connect(clunkGain);
      clunkGain.connect(ctx.destination);
      clunk.start(now);
      clunk.stop(now + 0.1);

      // Delayed metallic latch lock
      const latchTime = now + 0.095;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, latchTime);
      bp.Q.setValueAtTime(2.6, latchTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.18, latchTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, latchTime + 0.035);

      noise.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(latchTime);
      noise.stop(latchTime + 0.04);

      const ping = ctx.createOscillator();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1380, latchTime);
      ping.frequency.exponentialRampToValueAtTime(860, latchTime + 0.04);

      const pingGain = ctx.createGain();
      pingGain.gain.setValueAtTime(0.08, latchTime);
      pingGain.gain.exponentialRampToValueAtTime(0.001, latchTime + 0.045);

      ping.connect(pingGain);
      pingGain.connect(ctx.destination);
      ping.start(latchTime);
      ping.stop(latchTime + 0.05);
    } catch {
      // Never throw on audio failure
    }
  }
}

export const soundEngine: SoundEngine = new WebAudioSoundEngine();
