import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useSoundManager } from '../../lib/soundManager';
import { Rocket, History, Users, ShieldCheck, TrendingUp, Info, Wifi, WifiOff } from 'lucide-react';
import { CurrencyIcon } from '../CurrencyIcon';
import { parseWager } from '../../lib/utils';
import { apiFetch } from '../../lib/apiClient';

interface PlayerBet {
  userId: string;
  username: string;
  amount: number;
  autoCashout: number | null;
  cashedOutMultiplier: number | null;
  payout: number | null;
}

interface CrashProps {
  currentUser: any;
  onRefreshUser: () => void;
  defaultWager: string;
}

export const Crash: React.FC<CrashProps> = ({ currentUser, onRefreshUser, defaultWager }) => {
  const { playSound } = useSoundManager();
  const [gameState, setGameState] = useState<'PREPARING' | 'IN_PROGRESS' | 'CRASHED'>('PREPARING');
  const [multiplier, setMultiplier] = useState(1.0);
  const [timer, setTimer] = useState(8.0);
  const [history, setHistory] = useState<number[]>([1.25, 4.5, 12.08, 1.05, 2.3, 1.45, 8.9, 1.12, 1.16, 26.28]);
  const [players, setPlayers] = useState<PlayerBet[]>([]);
  const [pendingPlayers, setPendingPlayers] = useState<PlayerBet[]>([]);
  
  const [betAmount, setBetAmount] = useState(defaultWager || '10');
  const [autoCashout, setAutoCashout] = useState('2.00');
  const [isBetting, setIsBetting] = useState(false);
  const [isCashingOut, setIsCashingOut] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  // Sync current user ID string
  const currentUserId = currentUser?.id ? String(currentUser.id) : null;

  // Determine user's active status in current and next round
  const currentRoundBet = players.find(p => String(p.userId) === currentUserId);
  const isCurrentRoundPlayer = Boolean(currentRoundBet);
  const isNextRoundQueued = pendingPlayers.some(p => String(p.userId) === currentUserId);
  const isCashedOut = Boolean(currentRoundBet?.cashedOutMultiplier);
  const cashedOutMultiplier = currentRoundBet?.cashedOutMultiplier;
  const cashedOutPayout = currentRoundBet?.payout;

  // Fetch initial or fallback state via REST
  const fetchCrashState = useCallback(async () => {
    try {
      const res = await apiFetch('/api/games/crash/state');
      if (res.ok) {
        const data = await res.json();
        if (data && isMountedRef.current) {
          setGameState(data.state);
          setMultiplier(data.multiplier);
          setTimer(data.timer);
          if (Array.isArray(data.history)) setHistory(data.history);
          if (Array.isArray(data.players)) setPlayers(data.players);
          if (Array.isArray(data.pendingPlayers)) setPendingPlayers(data.pendingPlayers);
        }
      }
    } catch (err) {
      // Quiet fallback
    }
  }, []);

  // WebSocket lifecycle with auto-reconnect
  useEffect(() => {
    isMountedRef.current = true;
    fetchCrashState();

    let retryCount = 0;
    let wsInstance: WebSocket | null = null;

    const connectWebSocket = () => {
      if (!isMountedRef.current) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const wsUrl = `${protocol}//${host}/ws`;

      try {
        wsInstance = new WebSocket(wsUrl);
        socketRef.current = wsInstance;

        wsInstance.onopen = () => {
          if (!isMountedRef.current) return;
          setIsConnected(true);
          retryCount = 0;

          // Authenticate socket
          const token = localStorage.getItem('totem_token');
          if (token && wsInstance?.readyState === WebSocket.OPEN) {
            wsInstance.send(JSON.stringify({ type: 'AUTH', token }));
          }
        };

        wsInstance.onmessage = (event) => {
          if (!isMountedRef.current) return;
          try {
            const data = JSON.parse(event.data);

            if (data.type === 'CRASH_TICK' && data.payload) {
              const payload = data.payload;
              setGameState(payload.state);
              setMultiplier(payload.multiplier);
              setTimer(payload.timer);
              if (Array.isArray(payload.history)) setHistory(payload.history);
              if (Array.isArray(payload.players)) setPlayers(payload.players);
              if (Array.isArray(payload.pendingPlayers)) setPendingPlayers(payload.pendingPlayers);
            } else if (data.type === 'BET_PLACED') {
              setIsBetting(false);
              setActionError(null);
              playSound('button_click');
              onRefreshUser();
            } else if (data.type === 'CASHED_OUT') {
              setIsCashingOut(false);
              setActionError(null);
              playSound('cashout');
              onRefreshUser();
            } else if (data.type === 'ERROR') {
              setIsBetting(false);
              setIsCashingOut(false);
              // Filter non-fatal messages
              const msg = typeof data.payload === 'string' ? data.payload : 'Error';
              if (msg !== 'Invalid cashout' && msg !== 'No active bet in current round' && msg !== 'Game not running') {
                setActionError(msg);
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        };

        wsInstance.onerror = () => {
          if (!isMountedRef.current) return;
          setIsConnected(false);
          setIsBetting(false);
          setIsCashingOut(false);
        };

        wsInstance.onclose = () => {
          if (!isMountedRef.current) return;
          setIsConnected(false);
          socketRef.current = null;

          // Schedule backoff reconnect
          const delay = Math.min(1000 * Math.pow(1.5, retryCount), 5000);
          retryCount++;
          reconnectTimeoutRef.current = setTimeout(() => {
            connectWebSocket();
          }, delay);
        };
      } catch (err) {
        setIsConnected(false);
      }
    };

    connectWebSocket();

    // Fallback polling interval if disconnected
    const pollingInterval = setInterval(() => {
      if (!isConnected && isMountedRef.current) {
        fetchCrashState();
      }
    }, 2000);

    return () => {
      isMountedRef.current = false;
      clearInterval(pollingInterval);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        try {
          socketRef.current.close();
        } catch (e) {
          // ignore
        }
      }
    };
  }, [fetchCrashState, onRefreshUser, playSound]);

  // Handle Bet Placement (via WS with REST fallback)
  const handlePlaceBet = async () => {
    if (isBetting || isCurrentRoundPlayer || isNextRoundQueued) return;

    const amount = parseWager(betAmount);
    const auto = parseFloat(autoCashout);
    if (isNaN(amount) || amount <= 0) {
      setActionError('Please enter a valid bet amount');
      return;
    }
    if (currentUser && amount > currentUser.tc_balance) {
      setActionError('Insufficient TC balance');
      return;
    }

    setIsBetting(true);
    setActionError(null);
    const token = localStorage.getItem('totem_token');

    // Try WebSocket if connected
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      try {
        socketRef.current.send(JSON.stringify({
          type: 'PLACE_BET',
          token,
          payload: {
            amount,
            autoCashout: isNaN(auto) || auto <= 1.01 ? null : auto
          }
        }));
        return;
      } catch (e) {
        // Fall back to REST
      }
    }

    // REST Fallback
    try {
      const res = await apiFetch('/api/games/crash/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          autoCashout: isNaN(auto) || auto <= 1.01 ? null : auto
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Failed to place bet');
      } else {
        playSound('button_click');
        onRefreshUser();
        fetchCrashState();
      }
    } catch (err: any) {
      setActionError(err.message || 'Connection error');
    } finally {
      setIsBetting(false);
    }
  };

  // Handle Cashout (via WS with REST fallback)
  const handleCashout = async () => {
    if (isCashingOut || !isCurrentRoundPlayer || isCashedOut || gameState !== 'IN_PROGRESS') return;

    setIsCashingOut(true);
    setActionError(null);
    const token = localStorage.getItem('totem_token');

    // Try WebSocket first
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      try {
        socketRef.current.send(JSON.stringify({
          type: 'CASHOUT',
          token
        }));
        return;
      } catch (e) {
        // Fall back to REST
      }
    }

    // REST Fallback
    try {
      const res = await apiFetch('/api/games/crash/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error && !data.alreadyCashedOut) {
          setActionError(data.error);
        }
      } else {
        playSound('cashout');
        onRefreshUser();
        fetchCrashState();
      }
    } catch (err: any) {
      setActionError(err.message || 'Cashout failed');
    } finally {
      setIsCashingOut(false);
    }
  };

  const totalBets = players.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* History Bar & Status */}
      <div className="flex items-center justify-between gap-3 bg-[#110a26]/90 p-3 rounded-2xl border border-purple-900/40 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-purple-300/60 shrink-0">
            <History className="w-4 h-4 text-purple-400" />
            <span>History</span>
          </div>
          <div className="flex gap-2">
            {history.map((val, i) => (
              <div 
                key={i} 
                className={`px-3 py-1 rounded-full text-[11px] font-black font-mono border transition-all ${
                  val >= 10 ? 'bg-purple-500/20 border-purple-500/50 text-purple-300 shadow-[0_0_10px_rgba(168,85,247,0.3)]' :
                  val >= 2 ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' :
                  'bg-rose-500/20 border-rose-500/40 text-rose-300'
                }`}
              >
                {val.toFixed(2)}x
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 pr-2 shrink-0">
          <span className="text-[10px] font-mono text-purple-300/50 hidden sm:inline">
            {isConnected ? 'Real-time Link Active' : 'Synced'}
          </span>
          {isConnected ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400" title="Connected" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-amber-400" title="Reconnecting" />
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-red-950/80 border border-red-500/40 rounded-xl text-xs font-bold text-red-300 flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-400 hover:text-white text-xs">✕</button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Controls */}
        <div className="w-full lg:w-[330px] flex flex-col gap-6">
          <div className="bg-[#140833]/90 border border-purple-900/40 rounded-[28px] p-6 space-y-5 shadow-2xl">
            {/* Bet Amount */}
            <div className="space-y-2">
              <div className="flex justify-between items-center ml-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300/70">Wager (TC)</label>
                {currentUser && (
                  <span className="text-[10px] text-purple-300/50 font-mono">
                    Bal: {Number(currentUser.tc_balance).toFixed(2)}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2">
                    <CurrencyIcon size={14} />
                  </div>
                  <input
                    type="text"
                    value={betAmount}
                    onChange={(e) => setBetAmount(e.target.value)}
                    disabled={isCurrentRoundPlayer || isNextRoundQueued}
                    className="w-full bg-[#090317] border border-purple-900/50 rounded-xl pl-9 pr-3 py-3 text-xs font-mono font-bold text-white outline-none focus:border-purple-500 transition-all disabled:opacity-50"
                  />
                </div>
                <div className="flex gap-1">
                  <button 
                    onClick={() => setBetAmount((Math.max(1, parseWager(betAmount) / 2)).toFixed(2))}
                    disabled={isCurrentRoundPlayer || isNextRoundQueued}
                    className="px-2.5 py-2 text-[10px] font-bold rounded-lg bg-purple-950/60 border border-purple-800/40 hover:bg-purple-900/60 transition-all text-purple-200 disabled:opacity-50"
                  >
                    ½
                  </button>
                  <button 
                    onClick={() => setBetAmount((parseWager(betAmount) * 2).toFixed(2))}
                    disabled={isCurrentRoundPlayer || isNextRoundQueued}
                    className="px-2.5 py-2 text-[10px] font-bold rounded-lg bg-purple-950/60 border border-purple-800/40 hover:bg-purple-900/60 transition-all text-purple-200 disabled:opacity-50"
                  >
                    2×
                  </button>
                  <button 
                    onClick={() => setBetAmount(currentUser ? Math.floor(currentUser.tc_balance).toString() : '100')}
                    disabled={isCurrentRoundPlayer || isNextRoundQueued}
                    className="px-2.5 py-2 text-[10px] font-bold rounded-lg bg-purple-950/60 border border-purple-800/40 hover:bg-purple-900/60 transition-all text-purple-200 disabled:opacity-50"
                  >
                    MAX
                  </button>
                </div>
              </div>
            </div>

            {/* Auto Cashout */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300/70 ml-1">Auto Cashout Multiplier</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-400/60 font-mono text-xs">x</span>
                <input
                  type="text"
                  value={autoCashout}
                  onChange={(e) => setAutoCashout(e.target.value)}
                  disabled={isCurrentRoundPlayer || isNextRoundQueued}
                  placeholder="e.g. 2.00"
                  className="w-full bg-[#090317] border border-purple-900/50 rounded-xl pl-8 pr-3 py-3 text-xs font-mono font-bold text-white outline-none focus:border-purple-500 transition-all disabled:opacity-50"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div>
              {/* Scenario 1: Active in current round during flight and has not cashed out */}
              {isCurrentRoundPlayer && !isCashedOut && gameState === 'IN_PROGRESS' && (
                <button
                  onClick={handleCashout}
                  disabled={isCashingOut}
                  className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_25px_rgba(16,185,129,0.4)] cursor-pointer disabled:opacity-75"
                >
                  {isCashingOut ? 'Cashing out...' : `CASHOUT (+${(currentRoundBet.amount * multiplier).toFixed(2)} TC @ ${multiplier.toFixed(2)}x)`}
                </button>
              )}

              {/* Scenario 2: Active in current round and already cashed out */}
              {isCurrentRoundPlayer && isCashedOut && (
                <div className="w-full py-3.5 bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 rounded-2xl text-center text-xs font-black uppercase tracking-wider">
                  ✓ Cashed Out +{Number(cashedOutPayout || 0).toFixed(2)} TC ({cashedOutMultiplier?.toFixed(2)}x)
                </div>
              )}

              {/* Scenario 3: Queued for the next round */}
              {isNextRoundQueued && (
                <div className="w-full py-3.5 bg-purple-950/60 border border-purple-500/40 text-purple-200 rounded-2xl text-center text-xs font-black uppercase tracking-wider">
                  ⏳ Bet Queued for Next Launch
                </div>
              )}

              {/* Scenario 4: Active in current round during preparation countdown */}
              {isCurrentRoundPlayer && gameState === 'PREPARING' && !isCashedOut && (
                <div className="w-full py-3.5 bg-purple-950/60 border border-purple-500/40 text-purple-200 rounded-2xl text-center text-xs font-black uppercase tracking-wider">
                  🚀 Launching in {timer.toFixed(1)}s ({currentRoundBet.amount} TC)
                </div>
              )}

              {/* Scenario 5: Not placed yet and state is PREPARING */}
              {!isCurrentRoundPlayer && !isNextRoundQueued && gameState === 'PREPARING' && (
                <button
                  onClick={handlePlaceBet}
                  disabled={isBetting}
                  className="w-full py-4 bg-purple-600 hover:bg-purple-500 active:scale-98 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_25px_rgba(168,85,247,0.4)] cursor-pointer disabled:opacity-50"
                >
                  {isBetting ? 'Processing...' : 'PLACE BET'}
                </button>
              )}

              {/* Scenario 6: Not placed yet and state is IN_PROGRESS or CRASHED */}
              {!isCurrentRoundPlayer && !isNextRoundQueued && (gameState === 'IN_PROGRESS' || gameState === 'CRASHED') && (
                <button
                  onClick={handlePlaceBet}
                  disabled={isBetting}
                  className="w-full py-4 bg-purple-700/80 hover:bg-purple-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {isBetting ? 'Queueing...' : 'BET FOR NEXT ROUND'}
                </button>
              )}
            </div>
          </div>

          {/* Players Table */}
          <div className="bg-[#140833]/90 border border-purple-900/40 rounded-[28px] flex-1 flex flex-col min-h-[260px] overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-purple-900/40 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300/80">
                <Users className="w-3.5 h-3.5 text-purple-400" />
                <span>{players.length} Active Players</span>
              </div>
              <div className="text-[10px] font-mono text-purple-300/60 flex items-center gap-1">
                Pool: <CurrencyIcon size={10} /> {totalBets.toFixed(2)}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1.5">
              {players.length === 0 ? (
                <div className="h-36 flex flex-col items-center justify-center text-[10px] uppercase font-bold text-purple-300/30">
                  Waiting for bets
                </div>
              ) : (
                players.map((p, i) => (
                  <div 
                    key={`${p.userId}_${i}`} 
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                      String(p.userId) === currentUserId
                        ? 'bg-purple-900/30 border-purple-500/40'
                        : 'bg-black/30 border-purple-900/20'
                    }`}
                  >
                    <span className="font-bold text-white/90 truncate max-w-[120px]">
                      {p.username} {String(p.userId) === currentUserId && <span className="text-[9px] text-purple-400">(You)</span>}
                    </span>
                    <div className="flex items-center gap-2">
                      {p.cashedOutMultiplier ? (
                        <span className="font-black text-emerald-400 font-mono text-[11px]">
                          {p.cashedOutMultiplier.toFixed(2)}x
                        </span>
                      ) : gameState === 'CRASHED' ? (
                        <span className="font-black text-rose-400 font-mono text-[11px]">
                          0.00x
                        </span>
                      ) : (
                        <span className="text-purple-300/50 text-[10px] italic">In Flight</span>
                      )}
                      <span className="font-mono text-purple-200 flex items-center gap-0.5 text-xs font-bold">
                        <CurrencyIcon size={10} /> {p.amount.toFixed(1)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Game Stage Area */}
        <div className="flex-1 bg-[#0b031d]/90 border border-purple-900/40 rounded-[32px] p-8 flex flex-col items-center justify-center relative overflow-hidden min-h-[500px] shadow-2xl">
          <AnimatePresence mode="wait">
            {gameState === 'PREPARING' && (
              <motion.div 
                key="preparing"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.05 }}
                className="flex flex-col items-center gap-8 text-center"
              >
                <div className="space-y-2">
                  <div className="w-16 h-16 rounded-2xl bg-purple-950/60 border border-purple-500/30 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(168,85,247,0.2)]">
                    <Rocket className="w-8 h-8 text-purple-400" />
                  </div>
                  <h3 className="text-xs font-black uppercase tracking-[0.3em] text-purple-300/60">
                    Preparing for Takeoff
                  </h3>
                </div>
                
                <div className="relative">
                  <h2 className="text-8xl md:text-9xl font-black text-white font-mono tracking-tighter relative z-10 drop-shadow-2xl">
                    {timer.toFixed(1)}s
                  </h2>
                  <div className="absolute -bottom-4 left-0 right-0 h-1.5 bg-purple-950/60 rounded-full overflow-hidden border border-purple-900/40">
                    <motion.div 
                      initial={{ width: '100%' }}
                      animate={{ width: '0%' }}
                      transition={{ duration: timer, ease: 'linear' }}
                      className="h-full bg-purple-500 shadow-[0_0_15px_#a855f7]"
                    />
                  </div>
                </div>

                {/* Totem of Undying Emblem */}
                <div className="mt-4 relative w-16 h-24">
                  <motion.div 
                    animate={{ 
                      y: [0, -6, 0],
                      filter: ["brightness(1)", "brightness(1.2)", "brightness(1)"]
                    }}
                    transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                    className="relative w-full h-full"
                  >
                    <div className="absolute inset-x-3 top-0 bottom-0 bg-[#eab308] rounded-t-full rounded-b-xl border-2 border-[#ca8a04] shadow-[0_0_20px_rgba(234,179,8,0.3)]">
                      <div className="absolute top-5 left-1.5 w-2 h-2 bg-[#10b981] rounded-full shadow-[0_0_6px_#10b981]" />
                      <div className="absolute top-5 right-1.5 w-2 h-2 bg-[#10b981] rounded-full shadow-[0_0_6px_#10b981]" />
                      <div className="absolute top-8 -left-2.5 w-3 h-8 bg-[#eab308] border-2 border-[#ca8a04] rounded-full rotate-[15deg]" />
                      <div className="absolute top-8 -right-2.5 w-3 h-8 bg-[#eab308] border-2 border-[#ca8a04] rounded-full -rotate-[15deg]" />
                    </div>
                  </motion.div>
                </div>
              </motion.div>
            )}

            {gameState === 'IN_PROGRESS' && (
              <motion.div 
                key="running"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-4 text-center"
              >
                <motion.div 
                  animate={{ y: [0, -12, 0], scale: [1, 1.06, 1] }}
                  transition={{ repeat: Infinity, duration: 1.2 }}
                  className="text-7xl md:text-8xl mb-2"
                >
                  🚀
                </motion.div>
                <motion.h1 
                  key={multiplier}
                  initial={{ scale: 1.05 }}
                  animate={{ scale: 1 }}
                  className="text-7xl md:text-9xl font-black text-white font-mono tracking-tighter drop-shadow-[0_0_30px_rgba(168,85,247,0.3)]"
                >
                  {multiplier.toFixed(2)}x
                </motion.h1>
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-widest bg-emerald-400/10 px-4 py-1.5 rounded-full border border-emerald-400/20">
                  <TrendingUp className="w-3.5 h-3.5" /> Rocket Climbing
                </div>
              </motion.div>
            )}

            {gameState === 'CRASHED' && (
              <motion.div 
                key="crashed"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center gap-4 text-center"
              >
                <motion.div 
                  animate={{ 
                    scale: [1, 1.15, 1],
                    filter: ["brightness(1)", "brightness(1.5)", "brightness(1)"]
                  }}
                  transition={{ duration: 0.4 }}
                  className="relative w-16 h-20 mb-2"
                >
                  <div className="absolute inset-0 bg-[#eab308] rounded-t-full rounded-b-xl border-4 border-[#ca8a04] shadow-[0_0_30px_#ca8a04]">
                    <div className="absolute top-4 left-1.5 w-2 h-2 bg-[#10b981] rounded-full shadow-[0_0_10px_#10b981]" />
                    <div className="absolute top-4 right-1.5 w-2 h-2 bg-[#10b981] rounded-full shadow-[0_0_10px_#10b981]" />
                  </div>
                </motion.div>
                <h2 className="text-xs font-black uppercase tracking-[0.4em] text-red-400/80">
                  💥 Totem Activated & Crashed
                </h2>
                <h1 className="text-7xl md:text-8xl font-black text-red-500 font-mono tracking-tighter drop-shadow-[0_0_40px_rgba(239,68,68,0.4)]">
                  {multiplier.toFixed(2)}x
                </h1>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer Info */}
          <div className="absolute bottom-6 left-0 right-0 flex justify-between px-8 text-[10px] font-bold text-purple-300/40 uppercase tracking-widest">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/60" /> Provably Fair Engine
            </div>
            <div className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-purple-400/60" /> Server Authoritative
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
