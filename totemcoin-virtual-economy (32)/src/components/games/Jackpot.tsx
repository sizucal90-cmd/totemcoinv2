import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useSoundManager } from '../../lib/soundManager';
import { 
  Trophy, History, Users, Timer, ShieldCheck, TrendingUp, Sparkles, 
  Flame, Award, AlertCircle, Volume2, VolumeX, Settings, RefreshCw, ChevronRight, CheckCircle2 
} from 'lucide-react';
import { CurrencyIcon } from '../CurrencyIcon';
import { parseWager } from '../../lib/utils';
import { apiFetch } from '../../lib/apiClient';

interface JackpotEntry {
  userId: string;
  username: string;
  avatar?: string;
  amount: number;
  tickets: number;
  joinedAt: string;
}

interface CompletedRound {
  id: string;
  roundNumber: number;
  totalPot: number;
  totalTickets: number;
  entries: JackpotEntry[];
  winner: {
    userId: string;
    username: string;
    amountWon: number;
    winningTicket: number;
    totalTickets: number;
    probability: number;
  } | null;
  startTime: string;
  endTime: string;
  completedAt?: string;
}

interface JackpotProps {
  currentUser: any;
  onRefreshUser: () => void;
  defaultWager: string;
  isAdmin?: boolean;
}

export const Jackpot: React.FC<JackpotProps> = ({ currentUser, onRefreshUser, defaultWager, isAdmin }) => {
  const { playSound, soundEnabled, setSoundEnabled } = useSoundManager();
  
  const [roundData, setRoundData] = useState<any>(null);
  const [history, setHistory] = useState<CompletedRound[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(60);
  const [betAmount, setBetAmount] = useState(defaultWager || '50');
  const [isEntering, setIsEntering] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Sorting mode for live players list
  const [playerSort, setPlayerSort] = useState<'contribution' | 'chance' | 'recent'>('contribution');

  // Selected completed round for detailed inspection modal
  const [selectedRoundModal, setSelectedRoundModal] = useState<CompletedRound | null>(null);

  // Admin panel state tab
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminConfigForm, setAdminConfigForm] = useState({
    minEntry: 5,
    maxEntry: 10000,
    roundDurationSeconds: 60,
    maxPlayers: 50,
    enabled: true,
    maintenanceMode: false,
    houseFeePercent: 1.0,
    testMode: false,
    reason: ''
  });

  // Dramatic Winner Reveal Animation State
  const [drawingState, setDrawingState] = useState<'IDLE' | 'LOCKED' | 'SHUFFLING' | 'ROLLING' | 'REVEALED'>('IDLE');
  const [recentWinnerPopup, setRecentWinnerPopup] = useState<any>(null);

  const isMountedRef = useRef(true);
  const socketRef = useRef<WebSocket | null>(null);
  const previousStatusRef = useRef<string>('ACTIVE');

  const currentUserId = currentUser?.id ? String(currentUser.id) : null;

  // Fetch Jackpot state via REST
  const fetchJackpotState = useCallback(async () => {
    try {
      const res = await apiFetch('/api/games/jackpot/state');
      if (res.ok) {
        const data = await res.json();
        if (data && isMountedRef.current) {
          const current = data.currentRound;
          setRoundData(current);
          setRemainingSeconds(current.remainingSeconds || 60);
          if (Array.isArray(data.history)) setHistory(data.history);
          if (data.config) {
            setConfig(data.config);
            setAdminConfigForm({
              minEntry: data.config.minEntry,
              maxEntry: data.config.maxEntry,
              roundDurationSeconds: data.config.roundDurationSeconds,
              maxPlayers: data.config.maxPlayers,
              enabled: data.config.enabled,
              maintenanceMode: data.config.maintenanceMode,
              houseFeePercent: data.config.houseFeePercent,
              testMode: data.config.testMode,
              reason: ''
            });
          }

          // Detect status transitions for dramatic animations
          if (previousStatusRef.current === 'ACTIVE' && current.status === 'LOCKED') {
            setDrawingState('LOCKED');
            playSound('timer_warning');
          } else if (current.status === 'DRAWING' && drawingState !== 'ROLLING' && drawingState !== 'REVEALED') {
            setDrawingState('SHUFFLING');
            playSound('ticket_shuffle');
            setTimeout(() => setDrawingState('ROLLING'), 1200);
          } else if (current.status === 'COMPLETED' && current.winner && drawingState !== 'REVEALED') {
            setDrawingState('REVEALED');
            setRecentWinnerPopup(current.winner);
            playSound('jackpot_win');
            onRefreshUser();
          } else if (current.status === 'ACTIVE' && drawingState !== 'IDLE') {
            // Reset for new round after reveal
            setTimeout(() => {
              if (isMountedRef.current) {
                setDrawingState('IDLE');
                setRecentWinnerPopup(null);
              }
            }, 3000);
          }
          previousStatusRef.current = current.status;
        }
      }
    } catch (err) {
      // Quiet fail
    }
  }, [drawingState, onRefreshUser, playSound]);

  // WebSocket Connection for Realtime Jackpot Updates
  useEffect(() => {
    isMountedRef.current = true;
    fetchJackpotState();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'JACKPOT_UPDATE' || data.type === 'JACKPOT_STATUS' || data.type === 'JACKPOT_WINNER') {
            fetchJackpotState();
          }
        } catch (e) {}
      };
    } catch (e) {}

    // Polling backup interval
    const interval = setInterval(() => {
      fetchJackpotState();
    }, 1500);

    // Countdown second ticker
    const timerTick = setInterval(() => {
      setRemainingSeconds(prev => Math.max(0, prev - 1));
    }, 1000);

    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
      clearInterval(timerTick);
      if (ws) {
        try { ws.close(); } catch (e) {}
      }
    };
  }, [fetchJackpotState]);

  // Handle entering round
  const handleEnterRound = async () => {
    const amount = parseWager(betAmount);
    if (isNaN(amount) || amount <= 0) {
      setActionError('Please enter a valid TC amount');
      return;
    }
    if (config && amount < config.minEntry) {
      setActionError(`Minimum entry is ${config.minEntry} TC`);
      return;
    }
    if (currentUser && amount > currentUser.tc_balance) {
      setActionError('Insufficient TC balance');
      return;
    }

    setIsEntering(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await apiFetch('/api/games/jackpot/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount })
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Failed to enter jackpot');
      } else {
        playSound('coin_add');
        setActionSuccess(`Successfully purchased tickets for ${amount} TC!`);
        onRefreshUser();
        fetchJackpotState();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (err: any) {
      setActionError(err.message || 'Connection error');
    } finally {
      setIsEntering(false);
    }
  };

  // Handle Admin Config update
  const handleSaveAdminConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/admin/jackpot/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminConfigForm)
      });
      const data = await res.json();
      if (res.ok) {
        setConfig(data.config);
        alert('Jackpot configuration updated successfully & logged to Audit Log!');
        setShowAdminPanel(false);
      } else {
        alert(data.error || 'Failed to update config');
      }
    } catch (err: any) {
      alert(err.message || 'Error updating config');
    }
  };

  const handleTestDraw = async () => {
    try {
      await apiFetch('/api/admin/jackpot/test-draw', { method: 'POST' });
      fetchJackpotState();
    } catch (e) {}
  };

  // Calculate user stats in current round
  const userEntry = roundData?.entries?.find((e: any) => String(e.userId) === currentUserId);
  const userTickets = userEntry ? userEntry.tickets : 0;
  const totalTickets = roundData?.totalTickets || 1;
  const userWinChance = totalTickets > 0 ? ((userTickets / totalTickets) * 100).toFixed(2) : '0.00';
  const totalPot = roundData?.totalPot || 0;
  const totalPlayers = roundData?.entries?.length || 0;

  // Calculate instant preview for ticket purchase input
  const previewAmount = parseWager(betAmount);
  const previewTickets = isNaN(previewAmount) ? 0 : previewAmount;
  const projectedTotalTickets = totalTickets + previewTickets;
  const projectedUserTickets = userTickets + previewTickets;
  const projectedWinChance = projectedTotalTickets > 0 ? ((projectedUserTickets / projectedTotalTickets) * 100).toFixed(2) : '0.00';

  // Sort live players
  const sortedPlayers = roundData?.entries ? [...roundData.entries].sort((a, b) => {
    if (playerSort === 'contribution') return b.amount - a.amount;
    if (playerSort === 'chance') return (b.tickets / totalTickets) - (a.tickets / totalTickets);
    return new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime();
  }) : [];

  return (
    <div className="flex flex-col gap-8 pb-12">
      {/* Top Header & Admin Toggle */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-[#140833]/90 border border-purple-900/40 p-5 rounded-3xl backdrop-blur-md shadow-2xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-2xl shadow-[0_0_20px_rgba(168,85,247,0.3)]">
            🎰
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              TotemCoin Shared-Pot Jackpot <span className="text-xs bg-purple-500/20 text-purple-300 px-2.5 py-0.5 rounded-full border border-purple-500/35 font-mono">Provably Fair</span>
            </h1>
            <p className="text-xs text-purple-300/60 font-medium">
              Contribute TC to purchase raffle tickets. Winner takes the shared pot when the timer hits zero!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Audio toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b031d] border border-purple-900/50 text-xs font-bold text-purple-200 hover:border-purple-500 transition-all"
            title="Toggle Sound Effects"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-rose-400" />}
            <span className="hidden sm:inline">{soundEnabled ? 'SOUND ON' : 'MUTED'}</span>
          </button>

          {(currentUser?.role === 'owner' || currentUser?.role === 'admin' || isAdmin) && (
            <button
              onClick={() => setShowAdminPanel(!showAdminPanel)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-900/50 border border-purple-500/50 text-xs font-bold text-purple-200 hover:bg-purple-800 transition-all shadow-[0_0_15px_rgba(168,85,247,0.3)]"
            >
              <Settings className="w-4 h-4 text-purple-300" />
              <span>ADMIN → JACKPOT</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Jackpot Control Panel Modal */}
      {showAdminPanel && (
        <div className="bg-[#12042d] border border-purple-500/50 rounded-3xl p-6 shadow-[0_0_40px_rgba(168,85,247,0.3)] space-y-6">
          <div className="flex justify-between items-center border-b border-purple-900/50 pb-4">
            <h3 className="text-sm font-black uppercase tracking-widest text-purple-200 flex items-center gap-2">
              👑 Admin Jackpot Control & Configuration
            </h3>
            <button onClick={() => setShowAdminPanel(false)} className="text-white/60 hover:text-white font-bold text-sm">✕</button>
          </div>

          <form onSubmit={handleSaveAdminConfig} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
            <div className="space-y-1.5">
              <label className="text-[10px] text-purple-300/70 uppercase font-bold">Min Entry (TC)</label>
              <input
                type="number"
                value={adminConfigForm.minEntry}
                onChange={(e) => setAdminConfigForm({ ...adminConfigForm, minEntry: Number(e.target.value) })}
                className="w-full bg-[#0b031d] border border-purple-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-purple-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-purple-300/70 uppercase font-bold">Max Entry (TC)</label>
              <input
                type="number"
                value={adminConfigForm.maxEntry}
                onChange={(e) => setAdminConfigForm({ ...adminConfigForm, maxEntry: Number(e.target.value) })}
                className="w-full bg-[#0b031d] border border-purple-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-purple-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-purple-300/70 uppercase font-bold">Round Duration (Sec)</label>
              <input
                type="number"
                value={adminConfigForm.roundDurationSeconds}
                onChange={(e) => setAdminConfigForm({ ...adminConfigForm, roundDurationSeconds: Number(e.target.value) })}
                className="w-full bg-[#0b031d] border border-purple-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-purple-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-purple-300/70 uppercase font-bold">House Fee (%)</label>
              <input
                type="number"
                step="0.1"
                value={adminConfigForm.houseFeePercent}
                onChange={(e) => setAdminConfigForm({ ...adminConfigForm, houseFeePercent: Number(e.target.value) })}
                className="w-full bg-[#0b031d] border border-purple-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-purple-500"
              />
            </div>

            <div className="col-span-full space-y-1.5">
              <label className="text-[10px] text-purple-300/70 uppercase font-bold">Reason for Change (Audit Log)</label>
              <input
                type="text"
                placeholder="e.g. Community event duration update"
                value={adminConfigForm.reason}
                onChange={(e) => setAdminConfigForm({ ...adminConfigForm, reason: e.target.value })}
                className="w-full bg-[#0b031d] border border-purple-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-purple-500 font-sans text-xs"
              />
            </div>

            <div className="flex items-center gap-6 col-span-full pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-white">
                <input
                  type="checkbox"
                  checked={adminConfigForm.testMode}
                  onChange={(e) => setAdminConfigForm({ ...adminConfigForm, testMode: e.target.checked })}
                  className="rounded bg-[#0b031d] border-purple-900 text-purple-600 focus:ring-0"
                />
                <span className="font-bold text-amber-400">⚠️ Test Mode (Simulate without real balance changes)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-white">
                <input
                  type="checkbox"
                  checked={adminConfigForm.enabled}
                  onChange={(e) => setAdminConfigForm({ ...adminConfigForm, enabled: e.target.checked })}
                  className="rounded bg-[#0b031d] border-purple-900 text-purple-600 focus:ring-0"
                />
                <span>Game Enabled</span>
              </label>
            </div>

            <div className="col-span-full flex gap-3 pt-4 border-t border-purple-900/50">
              <button
                type="submit"
                className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 rounded-xl text-white font-bold text-xs uppercase tracking-widest shadow-lg"
              >
                Save & Log Changes
              </button>
              <button
                type="button"
                onClick={handleTestDraw}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 rounded-xl text-white font-bold text-xs uppercase tracking-widest shadow-lg"
              >
                Trigger Test Draw Now
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Test Mode Banner */}
      {config?.testMode && (
        <div className="p-3 bg-amber-950/80 border border-amber-500/50 rounded-2xl flex items-center justify-between text-xs text-amber-300 font-bold">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400" />
            <span>⚠️ ADMIN TEST MODE ACTIVE — Balances & statistics are simulated for testing animations.</span>
          </div>
        </div>
      )}

      {/* Main Grid: Central Jackpot & Ticket Purchase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Central Jackpot Display */}
        <div className="lg:col-span-7 bg-[#140833]/90 border border-purple-900/50 rounded-[32px] p-8 flex flex-col items-center justify-center relative overflow-hidden shadow-2xl min-h-[460px]">
          {/* Background decorative glow */}
          <div className="absolute inset-0 bg-radial from-purple-600/10 via-transparent to-transparent pointer-events-none" />

          {/* Round ID & Timer Badge */}
          <div className="absolute top-6 left-6 right-6 flex items-center justify-between z-10">
            <div className="flex items-center gap-2 bg-[#0b031d]/80 px-4 py-1.5 rounded-full border border-purple-900/60 font-mono text-xs text-purple-300 font-bold">
              <span>ROUND #{roundData?.roundNumber || '10490'}</span>
            </div>
            
            <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full border font-mono text-xs font-bold transition-all ${
              remainingSeconds <= 10 ? 'bg-rose-950/80 border-rose-500/60 text-rose-300 animate-pulse' : 'bg-purple-950/80 border-purple-500/40 text-purple-200'
            }`}>
              <Timer className="w-3.5 h-3.5 text-purple-400" />
              <span>NEXT DRAW: 00:{remainingSeconds < 10 ? `0${remainingSeconds}` : remainingSeconds}</span>
            </div>
          </div>

          {/* Central Pot Display */}
          <div className="my-auto text-center space-y-3 z-10 py-6">
            <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-black uppercase tracking-[0.3em]">
              💰 JACKPOT POT
            </div>
            
            <motion.div 
              key={totalPot}
              initial={{ scale: 1.05 }}
              animate={{ scale: 1 }}
              className="text-6xl sm:text-7xl lg:text-8xl font-black text-white font-mono tracking-tighter drop-shadow-[0_0_30px_rgba(168,85,247,0.4)]"
            >
              {Number(totalPot).toFixed(2)} <span className="text-3xl sm:text-4xl text-purple-400 font-sans font-bold">TC</span>
            </motion.div>

            <p className="text-xs text-purple-300/60 font-mono uppercase tracking-wider">
              ≈ {Number(totalPot * 1.25).toFixed(2)} DSMP Value
            </p>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full z-10 pt-4 border-t border-purple-900/40">
            <div className="bg-[#0b031d]/70 p-3.5 rounded-2xl border border-purple-900/40 text-center">
              <p className="text-[10px] font-mono text-purple-300/60 uppercase">Total Players</p>
              <p className="text-lg font-black text-white font-mono mt-0.5">{totalPlayers}</p>
            </div>
            <div className="bg-[#0b031d]/70 p-3.5 rounded-2xl border border-purple-900/40 text-center">
              <p className="text-[10px] font-mono text-purple-300/60 uppercase">Total Tickets</p>
              <p className="text-lg font-black text-purple-300 font-mono mt-0.5">{totalTickets}</p>
            </div>
            <div className="bg-[#0b031d]/70 p-3.5 rounded-2xl border border-purple-900/40 text-center">
              <p className="text-[10px] font-mono text-purple-300/60 uppercase">Your Tickets</p>
              <p className="text-lg font-black text-emerald-400 font-mono mt-0.5">{userTickets}</p>
            </div>
            <div className="bg-[#0b031d]/70 p-3.5 rounded-2xl border border-purple-900/40 text-center">
              <p className="text-[10px] font-mono text-purple-300/60 uppercase">Winning Chance</p>
              <p className="text-lg font-black text-emerald-400 font-mono mt-0.5">{userWinChance}%</p>
            </div>
          </div>
        </div>

        {/* Right: Ticket Purchase & Instant Calculation Widget */}
        <div className="lg:col-span-5 bg-[#140833]/90 border border-purple-900/50 rounded-[32px] p-8 flex flex-col justify-between shadow-2xl">
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" /> Enter Jackpot
              </h3>
              {currentUser && (
                <span className="text-xs font-mono text-purple-300">
                  Bal: <strong className="text-white">{Number(currentUser.tc_balance).toFixed(2)} TC</strong>
                </span>
              )}
            </div>

            {actionError && (
              <div className="p-3 bg-red-950/80 border border-red-500/40 rounded-xl text-xs font-bold text-red-300">
                {actionError}
              </div>
            )}
            {actionSuccess && (
              <div className="p-3 bg-emerald-950/80 border border-emerald-500/40 rounded-xl text-xs font-bold text-emerald-300">
                {actionSuccess}
              </div>
            )}

            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300/70">Amount of TC to Contribute</label>
              <div className="relative">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2">
                  <CurrencyIcon size={16} />
                </div>
                <input
                  type="text"
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                  className="w-full bg-[#0b031d] border border-purple-900/60 rounded-2xl pl-10 pr-4 py-4 text-sm font-mono font-bold text-white outline-none focus:border-purple-500 transition-all"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[25, 50, 100, 500].map(val => (
                  <button
                    key={val}
                    onClick={() => setBetAmount(val.toString())}
                    className="py-2 bg-purple-950/60 hover:bg-purple-900/60 rounded-xl text-xs font-mono font-bold text-purple-200 border border-purple-800/40 transition-all"
                  >
                    +{val} TC
                  </button>
                ))}
              </div>
            </div>

            {/* Instant Calculation Preview */}
            <div className="p-4 bg-[#0b031d]/80 rounded-2xl border border-purple-900/50 space-y-2.5 text-xs font-mono">
              <div className="flex justify-between text-purple-300/80">
                <span>TC Contribution:</span>
                <strong className="text-white">{isNaN(previewAmount) ? 0 : previewAmount} TC</strong>
              </div>
              <div className="flex justify-between text-purple-300/80">
                <span>Tickets Received:</span>
                <strong className="text-purple-300">{previewTickets} Tickets</strong>
              </div>
              <div className="flex justify-between text-purple-300/80">
                <span>Your Projected Chance:</span>
                <strong className="text-emerald-400">{projectedWinChance}% ({projectedUserTickets} / {projectedTotalTickets} tix)</strong>
              </div>
            </div>
          </div>

          <button
            onClick={handleEnterRound}
            disabled={isEntering || roundData?.status !== 'ACTIVE'}
            className="w-full py-4 mt-6 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-98 text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-[0_0_25px_rgba(168,85,247,0.4)] cursor-pointer disabled:opacity-50 transition-all"
          >
            {isEntering ? 'Processing Entry...' : `PURCHASE ${previewTickets} TICKETS (${previewAmount} TC)`}
          </button>
        </div>
      </div>

      {/* Live Player List & Recent Rounds Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Live Players Participating */}
        <div className="lg:col-span-7 bg-[#140833]/90 border border-purple-900/50 rounded-[32px] p-6 flex flex-col shadow-2xl min-h-[380px]">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-purple-900/40">
            <h3 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" /> Live Participating Players ({totalPlayers})
            </h3>
            
            <div className="flex gap-1 bg-[#0b031d] p-1 rounded-xl border border-purple-900/50 text-[10px] font-bold">
              <button 
                onClick={() => setPlayerSort('contribution')}
                className={`px-2.5 py-1 rounded-lg transition-all ${playerSort === 'contribution' ? 'bg-purple-600 text-white' : 'text-purple-300/60 hover:text-white'}`}
              >
                Top TC
              </button>
              <button 
                onClick={() => setPlayerSort('chance')}
                className={`px-2.5 py-1 rounded-lg transition-all ${playerSort === 'chance' ? 'bg-purple-600 text-white' : 'text-purple-300/60 hover:text-white'}`}
              >
                Highest %
              </button>
              <button 
                onClick={() => setPlayerSort('recent')}
                className={`px-2.5 py-1 rounded-lg transition-all ${playerSort === 'recent' ? 'bg-purple-600 text-white' : 'text-purple-300/60 hover:text-white'}`}
              >
                Recent
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-2">
            {!sortedPlayers || sortedPlayers.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-xs font-bold text-purple-300/40">
                No players entered yet in this round. Be the first!
              </div>
            ) : (
              sortedPlayers.map((p: any, idx: number) => {
                const chance = totalTickets > 0 ? ((p.tickets / totalTickets) * 100).toFixed(2) : '0.00';
                const isMe = String(p.userId) === currentUserId;
                return (
                  <div 
                    key={`${p.userId}_${idx}`}
                    className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                      isMe ? 'bg-purple-900/40 border-purple-500/50 shadow-[0_0_15px_rgba(168,85,247,0.2)]' : 'bg-[#0b031d]/60 border-purple-900/30'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img src={p.avatar} alt={p.username} className="w-9 h-9 rounded-xl bg-purple-950 border border-purple-500/30 p-0.5" />
                      <div>
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          {p.username} {isMe && <span className="text-[9px] bg-purple-500 text-white px-1.5 py-0.2 rounded font-mono">YOU</span>}
                        </p>
                        <p className="text-[10px] font-mono text-purple-300/60">
                          {p.tickets} Tickets ({chance}%)
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <p className="text-xs font-black text-emerald-400 flex items-center justify-end gap-1">
                        <CurrencyIcon size={12} /> {p.amount.toFixed(2)} TC
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Recent Completed Rounds Ledger */}
        <div className="lg:col-span-5 bg-[#140833]/90 border border-purple-900/50 rounded-[32px] p-6 flex flex-col shadow-2xl min-h-[380px]">
          <h3 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2 pb-4 border-b border-purple-900/40">
            <History className="w-4 h-4 text-purple-400" /> Recent Jackpot Rounds
          </h3>

          <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-2.5">
            {history.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs font-bold text-purple-300/40">
                No completed rounds yet.
              </div>
            ) : (
              history.map((r: CompletedRound) => (
                <div 
                  key={r.id}
                  onClick={() => setSelectedRoundModal(r)}
                  className="bg-[#0b031d]/70 hover:bg-[#0b031d] border border-purple-900/40 hover:border-purple-500/40 p-3.5 rounded-2xl flex items-center justify-between cursor-pointer transition-all group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-white">ROUND #{r.roundNumber}</span>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.2 rounded-full font-mono">COMPLETED</span>
                    </div>
                    <p className="text-[11px] text-purple-300/80 flex items-center gap-1 font-medium">
                      🏆 Winner: <strong className="text-white">{r.winner?.username || 'None'}</strong>
                    </p>
                  </div>

                  <div className="text-right flex items-center gap-3">
                    <div className="font-mono">
                      <p className="text-xs font-black text-emerald-400">+{r.winner?.amountWon?.toFixed(2) || 0} TC</p>
                      <p className="text-[10px] text-purple-300/50">{r.totalTickets} tix</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-purple-400/50 group-hover:text-purple-400 transition-colors" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Round Details Modal */}
      {selectedRoundModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#12042d] border border-purple-500/40 rounded-3xl p-6 w-full max-w-lg shadow-[0_0_50px_rgba(168,85,247,0.3)] space-y-6">
            <div className="flex justify-between items-center border-b border-purple-900/50 pb-4">
              <h3 className="text-sm font-black uppercase tracking-widest text-white flex items-center gap-2">
                📊 Round #{selectedRoundModal.roundNumber} Transparent Details
              </h3>
              <button onClick={() => setSelectedRoundModal(null)} className="text-white/60 hover:text-white font-bold text-lg">✕</button>
            </div>

            <div className="space-y-4 text-xs font-mono">
              <div className="grid grid-cols-2 gap-3 bg-[#0b031d] p-4 rounded-2xl border border-purple-900/50">
                <div>
                  <p className="text-[10px] text-purple-300/50 uppercase">Total Pot</p>
                  <p className="text-base font-black text-white">{selectedRoundModal.totalPot.toFixed(2)} TC</p>
                </div>
                <div>
                  <p className="text-[10px] text-purple-300/50 uppercase">Total Tickets</p>
                  <p className="text-base font-black text-purple-300">{selectedRoundModal.totalTickets}</p>
                </div>
                <div>
                  <p className="text-[10px] text-purple-300/50 uppercase">Total Players</p>
                  <p className="text-base font-black text-white">{selectedRoundModal.entries?.length || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-purple-300/50 uppercase">Winning Ticket</p>
                  <p className="text-base font-black text-emerald-400">#{selectedRoundModal.winner?.winningTicket || 'N/A'}</p>
                </div>
              </div>

              <div className="p-4 bg-purple-950/40 rounded-2xl border border-purple-500/30 space-y-2">
                <p className="text-[11px] font-bold uppercase text-purple-300">Winner Breakdown</p>
                <div className="flex justify-between text-purple-200">
                  <span>Username:</span>
                  <strong className="text-white">{selectedRoundModal.winner?.username}</strong>
                </div>
                <div className="flex justify-between text-purple-200">
                  <span>Prize Won:</span>
                  <strong className="text-emerald-400">{selectedRoundModal.winner?.amountWon?.toFixed(2)} TC</strong>
                </div>
                <div className="flex justify-between text-purple-200">
                  <span>Winner's Tickets:</span>
                  <strong className="text-white">{selectedRoundModal.winner?.probability}% chance</strong>
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedRoundModal(null)}
              className="w-full py-3 bg-purple-600 hover:bg-purple-500 rounded-xl text-white font-bold text-xs uppercase tracking-widest shadow-lg"
            >
              Close Details
            </button>
          </div>
        </div>
      )}

      {/* Dramatic Winner Selection Animation Overlay */}
      <AnimatePresence>
        {(drawingState === 'LOCKED' || drawingState === 'SHUFFLING' || drawingState === 'ROLLING' || drawingState === 'REVEALED') && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-lg flex items-center justify-center p-4 z-50 overflow-hidden"
          >
            {/* Background floating particles */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl animate-pulse" />
              <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl animate-pulse delay-1000" />
            </div>

            <div className="max-w-xl w-full bg-[#140833] border-2 border-purple-500/60 rounded-[40px] p-8 sm:p-12 text-center relative z-10 shadow-[0_0_80px_rgba(168,85,247,0.5)] space-y-8">
              {drawingState === 'LOCKED' && (
                <div className="space-y-6">
                  <div className="w-20 h-20 bg-rose-500/20 border border-rose-500/50 rounded-3xl flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(244,63,94,0.4)]">
                    🔒
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-wider uppercase">
                    ROUND LOCKED
                  </h2>
                  <p className="text-xs text-purple-300 font-mono">
                    New entries are now closed. Preparing provably fair ticket pool draw...
                  </p>
                </div>
              )}

              {drawingState === 'SHUFFLING' && (
                <div className="space-y-6">
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    className="w-20 h-20 bg-purple-600/20 border border-purple-500/50 rounded-3xl flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(168,85,247,0.4)] text-3xl"
                  >
                    🎲
                  </motion.div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-wider uppercase">
                    TICKET POOL SHUFFLING
                  </h2>
                  <p className="text-xs text-purple-300 font-mono">
                    Mixing all player tickets into the shared raffle drum...
                  </p>
                </div>
              )}

              {drawingState === 'ROLLING' && (
                <div className="space-y-6">
                  <motion.div 
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ repeat: Infinity, duration: 0.4 }}
                    className="w-20 h-20 bg-indigo-600/20 border border-indigo-500/50 rounded-3xl flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(99,102,241,0.4)] text-3xl"
                  >
                    🎟️
                  </motion.div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-wider uppercase">
                    TICKETS ROLLING...
                  </h2>
                  <p className="text-xs text-purple-300 font-mono animate-pulse">
                    Selecting winning ticket number through server-side secure hash...
                  </p>
                </div>
              )}

              {drawingState === 'REVEALED' && recentWinnerPopup && (
                <motion.div 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="space-y-6"
                >
                  <div className="w-24 h-24 bg-gradient-to-tr from-yellow-500 to-amber-400 rounded-3xl flex items-center justify-center mx-auto shadow-[0_0_50px_rgba(234,179,8,0.6)] text-4xl">
                    🏆
                  </div>
                  
                  <div className="space-y-2">
                    <span className="text-xs font-black uppercase tracking-[0.3em] text-amber-400">
                      JACKPOT WINNER REVEALED
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-black text-white font-mono tracking-tight">
                      {recentWinnerPopup.username}
                    </h1>
                  </div>

                  <div className="p-4 bg-[#0b031d] rounded-2xl border border-purple-900/60 inline-block w-full">
                    <p className="text-[10px] uppercase font-mono text-purple-300/60">Prize Payout</p>
                    <p className="text-3xl font-black text-emerald-400 font-mono">
                      +{recentWinnerPopup.amountWon.toFixed(2)} TC
                    </p>
                    <p className="text-[11px] text-purple-300 font-mono mt-1">
                      Winning Ticket #{recentWinnerPopup.winningTicket} ({recentWinnerPopup.probability}% chance)
                    </p>
                  </div>

                  <button
                    onClick={() => setDrawingState('IDLE')}
                    className="w-full py-4 bg-purple-600 hover:bg-purple-500 rounded-2xl text-white font-black text-xs uppercase tracking-widest shadow-lg cursor-pointer"
                  >
                    Continue Playing
                  </button>
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
