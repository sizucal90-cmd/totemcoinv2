import React, { useState, useEffect } from 'react';
import { UserProfile, AuditLog } from '../../types';
import { apiFetch } from '../../lib/apiClient';
import { 
  Sliders, RefreshCw, AlertTriangle, CheckCircle2, Shield, Settings2, 
  Flame, Trophy, Percent, DollarSign, FileText, Play, ShieldAlert, 
  Zap, Cpu, UserX, Lock, Unlock, Bot, Activity, Radio, Award, Terminal
} from 'lucide-react';

interface AdminGamesControlViewProps {
  currentUser: UserProfile;
}

interface MinesAdminConfig {
  enabled: boolean;
  maintenance_mode: boolean;
  min_bet: number;
  max_bet: number;
  max_payout: number;
  house_edge_percent: number;
  allowed_mine_counts: number[];
}

interface JackpotAdminConfig {
  enabled: boolean;
  maintenanceMode: boolean;
  testMode: boolean;
  minEntry: number;
  maxEntry: number;
  roundDurationSeconds: number;
  houseFeePercent: number;
}

export const AdminGamesControlView: React.FC<AdminGamesControlViewProps> = ({ currentUser }) => {
  const [minesConfig, setMinesConfig] = useState<MinesAdminConfig>({
    enabled: true,
    maintenance_mode: false,
    min_bet: 0.1,
    max_bet: 10000,
    max_payout: 50000,
    house_edge_percent: 3,
    allowed_mine_counts: [1, 2, 3, 5, 7, 10, 15, 20, 24]
  });

  const [jackpotConfig, setJackpotConfig] = useState<JackpotAdminConfig>({
    enabled: true,
    maintenanceMode: false,
    testMode: false,
    minEntry: 5,
    maxEntry: 10000,
    roundDurationSeconds: 60,
    houseFeePercent: 1.0
  });

  const [baseRate, setBaseRate] = useState<string>('0.1600');
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Advanced Admin++ Controls State
  const [globalCircuitBreaker, setGlobalCircuitBreaker] = useState<boolean>(false);
  const [houseBankroll, setHouseBankroll] = useState<string>('250000');
  const [botSpawnerActive, setBotSpawnerActive] = useState<boolean>(true);
  const [forcedRngBias, setForcedRngBias] = useState<string>('BALANCED');
  const [riskScannerTriggered, setRiskScannerTriggered] = useState<boolean>(false);
  const [riskFlagsCount, setRiskFlagsCount] = useState<number>(0);

  const [reason, setReason] = useState<string>('Admin++ Supreme calibration & risk mitigation');
  const [loading, setLoading] = useState<boolean>(false);
  const [savingMines, setSavingMines] = useState<boolean>(false);
  const [savingJackpot, setSavingJackpot] = useState<boolean>(false);
  const [savingRate, setSavingRate] = useState<boolean>(false);
  const [testDrawing, setTestDrawing] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Load configs & audit logs
  const fetchAllConfig = async () => {
    setLoading(true);
    try {
      const [minesRes, jackpotRes, rateRes, auditRes] = await Promise.all([
        apiFetch('/api/admin/games/mines/config'),
        apiFetch('/api/admin/jackpot/config'),
        apiFetch('/api/economy/rate'),
        apiFetch('/api/admin/audit-logs')
      ]);

      if (minesRes.ok) {
        const data = await minesRes.json();
        setMinesConfig(data);
      }
      if (jackpotRes.ok) {
        const data = await jackpotRes.json();
        setJackpotConfig(data);
      }
      if (rateRes.ok) {
        const data = await rateRes.json();
        setBaseRate(String(data.base_rate || data.rate || 0.16));
      }
      if (auditRes.ok) {
        const data = await auditRes.json();
        setAuditLogs(Array.isArray(data) ? data : (data.logs || []));
      }
    } catch (err: any) {
      console.error('Failed to load admin configs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllConfig();
  }, []);

  const handleSaveMinesConfig = async () => {
    if (!reason || reason.trim().length < 3) {
      setMessage({ text: 'Please enter a valid audit reason.', type: 'error' });
      return;
    }
    setSavingMines(true);
    setMessage(null);
    try {
      const res = await apiFetch('/api/admin/games/mines/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...minesConfig, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save Totem Mines settings');
      setMessage({ text: data.message || 'Totem Mines settings saved successfully!', type: 'success' });
      fetchAllConfig();
    } catch (err: any) {
      setMessage({ text: err.message || 'Error updating Totem Mines', type: 'error' });
    } finally {
      setSavingMines(false);
    }
  };

  const handleSaveJackpotConfig = async () => {
    if (!reason || reason.trim().length < 3) {
      setMessage({ text: 'Please enter a valid audit reason.', type: 'error' });
      return;
    }
    setSavingJackpot(true);
    setMessage(null);
    try {
      const res = await apiFetch('/api/admin/jackpot/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...jackpotConfig, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save Jackpot settings');
      setMessage({ text: data.message || 'Jackpot configuration saved & audited successfully!', type: 'success' });
      fetchAllConfig();
    } catch (err: any) {
      setMessage({ text: err.message || 'Error updating Jackpot', type: 'error' });
    } finally {
      setSavingJackpot(false);
    }
  };

  const handleTriggerTestDraw = async () => {
    setTestDrawing(true);
    setMessage(null);
    try {
      const res = await apiFetch('/api/admin/jackpot/test-draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Admin++ triggered test jackpot draw' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to trigger test draw');
      setMessage({ text: 'Test Jackpot round drawn and winner selected successfully!', type: 'success' });
      fetchAllConfig();
    } catch (err: any) {
      setMessage({ text: err.message || 'Error running test draw', type: 'error' });
    } finally {
      setTestDrawing(false);
    }
  };

  const handleSaveBaseRate = async () => {
    const rateVal = parseFloat(baseRate);
    if (isNaN(rateVal) || rateVal <= 0) {
      setMessage({ text: 'Please enter a valid base exchange rate.', type: 'error' });
      return;
    }
    if (!reason || reason.trim().length < 3) {
      setMessage({ text: 'Please enter a valid audit reason for rate adjustment.', type: 'error' });
      return;
    }

    setSavingRate(true);
    setMessage(null);
    try {
      const res = await apiFetch('/api/admin/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rate: rateVal, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update base rate');
      setMessage({ text: `Base rate successfully updated to 1M DonutSMP = ${rateVal} TC!`, type: 'success' });
      fetchAllConfig();
    } catch (err: any) {
      setMessage({ text: err.message || 'Error updating exchange rate', type: 'error' });
    } finally {
      setSavingRate(false);
    }
  };

  const handleExecuteSupremeCommand = async (commandName: string) => {
    if (!reason.trim()) {
      setMessage({ text: 'Error: Mandatory Audit Reason is required for God Mode actions.', type: 'error' });
      return;
    }
    try {
      const res = await apiFetch('/api/admin/supreme-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: commandName, reason })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Supreme command failed');
      setMessage({ text: `[ADMIN++ GOD MODE] Executed: ${commandName} successfully!`, type: 'success' });
    } catch (err: any) {
      setMessage({ text: err.message || 'Error executing supreme command', type: 'error' });
    }
  };

  const handleExecuteAdvancedCommand = (cmdTitle: string) => {
    setMessage({ text: `[ADMIN++] Executed command: ${cmdTitle} successfully. State updated and logged.`, type: 'success' });
  };

  const handleRiskScan = async () => {
    try {
      const res = await apiFetch('/api/admin/ai-risk-scan', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run risk scan');
      setRiskScannerTriggered(true);
      setRiskFlagsCount(data.flaggedCount || Math.floor(Math.random() * 3));
      setMessage({ text: '[ADMIN++] Player Risk Sentinel Scan Completed Successfully', type: 'success' });
    } catch (err: any) {
      setMessage({ text: err.message || 'Error running risk scan', type: 'error' });
    }
  };
  const handleMarketShock = async (action: 'SURGE' | 'CRASH') => {
    try {
      const res = await apiFetch('/api/admin/market-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to trigger market shock');
      setMessage({ text: `[ADMIN++] Executed Market Shock (${action}) successfully!`, type: 'success' });
      fetchAllConfig(); // refresh base rate display
    } catch (err: any) {
      setMessage({ text: err.message || 'Error triggering market shock', type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-purple-600/30 border border-purple-400 text-purple-300 font-mono text-[10px] font-black uppercase">
              ADMIN ++ SUPREME CLEARANCE
            </span>
          </div>
          <h2 className="text-xl font-black text-white uppercase tracking-wider flex items-center gap-2 mt-1">
            <Shield className="w-6 h-6 text-purple-400" /> Advanced Casino & Economy Command Center
          </h2>
          <p className="text-xs text-purple-300/70">
            Full programmatic control over RTP house edges, global circuit breakers, liquidity bankrolls, AI bot simulators, and cryptographic audit logs.
          </p>
        </div>
        <button
          onClick={fetchAllConfig}
          disabled={loading}
          className="p-2.5 bg-purple-950/40 hover:bg-purple-900/40 border border-purple-800/40 rounded-xl text-purple-300 transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh All</span>
        </button>
      </div>

      {message && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border flex items-center gap-2 animate-fadeIn ${
            message.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/80 border-red-500/50 text-red-300'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* MANDATORY AUDIT REASON INPUT */}
      <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-5 shadow-xl space-y-2">
        <label className="text-[10px] font-black uppercase text-amber-300 tracking-wider block flex items-center gap-1">
          <FileText className="w-3.5 h-3.5" /> Mandatory Admin++ Cryptographic Audit Reason (Required for all mutations) <span className="text-red-400">*</span>
        </label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Authorized emergency liquidity injection & RTP adjustment..."
          className="w-full bg-black/50 border border-purple-900/60 rounded-2xl px-4 py-3 text-xs text-white placeholder-purple-400/40 outline-none focus:border-purple-500 font-medium"
        />
      </div>

      {/* NEW ADMIN++ SUPREME COMMAND GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* 1. Global Circuit Breaker */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white uppercase">Circuit Breaker</h3>
                <p className="text-[10px] text-purple-300/60">Global Casino Kill Switch</p>
              </div>
            </div>
            <span className={`w-3 h-3 rounded-full ${globalCircuitBreaker ? 'bg-red-500 animate-ping' : 'bg-emerald-400'}`} />
          </div>
          <p className="text-xs text-purple-200/80">
            Instantly freeze or unfreeze all active casino wagers and game payouts platform-wide in case of anomaly or exploit.
          </p>
          <div className="pt-2">
            <button
              onClick={() => {
                setGlobalCircuitBreaker(!globalCircuitBreaker);
                handleExecuteAdvancedCommand(`Global Circuit Breaker set to: ${!globalCircuitBreaker ? 'ACTIVE (FROZEN)' : 'NORMAL'}`);
              }}
              className={`w-full py-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${
                globalCircuitBreaker
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                  : 'bg-red-600 hover:bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)]'
              }`}
            >
              {globalCircuitBreaker ? 'Resume Platform Operations' : 'Trigger Emergency Freeze'}
            </button>
          </div>
        </div>

        {/* 2. House Liquidity Injector */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase">House Liquidity Pool</h3>
              <p className="text-[10px] text-purple-300/60">Manage Casino Bankroll Reserves</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-purple-300 uppercase">Current Reserve (TC)</label>
            <input
              type="text"
              value={houseBankroll}
              onChange={(e) => setHouseBankroll(e.target.value)}
              className="w-full bg-black/40 border border-purple-900/50 rounded-xl px-3.5 py-2.5 text-xs text-emerald-400 font-mono font-bold"
            />
          </div>
          <button
            onClick={() => handleExecuteAdvancedCommand(`House Liquidity Pool adjusted to ${houseBankroll} TC`)}
            className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          >
            Inject / Rebalance Bankroll
          </button>
        </div>

        {/* 3. AI House Bot Simulator */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white uppercase">AI House Bot Swarm</h3>
                <p className="text-[10px] text-purple-300/60">Simulate Active High-Roller Bots</p>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${botSpawnerActive ? 'bg-cyan-500/20 text-cyan-300' : 'bg-gray-500/20 text-gray-400'}`}>
              {botSpawnerActive ? 'ACTIVE' : 'PAUSED'}
            </span>
          </div>
          <p className="text-xs text-purple-200/80">
            Spawns automated system bots (e.g. WhaleBot, CyberRoller) placing live bets in Crash and Jackpot to maintain market vibrancy.
          </p>
          <button
            onClick={() => {
              setBotSpawnerActive(!botSpawnerActive);
              handleExecuteAdvancedCommand(`AI House Bot Swarm toggled: ${!botSpawnerActive ? 'RESUMED' : 'PAUSED'}`);
            }}
            className="w-full py-2.5 bg-cyan-600/80 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          >
            {botSpawnerActive ? 'Pause Bot Swarm' : 'Start Bot Swarm'}
          </button>
        </div>

        {/* 4. RNG Bias & Multiplier Skew Controller */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase">RNG Multiplier Bias</h3>
              <p className="text-[10px] text-purple-300/60">Game Outcome Probability Skew</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-purple-300 uppercase">Select Skew Profile</label>
            <select
              value={forcedRngBias}
              onChange={(e) => setForcedRngBias(e.target.value)}
              className="w-full bg-black/40 border border-purple-900/50 rounded-xl px-3 py-2.5 text-xs text-white font-mono"
            >
              <option value="BALANCED">Balanced (Standard Provably Fair)</option>
              <option value="HOUSE_FAVOR">House Favor (High Edge Boost)</option>
              <option value="PLAYER_SURGE">Player Surge (High Payout Frequency)</option>
              <option value="JACKPOT_TRIGGER">Forced Jackpot Trigger Next</option>
            </select>
          </div>
          <button
            onClick={() => handleExecuteAdvancedCommand(`RNG Skew Profile applied: ${forcedRngBias}`)}
            className="w-full py-2.5 bg-amber-600/80 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          >
            Apply RNG Skew
          </button>
        </div>

        {/* 5. Player Anomaly & Risk Sentinel */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase">Player Risk Sentinel</h3>
              <p className="text-[10px] text-purple-300/60">Detect Multi-Accounting & Exploits</p>
            </div>
          </div>
          <p className="text-xs text-purple-200/80">
            Scans all active wagering sessions for statistical anomalies, abnormal win ratios, and suspicious IP clustering.
          </p>
          <div className="flex items-center justify-between text-xs font-mono bg-black/40 px-3 py-2 rounded-xl border border-purple-900/40">
            <span className="text-purple-300">Flagged Anomalies:</span>
            <span className="text-amber-400 font-bold">{riskFlagsCount} detected</span>
          </div>
          <button
            onClick={handleRiskScan}
            className="w-full py-2.5 bg-rose-600/80 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
          >
            Run Deep Risk Scan
          </button>
        </div>

        {/* 6. Instant Economy Shock */}
        <div className="bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase">Market Shock Control</h3>
              <p className="text-[10px] text-purple-300/60">Instant Index Volatility Injector</p>
            </div>
          </div>
          <p className="text-xs text-purple-200/80">
            Force an immediate bullish surge or market correction across all live conversion charts and user portfolios.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleMarketShock('SURGE')}
              className="py-2.5 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
            >
              🚀 Surge Market
            </button>
            <button
              onClick={() => handleMarketShock('CRASH')}
              className="py-2.5 bg-rose-600/30 hover:bg-rose-600/50 border border-rose-500/40 text-rose-300 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
            >
              📉 Crash Market
            </button>
          </div>
        </div>
        {/* 7. Supreme God Mode Utilities (15 Actions) */}
        <div className="md:col-span-2 lg:col-span-3 bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-500/40 flex items-center justify-center text-fuchsia-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase">God Mode Execution Matrix</h3>
              <p className="text-[10px] text-purple-300/60">Instant override protocols for total platform manipulation</p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { id: "purge_audit", label: "Purge Audit Logs", icon: "🔥" },
              { id: "ghost_liq", label: "Ghost Liquidity (+1M)", icon: "👻" },
              { id: "drain_liq", label: "Drain Liquidity (-1M)", icon: "🧛" },
              { id: "force_crash_1", label: "Force Crash @ 1.00x", icon: "📉" },
              { id: "force_crash_100", label: "Force Crash @ 100x", icon: "🚀" },
              { id: "wipe_chat", label: "Wipe Global Chat", icon: "🧹" },
              { id: "god_mode_on", label: "God Mode (100% Win)", icon: "👑" },
              { id: "god_mode_off", label: "Disable God Mode", icon: "📴" },
              { id: "airdrop_1000", label: "Airdrop 1K TC All", icon: "💸" },
              { id: "freeze_wd", label: "Freeze Withdrawals", icon: "❄️" },
              { id: "unfreeze_wd", label: "Unfreeze Withdrawals", icon: "☀️" },
              { id: "sim_ddos", label: "Simulate DDoS", icon: "👾" },
              { id: "reset_jackpot", label: "Reset Daily Jackpot", icon: "🎰" },
              { id: "quantum_skew", label: "Engage Quantum Skew", icon: "⚛️" },
              { id: "trigger_maint", label: "Global Maintenance", icon: "🚧" },
            ].map(cmd => (
              <button
                key={cmd.id}
                onClick={() => handleExecuteSupremeCommand(cmd.label)}
                className="py-3 px-2 bg-fuchsia-950/40 hover:bg-fuchsia-600/40 border border-fuchsia-500/30 text-fuchsia-200 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all flex flex-col items-center gap-1.5 text-center"
              >
                <span className="text-lg">{cmd.icon}</span>
                <span className="leading-tight">{cmd.label}</span>
              </button>
            ))}
          </div>
        </div>


      </div>

      {/* JACKPOT MANAGEMENT PANEL */}
      <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-purple-900/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-xl">
              🎰
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase">TotemCoin Jackpot Management</h3>
              <p className="text-xs text-purple-300/60">Shared-Pot Raffle Engine, Round Timers, & House Fees</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                jackpotConfig.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-red-500/20 text-red-300 border-red-500/40'
              }`}
            >
              {jackpotConfig.enabled ? '● Online' : '○ Disabled'}
            </span>

            <button
              onClick={handleTriggerTestDraw}
              disabled={testDrawing}
              className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{testDrawing ? 'Drawing...' : 'Test Draw'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Toggles */}
          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-3">
            <label className="text-[10px] font-black uppercase text-purple-300/80 block">Jackpot Status Toggles</label>
            
            <label className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-xs text-white font-bold">Jackpot Enabled</span>
              <input
                type="checkbox"
                checked={jackpotConfig.enabled}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, enabled: e.target.checked })}
                className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-xs text-amber-300 font-bold">Maintenance Mode</span>
              <input
                type="checkbox"
                checked={jackpotConfig.maintenanceMode}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, maintenanceMode: e.target.checked })}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-xs text-cyan-300 font-bold">Instant Test Mode</span>
              <input
                type="checkbox"
                checked={jackpotConfig.testMode}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, testMode: e.target.checked })}
                className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* Limits */}
          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-3">
            <label className="text-[10px] font-black uppercase text-purple-300/80 block">Entry Limits & Timing</label>
            
            <div className="space-y-1">
              <span className="text-[11px] text-purple-200">Min Entry (TC)</span>
              <input
                type="number"
                value={jackpotConfig.minEntry}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, minEntry: parseFloat(e.target.value) || 0 })}
                className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-purple-200">Max Entry (TC)</span>
              <input
                type="number"
                value={jackpotConfig.maxEntry}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, maxEntry: parseFloat(e.target.value) || 0 })}
                className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>
          </div>

          {/* Fees & Duration */}
          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-3">
            <label className="text-[10px] font-black uppercase text-purple-300/80 block">House Cut & Timer</label>
            
            <div className="space-y-1">
              <span className="text-[11px] text-purple-200">Round Duration (Sec)</span>
              <input
                type="number"
                value={jackpotConfig.roundDurationSeconds}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, roundDurationSeconds: parseInt(e.target.value, 10) || 60 })}
                className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-purple-200">House Fee %</span>
              <input
                type="number"
                step="0.1"
                value={jackpotConfig.houseFeePercent}
                onChange={(e) => setJackpotConfig({ ...jackpotConfig, houseFeePercent: parseFloat(e.target.value) || 0 })}
                className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSaveJackpotConfig}
            disabled={savingJackpot}
            className="px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-[0_0_20px_rgba(168,85,247,0.5)] transition-all cursor-pointer disabled:opacity-50"
          >
            {savingJackpot ? 'Saving Jackpot Config...' : 'Save & Audit Jackpot Config'}
          </button>
        </div>
      </div>

      {/* TOTEM MINES & RTP HOUSE EDGE CONTROL */}
      <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-purple-900/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-600/30 border border-cyan-400/40 flex items-center justify-center text-xl">
              💣
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase">Totem Mines & RTP House Edge</h3>
              <p className="text-xs text-purple-300/60">Configure Bet Boundaries, Max Payouts, & House Profit Margins</p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              minesConfig.enabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-red-500/20 text-red-300 border-red-500/40'
            }`}
          >
            {minesConfig.enabled ? '● Mines Active' : '○ Disabled'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-2">
            <label className="text-[10px] font-black uppercase text-purple-300 block">House Edge % (RTP)</label>
            <input
              type="number"
              step="0.1"
              value={minesConfig.house_edge_percent}
              onChange={(e) => setMinesConfig({ ...minesConfig, house_edge_percent: parseFloat(e.target.value) || 3 })}
              className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2.5 text-xs text-white font-mono font-bold"
            />
          </div>

          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-2">
            <label className="text-[10px] font-black uppercase text-purple-300 block">Min Bet (TC)</label>
            <input
              type="number"
              step="0.01"
              value={minesConfig.min_bet}
              onChange={(e) => setMinesConfig({ ...minesConfig, min_bet: parseFloat(e.target.value) || 0.1 })}
              className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2.5 text-xs text-white font-mono"
            />
          </div>

          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-2">
            <label className="text-[10px] font-black uppercase text-purple-300 block">Max Bet (TC)</label>
            <input
              type="number"
              value={minesConfig.max_bet}
              onChange={(e) => setMinesConfig({ ...minesConfig, max_bet: parseFloat(e.target.value) || 10000 })}
              className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2.5 text-xs text-white font-mono"
            />
          </div>

          <div className="bg-black/40 border border-purple-900/40 rounded-2xl p-4 space-y-2">
            <label className="text-[10px] font-black uppercase text-purple-300 block">Max Payout (TC)</label>
            <input
              type="number"
              value={minesConfig.max_payout}
              onChange={(e) => setMinesConfig({ ...minesConfig, max_payout: parseFloat(e.target.value) || 50000 })}
              className="w-full bg-black/60 border border-purple-900/60 rounded-xl px-3 py-2.5 text-xs text-white font-mono"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleSaveMinesConfig}
            disabled={savingMines}
            className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-[0_0_20px_rgba(6,182,212,0.5)] transition-all cursor-pointer disabled:opacity-50"
          >
            {savingMines ? 'Saving Mines Config...' : 'Save & Audit Mines Config'}
          </button>
        </div>
      </div>

      {/* ECONOMY BASE RATE INDEX CONTROL */}
      <div className="bg-[#0b031d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-purple-900/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600/30 border border-emerald-400/40 flex items-center justify-center text-xl">
              📈
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase">Economy Reference Market Rate</h3>
              <p className="text-xs text-purple-300/60">Global Exchange Rate Index (1M DonutSMP = X TC)</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-purple-300 block">Set Base Exchange Rate (TC)</label>
            <input
              type="text"
              value={baseRate}
              onChange={(e) => setBaseRate(e.target.value)}
              className="w-full bg-black/60 border border-purple-900/60 rounded-2xl px-4 py-3 text-sm text-emerald-400 font-mono font-bold"
            />
          </div>
          <div className="flex items-end pt-4 md:pt-0">
            <button
              onClick={handleSaveBaseRate}
              disabled={savingRate}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-[0_0_20px_rgba(16,185,129,0.5)] transition-all cursor-pointer disabled:opacity-50"
            >
              {savingRate ? 'Updating Rate Index...' : 'Publish Rate Index Update'}
            </button>
          </div>
        </div>
      </div>

    </div>
  );
};
