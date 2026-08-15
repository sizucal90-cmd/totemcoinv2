import React, { useState, useEffect, useCallback } from 'react';
import { audioCueEngine, useAudioCues } from './useAudioCues';

// Enhanced Sound Manager using browser Audio API
class SoundManager {
  private static instance: SoundManager;

  private constructor() {}

  static getInstance(): SoundManager {
    if (!SoundManager.instance) {
      SoundManager.instance = new SoundManager();
    }
    return SoundManager.instance;
  }

  setSfxEnabled(enabled: boolean) {
    audioCueEngine.setEnabled(enabled);
  }

  setMasterVolume(volume: number) {
    audioCueEngine.setVolume(volume);
  }

  async playSound(soundName: string) {
    if (!audioCueEngine.isEnabled()) return;
    try {
      switch (soundName) {
        case 'trade':
        case 'trade_fill':
        case 'swap':
          audioCueEngine.playTradeCue();
          break;
        case 'cashout':
        case 'win':
        case 'game_win':
          audioCueEngine.playWinCue();
          break;
        case 'mine_hit':
        case 'loss':
        case 'game_loss':
          audioCueEngine.playLossCue();
          break;
        case 'button_click':
        case 'click':
          audioCueEngine.playClickCue();
          break;
        case 'tile_safe':
          audioCueEngine.playClickCue();
          break;
        default:
          audioCueEngine.playClickCue();
      }
    } catch (e) {
      console.error('Audio play error:', e);
    }
  }
}

export const soundManager = SoundManager.getInstance();

export const useSoundManager = () => {
  const {
    audioCuesEnabled: sfxEnabled,
    setAudioCuesEnabled: setSfxEnabled,
    volume: masterVolume,
    setVolume: setMasterVolume,
    triggerTradeCue,
    triggerWinCue,
    triggerLossCue,
    triggerClickCue,
  } = useAudioCues();

  const playSound = useCallback((name: string) => {
    soundManager.playSound(name);
  }, []);

  return {
    sfxEnabled,
    setSfxEnabled,
    soundEnabled: sfxEnabled,
    setSoundEnabled: setSfxEnabled,
    masterVolume,
    setMasterVolume,
    playSound,
    triggerTradeCue,
    triggerWinCue,
    triggerLossCue,
    triggerClickCue,
  };
};

export { useAudioCues };

