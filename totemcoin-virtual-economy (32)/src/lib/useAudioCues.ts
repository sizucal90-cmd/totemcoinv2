import { useState, useEffect, useCallback } from 'react';

// Storage keys
const STORAGE_KEY_ENABLED = 'totem_audio_cues_enabled';
const STORAGE_KEY_VOLUME = 'totem_audio_volume';
const STORAGE_KEY_TRADE_ENABLED = 'totem_audio_trade_enabled';
const STORAGE_KEY_WIN_ENABLED = 'totem_audio_win_enabled';

class AudioCueEngine {
  private static instance: AudioCueEngine;
  private audioCtx: AudioContext | null = null;
  private enabled: boolean = true;
  private tradeEnabled: boolean = true;
  private winEnabled: boolean = true;
  private volume: number = 0.45;

  private constructor() {
    try {
      const savedEnabled = localStorage.getItem(STORAGE_KEY_ENABLED);
      if (savedEnabled !== null) {
        this.enabled = savedEnabled === 'true';
      }
      const savedVol = localStorage.getItem(STORAGE_KEY_VOLUME);
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          this.volume = parsed;
        }
      }
      const savedTrade = localStorage.getItem(STORAGE_KEY_TRADE_ENABLED);
      if (savedTrade !== null) {
        this.tradeEnabled = savedTrade === 'true';
      }
      const savedWin = localStorage.getItem(STORAGE_KEY_WIN_ENABLED);
      if (savedWin !== null) {
        this.winEnabled = savedWin === 'true';
      }
    } catch {
      // Ignore local storage error in sandboxes
    }
  }

  static getInstance(): AudioCueEngine {
    if (!AudioCueEngine.instance) {
      AudioCueEngine.instance = new AudioCueEngine();
    }
    return AudioCueEngine.instance;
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
      localStorage.setItem(STORAGE_KEY_ENABLED, String(val));
      window.dispatchEvent(new CustomEvent('totem_audio_settings_change'));
    } catch {}
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setTradeEnabled(val: boolean) {
    this.tradeEnabled = val;
    try {
      localStorage.setItem(STORAGE_KEY_TRADE_ENABLED, String(val));
      window.dispatchEvent(new CustomEvent('totem_audio_settings_change'));
    } catch {}
  }

  public isTradeEnabled(): boolean {
    return this.tradeEnabled && this.enabled;
  }

  public setWinEnabled(val: boolean) {
    this.winEnabled = val;
    try {
      localStorage.setItem(STORAGE_KEY_WIN_ENABLED, String(val));
      window.dispatchEvent(new CustomEvent('totem_audio_settings_change'));
    } catch {}
  }

  public isWinEnabled(): boolean {
    return this.winEnabled && this.enabled;
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    try {
      localStorage.setItem(STORAGE_KEY_VOLUME, String(clamped));
      window.dispatchEvent(new CustomEvent('totem_audio_settings_change'));
    } catch {}
  }

  public getVolume(): number {
    return this.volume;
  }

  /**
   * Short, subtle, uplifting financial trade fill chime (Web Audio API)
   */
  public playTradeCue() {
    if (!this.enabled || !this.tradeEnabled || this.volume <= 0) return;
    try {
      this.initCtx();
      if (!this.audioCtx) return;

      const now = this.audioCtx.currentTime;
      const baseGain = this.volume * 0.35;

      // Note 1: D5 (587.33 Hz)
      const osc1 = this.audioCtx.createOscillator();
      const gain1 = this.audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12); // ramp to A5

      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.linearRampToValueAtTime(baseGain, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc1.connect(gain1);
      gain1.connect(this.audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.23);

      // Note 2: Harmonic Sparkle D6 (1174.66 Hz) delayed by 40ms
      const osc2 = this.audioCtx.createOscillator();
      const gain2 = this.audioCtx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1174.66, now + 0.04);
      osc2.frequency.exponentialRampToValueAtTime(1318.51, now + 0.2); // E6

      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.setValueAtTime(0.0001, now + 0.04);
      gain2.gain.linearRampToValueAtTime(baseGain * 0.45, now + 0.055);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc2.connect(gain2);
      gain2.connect(this.audioCtx.destination);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.25);
    } catch (e) {
      console.warn('Trade audio cue playback error:', e);
    }
  }

  /**
   * Short, subtle, rewarding mini-game win chime (Web Audio API arpeggio: C5 -> E5 -> G5 -> C6)
   */
  public playWinCue() {
    if (!this.enabled || !this.winEnabled || this.volume <= 0) return;
    try {
      this.initCtx();
      if (!this.audioCtx) return;

      const now = this.audioCtx.currentTime;
      const notes = [
        { freq: 523.25, time: 0.00, duration: 0.16 }, // C5
        { freq: 659.25, time: 0.06, duration: 0.16 }, // E5
        { freq: 783.99, time: 0.12, duration: 0.18 }, // G5
        { freq: 1046.50, time: 0.18, duration: 0.26 }, // C6
      ];

      const masterGain = this.volume * 0.32;

      notes.forEach(({ freq, time, duration }) => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + time);

        const startTime = now + time;
        const endTime = startTime + duration;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(masterGain, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(startTime);
        osc.stop(endTime + 0.01);
      });
    } catch (e) {
      console.warn('Win audio cue playback error:', e);
    }
  }

  /**
   * Soft, gentle downward cue on loss
   */
  public playLossCue() {
    if (!this.enabled || this.volume <= 0) return;
    try {
      this.initCtx();
      if (!this.audioCtx) return;

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.22);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.volume * 0.28, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {
      console.warn('Loss audio cue playback error:', e);
    }
  }

  /**
   * Tactile UI click
   */
  public playClickCue() {
    if (!this.enabled || this.volume <= 0) return;
    try {
      this.initCtx();
      if (!this.audioCtx) return;

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.volume * 0.18, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.05);
    } catch (e) {}
  }
}

export const audioCueEngine = AudioCueEngine.getInstance();

export interface UseAudioCuesReturn {
  audioCuesEnabled: boolean;
  setAudioCuesEnabled: (enabled: boolean) => void;
  toggleAudioCues: () => void;
  tradeCuesEnabled: boolean;
  setTradeCuesEnabled: (enabled: boolean) => void;
  toggleTradeCues: () => void;
  winCuesEnabled: boolean;
  setWinCuesEnabled: (enabled: boolean) => void;
  toggleWinCues: () => void;
  volume: number;
  setVolume: (vol: number) => void;
  triggerTradeCue: () => void;
  triggerWinCue: () => void;
  triggerLossCue: () => void;
  triggerClickCue: () => void;
}

/**
 * Custom React Hook for triggering subtle, pleasant browser Web Audio API cues
 */
export const useAudioCues = (): UseAudioCuesReturn => {
  const [audioCuesEnabled, setAudioCuesEnabledState] = useState<boolean>(() =>
    audioCueEngine.isEnabled()
  );
  const [tradeCuesEnabled, setTradeCuesEnabledState] = useState<boolean>(() =>
    audioCueEngine.isTradeEnabled()
  );
  const [winCuesEnabled, setWinCuesEnabledState] = useState<boolean>(() =>
    audioCueEngine.isWinEnabled()
  );
  const [volume, setVolumeState] = useState<number>(() =>
    audioCueEngine.getVolume()
  );

  useEffect(() => {
    const handleSync = () => {
      setAudioCuesEnabledState(audioCueEngine.isEnabled());
      setTradeCuesEnabledState(audioCueEngine.isTradeEnabled());
      setWinCuesEnabledState(audioCueEngine.isWinEnabled());
      setVolumeState(audioCueEngine.getVolume());
    };

    window.addEventListener('totem_audio_settings_change', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener('totem_audio_settings_change', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const setAudioCuesEnabled = useCallback((enabled: boolean) => {
    audioCueEngine.setEnabled(enabled);
    setAudioCuesEnabledState(enabled);
  }, []);

  const toggleAudioCues = useCallback(() => {
    setAudioCuesEnabled(!audioCueEngine.isEnabled());
  }, [setAudioCuesEnabled]);

  const setTradeCuesEnabled = useCallback((enabled: boolean) => {
    audioCueEngine.setTradeEnabled(enabled);
    setTradeCuesEnabledState(enabled);
  }, []);

  const toggleTradeCues = useCallback(() => {
    setTradeCuesEnabled(!audioCueEngine.isTradeEnabled());
  }, [setTradeCuesEnabled]);

  const setWinCuesEnabled = useCallback((enabled: boolean) => {
    audioCueEngine.setWinEnabled(enabled);
    setWinCuesEnabledState(enabled);
  }, []);

  const toggleWinCues = useCallback(() => {
    setWinCuesEnabled(!audioCueEngine.isWinEnabled());
  }, [setWinCuesEnabled]);

  const setVolume = useCallback((vol: number) => {
    audioCueEngine.setVolume(vol);
    setVolumeState(vol);
  }, []);

  const triggerTradeCue = useCallback(() => {
    audioCueEngine.playTradeCue();
  }, []);

  const triggerWinCue = useCallback(() => {
    audioCueEngine.playWinCue();
  }, []);

  const triggerLossCue = useCallback(() => {
    audioCueEngine.playLossCue();
  }, []);

  const triggerClickCue = useCallback(() => {
    audioCueEngine.playClickCue();
  }, []);

  return {
    audioCuesEnabled,
    setAudioCuesEnabled,
    toggleAudioCues,
    tradeCuesEnabled,
    setTradeCuesEnabled,
    toggleTradeCues,
    winCuesEnabled,
    setWinCuesEnabled,
    toggleWinCues,
    volume,
    setVolume,
    triggerTradeCue,
    triggerWinCue,
    triggerLossCue,
    triggerClickCue,
  };
};
