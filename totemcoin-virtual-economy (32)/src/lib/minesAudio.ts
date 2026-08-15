// Web Audio Synthesis Engine specifically tailored for Totem Mines
// Pure Web Audio API - no external assets required, crystal-clear low-latency sounds

class MinesAudioEngine {
  private static instance: MinesAudioEngine;
  private audioCtx: AudioContext | null = null;
  private enabled: boolean = true;
  private volume: number = 0.5;

  private constructor() {
    try {
      const savedEnabled = localStorage.getItem('totem_mines_sfx_enabled');
      if (savedEnabled !== null) {
        this.enabled = savedEnabled === 'true';
      }
      const savedVol = localStorage.getItem('totem_mines_volume');
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          this.volume = parsed;
        }
      }
    } catch {
      // Ignore local storage error
    }
  }

  static getInstance(): MinesAudioEngine {
    if (!MinesAudioEngine.instance) {
      MinesAudioEngine.instance = new MinesAudioEngine();
    }
    return MinesAudioEngine.instance;
  }

  private initCtx() {
    if (typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    try {
      localStorage.setItem('totem_mines_sfx_enabled', String(val));
    } catch {}
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('totem_mines_volume', String(this.volume));
    } catch {}
  }

  public getVolume(): number {
    return this.volume;
  }

  // 1. Tactile Click Sound
  public playClick() {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.04);

      gain.gain.setValueAtTime(0.2 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(t);
      osc.stop(t + 0.04);
    } catch {}
  }

  // 2. Game Start: Mysterious Totem Energize Sweep
  public playStart() {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;
      
      // Dual resonant oscillators
      const osc1 = this.audioCtx.createOscillator();
      const osc2 = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(146.83, t); // D3
      osc1.frequency.exponentialRampToValueAtTime(440, t + 0.25); // A4

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(220, t); // A3
      osc2.frequency.exponentialRampToValueAtTime(659.25, t + 0.25); // E5

      gain.gain.setValueAtTime(0.01, t);
      gain.gain.linearRampToValueAtTime(0.3 * this.volume, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.35);
      osc2.stop(t + 0.35);
    } catch {}
  }

  // 3. Safe Tile Reveal: Shimmering Gem Chime with Ascending Pitch
  public playSafe(stepIndex: number) {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;
      // Step scaling frequency: Base D5 (587Hz) scaled up with steps
      const baseFreq = 523.25 * Math.pow(1.06, Math.min(24, stepIndex));
      const harmFreq = baseFreq * 1.5; // Perfect fifth harmonic

      const osc1 = this.audioCtx.createOscillator();
      const osc2 = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(baseFreq, t);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.05, t + 0.15);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(harmFreq, t);
      osc2.frequency.exponentialRampToValueAtTime(harmFreq * 1.08, t + 0.2);

      gain.gain.setValueAtTime(0.35 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.25);
      osc2.stop(t + 0.25);
    } catch {}
  }

  // 4. Mine Hit: Dramatic Explosive Shockwave & Sub-bass Boom
  public playExplosion() {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;

      // Sub-bass heavy thump
      const subOsc = this.audioCtx.createOscillator();
      const subGain = this.audioCtx.createGain();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(140, t);
      subOsc.frequency.exponentialRampToValueAtTime(32, t + 0.45);

      subGain.gain.setValueAtTime(0.6 * this.volume, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      subOsc.connect(subGain);
      subGain.connect(this.audioCtx.destination);

      subOsc.start(t);
      subOsc.stop(t + 0.5);

      // White noise blast
      const bufferSize = this.audioCtx.sampleRate * 0.35;
      const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = this.audioCtx.createBufferSource();
      whiteNoise.buffer = buffer;

      const filter = this.audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, t);
      filter.frequency.exponentialRampToValueAtTime(80, t + 0.35);

      const noiseGain = this.audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.4 * this.volume, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.audioCtx.destination);

      whiteNoise.start(t);
      whiteNoise.stop(t + 0.35);
    } catch {}
  }

  // 5. Cashout: Triumphant Melodic Fanfare (C5 -> E5 -> G5 -> C6)
  public playCashout() {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6

      notes.forEach((freq, idx) => {
        const noteTime = t + idx * 0.08;
        const osc = this.audioCtx!.createOscillator();
        const gain = this.audioCtx!.createGain();

        osc.type = idx === 3 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0.3 * this.volume, noteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + (idx === 3 ? 0.4 : 0.18));

        osc.connect(gain);
        gain.connect(this.audioCtx!.destination);

        osc.start(noteTime);
        osc.stop(noteTime + (idx === 3 ? 0.4 : 0.18));
      });
    } catch {}
  }

  // 6. Big Win Celebration: Radiant Golden Cascade
  public playBigWin() {
    if (!this.enabled || this.volume <= 0) return;
    this.initCtx();
    if (!this.audioCtx) return;

    try {
      const t = this.audioCtx.currentTime;
      // Majestic chord arpeggio + top octave shimmer
      const chord = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];

      chord.forEach((freq, idx) => {
        const noteTime = t + idx * 0.06;
        const osc = this.audioCtx!.createOscillator();
        const gain = this.audioCtx!.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0.35 * this.volume, noteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.5);

        osc.connect(gain);
        gain.connect(this.audioCtx!.destination);

        osc.start(noteTime);
        osc.stop(noteTime + 0.5);
      });
    } catch {}
  }
}

export const minesAudio = MinesAudioEngine.getInstance();
