import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MarketItem, OrderBookEntry, NavTab, PriceAlert, UserProfile } from '../../types';
import { apiFetch } from '../../lib/apiClient';
import {
  ArrowRightLeft,
  ArrowUpRight,
  ArrowDownRight,
  Bell,
  Plus,
  Trash2,
  Zap,
  Activity,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Sliders,
  DollarSign,
  Wallet,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Play,
  RefreshCw,
  Layers,
  Filter,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Brush } from 'recharts';
import { MarketVolumeChart } from '../MarketVolumeChart';
import { MarketPieChart } from '../MarketPieChart';

interface MarketViewProps {
  items: MarketItem[];
  orderBook: OrderBookEntry[];
  baseRate: number;
  setActiveTab?: (tab: NavTab) => void;
  currentUser?: UserProfile | null;
  onRefreshUser?: () => void;
  onTriggerToast?: (toast: { title: string; message: string; type: 'info' | 'success' | 'warning' | 'alert' }) => void;
  onOpenAuth?: (mode: 'login' | 'register') => void;
}

export const MarketView: React.FC<MarketViewProps> = ({
  items,
  orderBook,
  baseRate,
  setActiveTab,
  currentUser,
  onRefreshUser,
  onTriggerToast,
  onOpenAuth,
}) => {
  const [timeRange, setTimeRange] = useState('24H');
  const [calcInput, setCalcInput] = useState<number>(10000000); // 10M Donut
  const [calcMode, setCalcMode] = useState<'DONUT_TO_TC' | 'TC_TO_DONUT'>('DONUT_TO_TC');
  
  const [history, setHistory] = useState<{timestamp: string; rate: number}[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [showAddAlert, setShowAddAlert] = useState(false);
  const [newAlertRate, setNewAlertRate] = useState<string>('');
  const [newAlertDir, setNewAlertDir] = useState<'ABOVE' | 'BELOW'>('ABOVE');

  // Dynamic Live Order Book with Framer Motion animations
  const [liveOrders, setLiveOrders] = useState<OrderBookEntry[]>(() => {
    return (orderBook && orderBook.length > 0 ? orderBook : [
      { id: 'ob-1', price: 0.2685, amount: 1500, total: 402.75, type: 'sell', timestamp: Date.now() - 45000 },
      { id: 'ob-2', price: 0.2670, amount: 800, total: 213.60, type: 'sell', timestamp: Date.now() - 35000 },
      { id: 'ob-3', price: 0.2660, amount: 2400, total: 638.40, type: 'sell', timestamp: Date.now() - 25000 },
      { id: 'ob-4', price: 0.2650, amount: 1200, total: 318.00, type: 'sell', timestamp: Date.now() - 15000 },
      { id: 'ob-5', price: 0.2642, amount: 3500, total: 924.70, type: 'buy', timestamp: Date.now() - 12000 },
      { id: 'ob-6', price: 0.2635, amount: 1800, total: 474.30, type: 'buy', timestamp: Date.now() - 8000 },
      { id: 'ob-7', price: 0.2620, amount: 5000, total: 1310.00, type: 'buy', timestamp: Date.now() - 4000 },
      { id: 'ob-8', price: 0.2600, amount: 4200, total: 1092.00, type: 'buy', timestamp: Date.now() - 1000 },
    ]).map((entry, idx) => ({
      ...entry,
      id: entry.id || `ob-init-${idx}-${entry.price}-${entry.type}`
    }));
  });

  const [orderFilter, setOrderFilter] = useState<'ALL' | 'BUY' | 'SELL'>('ALL');
  const [liveFlowActive, setLiveFlowActive] = useState<boolean>(true);

  // Sync when parent orderBook prop updates
  useEffect(() => {
    if (orderBook && orderBook.length > 0) {
      setLiveOrders(prev => {
        // Keep existing orders if they have active IDs
        if (prev.length > 0 && prev[0].id?.startsWith('order-')) {
          return prev;
        }
        return orderBook.map((item, idx) => ({
          ...item,
          id: item.id || `prop-${idx}-${item.price}-${item.amount}`
        }));
      });
    }
  }, [orderBook]);

  // Periodic realistic market depth simulation to showcase gentle Framer Motion entrance animations
  useEffect(() => {
    if (!liveFlowActive) return;

    const interval = setInterval(() => {
      const isBuy = Math.random() > 0.48;
      const currentRate = Number(baseRate) || 0.9850;
      const offset = (Math.random() * 0.0035) * (isBuy ? -1 : 1);
      const price = Math.max(0.01, Number((currentRate + offset).toFixed(4)));
      const amount = Math.floor(Math.random() * 2800) + 350;
      const total = Number((price * amount).toFixed(2));
      const newEntry: OrderBookEntry = {
        id: `order-live-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        price,
        amount,
        total,
        type: isBuy ? 'buy' : 'sell',
        timestamp: Date.now(),
        isNew: true
      };

      setLiveOrders(prev => [newEntry, ...prev.slice(0, 11)]);

      setTimeout(() => {
        setLiveOrders(prev => prev.map(o => o.id === newEntry.id ? { ...o, isNew: false } : o));
      }, 2400);
    }, 4200);

    return () => clearInterval(interval);
  }, [liveFlowActive, baseRate]);

  const handleSimulateNewOrder = (forcedType?: 'buy' | 'sell') => {
    const isBuy = forcedType ? forcedType === 'buy' : Math.random() > 0.5;
    const currentRate = Number(baseRate) || 0.9850;
    const offset = (Math.random() * 0.003) * (isBuy ? -1 : 1);
    const price = Math.max(0.01, Number((currentRate + offset).toFixed(4)));
    const amount = Math.floor(Math.random() * 3200) + 400;
    const total = Number((price * amount).toFixed(2));
    const newEntry: OrderBookEntry = {
      id: `order-manual-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      price,
      amount,
      total,
      type: isBuy ? 'buy' : 'sell',
      timestamp: Date.now(),
      isNew: true
    };
    setLiveOrders(prev => [newEntry, ...prev.slice(0, 11)]);
    setTimeout(() => {
      setLiveOrders(prev => prev.map(o => o.id === newEntry.id ? { ...o, isNew: false } : o));
    }, 2400);
  };

  // Dynamic Market Sentiment States
  const [sentiment, setSentiment] = useState<{ sentiment: string; confidence: number } | null>(null);
  const [loadingSentiment, setLoadingSentiment] = useState(false);

  // Last known rate ref for client-side threshold trigger toast detection
  const lastRateRef = useRef<number>(baseRate);

  const fetchSentiment = () => {
    setLoadingSentiment(true);
    apiFetch('/api/ai-analyst', {
      method: 'POST',
      body: JSON.stringify({ marketState: 'Fetch MarketView upper dashboard indicator' })
    })
      .then(res => res.json())
      .then(data => {
        if (data && data.sentiment) {
          setSentiment({
            sentiment: data.sentiment,
            confidence: data.confidence || 85
          });
        }
      })
      .catch(err => {
        console.error('Failed to fetch sentiment:', err);
      })
      .finally(() => {
        setLoadingSentiment(false);
      });
  };

  const fetchHistory = () => {
    apiFetch('/api/market')
      .then(res => res.json())
      .then(data => {
        if (data.history && Array.isArray(data.history) && data.history.length > 0) {
          setHistory(data.history);
        }
        const currentMktRate = Number(data.settings?.base_rate || data.settings?.current_rate || baseRate);
        
        // Check client-side thresholds
        if (lastRateRef.current && currentMktRate && alerts.length > 0) {
          alerts.forEach(al => {
            if (!al.is_active) return;
            const hit = al.direction === 'ABOVE'
              ? (lastRateRef.current < al.target_rate && currentMktRate >= al.target_rate)
              : (lastRateRef.current > al.target_rate && currentMktRate <= al.target_rate);
            
            if (hit) {
              if (onTriggerToast) {
                onTriggerToast({
                  title: '🔔 Price Target Hit!',
                  message: `TotemCoin rate reached ${al.target_rate.toFixed(4)} TC (${al.direction === 'ABOVE' ? 'Surged above' : 'Dipped below'} target)!`,
                  type: 'alert'
                });
              }
            }
          });
        }
        lastRateRef.current = currentMktRate;
      })
      .catch(console.error);
  };

  const fetchAlerts = () => {
    if (!currentUser) return;
    apiFetch('/api/price-alerts')
      .then(res => res.json())
      .then(data => {
        if (data.alerts) setAlerts(data.alerts);
      })
      .catch(console.error);
  };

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
          message: `Notification will trigger when TC reaches ${targetRate.toFixed(4)} TC (${direction}).`,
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
            title: 'Alert Updated',
            message: data.message || 'Alert updated',
            type: 'info'
          });
        }
      })
      .catch(() => {
        // Fallback local toggle
        setAlerts(prev => prev.map(a => a.id === id ? { ...a, is_active: !a.is_active } : a));
      });
  };

  const handleDeleteAlert = (id: string) => {
    apiFetch(`/api/price-alerts/${id}`, { method: 'DELETE' })
    .then(() => fetchAlerts());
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
            message: `TotemCoin market rate hit target of ${(Number(rateToDisplay) || 0.9850).toFixed(4)} TC!`,
            type: 'alert'
          });
        }
      });
  };

  useEffect(() => {
    fetchHistory();
    fetchAlerts();
    fetchSentiment();
    const interval = setInterval(() => {
      fetchHistory();
      fetchAlerts();
    }, 5000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  // Dynamic order book volume weighted average rate
  const dynamicMarketRate = useMemo(() => {
    const base = Number(baseRate) || 0.16;
    if (!liveOrders || liveOrders.length === 0) return base;
    const totalVol = liveOrders.reduce((acc, o) => acc + (o.amount || 1), 0);
    if (totalVol === 0) return base;
    const weightedSum = liveOrders.reduce((acc, o) => acc + (o.price * (o.amount || 1)), 0);
    const vwap = weightedSum / totalVol;
    const delta = (vwap - 0.2650) * 0.08;
    return Math.max(0.01, Number((base + delta).toFixed(4)));
  }, [liveOrders, baseRate]);

  const calcOutput =
    calcMode === 'DONUT_TO_TC'
      ? parseFloat(((calcInput / 1000000) * dynamicMarketRate).toFixed(4))
      : dynamicMarketRate > 0 ? Math.round((calcInput / dynamicMarketRate) * 1000000) : 0;

  const timeTabs = ['1H', '6H', '24H', '7D', '30D', '90D', '1Y', 'ALL'];
  
  const donutPerTC = dynamicMarketRate > 0 ? Math.round(dynamicMarketRate * 6250000) : 0;

  // Slice history based on time range filter
  const getFilteredHistory = () => {
    if (!history || history.length === 0) return [];
    let count = history.length;
    if (timeRange === '1H') count = Math.min(12, history.length);
    else if (timeRange === '6H') count = Math.min(24, history.length);
    else if (timeRange === '24H') count = Math.min(48, history.length);
    else if (timeRange === '7D') count = Math.min(72, history.length);
    return history.slice(-count);
  };

  const filteredHistory = getFilteredHistory();
  const startRate = filteredHistory.length > 0 ? filteredHistory[0].rate : (baseRate * 0.92);
  const rawChangePct = startRate > 0 ? ((baseRate - startRate) / startRate) * 100 : 0;
  
  const changePct = Math.max(0.12, Math.abs(rawChangePct));

  // Calculate 24h High and Low
  const allRates = filteredHistory.map(h => h.rate);
  const max24h = allRates.length > 0 ? Math.max(...allRates) : baseRate;
  const min24h = allRates.length > 0 ? Math.min(...allRates) : baseRate;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Market Hero Banner */}
      <div className="bg-[#0d0522]/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-10 shadow-[0_0_50px_rgba(16,185,129,0.15)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-2 relative z-10">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> LIVE MARKET BULLISH
            </span>
            <span className="text-xs text-purple-200/60 font-mono">Real-time DonutSMP Index</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase">
            TC METRIC & VOLUME CHART
          </h1>
          <p className="text-sm text-purple-200/70 max-w-2xl leading-relaxed">
            Live reference-price metric tracking DonutSMP economy activity, trading liquidity, and player gaming volume.
          </p>
        </div>

        <button
          onClick={() => setActiveTab && setActiveTab('deposit')}
          className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-[0_0_25px_rgba(16,185,129,0.4)] flex items-center gap-2 shrink-0 transition-all cursor-pointer relative z-10"
        >
          <ArrowRightLeft className="w-4 h-4" />
          <span>TRADE TC (BUY / SELL)</span>
        </button>
      </div>

      {/* Alert Ticker Banner */}
      <div className="bg-[#0e0524] border border-emerald-500/30 rounded-2xl px-5 py-3 text-xs font-medium text-purple-200 flex items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <span className="text-emerald-400 flex items-center gap-1 font-bold">
            <Zap className="w-4 h-4 text-emerald-400 animate-bounce" /> LIVE ORDER BOOK TICKER:
          </span>
          <span>
            Dynamic Conversion Rate: <strong className="text-emerald-400 font-mono font-bold">~{donutPerTC.toLocaleString()} DonutSMP = 1 TC</strong> (Calculated live from order book VWAP).
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-emerald-300/80">
          <Activity className="w-3.5 h-3.5 animate-spin" />
          <span>Real-time Stream</span>
        </div>
      </div>

      {/* Live Order Book Fluctuating Ticker Tape */}
      <div className="bg-[#12052b]/90 border border-purple-500/30 rounded-2xl p-3 px-4 flex items-center gap-4 overflow-x-auto scrollbar-none shadow-inner">
        <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-black uppercase text-amber-300 font-mono bg-amber-500/10 px-2.5 py-1 rounded-xl border border-amber-500/30">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          <span>Live Ticks</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {liveOrders.slice(0, 6).map((order, idx) => {
            const isBuy = order.type === 'buy';
            return (
              <div 
                key={order.id || `ticker-${idx}`} 
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono text-xs transition-all ${
                  order.isNew 
                    ? isBuy ? 'bg-emerald-950/80 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.4)] animate-pulse' : 'bg-rose-950/80 border-rose-400 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.4)] animate-pulse'
                    : 'bg-[#180838]/80 border-purple-900/40 text-purple-200'
                }`}
              >
                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${isBuy ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {isBuy ? 'BID' : 'ASK'}
                </span>
                <span className="font-bold">{order.price.toFixed(4)} TC</span>
                <span className="text-[10px] text-purple-300/60">({order.amount?.toLocaleString()})</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Green Reference Price Chart Container */}
      <div className="bg-[#0e0524]/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-[0_0_40px_rgba(16,185,129,0.1)] relative">
        {/* Header Stats */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-emerald-400 tracking-tight font-mono drop-shadow-[0_0_10px_rgba(16,185,129,0.4)]">
                {donutPerTC.toLocaleString()} DonutSMP / 1 TC
              </span>
              <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-black font-mono flex items-center gap-1 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                +{changePct.toFixed(2)}% Stock Index
              </span>
            </div>
            <p className="text-xs text-purple-200/70 font-medium mt-1 flex items-center gap-2 flex-wrap">
              <span>Market Price: <strong className="text-white font-mono">For {donutPerTC.toLocaleString()} DonutSMP you get 1 TC</strong></span>
              <span>•</span>
              <span className="text-amber-300 font-mono text-[11px]">🔥 Price depends on live market & admin index</span>
            </p>
          </div>

          {/* Time Range Pills */}
          <div className="flex items-center gap-1 bg-[#140833] p-1 rounded-2xl border border-purple-900/40">
            {timeTabs.map((tab) => {
              const isActive = timeRange === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setTimeRange(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.6)]'
                      : 'text-purple-300/60 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Market Metric Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="bg-[#140833]/80 border border-emerald-500/20 rounded-2xl p-3">
            <span className="text-[10px] uppercase font-mono text-purple-300/60 block font-bold">24H High</span>
            <span className="text-sm font-black text-emerald-400 font-mono">{(Number(max24h) || 0.9850).toFixed(4)} TC</span>
          </div>
          <div className="bg-[#140833]/80 border border-emerald-500/20 rounded-2xl p-3">
            <span className="text-[10px] uppercase font-mono text-purple-300/60 block font-bold">24H Low</span>
            <span className="text-sm font-black text-purple-200 font-mono">{(Number(min24h) || 0.7500).toFixed(4)} TC</span>
          </div>
          <div className="bg-[#140833]/80 border border-emerald-500/20 rounded-2xl p-3">
            <span className="text-[10px] uppercase font-mono text-purple-300/60 block font-bold">Trading Volume</span>
            <span className="text-sm font-black text-amber-300 font-mono">$184.2M Donut</span>
          </div>
          <div className="bg-[#140833]/80 border border-emerald-500/20 rounded-2xl p-3 relative flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-mono text-purple-300/60 block font-bold">Market Sentiment</span>
              <button 
                onClick={fetchSentiment}
                disabled={loadingSentiment}
                className="text-[10px] text-purple-400 hover:text-emerald-400 transition-colors cursor-pointer disabled:opacity-50 select-none p-0.5 rounded hover:bg-white/5"
                title="Refresh Sentiment"
              >
                {loadingSentiment ? (
                  <span className="animate-spin inline-block">↻</span>
                ) : (
                  <span>⚡</span>
                )}
              </button>
            </div>
            <span className={`text-sm font-black font-mono flex items-center gap-1 mt-0.5 ${
              sentiment ? (sentiment.sentiment === 'BEARISH' ? 'text-rose-400' : 'text-emerald-400') : 'text-emerald-400'
            }`}>
              {sentiment ? (
                <>
                  {sentiment.sentiment === 'BEARISH' ? '📉' : '🚀'} {sentiment.confidence}% {sentiment.sentiment}
                </>
              ) : (
                <>🚀 92% BULLISH</>
              )}
            </span>
          </div>
        </div>

        {/* Recharts Price History Chart */}
        <div className="h-64 sm:h-80 w-full pt-4 relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={filteredHistory}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#10b981" opacity={0.1} />
              <XAxis 
                dataKey="timestamp" 
                tickFormatter={(val) => {
                  try {
                    const date = new Date(val);
                    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  } catch {
                    return val;
                  }
                }}
                stroke="#a78bfa"
                opacity={0.4}
                tick={{ fill: '#c084fc', fontSize: 10, fontWeight: 'bold' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis 
                domain={['auto', 'auto']}
                stroke="#a78bfa"
                opacity={0.4}
                tick={{ fill: '#c084fc', fontSize: 10, fontWeight: 'bold' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => val.toFixed(4)}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    const rate = data.rate;
                    const donutPerTC = rate > 0 ? Math.round(rate * 6250000) : 0;
                    return (
                      <div className="bg-[#0b041a]/95 border-2 border-emerald-500/60 p-3 rounded-2xl text-xs font-mono shadow-[0_0_20px_rgba(16,185,129,0.45)] backdrop-blur-md text-white">
                        <div className="flex items-center gap-1.5 text-emerald-400 font-black text-sm">
                          <ArrowUpRight className="w-4 h-4 text-emerald-400 animate-pulse" />
                          <span>{rate.toFixed(4)} TC</span>
                        </div>
                        <div className="text-white font-black text-[11px] mt-1">
                          ${donutPerTC.toLocaleString()} Donut Cash
                        </div>
                        <div className="text-[10px] text-purple-300/70 mt-1 font-bold">
                          {(() => {
                            try {
                              const d = new Date(data.timestamp);
                              return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                            } catch {
                              return 'Just now';
                            }
                          })()}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area 
                type="monotone" 
                dataKey="rate" 
                stroke="#34d399" 
                strokeWidth={3.5} 
                fillOpacity={1} 
                fill="url(#colorRate)" 
                activeDot={{ r: 6, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
              />
              <Brush 
                dataKey="timestamp" 
                height={24} 
                stroke="#10b981" 
                fill="#140833"
                tickFormatter={(val) => {
                  try {
                    const date = new Date(val);
                    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  } catch {
                    return '';
                  }
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Volume Bars Subchart */}
        <div className="space-y-1 pt-2 border-t border-emerald-500/20">
          <div className="flex justify-between text-[10px] uppercase font-mono text-purple-300/60 font-bold">
            <span>Trading Volume Histogram</span>
            <span className="text-emerald-400">Green Bullish Accumulation</span>
          </div>
          <div className="h-14 w-full flex items-end gap-1.5">
            {[45, 60, 50, 75, 90, 65, 80, 95, 70, 85, 100, 80, 65, 85, 95, 75, 90, 85, 95, 100].map(
              (val, idx) => (
                <div
                  key={idx}
                  className="flex-1 bg-gradient-to-t from-emerald-900/40 to-emerald-500/80 hover:to-emerald-400 rounded-t transition-all cursor-pointer"
                  style={{ height: `${val}%` }}
                  title={`Volume Bar #${idx + 1}: ${val}% capacity`}
                />
              )
            )}
          </div>
        </div>
      </div>

      {/* 24H Historical Volume Trend Recharts Chart */}
      <MarketVolumeChart baseRate={baseRate} />

      {/* Market Volume Breakdown & Liquidity Composition Pie Chart */}
      <MarketPieChart baseRate={baseRate} />

      {/* Calculator & Live Depth */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Converter Calculator */}
        <div className="lg:col-span-2 bg-[#0e0524]/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-black text-white tracking-tight">
                Live Conversion Calculator
              </h2>
              <p className="text-xs text-purple-200/60 mt-1 font-mono">
                Base Index: 1,000,000 Donut Cash = {(Number(baseRate) || 0.9850).toFixed(4)} TC
              </p>
            </div>

            <button
              onClick={() => setCalcMode(calcMode === 'DONUT_TO_TC' ? 'TC_TO_DONUT' : 'DONUT_TO_TC')}
              className="px-4 py-2 bg-[#140833] hover:bg-[#1f0d4a] border border-purple-800/40 rounded-xl text-xs font-mono font-bold text-white transition-all cursor-pointer"
            >
              🔄 Swap Direction ({calcMode === 'DONUT_TO_TC' ? 'Donut → TC' : 'TC → Donut'})
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
            <div>
              <label className="text-xs uppercase font-mono text-purple-300/80 block mb-2 font-bold">
                {calcMode === 'DONUT_TO_TC' ? 'Donut Cash Input' : 'TotemCoin (TC) Input'}
              </label>
              <input
                type="number"
                value={calcInput}
                onChange={(e) => setCalcInput(parseFloat(e.target.value) || 0)}
                className="w-full bg-[#12062d] border border-emerald-500/30 rounded-2xl px-4 py-3 font-mono text-xl text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div className="bg-[#140833] border border-emerald-500/30 rounded-2xl p-5">
              <span className="text-xs uppercase font-mono text-purple-300/80 block mb-1 font-bold">
                {calcMode === 'DONUT_TO_TC' ? 'TotemCoin Output' : 'Donut Cash Output'}
              </span>
              <div className="text-2xl font-mono text-emerald-400 font-black">
                {calcMode === 'DONUT_TO_TC'
                  ? `+ ${calcOutput.toFixed(4)} TC`
                  : `~ ${calcOutput.toLocaleString()} Donut Cash`}
              </div>
            </div>
          </div>

          <div className="flex gap-4 pt-4 border-t border-purple-900/40">
            <button
              onClick={() => setActiveTab && setActiveTab('deposit')}
              className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase rounded-xl shadow-[0_0_15px_rgba(16,185,129,0.3)] transition-all cursor-pointer"
            >
              BUY TC (Deposit)
            </button>
            <button
              onClick={() => setActiveTab && setActiveTab('withdraw')}
              className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 text-white font-black text-sm uppercase rounded-xl shadow-[0_0_15px_rgba(168,85,247,0.3)] transition-all cursor-pointer"
            >
              SELL TC (Withdraw)
            </button>
          </div>
        </div>

        {/* Live Order Book Depth with Framer Motion Entrance Animations */}
        <div className="bg-[#0e0524]/90 border border-emerald-500/30 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl flex flex-col justify-between">
          {/* Header with Live Status & Controls */}
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-purple-900/40">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center">
                  <span className={`w-2.5 h-2.5 rounded-full ${liveFlowActive ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                  {liveFlowActive && (
                    <span className="absolute w-4 h-4 rounded-full bg-emerald-400/40 animate-ping pointer-events-none" />
                  )}
                </div>
                <h3 className="text-xs uppercase tracking-wider text-emerald-400 font-black">
                  Live Orderbook Depth
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setLiveFlowActive(!liveFlowActive)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    liveFlowActive
                      ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                      : 'bg-[#140833] text-purple-300/60 border border-purple-900/40 hover:text-white'
                  }`}
                  title={liveFlowActive ? 'Pause live simulated order stream' : 'Resume live simulated order stream'}
                >
                  <Activity className={`w-3 h-3 ${liveFlowActive ? 'animate-pulse text-emerald-400' : ''}`} />
                  <span>{liveFlowActive ? 'Stream ON' : 'Paused'}</span>
                </button>

                <button
                  onClick={() => handleSimulateNewOrder()}
                  className="px-2 py-1 bg-[#140833] hover:bg-emerald-950/60 border border-purple-800/40 hover:border-emerald-500/40 rounded-lg text-[10px] font-mono font-bold text-purple-200 hover:text-emerald-300 transition-all cursor-pointer flex items-center gap-1"
                  title="Simulate a new incoming order to watch Framer Motion fade-in animation"
                >
                  <Plus className="w-3 h-3" />
                  <span className="hidden sm:inline">Add Order</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs & Spread Summary */}
            <div className="flex items-center justify-between gap-2 pt-3 text-[11px] font-mono">
              <div className="flex items-center gap-1 bg-[#140833] p-0.5 rounded-xl border border-purple-900/40">
                {(['ALL', 'BUY', 'SELL'] as const).map((filterType) => (
                  <button
                    key={filterType}
                    onClick={() => setOrderFilter(filterType)}
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                      orderFilter === filterType
                        ? filterType === 'BUY'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : filterType === 'SELL'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-purple-600 text-white shadow-sm'
                        : 'text-purple-300/60 hover:text-white'
                    }`}
                  >
                    {filterType === 'ALL' ? 'All' : filterType === 'BUY' ? 'Bids' : 'Asks'}
                  </button>
                ))}
              </div>

              {/* Spread metric */}
              {(() => {
                const buys = liveOrders.filter(o => o.type === 'buy');
                const sells = liveOrders.filter(o => o.type === 'sell');
                const maxBid = buys.length > 0 ? Math.max(...buys.map(b => b.price)) : 0.982;
                const minAsk = sells.length > 0 ? Math.min(...sells.map(s => s.price)) : 0.988;
                const spread = Math.max(0, minAsk - maxBid);
                return (
                  <div className="text-[10px] text-purple-300/70 font-mono">
                    Spread: <strong className="text-emerald-300">{spread.toFixed(4)} TC</strong>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Table Headers */}
          <div className="grid grid-cols-12 gap-2 text-[10px] uppercase font-mono font-bold text-purple-300/60 px-2 py-1 border-b border-purple-900/20">
            <div className="col-span-4 flex items-center gap-1">
              <span>Price (TC)</span>
            </div>
            <div className="col-span-3 text-right">Size</div>
            <div className="col-span-3 text-right">Total (TC)</div>
            <div className="col-span-2 text-right">Time</div>
          </div>

          {/* Animated Order Book Rows with Framer Motion */}
          <div className="space-y-1.5 font-mono text-xs max-h-[340px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-purple-800">
            {(() => {
              const filtered = liveOrders.filter(o => {
                if (orderFilter === 'BUY') return o.type === 'buy';
                if (orderFilter === 'SELL') return o.type === 'sell';
                return true;
              });

              const maxTotal = Math.max(...liveOrders.map(o => o.total || 1), 100);

              if (filtered.length === 0) {
                return (
                  <div className="p-6 text-center text-xs font-mono text-purple-300/50">
                    No active {orderFilter.toLowerCase()} orders at this depth
                  </div>
                );
              }

              return (
                <AnimatePresence initial={false}>
                  {filtered.map((order, idx) => {
                    const depthPercent = Math.min(100, Math.max(8, ((order.total || 0) / maxTotal) * 100));
                    const isBuy = order.type === 'buy';
                    const orderKey = order.id || `order-${order.type}-${order.price}-${order.amount}-${idx}`;

                    return (
                      <motion.div
                        key={orderKey}
                        layout
                        initial={{ opacity: 0, y: -8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
                        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                        className={`relative grid grid-cols-12 gap-2 items-center px-2.5 py-2 rounded-xl border text-xs transition-colors overflow-hidden ${
                          order.isNew
                            ? isBuy
                              ? 'bg-emerald-950/70 border-emerald-400/80 ring-1 ring-emerald-400/40 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                              : 'bg-rose-950/70 border-rose-400/80 ring-1 ring-rose-400/40 shadow-[0_0_14px_rgba(244,63,94,0.35)]'
                            : 'bg-[#140833]/90 border-purple-900/30 hover:border-purple-500/40'
                        }`}
                      >
                        {/* Visual Depth Fill Bar */}
                        <div
                          className={`absolute top-0 bottom-0 right-0 pointer-events-none transition-all duration-500 ${
                            isBuy ? 'bg-emerald-500/10' : 'bg-rose-500/10'
                          }`}
                          style={{ width: `${depthPercent}%` }}
                        />

                        {/* Price Column */}
                        <div className="col-span-4 flex items-center gap-1.5 relative z-10">
                          {isBuy ? (
                            <ArrowDown className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <ArrowUp className="w-3 h-3 text-rose-400 shrink-0" />
                          )}
                          <span
                            className={`font-black font-mono tracking-tight ${
                              isBuy ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {(Number(order.price) || 0).toFixed(4)}
                          </span>
                          {order.isNew && (
                            <span className="hidden sm:inline-block px-1 py-0.2 rounded text-[8px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                              NEW
                            </span>
                          )}
                        </div>

                        {/* Size Column */}
                        <div className="col-span-3 text-right text-purple-200 font-semibold relative z-10">
                          {order.amount?.toLocaleString()}
                        </div>

                        {/* Total Column */}
                        <div className="col-span-3 text-right text-purple-300 font-bold relative z-10">
                          {(Number(order.total) || 0).toFixed(2)}
                        </div>

                        {/* Time / Status Column */}
                        <div className="col-span-2 text-right text-[10px] text-purple-400/60 font-mono relative z-10">
                          {order.isNew ? (
                            <span className={isBuy ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                              Just now
                            </span>
                          ) : order.timestamp ? (
                            (() => {
                              const diffSec = Math.floor((Date.now() - Number(order.timestamp)) / 1000);
                              if (diffSec < 60) return `${Math.max(1, diffSec)}s`;
                              return `${Math.floor(diffSec / 60)}m`;
                            })()
                          ) : (
                            'live'
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              );
            })()}
          </div>

          {/* Bottom Depth Status Bar */}
          <div className="pt-2 border-t border-purple-900/30 flex items-center justify-between text-[10px] font-mono text-purple-300/60">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3 h-3 text-purple-400" />
              <span>{liveOrders.length} active depth brackets</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Bids ({liveOrders.filter(o => o.type === 'buy').length})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400" /> Asks ({liveOrders.filter(o => o.type === 'sell').length})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CUSTOM PRICE THRESHOLDS & MARKET ALERT SETTINGS SECTION */}
      {/* ========================================================================= */}
      <div className="bg-[#0e0524]/90 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-500/20 rounded-2xl border border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
              <Bell className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-white tracking-tight uppercase">
                  Custom Price Thresholds & Alerts
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Toast & Push
                </span>
              </div>
              <p className="text-xs text-purple-200/70 font-mono">
                Define target exchange rates and receive instant real-time in-app toast notifications.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleTestTriggerAlert()}
              className="px-3.5 py-2 bg-purple-900/60 hover:bg-purple-800/80 border border-purple-500/40 text-purple-200 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              title="Preview Toast Notification"
            >
              <Play className="w-3.5 h-3.5 text-amber-400" />
              <span>Test Toast</span>
            </button>
            <button
              onClick={() => setShowAddAlert(!showAddAlert)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase flex items-center gap-2 transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.3)]"
            >
              <Plus className="w-4 h-4" />
              <span>Set Threshold</span>
            </button>
          </div>
        </div>

        {/* Quick Percent Threshold Presets */}
        <div className="bg-[#140833] border border-purple-900/40 rounded-2xl p-4 space-y-2">
          <span className="text-[10px] uppercase font-mono font-bold text-purple-300/70 tracking-wider block">
            1-Click Preset Thresholds (Based on live {(Number(baseRate) || 0.985).toFixed(4)} TC):
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              { label: '+2% Surge', rate: Number((baseRate * 1.02).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '+5% Breakout', rate: Number((baseRate * 1.05).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '+10% Moon', rate: Number((baseRate * 1.10).toFixed(4)), dir: 'ABOVE' as const, color: 'text-emerald-400 border-emerald-500/30' },
              { label: '-2% Pullback', rate: Number((baseRate * 0.98).toFixed(4)), dir: 'BELOW' as const, color: 'text-amber-400 border-amber-500/30' },
              { label: '-5% Dip Opportunity', rate: Number((baseRate * 0.95).toFixed(4)), dir: 'BELOW' as const, color: 'text-rose-400 border-rose-500/30' },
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

        {/* Custom Add Alert Form */}
        {showAddAlert && (
          <div className="bg-[#140833] border border-emerald-500/40 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-4">
            <h4 className="text-xs uppercase font-mono font-extrabold text-emerald-400 flex items-center gap-2">
              <Sliders className="w-4 h-4" /> Create Custom Price Threshold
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

        {/* List of Configured Thresholds */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {alerts.length === 0 ? (
            <div className="col-span-full py-10 text-center border-2 border-dashed border-purple-900/30 rounded-3xl space-y-2">
              <Bell className="w-8 h-8 text-purple-400/40 mx-auto" />
              <p className="text-purple-300/60 font-mono text-xs uppercase tracking-widest font-bold">
                No Custom Thresholds Active
              </p>
              <p className="text-xs text-purple-300/40 max-w-sm mx-auto">
                Set a threshold using the quick presets above to receive instant toast notifications when the market moves.
              </p>
            </div>
          ) : (
            alerts.map((alert) => {
              const diff = alert.target_rate - baseRate;
              const diffPct = baseRate > 0 ? (diff / baseRate) * 100 : 0;
              const isTargetReached = alert.direction === 'ABOVE' ? baseRate >= alert.target_rate : baseRate <= alert.target_rate;

              return (
                <div
                  key={alert.id}
                  className={`bg-[#140833] border rounded-2xl p-4 space-y-3 transition-all ${
                    alert.is_active
                      ? isTargetReached
                        ? 'border-emerald-400 bg-emerald-950/20 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                        : 'border-emerald-500/30'
                      : 'border-gray-800/30 opacity-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-2 rounded-xl border ${
                          alert.direction === 'ABOVE'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {alert.direction === 'ABOVE' ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-base font-black text-white font-mono flex items-center gap-1.5">
                          <span>{alert.target_rate.toFixed(4)}</span>
                          <span className="text-xs text-purple-300 font-bold">TC</span>
                          {isTargetReached && (
                            <span className="px-1.5 py-0.2 bg-emerald-500 text-black text-[9px] font-black rounded uppercase">
                              HIT
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-purple-300/70 uppercase font-bold">
                          {alert.direction === 'ABOVE' ? 'Trigger on Rise Above' : 'Trigger on Dip Below'}
                        </div>
                      </div>
                    </div>

                    {/* Toggle Active Switch */}
                    <button
                      onClick={() => handleToggleAlert(alert.id)}
                      className="text-purple-300 hover:text-white transition-all cursor-pointer"
                      title={alert.is_active ? 'Pause Alert' : 'Resume Alert'}
                    >
                      {alert.is_active ? (
                        <ToggleRight className="w-6 h-6 text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-6 h-6 text-gray-500" />
                      )}
                    </button>
                  </div>

                  {/* Distance & Action Bar */}
                  <div className="flex items-center justify-between pt-2 border-t border-purple-900/30 text-xs font-mono">
                    <span className="text-[11px] text-purple-300/80">
                      Distance:{' '}
                      <strong
                        className={diffPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                      >
                        {diffPct >= 0 ? `+${diffPct.toFixed(2)}%` : `${diffPct.toFixed(2)}%`}
                      </strong>
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleTestTriggerAlert(alert.target_rate)}
                        className="px-2 py-1 bg-purple-950/60 hover:bg-purple-900/80 text-[10px] text-purple-300 hover:text-white rounded-lg transition-all cursor-pointer"
                        title="Test Toast"
                      >
                        Test
                      </button>
                      <button
                        onClick={() => handleDeleteAlert(alert.id)}
                        className="p-1 text-rose-400/60 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all cursor-pointer"
                        title="Delete Alert"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
