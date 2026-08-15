import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Diamond,
  Bomb,
  Volume2,
  VolumeX,
  RotateCcw,
  Sparkles,
  Info,
  ShieldAlert,
  Flame,
  Trophy,
  History,
  BarChart3,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Zap,
  Sliders,
  HelpCircle,
  ArrowUpRight,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { CurrencyIcon } from '../CurrencyIcon';
import { apiFetch } from '../../lib/apiClient';
import { parseWager } from '../../lib/utils';
import { minesAudio } from '../../lib/minesAudio';

interface MinesProps {
  currentUser: {
    id?: string;
    username?: string;
    role?: string;
    tc_balance: number;
  };
  onRefreshUser: () => void;
  defaultWager?: string;
}

interface GameHistoryItem {
  id: string;
  round_id: string;
  username: string;
  wager_tc: number;
  mines: number;
  safe_revealed: number;
  multiplier: number;
  payout_tc: number;
  result: 'WIN' | 'LOSS';
  created_at: string;
}

interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  winRate: number;
  totalWagered: number;
  totalWon: number;
  netProfit: number;
  largestWin: number;
  highestMultiplier: number;
  favoriteMineCount: number;
}

const MINE_OPTIONS = [1, 2, 3, 5, 7, 10, 15, 20, 24];

export const Mines: React.FC<MinesProps> = ({ currentUser, onRefreshUser, defaultWager = '10.0' }) => {
  // Sound Settings
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => minesAudio.isEnabled());
  const [masterVolume, setMasterVolume] = useState<number>(() => minesAudio.getVolume());
  const [showVolumeSlider, setShowVolumeSlider] = useState<boolean>(false);

  // Admin & Test Mode
  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'owner';
  const [isTestMode, setIsTestMode] = useState<boolean>(false);

  // Game States
  const [gameState, setGameState] = useState<'IDLE' | 'ACTIVE' | 'EXPLODED' | 'CASHED_OUT'>('IDLE');
  const [loading, setLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [roundId, setRoundId] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Wager & Mines configuration
  const [wager, setWager] = useState<string>(defaultWager);
  const [mineCount, setMineCount] = useState<number>(3);

  // Board States
  const [revealedTiles, setRevealedTiles] = useState<number[]>([]);
  const [mineLocations, setMineLocations] = useState<number[]>([]);
  const [explodedTileIndex, setExplodedTileIndex] = useState<number | null>(null);
  const [currentMultiplier, setCurrentMultiplier] = useState<number>(1.0);
  const [nextMultiplier, setNextMultiplier] = useState<number>(1.12);
  const [lastWinAmount, setLastWinAmount] = useState<number>(0);
  const [multiplierLadder, setMultiplierLadder] = useState<{ step: number; multiplier: number }[]>([]);

  // Animation triggers
  const [screenShake, setScreenShake] = useState<boolean>(false);
  const [showBigWinModal, setShowBigWinModal] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'GAME' | 'HISTORY' | 'STATS' | 'RULES'>('GAME');

  // History & Stats
  const [historyList, setHistoryList] = useState<GameHistoryItem[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);

  const wagerNum = useMemo(() => parseWager(wager) || 0, [wager]);
  const potentialPayout = useMemo(() => {
    return parseFloat((wagerNum * currentMultiplier).toFixed(2));
  }, [wagerNum, currentMultiplier]);

  const nextPotentialPayout = useMemo(() => {
    return parseFloat((wagerNum * nextMultiplier).toFixed(2));
  }, [wagerNum, nextMultiplier]);

  // Audio Toggles
  const handleToggleSfx = () => {
    const newVal = !sfxEnabled;
    setSfxEnabled(newVal);
    minesAudio.setEnabled(newVal);
    if (newVal) minesAudio.playClick();
  };

  const handleVolumeChange = (v: number) => {
    setMasterVolume(v);
    minesAudio.setVolume(v);
  };

  // Fetch Multiplier Ladder for current mine selection
  useEffect(() => {
    const fetchLadder = async () => {
      try {
        const res = await apiFetch(`/api/games/mines/multipliers?mines=${mineCount}`);
        const data = await res.json();
        if (data && data.steps) {
          setMultiplierLadder(data.steps);
        }
      } catch (err) {
        console.error('Failed to fetch multiplier ladder:', err);
      }
    };
    fetchLadder();
  }, [mineCount]);

  // Restore Active Session on Mount
  useEffect(() => {
    const checkActiveSession = async () => {
      try {
        const res = await apiFetch('/api/games/mines/active');
        const data = await res.json();
        if (data.hasActiveGame && data.game) {
          setGameState('ACTIVE');
          setRoundId(data.game.id);
          setWager(data.game.wager.toString());
          setMineCount(data.game.mines);
          setRevealedTiles(data.game.revealed_tiles || []);
          setCurrentMultiplier(data.game.currentMultiplier || 1.0);
          setNextMultiplier(data.game.nextMultiplier || 1.12);
          setIsTestMode(Boolean(data.game.is_test_mode));
        }
      } catch (err) {
        console.error('Failed to check active mines session:', err);
      }
    };
    checkActiveSession();
    fetchHistoryAndStats();
  }, []);

  // Fetch History & Stats
  const fetchHistoryAndStats = async () => {
    try {
      const [histRes, statsRes] = await Promise.all([
        apiFetch('/api/games/mines/history'),
        apiFetch('/api/games/mines/stats')
      ]);
      if (histRes.ok) {
        const histData = await histRes.json();
        setHistoryList(histData.history || []);
      }
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData.userStats || null);
      }
    } catch (err) {
      console.error('Failed to fetch history/stats:', err);
    }
  };

  // 1. Start Game Handler
  const handleStartGame = async () => {
    if (gameState === 'ACTIVE' || loading) return;
    setErrorMessage(null);

    if (wagerNum <= 0) {
      setErrorMessage('Please enter a valid bet amount greater than 0.');
      return;
    }

    if (!isTestMode && wagerNum > currentUser.tc_balance) {
      setErrorMessage(`Insufficient TC Balance! You need ${wagerNum.toFixed(2)} TC, but currently have ${currentUser.tc_balance.toFixed(2)} TC.`);
      return;
    }

    setLoading(true);
    try {
      minesAudio.playClick();
      const res = await apiFetch('/api/games/mines/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wager_tc: wagerNum,
          mine_count: mineCount,
          is_test_mode: isTestMode
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to start game');
      }

      // Initialize state
      setGameState('ACTIVE');
      setRoundId(data.gameId || `#TM-${Math.floor(10000 + Math.random() * 90000)}`);
      setRevealedTiles([]);
      setMineLocations([]);
      setExplodedTileIndex(null);
      setCurrentMultiplier(1.0);
      setNextMultiplier(data.nextMultiplier || 1.12);
      setLastWinAmount(0);

      minesAudio.playStart();
      if (!isTestMode) onRefreshUser();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error starting game.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Reveal Tile Handler
  const handleRevealTile = async (tileIndex: number) => {
    if (gameState !== 'ACTIVE' || actionLoading || revealedTiles.includes(tileIndex)) return;

    setActionLoading(true);
    setErrorMessage(null);
    minesAudio.playClick();

    try {
      const res = await apiFetch('/api/games/mines/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tile_index: tileIndex })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reveal tile');
      }

      if (data.result === 'LOSS') {
        // Exploded!
        setGameState('EXPLODED');
        setExplodedTileIndex(tileIndex);
        setRevealedTiles((prev) => [...prev, tileIndex]);
        setMineLocations(data.mine_locations || []);
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 600);

        minesAudio.playExplosion();
        if (!isTestMode) onRefreshUser();
        fetchHistoryAndStats();
      } else if (data.result === 'AUTO_CASHOUT') {
        // Cleared entire board of safe tiles!
        setGameState('CASHED_OUT');
        setRevealedTiles((prev) => [...prev, tileIndex]);
        setMineLocations(data.mine_locations || []);
        setCurrentMultiplier(data.currentMultiplier);
        setLastWinAmount(data.payout);

        if (data.currentMultiplier >= 5 || data.payout >= 100) {
          setShowBigWinModal(true);
          minesAudio.playBigWin();
        } else {
          minesAudio.playCashout();
        }

        if (!isTestMode) onRefreshUser();
        fetchHistoryAndStats();
      } else {
        // Safe Tile
        const newRevealed = [...revealedTiles, tileIndex];
        setRevealedTiles(newRevealed);
        setCurrentMultiplier(data.currentMultiplier);
        setNextMultiplier(data.nextMultiplier);

        minesAudio.playSafe(newRevealed.length);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error revealing tile.');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Cash Out Handler
  const handleCashout = async () => {
    if (gameState !== 'ACTIVE' || revealedTiles.length === 0 || actionLoading) return;

    setActionLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiFetch('/api/games/mines/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to cash out');
      }

      setGameState('CASHED_OUT');
      setMineLocations(data.mine_locations || []);
      setCurrentMultiplier(data.multiplier);
      setLastWinAmount(data.payout);

      if (data.multiplier >= 5 || data.payout >= 100) {
        setShowBigWinModal(true);
        minesAudio.playBigWin();
      } else {
        minesAudio.playCashout();
      }

      if (!isTestMode) onRefreshUser();
      fetchHistoryAndStats();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error cashing out.');
    } finally {
      setActionLoading(false);
    }
  };

  // Quick Bet Controls
  const adjustBet = (type: 'MINUS' | 'PLUS' | 'HALF' | 'DOUBLE' | 'MAX' | 'ADD_10' | 'ADD_50' | 'ADD_100') => {
    if (gameState === 'ACTIVE') return;
    minesAudio.playClick();
    let current = parseWager(wager) || 0;
    let nextVal = current;

    switch (type) {
      case 'MINUS':
        nextVal = Math.max(0.1, current - 5);
        break;
      case 'PLUS':
        nextVal = current + 5;
        break;
      case 'HALF':
        nextVal = Math.max(0.1, current / 2);
        break;
      case 'DOUBLE':
        nextVal = current * 2;
        break;
      case 'MAX':
        nextVal = isTestMode ? 1000 : Math.max(0.1, currentUser.tc_balance);
        break;
      case 'ADD_10':
        nextVal = current + 10;
        break;
      case 'ADD_50':
        nextVal = current + 50;
        break;
      case 'ADD_100':
        nextVal = current + 100;
        break;
    }

    setWager(nextVal.toFixed(2));
  };

  const totalSafeTiles = 25 - mineCount;
  const remainingSafeTiles = totalSafeTiles - revealedTiles.length;

  return (
    <div className={`w-full relative transition-all duration-300 ${screenShake ? 'animate-shake' : ''}`}>
      {/* Top Header & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-purple-900/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-600 via-indigo-700 to-purple-950 border border-purple-400/40 flex items-center justify-center shadow-[0_0_20px_rgba(168,85,247,0.35)]">
            <span className="text-xl">⛏️</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                Totem Mines
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Original
              </span>
              {isTestMode && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Test Mode
                </span>
              )}
            </div>
            <p className="text-xs text-purple-200/70">
              Clear mysterious Totem tiles, discover radiant crystals 💎, and cash out before hitting a mine 💥.
            </p>
          </div>
        </div>

        {/* Action / Nav Tabs & Sound Control */}
        <div className="flex items-center gap-2">
          {/* Admin Test Mode Switch */}
          {isAdmin && (
            <button
              onClick={() => {
                if (gameState === 'ACTIVE') return;
                setIsTestMode(!isTestMode);
                minesAudio.playClick();
              }}
              disabled={gameState === 'ACTIVE'}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 ${
                isTestMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                  : 'bg-purple-950/40 text-purple-300/70 border-purple-800/40 hover:text-purple-200'
              }`}
              title="Toggle Admin Test Mode (Simulated Wagers)"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{isTestMode ? 'Test Mode Active' : 'Enable Test Mode'}</span>
            </button>
          )}

          {/* Sound Controls */}
          <div className="relative">
            <button
              onClick={handleToggleSfx}
              onContextMenu={(e) => {
                e.preventDefault();
                setShowVolumeSlider(!showVolumeSlider);
              }}
              className={`p-2.5 rounded-xl border transition-all ${
                sfxEnabled
                  ? 'bg-purple-900/30 border-purple-500/40 text-purple-300 hover:bg-purple-800/40'
                  : 'bg-white/5 border-white/10 text-white/40 hover:text-white/70'
              }`}
              title="Toggle Sound Effects (Right click for Volume)"
            >
              {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Quick Volume Slider Popover */}
            {showVolumeSlider && (
              <div className="absolute right-0 top-12 z-30 bg-[#12072b] border border-purple-500/30 rounded-2xl p-3 shadow-2xl w-48 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-purple-300">
                  <span>Master Volume</span>
                  <span>{Math.round(masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={masterVolume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-full accent-purple-500 cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* View Tabs */}
          <div className="flex items-center bg-black/40 border border-purple-900/40 rounded-xl p-1">
            <button
              onClick={() => setActiveTab('GAME')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                activeTab === 'GAME'
                  ? 'bg-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                  : 'text-purple-300/60 hover:text-purple-200'
              }`}
            >
              Game
            </button>
            <button
              onClick={() => {
                setActiveTab('HISTORY');
                fetchHistoryAndStats();
              }}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                activeTab === 'HISTORY'
                  ? 'bg-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                  : 'text-purple-300/60 hover:text-purple-200'
              }`}
            >
              History
            </button>
            <button
              onClick={() => {
                setActiveTab('STATS');
                fetchHistoryAndStats();
              }}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                activeTab === 'STATS'
                  ? 'bg-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                  : 'text-purple-300/60 hover:text-purple-200'
              }`}
            >
              Stats
            </button>
            <button
              onClick={() => setActiveTab('RULES')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                activeTab === 'RULES'
                  ? 'bg-purple-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                  : 'text-purple-300/60 hover:text-purple-200'
              }`}
            >
              Rules
            </button>
          </div>
        </div>
      </div>

      {/* Test Mode Notification Banner */}
      {isTestMode && (
        <div className="mb-6 p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-between text-xs text-amber-200 shadow-lg">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>⚠️ TEST MODE ACTIVE: Game logic and sounds are simulated. Real balances and player statistics will NOT be affected.</span>
          </div>
          <button
            onClick={() => setIsTestMode(false)}
            disabled={gameState === 'ACTIVE'}
            className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg text-[10px] font-black uppercase text-amber-300 transition-all"
          >
            Exit Test Mode
          </button>
        </div>
      )}

      {/* Error Message Toast */}
      {errorMessage && (
        <div className="mb-6 p-3 bg-red-950/80 border border-red-500/40 rounded-2xl flex items-center justify-between text-xs text-red-200 animate-fadeIn">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-red-400 hover:text-red-200 text-xs font-black uppercase"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW: MAIN GAMEPLAY */}
      {activeTab === 'GAME' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* SIDEBAR CONTROLS (5 cols on lg) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Bet Amount Control Card */}
            <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-purple-300/80 flex items-center gap-1.5">
                  <span>💰 Bet Amount</span>
                </label>
                <div className="text-[10px] font-mono text-purple-300/60">
                  Balance: <strong className="text-white">{currentUser.tc_balance.toFixed(2)} TC</strong>
                </div>
              </div>

              {/* Input field */}
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-purple-400">
                  <CurrencyIcon size={18} />
                </div>
                <input
                  type="text"
                  value={wager}
                  onChange={(e) => setWager(e.target.value)}
                  disabled={gameState === 'ACTIVE'}
                  placeholder="0.00"
                  className="w-full bg-[#05010e] border border-purple-900/50 rounded-2xl py-3.5 pl-12 pr-4 text-white font-mono font-black text-base outline-none focus:border-purple-500/80 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-inner"
                />
              </div>

              {/* Quick Math Buttons */}
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { label: '-5', action: () => adjustBet('MINUS') },
                  { label: '+5', action: () => adjustBet('PLUS') },
                  { label: '½', action: () => adjustBet('HALF') },
                  { label: '2×', action: () => adjustBet('DOUBLE') },
                  { label: 'MAX', action: () => adjustBet('MAX') },
                ].map((btn, i) => (
                  <button
                    key={i}
                    onClick={btn.action}
                    disabled={gameState === 'ACTIVE'}
                    className={`py-2 rounded-xl border text-[10px] font-black uppercase transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                      btn.label === 'MAX'
                        ? 'bg-purple-900/40 border-purple-500/50 text-purple-200 hover:bg-purple-800/60'
                        : 'bg-white/5 border-white/10 text-purple-200/70 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              {/* Quick Preset Chips */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {[
                  { label: '+10 TC', action: () => adjustBet('ADD_10') },
                  { label: '+50 TC', action: () => adjustBet('ADD_50') },
                  { label: '+100 TC', action: () => adjustBet('ADD_100') },
                ].map((chip, i) => (
                  <button
                    key={i}
                    onClick={chip.action}
                    disabled={gameState === 'ACTIVE'}
                    className="py-1.5 rounded-lg border border-purple-900/40 bg-purple-950/20 hover:bg-purple-900/30 text-[9px] font-mono font-bold text-purple-300/80 hover:text-purple-200 transition-all disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mine Count Selector Card */}
            <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-purple-300/80 flex items-center gap-1.5">
                  <span>💣 Number of Mines</span>
                </label>
                <div className="text-[10px] font-mono text-purple-300/60">
                  Safe: <strong className="text-emerald-400">{25 - mineCount}</strong> / 25
                </div>
              </div>

              {/* Mine selection pills */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {MINE_OPTIONS.map((m) => {
                  const isSelected = mineCount === m;
                  return (
                    <button
                      key={m}
                      onClick={() => {
                        if (gameState === 'ACTIVE') return;
                        minesAudio.playClick();
                        setMineCount(m);
                      }}
                      disabled={gameState === 'ACTIVE'}
                      className={`py-2 px-1 rounded-xl border text-xs font-mono font-black transition-all flex flex-col items-center justify-center gap-0.5 disabled:opacity-40 ${
                        isSelected
                          ? 'bg-purple-600 border-purple-400 text-white shadow-[0_0_15px_rgba(168,85,247,0.5)] scale-[1.02]'
                          : 'bg-white/5 border-white/5 text-purple-300/60 hover:border-purple-500/30 hover:text-purple-200'
                      }`}
                    >
                      <span>{m}</span>
                      <span className="text-[8px] font-sans font-normal opacity-70">
                        {m === 1 ? 'mine' : 'mines'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Round Statistics & Multiplier Overview */}
            <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-5 shadow-xl space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {/* Current Multiplier */}
                <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-3 text-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-purple-300/60 block mb-0.5">
                    Current Multiplier
                  </span>
                  <div className="text-xl font-mono font-black text-purple-300">
                    {currentMultiplier.toFixed(2)}×
                  </div>
                </div>

                {/* Potential Win */}
                <div className="bg-black/40 border border-emerald-500/30 rounded-2xl p-3 text-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400/80 block mb-0.5">
                    Potential Win
                  </span>
                  <div className="text-xl font-mono font-black text-emerald-400 flex items-center justify-center gap-1">
                    <span>{potentialPayout.toFixed(2)}</span>
                    <CurrencyIcon size={14} />
                  </div>
                </div>
              </div>

              {/* Status Row */}
              <div className="flex items-center justify-between text-[10px] font-mono text-purple-300/70 px-1 pt-1 border-t border-purple-900/30">
                <span>
                  Safe revealed: <strong>{revealedTiles.length}</strong> / {totalSafeTiles}
                </span>
                <span>
                  Next tile: <strong className="text-purple-200">{nextMultiplier.toFixed(2)}×</strong> ({nextPotentialPayout.toFixed(2)} TC)
                </span>
              </div>
            </div>

            {/* Action Buttons (Start / Cashout) */}
            <div className="space-y-2 pt-1">
              {gameState !== 'ACTIVE' ? (
                <button
                  onClick={handleStartGame}
                  disabled={loading || wagerNum <= 0 || (!isTestMode && wagerNum > currentUser.tc_balance)}
                  className="w-full py-4 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-[0.2em] bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-[0_0_25px_rgba(168,85,247,0.45)] transition-all transform active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2 border border-purple-400/30"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Generating Board...</span>
                    </>
                  ) : (
                    <>
                      <span>▶ START GAME</span>
                      <span className="font-mono text-xs opacity-80">({wagerNum.toFixed(2)} TC)</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  onClick={handleCashout}
                  disabled={actionLoading || revealedTiles.length === 0}
                  className={`w-full py-4 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-[0.2em] transition-all transform active:scale-[0.98] flex items-center justify-center gap-2 border ${
                    revealedTiles.length > 0
                      ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-[0_0_25px_rgba(16,185,129,0.45)] border-emerald-400/40 cursor-pointer'
                      : 'bg-white/5 text-white/30 border-white/5 cursor-not-allowed'
                  }`}
                >
                  {actionLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing Cashout...</span>
                    </>
                  ) : revealedTiles.length === 0 ? (
                    <span>Reveal 1 Safe Tile to Cashout</span>
                  ) : (
                    <>
                      <span>💰 CASH OUT</span>
                      <span className="font-mono text-xs">
                        +{potentialPayout.toFixed(2)} TC ({currentMultiplier.toFixed(2)}×)
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* 5x5 GAME BOARD SECTION (7 cols on lg) */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center bg-[#070114]/90 border border-purple-900/40 rounded-3xl p-5 sm:p-8 shadow-2xl relative overflow-hidden min-h-[480px]">
            {/* Ambient Background Aura */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

            {/* Top Multiplier Progress Ribbon (Ladder preview) */}
            <div className="w-full mb-6 relative z-10 overflow-x-auto no-scrollbar">
              <div className="flex items-center justify-center gap-1.5 min-w-max px-2 py-1 bg-black/50 border border-purple-900/40 rounded-2xl">
                {multiplierLadder.slice(0, 8).map((stepItem) => {
                  const isCurrent = revealedTiles.length === stepItem.step;
                  const isPassed = revealedTiles.length > stepItem.step;
                  const isNext = revealedTiles.length + 1 === stepItem.step && gameState === 'ACTIVE';

                  return (
                    <div
                      key={stepItem.step}
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold transition-all border ${
                        isCurrent
                          ? 'bg-purple-600 border-purple-400 text-white shadow-[0_0_12px_rgba(168,85,247,0.6)] scale-105'
                          : isPassed
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : isNext
                          ? 'bg-purple-900/30 border-purple-500/50 text-purple-200 animate-pulse'
                          : 'bg-white/5 border-white/5 text-purple-300/40'
                      }`}
                    >
                      <span>{stepItem.multiplier.toFixed(2)}×</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5x5 TOTEM GRID */}
            <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5 relative z-10 w-full max-w-[420px]">
              {Array.from({ length: 25 }).map((_, i) => {
                const isRevealed = revealedTiles.includes(i);
                const isMineLocation = mineLocations.includes(i);
                const isExplodedMine = explodedTileIndex === i;
                const isSafeTile = isRevealed && !isMineLocation;
                const isUnrevealedMineAtEnd = (gameState === 'EXPLODED' || gameState === 'CASHED_OUT') && !isRevealed && isMineLocation;
                const isUnrevealedSafeAtEnd = gameState === 'CASHED_OUT' && !isRevealed && !isMineLocation;

                return (
                  <motion.button
                    key={i}
                    whileHover={
                      gameState === 'ACTIVE' && !isRevealed
                        ? { scale: 1.05, y: -2 }
                        : {}
                    }
                    whileTap={
                      gameState === 'ACTIVE' && !isRevealed
                        ? { scale: 0.95 }
                        : {}
                    }
                    onClick={() => handleRevealTile(i)}
                    disabled={gameState !== 'ACTIVE' || isRevealed || actionLoading}
                    className={`aspect-square w-full rounded-2xl flex items-center justify-center transition-all relative select-none cursor-pointer disabled:cursor-default overflow-hidden ${
                      isExplodedMine
                        ? 'bg-red-600/30 border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.6)] animate-shake border-2'
                        : isSafeTile
                        ? 'bg-gradient-to-br from-emerald-500/20 via-purple-900/40 to-emerald-950/60 border-emerald-500/60 shadow-[0_0_20px_rgba(16,185,129,0.35)] border'
                        : isUnrevealedMineAtEnd
                        ? 'bg-red-950/30 border-red-500/30 border'
                        : isUnrevealedSafeAtEnd
                        ? 'bg-emerald-950/20 border-emerald-500/20 border'
                        : 'bg-gradient-to-b from-[#180938] to-[#0d0322] border-purple-800/40 hover:border-purple-400/60 hover:shadow-[0_0_15px_rgba(168,85,247,0.25)] border shadow-lg'
                    }`}
                  >
                    {/* Hidden Tile Totem Face / Glyph */}
                    {!isRevealed && !isUnrevealedMineAtEnd && !isUnrevealedSafeAtEnd && (
                      <div className="flex flex-col items-center justify-center opacity-60 group-hover:opacity-100 transition-opacity">
                        <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-purple-500/20 border border-purple-400/30 flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-sm bg-purple-300" />
                        </div>
                      </div>
                    )}

                    {/* Safe 💎 Crystal Reveal Animation */}
                    <AnimatePresence>
                      {isSafeTile && (
                        <motion.div
                          initial={{ scale: 0, rotate: -45, opacity: 0 }}
                          animate={{ scale: 1, rotate: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 350, damping: 20 }}
                          className="flex flex-col items-center justify-center"
                        >
                          <div className="relative">
                            <Diamond className="w-7 h-7 sm:w-9 sm:h-9 text-emerald-400 fill-emerald-400/30 drop-shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
                            <Sparkles className="w-3.5 h-3.5 text-purple-200 absolute -top-1 -right-1 animate-spin" />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Exploded Mine 💥 Animation */}
                    <AnimatePresence>
                      {isExplodedMine && (
                        <motion.div
                          initial={{ scale: 0, scaleY: 0 }}
                          animate={{ scale: [1, 1.2, 1], rotate: [0, -10, 10, 0] }}
                          transition={{ duration: 0.4 }}
                          className="flex flex-col items-center justify-center text-red-500"
                        >
                          <Bomb className="w-8 h-8 sm:w-10 sm:h-10 fill-red-500/40 text-red-400 drop-shadow-[0_0_18px_rgba(239,68,68,0.9)] animate-pulse" />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Ghost Mines Revealed After Round End */}
                    {isUnrevealedMineAtEnd && !isExplodedMine && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 0.5 }}
                        className="text-red-400"
                      >
                        <Bomb className="w-5 h-5 sm:w-7 sm:h-7" />
                      </motion.div>
                    )}

                    {/* Ghost Safe Gems Revealed After Cashout */}
                    {isUnrevealedSafeAtEnd && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 0.4 }}
                        className="text-emerald-400"
                      >
                        <Diamond className="w-5 h-5 sm:w-6 sm:h-6" />
                      </motion.div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* End of Round Overlay Banners */}
            <AnimatePresence>
              {gameState === 'EXPLODED' && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-6 p-4 bg-red-950/90 border border-red-500/50 rounded-2xl text-center space-y-1 z-20 shadow-2xl w-full max-w-sm"
                >
                  <div className="text-red-400 font-black uppercase text-base flex items-center justify-center gap-1.5">
                    <Bomb className="w-5 h-5" /> MINE EXPLODED!
                  </div>
                  <p className="text-xs text-red-200/80 font-mono">
                    Bet lost: <strong>-{wagerNum.toFixed(2)} TC</strong>
                  </p>
                  <button
                    onClick={() => setGameState('IDLE')}
                    className="mt-2 px-5 py-2 bg-red-600/30 hover:bg-red-600/50 border border-red-500/50 rounded-xl text-[10px] font-black uppercase tracking-wider text-white transition-all cursor-pointer"
                  >
                    Play Again
                  </button>
                </motion.div>
              )}

              {gameState === 'CASHED_OUT' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-6 p-4 bg-emerald-950/90 border border-emerald-500/50 rounded-2xl text-center space-y-1 z-20 shadow-2xl w-full max-w-sm"
                >
                  <div className="text-emerald-400 font-black uppercase text-base flex items-center justify-center gap-1.5">
                    <Trophy className="w-5 h-5" /> 🎉 CASHED OUT!
                  </div>
                  <p className="text-xs text-emerald-200/90 font-mono">
                    Multiplier: <strong>{currentMultiplier.toFixed(2)}×</strong> &bull; Payout: <strong className="text-white">+{lastWinAmount.toFixed(2)} TC</strong>
                  </p>
                  <button
                    onClick={() => setGameState('IDLE')}
                    className="mt-2 px-5 py-2 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/50 rounded-xl text-[10px] font-black uppercase tracking-wider text-white transition-all cursor-pointer"
                  >
                    Play Again
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* VIEW: RECENT GAMES HISTORY */}
      {activeTab === 'HISTORY' && (
        <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
              <History className="w-5 h-5 text-purple-400" /> Recent Totem Mines Games
            </h2>
            <button
              onClick={fetchHistoryAndStats}
              className="p-2 bg-purple-950/40 hover:bg-purple-900/40 border border-purple-800/40 rounded-xl text-purple-300 transition-all"
              title="Refresh History"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-purple-900/40 text-[10px] text-purple-300/60 uppercase">
                  <th className="py-3 px-3">Round ID</th>
                  <th className="py-3 px-3">Player</th>
                  <th className="py-3 px-3">Bet</th>
                  <th className="py-3 px-3">Mines</th>
                  <th className="py-3 px-3">Safe</th>
                  <th className="py-3 px-3">Multiplier</th>
                  <th className="py-3 px-3">Payout</th>
                  <th className="py-3 px-3">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-950/40">
                {historyList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-purple-300/40 font-sans">
                      No game history found. Start playing to see your recent rounds!
                    </td>
                  </tr>
                ) : (
                  historyList.map((item) => (
                    <tr key={item.id} className="hover:bg-purple-900/10 transition-colors">
                      <td className="py-3 px-3 text-purple-300 font-bold">{item.round_id}</td>
                      <td className="py-3 px-3 text-white">{item.username}</td>
                      <td className="py-3 px-3 text-purple-200">{item.wager_tc.toFixed(2)} TC</td>
                      <td className="py-3 px-3 text-purple-300/70">{item.mines} 💣</td>
                      <td className="py-3 px-3 text-emerald-400">{item.safe_revealed} 💎</td>
                      <td className="py-3 px-3 font-bold text-white">
                        {item.result === 'WIN' ? `${item.multiplier.toFixed(2)}×` : '0.00×'}
                      </td>
                      <td className="py-3 px-3 font-bold">
                        {item.result === 'WIN' ? (
                          <span className="text-emerald-400">+{item.payout_tc.toFixed(2)} TC</span>
                        ) : (
                          <span className="text-red-400/80">0.00 TC</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            item.result === 'WIN'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-red-500/20 text-red-300 border border-red-500/30'
                          }`}
                        >
                          {item.result === 'WIN' ? 'CASHED OUT' : 'EXPLODED'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW: STATISTICS */}
      {activeTab === 'STATS' && (
        <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-purple-400" /> Totem Mines Statistics
            </h2>
            <button
              onClick={fetchHistoryAndStats}
              className="p-2 bg-purple-950/40 hover:bg-purple-900/40 border border-purple-800/40 rounded-xl text-purple-300 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {stats ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Games Played
                </span>
                <div className="text-2xl font-mono font-black text-white">{stats.gamesPlayed}</div>
              </div>

              <div className="bg-black/40 border border-emerald-500/30 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400/80 block mb-1">
                  Win Rate
                </span>
                <div className="text-2xl font-mono font-black text-emerald-400">{stats.winRate}%</div>
              </div>

              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Total Wagered
                </span>
                <div className="text-2xl font-mono font-black text-purple-200">{stats.totalWagered.toFixed(2)} TC</div>
              </div>

              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Net Profit
                </span>
                <div className={`text-2xl font-mono font-black ${stats.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {stats.netProfit >= 0 ? `+${stats.netProfit.toFixed(2)}` : stats.netProfit.toFixed(2)} TC
                </div>
              </div>

              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Highest Multiplier
                </span>
                <div className="text-2xl font-mono font-black text-purple-300">{stats.highestMultiplier.toFixed(2)}×</div>
              </div>

              <div className="bg-black/40 border border-emerald-500/30 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400/80 block mb-1">
                  Largest Win
                </span>
                <div className="text-2xl font-mono font-black text-emerald-400">+{stats.largestWin.toFixed(2)} TC</div>
              </div>

              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Games Won
                </span>
                <div className="text-2xl font-mono font-black text-emerald-300">{stats.gamesWon}</div>
              </div>

              <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 text-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300/60 block mb-1">
                  Favorite Mines
                </span>
                <div className="text-2xl font-mono font-black text-white">{stats.favoriteMineCount} 💣</div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-purple-300/40 font-sans">
              No statistics available yet.
            </div>
          )}
        </div>
      )}

      {/* VIEW: GAME RULES & PROVABLE FAIRNESS */}
      {activeTab === 'RULES' && (
        <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-4 text-purple-200/90 leading-relaxed text-sm">
          <h2 className="text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-purple-400" /> Totem Mines Rules & Guide
          </h2>

          <div className="space-y-3 pt-2">
            <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4">
              <h3 className="font-bold text-white text-base mb-1">🎮 How to Play</h3>
              <p className="text-xs text-purple-300/80">
                1. Select your <strong>Bet Amount</strong> and choose the <strong>Number of Mines</strong> (from 1 to 24) on the 5×5 grid (25 tiles total).
                <br />
                2. Click <strong>▶ START GAME</strong> to begin.
                <br />
                3. Click any unrevealed tile. If you find a <strong>💎 Totem Crystal</strong>, your payout multiplier increases!
                <br />
                4. At any time after finding at least 1 crystal, click <strong>💰 CASH OUT</strong> to secure your profit.
                <br />
                5. If you hit a <strong>💥 Mine</strong>, the round ends and your bet is lost.
              </p>
            </div>

            <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4">
              <h3 className="font-bold text-white text-base mb-1">🛡️ Server-Authoritative & Fair Generation</h3>
              <p className="text-xs text-purple-300/80">
                Mine locations are generated server-side using cryptographically secure randomness at the start of each round. All multiplier progressions and payouts are computed and verified by the server engine.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* BIG WIN CELEBRATION MODAL */}
      <AnimatePresence>
        {showBigWinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.8, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.8, y: 20 }}
              className="bg-gradient-to-b from-[#1c083e] to-[#090216] border-2 border-emerald-400 rounded-3xl p-8 max-w-md w-full text-center shadow-[0_0_50px_rgba(16,185,129,0.5)] space-y-4 relative overflow-hidden"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_25px_rgba(52,211,153,0.6)]">
                <Trophy className="w-8 h-8 text-emerald-300" />
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
                🌟 MASSIVE WIN!
              </h2>

              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-mono font-black text-emerald-400">
                  +{lastWinAmount.toFixed(2)} TC
                </div>
                <div className="text-sm font-mono text-purple-300">
                  Multiplier: <strong>{currentMultiplier.toFixed(2)}×</strong>
                </div>
              </div>

              <p className="text-xs text-purple-200/80 font-sans">
                Incredible extraction! You successfully uncovered {revealedTiles.length} Totem Crystals!
              </p>

              <button
                onClick={() => {
                  setShowBigWinModal(false);
                  setGameState('IDLE');
                }}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs uppercase tracking-widest rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-all cursor-pointer"
              >
                Collect Payout
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Re-export as TotemMines
export const TotemMines = Mines;
export default Mines;
