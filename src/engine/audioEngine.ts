/**
 * Procedural Web Audio API Engine for Codex Arcanum
 * - 100% copyright-free (0 KB external audio required)
 * - Handles Browser Autoplay policies cleanly via unlockAudio()
 * - Multi-layer Ambient Loops with smooth 1.5s GainNode crossfades
 * - Instant overlapping One-Shot RPG SFX via AudioBufferSourceNode & Oscillators
 * - Supports custom external/local Audio Streams
 */

export type AmbientTrackId = 'rain' | 'wind' | 'tavern' | 'dungeon' | 'forest' | 'combat_drone';
export type SfxId =
  | 'dice'
  | 'nat20'
  | 'nat1'
  | 'sword'
  | 'spell'
  | 'coins'
  | 'door'
  | 'turn'
  | 'thunder'
  | 'horn';

interface ActiveAmbientNode {
  gain: GainNode;
  stop: () => void;
}

class CodexAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientNodes = new Map<AmbientTrackId, ActiveAmbientNode>();
  private ambientVolumes = new Map<AmbientTrackId, number>();
  private masterVolume = 0.7;
  private muted = false;
  private unlocked = false;
  private customAudioEl: HTMLAudioElement | null = null;
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  isMuted(): boolean {
    return this.muted;
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  getAmbientVolume(id: AmbientTrackId): number {
    return this.ambientVolumes.get(id) ?? 0;
  }

  async unlockAudio(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 3);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.unlocked = this.ctx.state === 'running';
    this.emit();
    return this.unlocked;
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.muted ? 0 : this.masterVolume;
    }
    this.emit();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.05);
    }
    if (this.customAudioEl) {
      this.customAudioEl.muted = this.muted;
    }
    this.emit();
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish noise for warmer organic ambience
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  /**
   * Smoothly fades an ambient procedural layer in or out (1.5s crossfade).
   */
  async setAmbientLayer(id: AmbientTrackId, volume: number): Promise<void> {
    const clamped = Math.max(0, Math.min(1, volume));
    this.ambientVolumes.set(id, clamped);

    if (clamped > 0 && !this.isUnlocked()) {
      await this.unlockAudio();
    }
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) {
      this.emit();
      return;
    }

    const existing = this.ambientNodes.get(id);
    const now = this.ctx.currentTime;

    if (clamped <= 0.005) {
      if (existing) {
        existing.gain.gain.cancelScheduledValues(now);
        existing.gain.gain.setValueAtTime(existing.gain.gain.value, now);
        existing.gain.gain.linearRampToValueAtTime(0, now + 1.2);
        const toStop = existing;
        this.ambientNodes.delete(id);
        setTimeout(() => toStop.stop(), 1300);
      }
      this.emit();
      return;
    }

    if (existing) {
      existing.gain.gain.cancelScheduledValues(now);
      existing.gain.gain.setTargetAtTime(clamped * 0.45, now, 0.35);
      this.emit();
      return;
    }

    const node = this.createAmbientSynth(id);
    if (node) {
      node.gain.gain.setValueAtTime(0.0001, now);
      node.gain.gain.linearRampToValueAtTime(clamped * 0.45, now + 1.5);
      this.ambientNodes.set(id, node);
    }
    this.emit();
  }

  private createAmbientSynth(id: AmbientTrackId): ActiveAmbientNode | null {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return null;
    const ctx = this.ctx;
    const outGain = ctx.createGain();
    outGain.connect(this.masterGain);

    const stoppers: Array<() => void> = [];

    if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.6;
      src.connect(bp);
      bp.connect(outGain);
      src.start();
      stoppers.push(() => src.stop());
    } else if (id === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 340;
      lp.Q.value = 3.2;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      src.connect(lp);
      lp.connect(outGain);
      src.start();
      lfo.start();
      stoppers.push(() => {
        src.stop();
        lfo.stop();
      });
    } else if (id === 'tavern') {
      // Warm fireplace rumble + subtle hearth warmth
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;

      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || this.muted) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 600 + Math.random() * 1400;
        g.gain.setValueAtTime(0.04, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.035);
        osc.connect(g);
        g.connect(outGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.04);
      }, 280);

      src.connect(lp);
      lp.connect(outGain);
      src.start();
      stoppers.push(() => {
        src.stop();
        window.clearInterval(crackleTimer);
      });
    } else if (id === 'dungeon') {
      // Subterranean ominous drone
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.value = 55;
      osc2.frequency.value = 82.4;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(outGain);
      osc1.start();
      osc2.start();
      stoppers.push(() => {
        osc1.stop();
        osc2.stop();
      });
    } else if (id === 'forest') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 720;
      hp.Q.value = 1.1;
      src.connect(hp);
      hp.connect(outGain);
      src.start();
      stoppers.push(() => src.stop());
    } else if (id === 'combat_drone') {
      // Pulsing rhythmic low fifth battle tension
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.value = 73.42; // D2
      osc2.frequency.value = 110; // A2
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 240;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 2.1; // heartbeat tension
      const lfoG = ctx.createGain();
      lfoG.gain.value = 95;
      lfo.connect(lfoG);
      lfoG.connect(lp.frequency);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(outGain);
      osc1.start();
      osc2.start();
      lfo.start();
      stoppers.push(() => {
        osc1.stop();
        osc2.stop();
        lfo.stop();
      });
    }

    return {
      gain: outGain,
      stop: () => {
        stoppers.forEach((s) => {
          try {
            s();
          } catch {
            // ignore already stopped
          }
        });
        outGain.disconnect();
      },
    };
  }

  /**
   * Instant zero-latency One-Shot RPG SFX.
   */
  async playSfx(sfx: SfxId): Promise<void> {
    if (this.muted) return;
    if (!this.isUnlocked()) {
      const ok = await this.unlockAudio();
      if (!ok) return;
    }
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (sfx === 'dice') {
      // 3 crisp wood/acrylic clatter taps
      [0, 0.055, 0.12].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + idx * 140 + Math.random() * 120, now + offset);
        osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.045);
        g.gain.setValueAtTime(0.18, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.055);
      });
    } else if (sfx === 'nat20') {
      // Golden arcane arpeggio (D5 -> F#5 -> A5 -> D6)
      [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + i * 0.06);
        g.gain.linearRampToValueAtTime(0.22, now + i * 0.06 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.55);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.6);
      });
    } else if (sfx === 'nat1') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.35);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (sfx === 'sword') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      hp.frequency.exponentialRampToValueAtTime(900, now + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.28);
    } else if (sfx === 'spell') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.32);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (sfx === 'coins') {
      [2100, 2650, 3120].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.12, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.16);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.18);
      });
    } else if (sfx === 'door') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.linearRampToValueAtTime(210, now + 0.28);
      osc.frequency.linearRampToValueAtTime(140, now + 0.48);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.52);
    } else if (sfx === 'turn') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (sfx === 'thunder') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, now);
      lp.frequency.exponentialRampToValueAtTime(55, now + 1.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 1.45);
    } else if (sfx === 'horn') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      osc.frequency.setValueAtTime(146.83, now);
      osc.frequency.linearRampToValueAtTime(155, now + 0.2);
      osc.frequency.linearRampToValueAtTime(146.83, now + 0.9);
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.05);
    }
  }

  playCustomStream(url: string): void {
    this.stopCustomStream();
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = this.muted ? 0 : this.masterVolume;
    audio.muted = this.muted;
    void audio.play().catch(() => {
      // Blocked or invalid URL handled gracefully
    });
    this.customAudioEl = audio;
    this.emit();
  }

  stopCustomStream(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
      this.emit();
    }
  }

  hasCustomStream(): boolean {
    return this.customAudioEl !== null && !this.customAudioEl.paused;
  }

  stopAllAmbience(): void {
    Array.from(this.ambientNodes.keys()).forEach((k) => {
      void this.setAmbientLayer(k, 0);
    });
    this.stopCustomStream();
  }
}

export const audioEngine = new CodexAudioEngine();
