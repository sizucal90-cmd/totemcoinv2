import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Area
} from 'recharts';
import { BarChart3, TrendingUp, ArrowUpRight, ArrowDownRight, Activity, Clock, Zap, Layers } from 'lucide-react';

interface MarketVolumeChartProps {
  baseRate: number;
}

export interface VolumeDataPoint {
  hour: string;
  timeLabel: string;
  buyVolumeTC: number;
  sellVolumeTC: number;
  totalVolumeTC: number;
  donutVolume: number;
  volumeMA: number;
  tradesCount: number;
}

export const MarketVolumeChart: React.FC<MarketVolumeChartProps> = ({ baseRate }) => {
  const [volumeView, setVolumeView] = useState<'24H' | '12H' | '6H'>('24H');
  const [chartType, setChartType] = useState<'STACKED' | 'SPLIT' | 'TOTAL'>('STACKED');

  // Generate deterministic realistic 24-hour hourly trading volume data anchored around current time
  const hourlyData = useMemo<VolumeDataPoint[]>(() => {
    const points: VolumeDataPoint[] = [];
    const now = new Date();
    const currentRate = Number(baseRate) || 0.9850;

    // 24 hour seed pattern reflecting peak gaming/trading periods
    const hourlyMultipliers = [
      0.45, 0.38, 0.30, 0.28, 0.32, 0.40, // 00:00 - 05:00 (Night lull)
      0.55, 0.72, 0.90, 1.10, 1.25, 1.35, // 06:00 - 11:00 (Morning pickup)
      1.50, 1.45, 1.60, 1.75, 1.95, 2.20, // 12:00 - 17:00 (Afternoon peak)
      2.45, 2.60, 2.35, 2.10, 1.70, 1.20  // 18:00 - 23:00 (Prime evening rush)
    ];

    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600000);
      const hourNum = d.getHours();
      const multiplier = hourlyMultipliers[hourNum % 24];

      // Base TC volume per hour fluctuates between 4,000 - 18,000 TC
      const baseTC = Math.round((4500 + (multiplier * 4200)) * (0.9 + (Math.sin(i * 1.3) * 0.15)));
      // Bullish market bias: ~58-68% buy volume
      const buyRatio = 0.58 + (Math.sin(i * 0.7) * 0.08);
      const buyVolumeTC = Math.round(baseTC * buyRatio);
      const sellVolumeTC = baseTC - buyVolumeTC;
      const totalVolumeTC = buyVolumeTC + sellVolumeTC;

      // Donut Cash volume scales directly with baseRate: higher market rate = higher Donut Cash transaction volume
      const donutVolume = Math.round((totalVolumeTC / currentRate) * 1000000);
      const tradesCount = Math.round(35 + multiplier * 45 + (Math.sin(i * 2) * 10));

      const timeLabel = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      points.push({
        hour: `${hourNum}:00`,
        timeLabel,
        buyVolumeTC,
        sellVolumeTC,
        totalVolumeTC,
        donutVolume,
        volumeMA: totalVolumeTC, // will compute smoothed MA below
        tradesCount
      });
    }

    // Calculate 4-period moving average
    return points.map((pt, idx, arr) => {
      const windowStart = Math.max(0, idx - 3);
      const subset = arr.slice(windowStart, idx + 1);
      const avg = Math.round(subset.reduce((sum, item) => sum + item.totalVolumeTC, 0) / subset.length);
      return {
        ...pt,
        volumeMA: avg
      };
    });
  }, [baseRate]);

  // Filter based on selected timeframe
  const filteredData = useMemo(() => {
    if (volumeView === '6H') return hourlyData.slice(-6);
    if (volumeView === '12H') return hourlyData.slice(-12);
    return hourlyData;
  }, [hourlyData, volumeView]);

  // Aggregate 24H volume statistics
  const summaryStats = useMemo(() => {
    const totalTC = hourlyData.reduce((acc, p) => acc + p.totalVolumeTC, 0);
    const totalBuyTC = hourlyData.reduce((acc, p) => acc + p.buyVolumeTC, 0);
    const totalSellTC = hourlyData.reduce((acc, p) => acc + p.sellVolumeTC, 0);
    const totalDonut = hourlyData.reduce((acc, p) => acc + p.donutVolume, 0);
    const totalTrades = hourlyData.reduce((acc, p) => acc + p.tradesCount, 0);
    const peakHour = [...hourlyData].sort((a, b) => b.totalVolumeTC - a.totalVolumeTC)[0];
    const buyPercentage = totalTC > 0 ? ((totalBuyTC / totalTC) * 100).toFixed(1) : '50.0';

    return {
      totalTC,
      totalBuyTC,
      totalSellTC,
      totalDonut,
      totalTrades,
      peakHour,
      buyPercentage
    };
  }, [hourlyData]);

  return (
    <div className="bg-[#0e0524]/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-0 right-1/4 w-80 h-80 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header with Title and Timeframe Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-purple-900/40 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-500/20 rounded-2xl border border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.25)]">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-white tracking-tight uppercase">
                24H Historical Volume Trend
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                Hourly Aggregation
              </span>
            </div>
            <p className="text-xs text-purple-200/70 font-mono">
              TotemCoin &amp; DonutSMP trade velocity, buy/sell flow pressure, and 24-hour volume moving average.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Chart Display Mode Selector */}
          <div className="flex items-center gap-1 bg-[#140833] p-1 rounded-xl border border-purple-900/40">
            {(['STACKED', 'TOTAL'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setChartType(mode)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  chartType === mode
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'text-purple-300/60 hover:text-white'
                }`}
              >
                {mode === 'STACKED' ? 'Buy / Sell Flow' : 'Total Volume'}
              </button>
            ))}
          </div>

          {/* Time Range Selector */}
          <div className="flex items-center gap-1 bg-[#140833] p-1 rounded-xl border border-purple-900/40">
            {(['6H', '12H', '24H'] as const).map((view) => (
              <button
                key={view}
                onClick={() => setVolumeView(view)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  volumeView === view
                    ? 'bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                    : 'text-purple-300/60 hover:text-white'
                }`}
              >
                {view}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 24H Volume KPI Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-[#140833]/90 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-mono text-purple-300/70 font-bold block">
            24H Total Volume (TC)
          </span>
          <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono mt-1">
            {summaryStats.totalTC.toLocaleString()} <span className="text-xs text-purple-300 font-bold">TC</span>
          </div>
          <span className="text-[10px] font-mono text-emerald-300/80 mt-1">
            ~${(summaryStats.totalDonut / 1000000).toFixed(1)}M Donut Cash
          </span>
        </div>

        <div className="bg-[#140833]/90 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-mono text-purple-300/70 font-bold block">
            Buy / Sell Dominance
          </span>
          <div className="text-xl sm:text-2xl font-black text-emerald-300 font-mono mt-1 flex items-center gap-1.5">
            <ArrowUpRight className="w-5 h-5 text-emerald-400" />
            <span>{summaryStats.buyPercentage}%</span>
          </div>
          <div className="w-full bg-rose-500/40 h-1.5 rounded-full overflow-hidden mt-1.5">
            <div
              className="bg-emerald-400 h-full rounded-full transition-all duration-700"
              style={{ width: `${summaryStats.buyPercentage}%` }}
            />
          </div>
        </div>

        <div className="bg-[#140833]/90 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-mono text-purple-300/70 font-bold block">
            Peak Trading Window
          </span>
          <div className="text-lg sm:text-xl font-black text-amber-300 font-mono mt-1">
            {summaryStats.peakHour?.timeLabel || '20:00'}
          </div>
          <span className="text-[10px] font-mono text-purple-300/70 mt-1">
            {summaryStats.peakHour?.totalVolumeTC.toLocaleString()} TC ({summaryStats.peakHour?.tradesCount} trades)
          </span>
        </div>

        <div className="bg-[#140833]/90 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-mono text-purple-300/70 font-bold block">
            Total 24H Swaps
          </span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono mt-1 flex items-center gap-1">
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span>{summaryStats.totalTrades.toLocaleString()}</span>
          </div>
          <span className="text-[10px] font-mono text-purple-300/70 mt-1">
            Avg {Math.round(summaryStats.totalTC / Math.max(1, summaryStats.totalTrades))} TC / order
          </span>
        </div>
      </div>

      {/* Main Recharts Volume Chart */}
      <div className="h-72 sm:h-84 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={filteredData}
            margin={{ top: 15, right: 10, left: -15, bottom: 5 }}
          >
            <defs>
              <linearGradient id="volBuyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.95} />
                <stop offset="100%" stopColor="#047857" stopOpacity={0.7} />
              </linearGradient>
              <linearGradient id="volSellGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c084fc" stopOpacity={0.9} />
                <stop offset="100%" stopColor="#7e22ce" stopOpacity={0.6} />
              </linearGradient>
              <linearGradient id="volTotalGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#34d399" stopOpacity={0.9} />
                <stop offset="100%" stopColor="#059669" stopOpacity={0.5} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#10b981" opacity={0.12} vertical={false} />

            <XAxis
              dataKey="timeLabel"
              stroke="#a78bfa"
              opacity={0.5}
              tick={{ fill: '#c084fc', fontSize: 10, fontWeight: 'bold' }}
              axisLine={false}
              tickLine={false}
            />

            <YAxis
              stroke="#a78bfa"
              opacity={0.5}
              tick={{ fill: '#c084fc', fontSize: 10, fontWeight: 'bold' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) => `${(val / 1000).toFixed(0)}k`}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data: VolumeDataPoint = payload[0].payload;
                  const buyPct = data.totalVolumeTC > 0 ? Math.round((data.buyVolumeTC / data.totalVolumeTC) * 100) : 50;
                  return (
                    <div className="bg-[#0b041a]/95 border-2 border-emerald-500/60 p-3.5 rounded-2xl text-xs font-mono shadow-[0_0_25px_rgba(16,185,129,0.4)] backdrop-blur-md text-white min-w-[200px] space-y-2">
                      <div className="flex items-center justify-between border-b border-purple-900/50 pb-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-purple-200">
                          <Clock className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{data.timeLabel} ({data.hour})</span>
                        </div>
                        <span className="text-[10px] text-amber-300 font-bold bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/30">
                          {data.tradesCount} trades
                        </span>
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-purple-300/70">Total Volume:</span>
                          <strong className="text-white font-bold">{data.totalVolumeTC.toLocaleString()} TC</strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-400 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Buy Flow:
                          </span>
                          <span className="text-emerald-300 font-bold">
                            {data.buyVolumeTC.toLocaleString()} TC ({buyPct}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-purple-400 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-purple-400 inline-block" /> Sell Flow:
                          </span>
                          <span className="text-purple-300 font-bold">
                            {data.sellVolumeTC.toLocaleString()} TC ({100 - buyPct}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-purple-900/40 pt-1 text-[10px] text-emerald-400/90">
                          <span>Donut Value:</span>
                          <span className="font-bold font-mono">~${(data.donutVolume / 1000000).toFixed(2)}M Donut</span>
                        </div>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            {chartType === 'STACKED' ? (
              <>
                <Bar
                  dataKey="buyVolumeTC"
                  name="Buy Volume (TC)"
                  fill="url(#volBuyGrad)"
                  stackId="vol"
                  radius={[0, 0, 0, 0]}
                  barSize={volumeView === '6H' ? 32 : volumeView === '12H' ? 20 : 12}
                />
                <Bar
                  dataKey="sellVolumeTC"
                  name="Sell Volume (TC)"
                  fill="url(#volSellGrad)"
                  stackId="vol"
                  radius={[4, 4, 0, 0]}
                  barSize={volumeView === '6H' ? 32 : volumeView === '12H' ? 20 : 12}
                />
              </>
            ) : (
              <Bar
                dataKey="totalVolumeTC"
                name="Total Volume (TC)"
                fill="url(#volTotalGrad)"
                radius={[4, 4, 0, 0]}
                barSize={volumeView === '6H' ? 32 : volumeView === '12H' ? 20 : 12}
              />
            )}

            <Line
              type="monotone"
              dataKey="volumeMA"
              name="4-Hour Moving Avg"
              stroke="#fbbf24"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 5, fill: '#fbbf24', stroke: '#ffffff', strokeWidth: 1.5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Chart Legend & Insights Footer */}
      <div className="pt-3 border-t border-purple-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500 inline-block shadow-sm" />
            <span className="text-purple-200">Buy Orders (+{summaryStats.buyPercentage}%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-purple-500 inline-block shadow-sm" />
            <span className="text-purple-200">Sell Orders</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded bg-amber-400 inline-block" />
            <span className="text-amber-300">Volume Moving Average</span>
          </div>
        </div>

        <div className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
          <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          <span>Bullish Trading Velocity Active</span>
        </div>
      </div>
    </div>
  );
};
