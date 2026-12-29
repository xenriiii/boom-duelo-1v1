import type { BombModifier, GadgetType, SoundEffects } from '../types/game';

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
        { freq: 659.25, start: 0, duration: 0.14 },
        { freq: 880.0, start: 0.085, duration: 0.24 },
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
   * Uplifting 4-note analog triumph sequence
   */
  public playDefuse(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.05;

      const sequence = [
        { freq: 523.25, start: 0, duration: 0.14 },
        { freq: 659.25, start: 0.11, duration: 0.14 },
        { freq: 783.99, start: 0.22, duration: 0.16 },
        { freq: 1046.5, start: 0.34, duration: 0.36 },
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
        { freqs: [261.63, 329.63, 392.0, 523.25], start: 0.0, duration: 0.2 },
        { freqs: [293.66, 369.99, 440.0, 587.33], start: 0.18, duration: 0.2 },
        { freqs: [329.63, 392.0, 493.88, 659.25], start: 0.36, duration: 0.22 },
        { freqs: [261.63, 392.0, 523.25, 659.25, 783.99], start: 0.56, duration: 0.72 },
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

  /**
   * Authentic short radio PTT squelch burst (bandpass noise + dual-tone roger beep)
   */
  public playWalkieTalkie(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Opening PTT static squelch burst
      const squelchIn = ctx.createBufferSource();
      squelchIn.buffer = this.getNoiseBuffer(ctx);
      const bpIn = ctx.createBiquadFilter();
      bpIn.type = 'bandpass';
      bpIn.frequency.setValueAtTime(1650, now);
      bpIn.Q.setValueAtTime(2.4, now);

      const inGain = ctx.createGain();
      inGain.gain.setValueAtTime(0.001, now);
      inGain.gain.linearRampToValueAtTime(0.16, now + 0.01);
      inGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      squelchIn.connect(bpIn);
      bpIn.connect(inGain);
      inGain.connect(ctx.destination);
      squelchIn.start(now);
      squelchIn.stop(now + 0.08);

      // Dual-tone roger beep
      const tones = [
        { freq: 1180, start: 0.065, dur: 0.055 },
        { freq: 1560, start: 0.125, dur: 0.075 },
      ];
      tones.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + start);
        g.gain.linearRampToValueAtTime(0.11, now + start + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.01);
      });

      // Closing squelch tail
      const tailTime = now + 0.2;
      const squelchOut = ctx.createBufferSource();
      squelchOut.buffer = this.getNoiseBuffer(ctx);
      const bpOut = ctx.createBiquadFilter();
      bpOut.type = 'bandpass';
      bpOut.frequency.setValueAtTime(1950, tailTime);
      bpOut.Q.setValueAtTime(2.8, tailTime);

      const outGain = ctx.createGain();
      outGain.gain.setValueAtTime(0.12, tailTime);
      outGain.gain.exponentialRampToValueAtTime(0.001, tailTime + 0.055);

      squelchOut.connect(bpOut);
      bpOut.connect(outGain);
      outGain.connect(ctx.destination);
      squelchOut.start(tailTime);
      squelchOut.stop(tailTime + 0.06);
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Distinct mechanical sound per tactical gadget
   */
  public playGadget(gadget: GadgetType): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      switch (gadget) {
        case 'double_or_nothing': {
          // Heavy toggle lever clack + rising analog power hum
          const clack = ctx.createOscillator();
          clack.type = 'triangle';
          clack.frequency.setValueAtTime(220, now);
          clack.frequency.exponentialRampToValueAtTime(64, now + 0.07);

          const clackGain = ctx.createGain();
          clackGain.gain.setValueAtTime(0.24, now);
          clackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          clack.connect(clackGain);
          clackGain.connect(ctx.destination);
          clack.start(now);
          clack.stop(now + 0.085);

          const snap = ctx.createBufferSource();
          snap.buffer = this.getNoiseBuffer(ctx);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2200, now + 0.03);
          bp.Q.setValueAtTime(2.0, now + 0.03);
          const snapGain = ctx.createGain();
          snapGain.gain.setValueAtTime(0.18, now + 0.03);
          snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          snap.connect(bp);
          bp.connect(snapGain);
          snapGain.connect(ctx.destination);
          snap.start(now + 0.03);
          snap.stop(now + 0.07);

          // Power hum ramp
          const hum = ctx.createOscillator();
          hum.type = 'sawtooth';
          hum.frequency.setValueAtTime(110, now + 0.05);
          hum.frequency.exponentialRampToValueAtTime(220, now + 0.42);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(420, now + 0.05);
          lp.frequency.exponentialRampToValueAtTime(1200, now + 0.42);
          const humGain = ctx.createGain();
          humGain.gain.setValueAtTime(0.001, now + 0.05);
          humGain.gain.linearRampToValueAtTime(0.14, now + 0.14);
          humGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

          hum.connect(lp);
          lp.connect(humGain);
          humGain.connect(ctx.destination);
          hum.start(now + 0.05);
          hum.stop(now + 0.5);
          break;
        }

        case 'handcuffs': {
          // Metallic ratchet lock (4 crisp teeth + final heavy latch)
          const clicks = [0, 0.048, 0.095, 0.145];
          clicks.forEach((offset, i) => {
            const t = now + offset;
            const osc = ctx.createOscillator();
            osc.type = 'square';
            osc.frequency.setValueAtTime(2400 + i * 240, t);
            osc.frequency.exponentialRampToValueAtTime(1100, t + 0.025);

            const hp = ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.setValueAtTime(1600, t);

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.11, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);

            osc.connect(hp);
            hp.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.032);
          });

          const lockTime = now + 0.21;
          const ping = ctx.createOscillator();
          ping.type = 'triangle';
          ping.frequency.setValueAtTime(1820, lockTime);
          ping.frequency.exponentialRampToValueAtTime(920, lockTime + 0.12);
          const pGain = ctx.createGain();
          pGain.gain.setValueAtTime(0.18, lockTime);
          pGain.gain.exponentialRampToValueAtTime(0.001, lockTime + 0.13);
          ping.connect(pGain);
          pGain.connect(ctx.destination);
          ping.start(lockTime);
          ping.stop(lockTime + 0.14);
          break;
        }

        case 'remote_snip': {
          // Electric relay chirp + quick snip
          const relay = ctx.createOscillator();
          relay.type = 'square';
          relay.frequency.setValueAtTime(880, now);
          relay.frequency.setValueAtTime(1320, now + 0.045);
          const rGain = ctx.createGain();
          rGain.gain.setValueAtTime(0.09, now);
          rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          relay.connect(rGain);
          rGain.connect(ctx.destination);
          relay.start(now);
          relay.stop(now + 0.11);

          // Delayed mechanical snip transient
          const snipAt = now + 0.12;
          const noise = ctx.createBufferSource();
          noise.buffer = this.getNoiseBuffer(ctx);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(3000, snipAt);
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.24, snipAt);
          nGain.gain.exponentialRampToValueAtTime(0.001, snipAt + 0.055);
          noise.connect(hp);
          hp.connect(nGain);
          nGain.connect(ctx.destination);
          noise.start(snipAt);
          noise.stop(snipAt + 0.06);

          const blade = ctx.createOscillator();
          blade.type = 'triangle';
          blade.frequency.setValueAtTime(2600, snipAt);
          blade.frequency.exponentialRampToValueAtTime(1450, snipAt + 0.06);
          const bGain = ctx.createGain();
          bGain.gain.setValueAtTime(0.11, snipAt);
          bGain.gain.exponentialRampToValueAtTime(0.001, snipAt + 0.065);
          blade.connect(bGain);
          bGain.connect(ctx.destination);
          blade.start(snipAt);
          blade.stop(snipAt + 0.07);
          break;
        }

        case 'shield_fuse': {
          // Glass fuse snap + protective charge hum
          const snap = ctx.createOscillator();
          snap.type = 'sine';
          snap.frequency.setValueAtTime(2950, now);
          snap.frequency.exponentialRampToValueAtTime(1700, now + 0.045);
          const sGain = ctx.createGain();
          sGain.gain.setValueAtTime(0.14, now);
          sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
          snap.connect(sGain);
          sGain.connect(ctx.destination);
          snap.start(now);
          snap.stop(now + 0.055);

          // Dual-oscillator protective charge hum
          const freqs = [330, 495];
          freqs.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f * 0.85, now + 0.05);
            osc.frequency.exponentialRampToValueAtTime(f, now + 0.34);

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, now + 0.05);
            g.gain.linearRampToValueAtTime(idx === 0 ? 0.13 : 0.09, now + 0.12);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now + 0.05);
            osc.stop(now + 0.44);
          });
          break;
        }

        case 'adrenaline': {
          // Pneumatic hiss + quick mechanical zip
          const hiss = ctx.createBufferSource();
          hiss.buffer = this.getNoiseBuffer(ctx);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1800, now);
          bp.frequency.exponentialRampToValueAtTime(4800, now + 0.18);
          bp.Q.setValueAtTime(1.6, now);

          const hGain = ctx.createGain();
          hGain.gain.setValueAtTime(0.001, now);
          hGain.gain.linearRampToValueAtTime(0.2, now + 0.02);
          hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

          hiss.connect(bp);
          bp.connect(hGain);
          hGain.connect(ctx.destination);
          hiss.start(now);
          hiss.stop(now + 0.24);

          const zip = ctx.createOscillator();
          zip.type = 'sawtooth';
          zip.frequency.setValueAtTime(340, now + 0.12);
          zip.frequency.exponentialRampToValueAtTime(1480, now + 0.28);

          const zFilter = ctx.createBiquadFilter();
          zFilter.type = 'bandpass';
          zFilter.frequency.setValueAtTime(1200, now + 0.12);

          const zGain = ctx.createGain();
          zGain.gain.setValueAtTime(0.14, now + 0.12);
          zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

          zip.connect(zFilter);
          zFilter.connect(zGain);
          zGain.connect(ctx.destination);
          zip.start(now + 0.12);
          zip.stop(now + 0.32);
          break;
        }
      }
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Distinct 0.8s-1.0s intro stinger for each BombModifier type
   */
  public playBombIntro(modifier: BombModifier): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      switch (modifier) {
        case 'standard': {
          // Crisp cartridge latch + steel rivet lock + ready chime
          const thud = ctx.createOscillator();
          thud.type = 'triangle';
          thud.frequency.setValueAtTime(190, now);
          thud.frequency.exponentialRampToValueAtTime(54, now + 0.14);
          const thudG = ctx.createGain();
          thudG.gain.setValueAtTime(0.28, now);
          thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          thud.connect(thudG);
          thudG.connect(ctx.destination);
          thud.start(now);
          thud.stop(now + 0.18);

          [0.18, 0.31].forEach((offset, idx) => {
            const t = now + offset;
            const noise = ctx.createBufferSource();
            noise.buffer = this.getNoiseBuffer(ctx);
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(idx === 0 ? 1900 : 2500, t);
            bp.Q.setValueAtTime(2.8, t);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.18, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
            noise.connect(bp);
            bp.connect(g);
            g.connect(ctx.destination);
            noise.start(t);
            noise.stop(t + 0.05);
          });

          const ready = ctx.createOscillator();
          ready.type = 'triangle';
          ready.frequency.setValueAtTime(523.25, now + 0.44);
          ready.frequency.setValueAtTime(659.25, now + 0.56);
          const rG = ctx.createGain();
          rG.gain.setValueAtTime(0.001, now + 0.44);
          rG.gain.linearRampToValueAtTime(0.14, now + 0.46);
          rG.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
          ready.connect(rG);
          rG.connect(ctx.destination);
          ready.start(now + 0.44);
          ready.stop(now + 0.85);
          break;
        }

        case 'double_detonator': {
          // Twin high-voltage alarm chirp + electric crackle
          [0, 0.24].forEach((offset) => {
            const t = now + offset;
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(740, t);
            osc.frequency.linearRampToValueAtTime(1260, t + 0.14);

            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(2400, t);

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.16, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

            osc.connect(lp);
            lp.connect(g);
            g.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.19);
          });

          // High-voltage arc crackle
          const arcTime = now + 0.46;
          const arc = ctx.createBufferSource();
          arc.buffer = this.getNoiseBuffer(ctx);
          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(3400, arcTime);
          hp.Q.setValueAtTime(1.5, arcTime);
          const aG = ctx.createGain();
          aG.gain.setValueAtTime(0.22, arcTime);
          aG.gain.exponentialRampToValueAtTime(0.001, arcTime + 0.32);
          arc.connect(hp);
          hp.connect(aG);
          aG.connect(ctx.destination);
          arc.start(arcTime);
          arc.stop(arcTime + 0.34);

          const sub = ctx.createOscillator();
          sub.type = 'square';
          sub.frequency.setValueAtTime(110, arcTime);
          const subLp = ctx.createBiquadFilter();
          subLp.type = 'lowpass';
          subLp.frequency.setValueAtTime(380, arcTime);
          const sG = ctx.createGain();
          sG.gain.setValueAtTime(0.14, arcTime);
          sG.gain.exponentialRampToValueAtTime(0.001, arcTime + 0.36);
          sub.connect(subLp);
          subLp.connect(sG);
          sG.connect(ctx.destination);
          sub.start(arcTime);
          sub.stop(arcTime + 0.38);
          break;
        }

        case 'express': {
          // Fast rising turbo whistle + accelerating pulses
          const whistle = ctx.createOscillator();
          whistle.type = 'triangle';
          whistle.frequency.setValueAtTime(320, now);
          whistle.frequency.exponentialRampToValueAtTime(1760, now + 0.62);

          const wG = ctx.createGain();
          wG.gain.setValueAtTime(0.001, now);
          wG.gain.linearRampToValueAtTime(0.15, now + 0.08);
          wG.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

          whistle.connect(wG);
          wG.connect(ctx.destination);
          whistle.start(now);
          whistle.stop(now + 0.75);

          [0.08, 0.24, 0.37, 0.48, 0.57].forEach((offset, idx) => {
            const t = now + offset;
            const pulse = ctx.createOscillator();
            pulse.type = 'square';
            pulse.frequency.setValueAtTime(600 + idx * 180, t);
            const pG = ctx.createGain();
            pG.gain.setValueAtTime(0.08, t);
            pG.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
            pulse.connect(pG);
            pG.connect(ctx.destination);
            pulse.start(t);
            pulse.stop(t + 0.055);
          });
          break;
        }

        case 'blackout': {
          // Electrical power-down buzz + stuttered glitch bursts
          const hum = ctx.createOscillator();
          hum.type = 'sawtooth';
          hum.frequency.setValueAtTime(140, now);
          hum.frequency.exponentialRampToValueAtTime(38, now + 0.85);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(750, now);
          lp.frequency.exponentialRampToValueAtTime(140, now + 0.85);

          const hG = ctx.createGain();
          hG.gain.setValueAtTime(0.18, now);
          hG.gain.setValueAtTime(0.03, now + 0.16);
          hG.gain.setValueAtTime(0.17, now + 0.23);
          hG.gain.setValueAtTime(0.02, now + 0.36);
          hG.gain.setValueAtTime(0.15, now + 0.43);
          hG.gain.exponentialRampToValueAtTime(0.001, now + 0.88);

          hum.connect(lp);
          lp.connect(hG);
          hG.connect(ctx.destination);
          hum.start(now);
          hum.stop(now + 0.9);

          [0.14, 0.35, 0.52].forEach((offset) => {
            const t = now + offset;
            const glitch = ctx.createBufferSource();
            glitch.buffer = this.getNoiseBuffer(ctx);
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(2200, t);
            bp.Q.setValueAtTime(1.8, t);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.16, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
            glitch.connect(bp);
            bp.connect(g);
            g.connect(ctx.destination);
            glitch.start(t);
            glitch.stop(t + 0.06);
          });
          break;
        }

        case 'betting': {
          // Heavy metallic vault tumbler + 3 brass chip clacks
          [0, 0.12, 0.24].forEach((offset, idx) => {
            const t = now + offset;
            const chip = ctx.createOscillator();
            chip.type = 'triangle';
            chip.frequency.setValueAtTime(2100 + idx * 220, t);
            chip.frequency.exponentialRampToValueAtTime(1350, t + 0.045);

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.14, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

            chip.connect(g);
            g.connect(ctx.destination);
            chip.start(t);
            chip.stop(t + 0.06);
          });

          const vaultAt = now + 0.42;
          const vault = ctx.createOscillator();
          vault.type = 'sine';
          vault.frequency.setValueAtTime(145, vaultAt);
          vault.frequency.exponentialRampToValueAtTime(52, vaultAt + 0.24);
          const vG = ctx.createGain();
          vG.gain.setValueAtTime(0.28, vaultAt);
          vG.gain.exponentialRampToValueAtTime(0.001, vaultAt + 0.28);
          vault.connect(vG);
          vG.connect(ctx.destination);
          vault.start(vaultAt);
          vault.stop(vaultAt + 0.3);

          const bell = ctx.createOscillator();
          bell.type = 'triangle';
          bell.frequency.setValueAtTime(880, vaultAt + 0.06);
          const bG = ctx.createGain();
          bG.gain.setValueAtTime(0.12, vaultAt + 0.06);
          bG.gain.exponentialRampToValueAtTime(0.001, vaultAt + 0.44);
          bell.connect(bG);
          bG.connect(ctx.destination);
          bell.start(vaultAt + 0.06);
          bell.stop(vaultAt + 0.46);
          break;
        }

        case 'golden_final': {
          // Dramatic analog brass chord stab (2-hit heroic fanfare stab)
          const stabs = [
            { freqs: [196.0, 293.66, 392.0, 493.88], start: 0.0, dur: 0.24 },
            { freqs: [261.63, 329.63, 392.0, 523.25, 659.25], start: 0.26, dur: 0.68 },
          ];
          stabs.forEach(({ freqs, start, dur }) => {
            const master = ctx.createGain();
            master.gain.setValueAtTime(0.001, now + start);
            master.gain.linearRampToValueAtTime(0.19, now + start + 0.025);
            master.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(2800, now + start);
            lp.frequency.exponentialRampToValueAtTime(950, now + start + dur);

            lp.connect(master);
            master.connect(ctx.destination);

            freqs.forEach((f, idx) => {
              const osc = ctx.createOscillator();
              osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
              osc.frequency.setValueAtTime(f, now + start);
              osc.detune.setValueAtTime(idx % 2 === 0 ? -5 : 5, now + start);

              const vG = ctx.createGain();
              vG.gain.setValueAtTime(1 / freqs.length, now + start);
              osc.connect(vG);
              vG.connect(lp);
              osc.start(now + start);
              osc.stop(now + start + dur + 0.03);
            });
          });
          break;
        }
      }
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Dramatic fuse pop + electric discharge relief chime
   */
  public playShieldSave(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Glass fuse pop
      const pop = ctx.createBufferSource();
      pop.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, now);
      bp.Q.setValueAtTime(1.4, now);

      const popG = ctx.createGain();
      popG.gain.setValueAtTime(0.32, now);
      popG.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      pop.connect(bp);
      bp.connect(popG);
      popG.connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.1);

      // Electric discharge sweep
      const zing = ctx.createOscillator();
      zing.type = 'sawtooth';
      zing.frequency.setValueAtTime(1600, now + 0.02);
      zing.frequency.exponentialRampToValueAtTime(280, now + 0.24);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, now + 0.02);
      const zG = ctx.createGain();
      zG.gain.setValueAtTime(0.14, now + 0.02);
      zG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      zing.connect(lp);
      lp.connect(zG);
      zG.connect(ctx.destination);
      zing.start(now + 0.02);
      zing.stop(now + 0.27);

      // Relief chime (G5 -> C6)
      [
        { freq: 783.99, start: 0.2, dur: 0.18 },
        { freq: 1046.5, start: 0.31, dur: 0.32 },
      ].forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + start);
        g.gain.linearRampToValueAtTime(0.15, now + start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    } catch {
      // Never throw on audio failure
    }
  }

  /**
   * Crisp mechanical coin/token lock click
   */
  public playBetLock(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Metallic token clink
      const clink = ctx.createOscillator();
      clink.type = 'triangle';
      clink.frequency.setValueAtTime(2480, now);
      clink.frequency.exponentialRampToValueAtTime(1680, now + 0.055);

      const cG = ctx.createGain();
      cG.gain.setValueAtTime(0.15, now);
      cG.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      clink.connect(cG);
      cG.connect(ctx.destination);
      clink.start(now);
      clink.stop(now + 0.07);

      // Solid mechanical lock click
      const latchAt = now + 0.055;
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(320, latchAt);
      thump.frequency.exponentialRampToValueAtTime(110, latchAt + 0.05);

      const tG = ctx.createGain();
      tG.gain.setValueAtTime(0.18, latchAt);
      tG.gain.exponentialRampToValueAtTime(0.001, latchAt + 0.055);

      thump.connect(tG);
      tG.connect(ctx.destination);
      thump.start(latchAt);
      thump.stop(latchAt + 0.06);
    } catch {
      // Never throw on audio failure
    }
  }
}

export const soundEngine: SoundEngine = new WebAudioSoundEngine();
