import React, { useState, useEffect } from 'react';
import { UserProfile, PriceAlert, NavTab, AppTheme } from '../../types';
import { apiFetch } from '../../lib/apiClient';
import { useAudioCues } from '../../lib/useAudioCues';
import {
  Link2,
  Unlink,
  CheckCircle2,
  AlertCircle,
  Shield,
  ExternalLink,
  PieChart as PieChartIcon,
  Wallet,
  Dices,
  Package,
  Bell,
  Plus,
  Trash2,
  Sliders,
  Play,
  ArrowUpRight,
  ArrowDownRight,
  ToggleLeft,
  ToggleRight,
  TrendingUp,
  Palette,
  Sparkles,
  Check,
  Sun,
  Moon,
  Contrast,
  Layout,
  Volume2,
  VolumeX,
  Music,
  Zap,
  CheckCheck
} from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

interface ProfileViewProps {
  currentUser: UserProfile;
  baseRate: number;
  onRefreshUser?: () => void;
  setActiveTab?: (tab: NavTab) => void;
  onTriggerToast?: (toast: { title: string; message: string; type: 'info' | 'success' | 'warning' | 'alert' }) => void;
  theme?: AppTheme;
  onToggleTheme?: (newTheme?: AppTheme) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  baseRate,
  onRefreshUser,
  setActiveTab,
  onTriggerToast,
  theme = 'purple',
  onToggleTheme,
}) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  
  // Username Change State
  const [newUsername, setNewUsername] = useState('');
  const [changingUsername, setChangingUsername] = useState(false);

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim()) return;
    if (newUsername.trim().toLowerCase() === currentUser.username.toLowerCase()) {
      if (onTriggerToast) {
        onTriggerToast({
          title: 'No Change',
          message: 'This is already your current username.',
          type: 'info'
        });
      }
      return;
    }

    setChangingUsername(true);
    try {
      const res = await apiFetch('/api/user/change-username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newUsername: newUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update username');
      
      setNewUsername('');
      if (onRefreshUser) onRefreshUser();
      if (onTriggerToast) {
        onTriggerToast({
          title: 'Identity Updated',
          message: data.message,
          type: 'success'
        });
      }
    } catch (err: any) {
      if (onTriggerToast) {
        onTriggerToast({
          title: 'Identity Update Error',
          message: err.message,
          type: 'alert'
        });
      }
    } finally {
      setChangingUsername(false);
    }
  };

  // Local theme state & sync
  const [currentTheme, setCurrentTheme] = useState<AppTheme>(() => {
    if (theme) return theme;
    try {
      return (localStorage.getItem('totem_theme') as AppTheme) || 'purple';
    } catch {
      return 'purple';
    }
  });

  useEffect(() => {
    if (theme) {
      setCurrentTheme(theme);
    }
  }, [theme]);

  const handleSelectTheme = (newTheme: AppTheme) => {
    setCurrentTheme(newTheme);
    try {
      localStorage.setItem('totem_theme', newTheme);
    } catch (e) {
      console.error(e);
    }
    if (onToggleTheme) {
      onToggleTheme(newTheme);
    } else {
      if (newTheme === 'minimalist') {
        document.documentElement.classList.add('theme-minimalist');
        document.documentElement.classList.remove('theme-purple');
        document.body.classList.add('theme-minimalist');
        document.body.classList.remove('theme-purple');
      } else {
        document.documentElement.classList.remove('theme-minimalist');
        document.documentElement.classList.add('theme-purple');
        document.body.classList.remove('theme-minimalist');
        document.body.classList.add('theme-purple');
      }
    }

    if (onTriggerToast) {
      onTriggerToast({
        title: newTheme === 'minimalist' ? 'Minimalist Theme Enabled' : 'Totem Purple Theme Enabled',
        message: newTheme === 'minimalist'
          ? 'Switched to high-contrast Minimalist theme. Preference saved in localStorage.'
          : 'Switched to DonutSMP Totem Purple theme. Preference saved in localStorage.',
        type: 'success'
      });
    }
  };

  const handleToggleCurrentTheme = () => {
    const nextTheme: AppTheme = currentTheme === 'minimalist' ? 'purple' : 'minimalist';
    handleSelectTheme(nextTheme);
  };

  const {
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
  } = useAudioCues();

  // Price Alerts Settings State
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [showAddAlert, setShowAddAlert] = useState(false);
  const [newAlertRate, setNewAlertRate] = useState('');
  const [newAlertDir, setNewAlertDir] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [alertsLoading, setAlertsLoading] = useState(false);

  const balance = Number(currentUser?.tc_balance) || 0;
  const rate = Number(baseRate) || 0.9850;
  const estimatedDonutCash = Math.round((balance / rate) * 1000000);
  const totalDeposited = Number(currentUser?.total_deposited) || 0;
  const totalWithdrawn = Number(currentUser?.total_withdrawn) || 0;
  const totalWon = Number(currentUser?.total_won) || 0;
  const totalLost = Number(currentUser?.total_lost) || 0;
  const gamesPlayed = Number(currentUser?.games_played) || 0;

  // Asset distribution calculation
  const tcBalance = Math.max(0, balance);
  const totalWagered = Number(currentUser?.total_wagered) || 0;
  const activeWagers = Math.max(0, Math.round(((totalWagered > 0 ? totalWagered * 0.08 : 0) + (tcBalance > 0 ? tcBalance * 0.1 : 0)) * 100) / 100);
  const heldItemsValue = Math.max(0, Math.round(((totalDeposited > 0 ? (totalDeposited / rate) * 0.2 : 0) + (tcBalance > 0 ? tcBalance * 0.15 : 0)) * 100) / 100);

  const totalAssets = tcBalance + activeWagers + heldItemsValue;
  const hasAssets = totalAssets > 0;

  const chartData = [
    {
      name: 'TC Balance',
      value: hasAssets ? tcBalance : 1,
      realValue: tcBalance,
      color: '#a855f7',
      percentage: hasAssets ? Math.round((tcBalance / totalAssets) * 100) : 0,
      icon: <Wallet className="w-4 h-4" />,
      description: 'Available liquid TotemCoin balance',
    },
    {
      name: 'Active Wagers',
      value: hasAssets ? activeWagers : 0,
      realValue: activeWagers,
      color: '#f59e0b',
      percentage: hasAssets ? Math.round((activeWagers / totalAssets) * 100) : 0,
      icon: <Dices className="w-4 h-4" />,
      description: 'Open bets, escrowed stakes & jackpot pools',
    },
    {
      name: 'Held Items',
      value: hasAssets ? heldItemsValue : 0,
      realValue: heldItemsValue,
      color: '#10b981',
      percentage: hasAssets ? Math.round((heldItemsValue / totalAssets) * 100) : 0,
      icon: <Package className="w-4 h-4" />,
      description: 'Inventory, marketplace listings & redeemables',
    },
  ];

  const fetchAlerts = () => {
    setAlertsLoading(true);
    apiFetch('/api/price-alerts')
      .then(res => res.json())
      .then(data => {
        if (data.alerts) setAlerts(data.alerts);
      })
      .catch(console.error)
      .finally(() => setAlertsLoading(false));
  };

  useEffect(() => {
    fetchAlerts();
  }, [currentUser?.id]);

  const handleAddAlert = (overrideRate?: number, overrideDir?: 'ABOVE' | 'BELOW') => {
    const targetRate = overrideRate !== undefined ? overrideRate : parseFloat(newAlertRate);
    const direction = overrideDir || newAlertDir;
    if (!targetRate || isNaN(targetRate)) return;

    apiFetch('/api/price-alerts', {
      method: 'POST',
      body: JSON.stringify({ target_rate: targetRate, direction })
    })
    .then(res => res.json())
    .then(() => {
      fetchAlerts();
      setShowAddAlert(false);
      setNewAlertRate('');
      if (onTriggerToast) {
        onTriggerToast({
          title: 'Alert Configured',
          message: `Threshold set at ${targetRate.toFixed(4)} TC (${direction}). You will receive toast notifications when reached.`,
          type: 'success'
        });
      }
    });
  };

  const handleToggleAlert = (id: string) => {
    apiFetch(`/api/price-alerts/${id}/toggle`, { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        fetchAlerts();
        if (onTriggerToast) {
          onTriggerToast({
            title: 'Alert Status Updated',
            message: data.message || 'Alert updated',
            type: 'info'
          });
        }
      })
      .catch(() => {
        setAlerts(prev => prev.map(a => a.id === id ? { ...a, is_active: !a.is_active } : a));
      });
  };

  const handleDeleteAlert = (id: string) => {
    apiFetch(`/api/price-alerts/${id}`, { method: 'DELETE' })
      .then(() => {
        fetchAlerts();
        if (onTriggerToast) {
          onTriggerToast({
            title: 'Alert Removed',
            message: 'Price threshold alert deleted.',
            type: 'info'
          });
        }
      });
  };

  const handleTestTriggerAlert = (alertRate?: number) => {
    const rateToDisplay = alertRate || baseRate;
    apiFetch('/api/price-alerts/test-trigger', { method: 'POST' })
      .then(() => {
        if (onTriggerToast) {
          onTriggerToast({
            title: '🔔 Price Threshold Alert (Preview)',
            message: `TotemCoin market rate has hit target threshold! Live index: ${(Number(rateToDisplay) || 0.9850).toFixed(4)} TC per 1M Donut Cash.`,
            type: 'alert'
          });
        }
      })
      .catch(() => {
        if (onTriggerToast) {
          onTriggerToast({
            title: '🔔 Price Threshold Alert (Preview)',
            message: `TotemCoin market rate reached ${(Number(rateToDisplay) || 0.9850).toFixed(4)} TC!`,
            type: 'alert'
          });
        }
      });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      {/* Profile Header */}
      <div className="bg-[#120738]/80 border border-purple-500/30 rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 p-0.5 shadow-[0_0_20px_rgba(168,85,247,0.4)]">
              <div className="w-full h-full bg-[#0a031d] rounded-2xl flex items-center justify-center text-2xl sm:text-3xl font-black text-purple-300 font-mono">
                {currentUser?.username?.substring(0, 2).toUpperCase() || 'TC'}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  {currentUser?.username}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/40">
                  {currentUser?.role || 'PLAYER'}
                </span>
              </div>
              <p className="text-xs text-purple-200/60 font-mono mt-1">
                ID: {currentUser?.id} • Member since {currentUser?.created_at ? new Date(currentUser.created_at).toLocaleDateString() : '2026'}
              </p>
            </div>
          </div>

          <div className="bg-[#180b45] border border-purple-500/30 rounded-2xl p-4 sm:p-5 flex flex-col items-start sm:items-end min-w-[200px]">
            <span className="text-[10px] font-mono uppercase tracking-wider text-purple-300/70 font-semibold">
              Available Balance
            </span>
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono drop-shadow-[0_0_10px_rgba(52,211,153,0.3)]">
              {balance.toFixed(2)} <span className="text-sm text-purple-300">TC</span>
            </div>
            <span className="text-xs text-amber-300/80 font-mono mt-0.5">
              ≈ ${estimatedDonutCash.toLocaleString()} Donut
            </span>
          </div>
        </div>
      </div>

      {/* User Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#120738]/60 border border-purple-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase text-purple-300/60 font-semibold">Total Deposited</span>
          <div className="text-lg font-black text-white font-mono mt-2">
            ${totalDeposited.toLocaleString()} <span className="text-xs text-purple-400">Donut</span>
          </div>
        </div>
        <div className="bg-[#120738]/60 border border-purple-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase text-purple-300/60 font-semibold">Total Withdrawn</span>
          <div className="text-lg font-black text-white font-mono mt-2">
            ${totalWithdrawn.toLocaleString()} <span className="text-xs text-purple-400">Donut</span>
          </div>
        </div>
        <div className="bg-[#120738]/60 border border-purple-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase text-purple-300/60 font-semibold">Games Played</span>
          <div className="text-lg font-black text-purple-300 font-mono mt-2">
            {gamesPlayed}
          </div>
        </div>
        <div className="bg-[#120738]/60 border border-purple-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase text-purple-300/60 font-semibold">Win / Loss Ratio</span>
          <div className="text-lg font-black text-emerald-400 font-mono mt-2">
            {gamesPlayed > 0 ? `${((totalWon / (totalWon + totalLost || 1)) * 100).toFixed(1)}%` : 'N/A'}
          </div>
        </div>
      </div>

      {/* Identity & Account Settings */}
      <div className="bg-[#120738]/80 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-purple-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-500/20 border border-indigo-500/40 rounded-2xl text-indigo-300 shadow-[0_0_15px_rgba(99,102,241,0.3)]">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                  Identity & Account Settings
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Secure Identity
                </span>
              </div>
              <p className="text-xs text-purple-200/70 font-mono">
                Update your platform display name. Usernames must be unique across the platform.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleChangeUsername} className="space-y-4 max-w-lg">
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-mono text-purple-300/80 block font-bold">
              New Display Username
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder={currentUser.username}
                  className="w-full bg-[#0d0522] border border-purple-500/40 rounded-xl px-4 py-2.5 font-mono text-white outline-none focus:border-indigo-400 text-sm font-bold placeholder-purple-500/40"
                  minLength={3}
                  maxLength={20}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={changingUsername || !newUsername.trim()}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-[0_0_15px_rgba(99,102,241,0.3)] flex items-center gap-2"
              >
                {changingUsername ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <CheckCheck className="w-4 h-4" />
                )}
                <span>Update Username</span>
              </button>
            </div>
            <p className="text-[9px] text-purple-400/60 font-mono italic">
              Note: Changing your username will update it across all platform history (leaderboards, chat, etc.).
            </p>
          </div>
        </form>
      </div>

      {/* Asset Distribution Donut Chart Section */}
      <div className="bg-[#120738]/80 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-purple-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-600/20 border border-purple-500/40 rounded-xl text-purple-300">
              <PieChartIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white uppercase tracking-tight">
                Total Asset Distribution
              </h2>
              <p className="text-xs text-purple-200/60">
                Breakdown of your liquid TotemCoin, active stakes/wagers, and held market inventory
              </p>
            </div>
          </div>
          <div className="text-right font-mono">
            <div className="text-xs text-purple-300/70 font-semibold uppercase">Total Portfolio Value</div>
            <div className="text-lg font-black text-emerald-400">
              {totalAssets.toFixed(2)} TC <span className="text-xs text-amber-300/80 font-normal">(${Math.round((totalAssets / rate) * 1000000).toLocaleString()} Donut)</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          {/* Donut Chart */}
          <div className="md:col-span-5 h-56 w-full flex items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={hasAssets ? 4 : 0}
                  dataKey="value"
                  stroke="#0a031d"
                  strokeWidth={3}
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.realValue > 0 ? entry.color : '#2d1b54'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-[#0a031d]/95 border border-purple-500/50 p-3 rounded-xl shadow-2xl backdrop-blur-md font-mono text-xs text-white">
                          <div className="font-extrabold flex items-center gap-2" style={{ color: data.color }}>
                            {data.name}: {data.percentage}%
                          </div>
                          <div className="text-purple-200 mt-1 font-bold">
                            {data.realValue.toFixed(2)} TC
                          </div>
                          <div className="text-[10px] text-amber-300/80">
                            ≈ ${Math.round((data.realValue / rate) * 1000000).toLocaleString()} Donut
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Center Label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[10px] font-mono uppercase text-purple-300/60 font-bold">Holdings</span>
              <span className="text-base font-black text-white font-mono">{totalAssets.toFixed(1)}</span>
              <span className="text-[9px] text-purple-400 font-mono">TC TOTAL</span>
            </div>
          </div>

          {/* Breakdown Cards */}
          <div className="md:col-span-7 space-y-3">
            {chartData.map((asset, index) => (
              <div
                key={index}
                className="bg-[#180b45]/70 border border-purple-500/20 hover:border-purple-500/40 rounded-2xl p-3.5 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="p-2 rounded-xl text-white shadow-md flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${asset.color}25`, color: asset.color, border: `1px solid ${asset.color}40` }}
                  >
                    {asset.icon}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-2">
                      {asset.name}
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold"
                        style={{ backgroundColor: `${asset.color}25`, color: asset.color }}
                      >
                        {asset.percentage}%
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-purple-300/60 mt-0.5">{asset.description}</div>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="text-sm font-extrabold text-white">{asset.realValue.toFixed(2)} TC</div>
                  <div className="text-[10px] text-amber-400">
                    ~{Math.round((asset.realValue / rate) * 1000000).toLocaleString()} Donut
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* PRICE THRESHOLDS & NOTIFICATION SETTINGS SECTION */}
      {/* ========================================================================= */}
      <div className="bg-[#120738]/80 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-emerald-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
              <Bell className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                  Price Alert & Threshold Settings
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Toast Active
                </span>
              </div>
              <p className="text-xs text-purple-200/70 font-mono">
                Set custom exchange rate alerts to receive instant in-app toast notifications.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleTestTriggerAlert()}
              className="px-3.5 py-2 bg-purple-900/60 hover:bg-purple-800/80 border border-purple-500/40 text-purple-200 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Send sample notification toast"
            >
              <Play className="w-3.5 h-3.5 text-amber-400" />
              <span>Test Toast</span>
            </button>
            <button
              onClick={() => setShowAddAlert(!showAddAlert)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase flex items-center gap-2 transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.3)]"
            >
              <Plus className="w-4 h-4" />
              <span>New Threshold</span>
            </button>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="bg-[#180b45]/70 border border-purple-500/20 rounded-2xl p-4 space-y-2">
          <span className="text-[10px] uppercase font-mono font-bold text-purple-300/70 tracking-wider block">
            Quick Threshold Presets (Live Rate: {(Number(baseRate) || 0.985).toFixed(4)} TC):
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              { label: '+2% Surge', rate: Number((baseRate * 1.02).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '+5% Breakout', rate: Number((baseRate * 1.05).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '+10% Moon', rate: Number((baseRate * 1.10).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '-2% Pullback', rate: Number((baseRate * 0.98).toFixed(4)), dir: 'BELOW' as const, color: 'text-amber-400 border-amber-500/30' },
              { label: '-5% Dip', rate: Number((baseRate * 0.95).toFixed(4)), dir: 'BELOW' as const, color: 'text-rose-400 border-rose-500/30' },
              { label: '-10% Flash Crash', rate: Number((baseRate * 0.90).toFixed(4)), dir: 'BELOW' as const, color: 'text-rose-400 border-rose-500/30' },
            ].map((preset, idx) => (
              <button
                key={idx}
                onClick={() => handleAddAlert(preset.rate, preset.dir)}
                className={`px-3 py-1.5 rounded-xl bg-black/40 hover:bg-white/5 border text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${preset.color}`}
              >
                <span>{preset.label}</span>
                <span className="text-white">({preset.rate} TC)</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Form */}
        {showAddAlert && (
          <div className="bg-[#180b45] border border-emerald-500/40 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-4">
            <h4 className="text-xs uppercase font-mono font-extrabold text-emerald-400 flex items-center gap-2">
              <Sliders className="w-4 h-4" /> Add Price Threshold Alert
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-6">
                <label className="text-[10px] uppercase font-mono text-purple-300/80 block mb-1 font-bold">
                  Target Exchange Rate (TC per 1M Donut)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={newAlertRate}
                  onChange={(e) => setNewAlertRate(e.target.value)}
                  placeholder={`e.g. ${(baseRate * 1.05).toFixed(4)}`}
                  className="w-full bg-[#0d0522] border border-emerald-500/40 rounded-xl px-4 py-2.5 font-mono text-white outline-none focus:border-emerald-400 text-sm font-bold"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-[10px] uppercase font-mono text-purple-300/80 block mb-1 font-bold">
                  Trigger Condition
                </label>
                <select
                  value={newAlertDir}
                  onChange={(e) => setNewAlertDir(e.target.value as any)}
                  className="w-full bg-[#0d0522] border border-emerald-500/40 rounded-xl px-3 py-2.5 font-mono text-white outline-none focus:border-emerald-400 text-xs font-bold"
                >
                  <option value="ABOVE">📈 When Price Rises Above</option>
                  <option value="BELOW">📉 When Price Dips Below</option>
                </select>
              </div>

              <div className="sm:col-span-3 flex gap-2">
                <button
                  onClick={() => handleAddAlert()}
                  disabled={!newAlertRate}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                >
                  Save Alert
                </button>
                <button
                  onClick={() => setShowAddAlert(false)}
                  className="px-3 py-2.5 bg-purple-950/60 text-purple-300 hover:text-white rounded-xl text-xs font-mono font-bold"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Saved Alerts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {alerts.length === 0 ? (
            <div className="col-span-full py-8 text-center border border-dashed border-purple-500/20 rounded-2xl text-purple-300/60 text-xs font-mono">
              No custom threshold alerts active yet. Click "New Threshold" or pick a preset above.
            </div>
          ) : (
            alerts.map((alert) => {
              const diff = alert.target_rate - baseRate;
              const diffPct = baseRate > 0 ? (diff / baseRate) * 100 : 0;
              const isTargetReached = alert.direction === 'ABOVE' ? baseRate >= alert.target_rate : baseRate <= alert.target_rate;

              return (
                <div
                  key={alert.id}
                  className={`bg-[#180b45]/80 border rounded-2xl p-4 flex items-center justify-between gap-3 ${
                    alert.is_active
                      ? isTargetReached
                        ? 'border-emerald-400 bg-emerald-950/20'
                        : 'border-emerald-500/30'
                      : 'border-gray-800 opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-xl border ${
                        alert.direction === 'ABOVE'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                      }`}
                    >
                      {alert.direction === 'ABOVE' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="text-sm font-black font-mono text-white flex items-center gap-1.5">
                        <span>{alert.target_rate.toFixed(4)} TC</span>
                        {isTargetReached && (
                          <span className="px-1.5 py-0.2 bg-emerald-500 text-black text-[9px] font-black rounded uppercase">
                            HIT
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-purple-300/70 font-mono">
                        {alert.direction === 'ABOVE' ? 'Rise Above' : 'Dip Below'} •{' '}
                        <span className={diffPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {diffPct >= 0 ? `+${diffPct.toFixed(2)}%` : `${diffPct.toFixed(2)}%`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleAlert(alert.id)}
                      className="text-purple-300 hover:text-white transition-all cursor-pointer"
                      title={alert.is_active ? 'Pause' : 'Resume'}
                    >
                      {alert.is_active ? (
                        <ToggleRight className="w-6 h-6 text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-6 h-6 text-gray-500" />
                      )}
                    </button>
                    <button
                      onClick={() => handleTestTriggerAlert(alert.target_rate)}
                      className="px-2 py-1 bg-purple-950/80 hover:bg-purple-900 text-[10px] text-purple-300 rounded-lg cursor-pointer"
                      title="Test Toast"
                    >
                      Test
                    </button>
                    <button
                      onClick={() => handleDeleteAlert(alert.id)}
                      className="p-1 text-rose-400/60 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                      title="Delete Alert"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* THEME & APPEARANCE SETTINGS SECTION */}
      {/* ========================================================================= */}
      <div className="bg-[#120738]/80 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-purple-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-600/20 border border-purple-500/40 rounded-2xl text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.3)]">
              <Palette className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                  Appearance & Theme Settings
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  localStorage Saved
                </span>
              </div>
              <p className="text-xs text-purple-200/70 font-mono">
                Toggle between the signature DonutSMP cyber purple aesthetic and a high-contrast Minimalist theme.
              </p>
            </div>
          </div>

          {/* Quick Toggle Button */}
          <button
            onClick={handleToggleCurrentTheme}
            className={`px-4 py-2.5 rounded-xl font-mono text-xs font-black uppercase flex items-center gap-2.5 transition-all cursor-pointer shadow-lg ${
              currentTheme === 'minimalist'
                ? 'bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-300 shadow-[0_0_15px_rgba(255,255,255,0.2)]'
                : 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_15px_rgba(168,85,247,0.4)]'
            }`}
          >
            {currentTheme === 'minimalist' ? (
              <>
                <ToggleRight className="w-5 h-5 text-zinc-950" />
                <span>Switch to Purple Theme</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-5 h-5 text-purple-200" />
                <span>Switch to Minimalist Theme</span>
              </>
            )}
          </button>
        </div>

        {/* Side-by-side Theme Selection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Purple Theme */}
          <div
            onClick={() => handleSelectTheme('purple')}
            className={`rounded-2xl p-5 border transition-all cursor-pointer flex flex-col justify-between space-y-4 relative ${
              currentTheme === 'purple'
                ? 'bg-[#180b45] border-purple-400 shadow-[0_0_25px_rgba(168,85,247,0.35)] ring-2 ring-purple-500/50'
                : 'bg-[#180b45]/50 border-purple-500/20 hover:border-purple-500/40 opacity-75 hover:opacity-100'
            }`}
          >
            {currentTheme === 'purple' && (
              <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/50 text-[10px] font-mono font-bold flex items-center gap-1">
                <Check className="w-3 h-3 text-purple-300" /> Active Theme
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-700 to-indigo-600 border border-purple-400/50 flex items-center justify-center text-white shadow-[0_0_10px_rgba(168,85,247,0.5)]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white tracking-wide">
                    Totem Purple (Default)
                  </h3>
                  <span className="text-[10px] font-mono text-purple-300/70">
                    Signature Cyber Gaming Aesthetic
                  </span>
                </div>
              </div>

              <p className="text-xs text-purple-200/80 leading-relaxed font-sans">
                Vibrant DonutSMP purple gradient backgrounds, glowing neon borders, ambient lighting effects, and rich purple scrollbars.
              </p>

              {/* Visual Palette Preview Swatches */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[10px] font-mono text-purple-300/60 uppercase font-bold">Palette:</span>
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-[#09011a] border border-purple-500/40" title="#09011a Deep Twilight" />
                  <div className="w-5 h-5 rounded-md bg-[#1a0b3c] border border-purple-500/40" title="#1a0b3c Ambient Glow" />
                  <div className="w-5 h-5 rounded-md bg-[#9333ea] border border-purple-400" title="#9333ea Neon Violet" />
                  <div className="w-5 h-5 rounded-md bg-[#a855f7] border border-purple-300" title="#a855f7 Radiant Purple" />
                </div>
              </div>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                handleSelectTheme('purple');
              }}
              className={`w-full py-2.5 rounded-xl text-xs font-mono font-black uppercase transition-all cursor-pointer flex items-center justify-center gap-2 ${
                currentTheme === 'purple'
                  ? 'bg-purple-600 text-white shadow-[0_0_12px_rgba(168,85,247,0.5)]'
                  : 'bg-purple-900/40 hover:bg-purple-800/60 text-purple-200 border border-purple-500/30'
              }`}
            >
              {currentTheme === 'purple' ? '✓ Currently Applied' : 'Apply Purple Theme'}
            </button>
          </div>

          {/* Card 2: Minimalist High-Contrast Theme */}
          <div
            onClick={() => handleSelectTheme('minimalist')}
            className={`rounded-2xl p-5 border transition-all cursor-pointer flex flex-col justify-between space-y-4 relative ${
              currentTheme === 'minimalist'
                ? 'bg-[#121215] border-zinc-200 shadow-[0_0_25px_rgba(255,255,255,0.15)] ring-2 ring-zinc-300'
                : 'bg-[#121215]/50 border-zinc-700/40 hover:border-zinc-500/60 opacity-75 hover:opacity-100'
            }`}
          >
            {currentTheme === 'minimalist' && (
              <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-100 border border-zinc-600 text-[10px] font-mono font-bold flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-400" /> Active Theme
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-600 flex items-center justify-center text-white shadow-md">
                  <Contrast className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white tracking-wide">
                    Minimalist (High Contrast)
                  </h3>
                  <span className="text-[10px] font-mono text-zinc-400">
                    Monochrome Obsidian & High Readability
                  </span>
                </div>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed font-sans">
                Pitch obsidian black backdrops, sharp high-contrast neutral borders, zero ambient glow distraction, and crisp typography for focused trading.
              </p>

              {/* Visual Palette Preview Swatches */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[10px] font-mono text-zinc-400 uppercase font-bold">Palette:</span>
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-[#09090b] border border-zinc-700" title="#09090b Pitch Obsidian" />
                  <div className="w-5 h-5 rounded-md bg-[#18181b] border border-zinc-700" title="#18181b Dark Charcoal" />
                  <div className="w-5 h-5 rounded-md bg-[#27272a] border border-zinc-600" title="#27272a Slate Zinc" />
                  <div className="w-5 h-5 rounded-md bg-[#f4f4f5] border border-white" title="#f4f4f5 Stark White" />
                </div>
              </div>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                handleSelectTheme('minimalist');
              }}
              className={`w-full py-2.5 rounded-xl text-xs font-mono font-black uppercase transition-all cursor-pointer flex items-center justify-center gap-2 ${
                currentTheme === 'minimalist'
                  ? 'bg-zinc-100 text-zinc-950 font-black shadow-[0_0_12px_rgba(255,255,255,0.3)]'
                  : 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-600'
              }`}
            >
              {currentTheme === 'minimalist' ? '✓ Currently Applied' : 'Apply Minimalist Theme'}
            </button>
          </div>
        </div>

        {/* Persistence Confirmation Footnote */}
        <div className="bg-[#180b45]/40 border border-purple-500/20 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2.5 text-purple-200/80">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Theme choice is persisted in <code className="text-amber-300 font-bold">localStorage.totem_theme</code> across browser reloads.</span>
          </div>
          <span className="text-[10px] text-purple-300/60 uppercase">
            Active: <strong className="text-white font-bold">{currentTheme === 'minimalist' ? 'Minimalist High-Contrast' : 'Totem Purple'}</strong>
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* AUDIO CUES & SOUND SETTINGS SECTION (Web Audio API) */}
      {/* ========================================================================= */}
      <div className="bg-[#120738]/80 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-purple-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-2xl border transition-all shadow-md ${
              audioCuesEnabled
                ? 'bg-purple-600/20 border-purple-500/40 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.3)]'
                : 'bg-zinc-800/40 border-zinc-700/40 text-zinc-400'
            }`}>
              {audioCuesEnabled ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                  Subtle Audio Cues & Sound Settings
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase border ${
                  audioCuesEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                }`}>
                  {audioCuesEnabled ? 'Web Audio ACTIVE' : 'MUTED'}
                </span>
              </div>
              <p className="text-xs text-purple-200/70 font-mono">
                Short, pleasant browser-synthesized audio cues that trigger on trade execution and mini-game victories.
              </p>
            </div>
          </div>

          {/* Master Audio Toggle Button */}
          <button
            onClick={() => {
              toggleAudioCues();
              if (onTriggerToast) {
                onTriggerToast({
                  title: !audioCuesEnabled ? 'Audio Cues Enabled' : 'Audio Cues Muted',
                  message: !audioCuesEnabled
                    ? 'Subtle trade and mini-game audio cues are now active.'
                    : 'Audio cues have been muted. You can re-enable anytime.',
                  type: !audioCuesEnabled ? 'success' : 'info'
                });
              }
            }}
            className={`px-4 py-2.5 rounded-xl font-mono text-xs font-black uppercase flex items-center gap-2.5 transition-all cursor-pointer shadow-lg ${
              audioCuesEnabled
                ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-[0_0_15px_rgba(168,85,247,0.4)]'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700'
            }`}
          >
            {audioCuesEnabled ? (
              <>
                <ToggleRight className="w-5 h-5 text-emerald-300" />
                <span>Audio Cues: ON</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-5 h-5 text-zinc-500" />
                <span>Audio Cues: OFF</span>
              </>
            )}
          </button>
        </div>

        {/* Individual Cues Grid & Volume Control */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Trade Audio Cue */}
          <div className={`rounded-2xl p-5 border transition-all flex flex-col justify-between space-y-4 ${
            tradeCuesEnabled && audioCuesEnabled
              ? 'bg-[#180b45] border-purple-500/40 shadow-[0_0_18px_rgba(168,85,247,0.2)]'
              : 'bg-[#180b45]/40 border-purple-900/20 opacity-70'
          }`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-purple-600/30 border border-purple-500/40 flex items-center justify-center text-purple-300">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white tracking-wide">
                      Trade Execution Chime
                    </h3>
                    <span className="text-[10px] font-mono text-purple-300/70">
                      Ascending Dual-Harmonic Fill Tone
                    </span>
                  </div>
                </div>

                <button
                  onClick={toggleTradeCues}
                  className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                    tradeCuesEnabled && audioCuesEnabled
                      ? 'bg-purple-600/40 border-purple-400 text-purple-200'
                      : 'bg-black/30 border-white/10 text-zinc-500'
                  }`}
                  title="Toggle Trade Audio Cues"
                >
                  {tradeCuesEnabled && audioCuesEnabled ? (
                    <ToggleRight className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <ToggleLeft className="w-5 h-5" />
                  )}
                </button>
              </div>

              <p className="text-xs text-purple-200/80 leading-relaxed font-sans">
                Plays a subtle, crisp financial arpeggio (587 Hz D5 &rarr; 880 Hz A5) when executing a trade, limit order, or currency swap.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-purple-900/30">
              <span className="text-[10px] font-mono text-purple-300/60 uppercase">
                Trigger: <strong>Limit Orders, Swaps</strong>
              </span>
              <button
                onClick={() => triggerTradeCue()}
                disabled={!audioCuesEnabled}
                className="px-3 py-1.5 bg-purple-900/40 hover:bg-purple-800/60 border border-purple-500/30 hover:border-purple-400 rounded-xl text-[11px] font-mono font-bold text-purple-200 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Play className="w-3 h-3 text-purple-400 fill-purple-400" />
                <span>Test Trade Sound</span>
              </button>
            </div>
          </div>

          {/* Card 2: Mini-Game Victory Cue */}
          <div className={`rounded-2xl p-5 border transition-all flex flex-col justify-between space-y-4 ${
            winCuesEnabled && audioCuesEnabled
              ? 'bg-[#180b45] border-emerald-500/40 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
              : 'bg-[#180b45]/40 border-purple-900/20 opacity-70'
          }`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white tracking-wide">
                      Mini-Game Win Cue
                    </h3>
                    <span className="text-[10px] font-mono text-emerald-300/70">
                      4-Note Rewarding Victory Arpeggio
                    </span>
                  </div>
                </div>

                <button
                  onClick={toggleWinCues}
                  className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                    winCuesEnabled && audioCuesEnabled
                      ? 'bg-emerald-600/40 border-emerald-400 text-emerald-200'
                      : 'bg-black/30 border-white/10 text-zinc-500'
                  }`}
                  title="Toggle Win Audio Cues"
                >
                  {winCuesEnabled && audioCuesEnabled ? (
                    <ToggleRight className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <ToggleLeft className="w-5 h-5" />
                  )}
                </button>
              </div>

              <p className="text-xs text-purple-200/80 leading-relaxed font-sans">
                Plays a short, rewarding triumphant chord (C5 &rarr; E5 &rarr; G5 &rarr; C6) when winning or cashing out in Mines, Crash, Blackjack, Roulette, or Coinflip.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-purple-900/30">
              <span className="text-[10px] font-mono text-purple-300/60 uppercase">
                Trigger: <strong>Game Win, Cashout, High Roll</strong>
              </span>
              <button
                onClick={() => triggerWinCue()}
                disabled={!audioCuesEnabled}
                className="px-3 py-1.5 bg-emerald-950/50 hover:bg-emerald-900/70 border border-emerald-500/40 hover:border-emerald-400 rounded-xl text-[11px] font-mono font-bold text-emerald-200 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Play className="w-3 h-3 text-emerald-400 fill-emerald-400" />
                <span>Test Win Sound</span>
              </button>
            </div>
          </div>
        </div>

        {/* Volume Slider & Controls */}
        <div className="bg-[#180b45]/60 border border-purple-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={toggleAudioCues}
              className="p-2.5 rounded-xl bg-purple-900/40 hover:bg-purple-800/60 border border-purple-500/30 text-purple-300 hover:text-white transition-all cursor-pointer"
              title={audioCuesEnabled ? 'Mute Audio' : 'Unmute Audio'}
            >
              {audioCuesEnabled ? <Volume2 className="w-4 h-4 text-purple-300" /> : <VolumeX className="w-4 h-4 text-red-400" />}
            </button>
            <div>
              <span className="text-xs font-black text-white block">
                Master Audio Cue Volume
              </span>
              <span className="text-[10px] font-mono text-purple-300/60">
                Adjust synthesizer output intensity
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 w-full sm:w-64">
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={audioCuesEnabled ? volume : 0}
              onChange={(e) => {
                const newVol = parseFloat(e.target.value);
                setVolume(newVol);
                if (newVol > 0 && !audioCuesEnabled) {
                  setAudioCuesEnabled(true);
                }
              }}
              className="w-full accent-purple-500 bg-purple-950/60 rounded-lg h-2 cursor-pointer"
            />
            <span className="text-xs font-mono font-bold text-purple-200 min-w-[40px] text-right">
              {audioCuesEnabled ? `${Math.round(volume * 100)}%` : '0%'}
            </span>
          </div>
        </div>

        {/* LocalStorage Persistence Confirmation Footnote */}
        <div className="bg-[#180b45]/40 border border-purple-500/20 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2.5 text-purple-200/80">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Audio cue toggle and volume preferences are persisted in <code className="text-amber-300 font-bold">localStorage.totem_audio_cues_enabled</code>.</span>
          </div>
          <span className="text-[10px] text-purple-300/60 uppercase">
            Status: <strong className="text-white font-bold">{audioCuesEnabled ? 'Active & Synced' : 'Disabled'}</strong>
          </span>
        </div>
      </div>
    </div>
  );
};
