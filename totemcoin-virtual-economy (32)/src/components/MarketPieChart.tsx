import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Sector
} from 'recharts';
import { PieChart as PieIcon, Coins, ArrowRightLeft, Users, Sparkles, TrendingUp } from 'lucide-react';

interface MarketPieChartProps {
  baseRate: number;
}

interface PieSliceData {
  name: string;
  value: number;
  color: string;
  donutValueFormatted: string;
  tcValueFormatted: string;
  description: string;
  sharePct?: string;
  [key: string]: any;
}

export const MarketPieChart: React.FC<MarketPieChartProps> = ({ baseRate }) => {
  const [pieMode, setPieMode] = useState<'ASSETS' | 'FLOW' | 'TIERS'>('ASSETS');
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const currentRate = Number(baseRate) || 0.9850;

  // Pie chart datasets with dynamic Donut Cash pricing correlation
  const datasets = useMemo(() => {
    // Total 24h market volume benchmark (~$184.2M Donut equivalent, scaling dynamically)
    const baseTotalDonut = 184200000;
    const dynamicTotalDonut = Math.round(baseTotalDonut * (currentRate / 0.87));
    const dynamicTotalTC = Math.round((dynamicTotalDonut / 1000000) * currentRate);

    const assetData: PieSliceData[] = [
      {
        name: 'Donut Cash',
        value: 58.4,
        color: '#10b981',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.584) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.584).toLocaleString()} TC`,
        description: 'Direct in-game DonutSMP currency transactions and conversion deposits',
      },
      {
        name: 'TotemCoin (TC)',
        value: 26.8,
        color: '#a855f7',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.268) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.268).toLocaleString()} TC`,
        description: 'Native casino wagering, game payouts, and instant limit order liquidations',
      },
      {
        name: 'Enchan Totems',
        value: 9.5,
        color: '#fbbf24',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.095) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.095).toLocaleString()} TC`,
        description: 'High-tier immortal resurrection totems and battle consumable swaps',
      },
      {
        name: 'Spawners & Relics',
        value: 5.3,
        color: '#38bdf8',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.053) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.053).toLocaleString()} TC`,
        description: 'Enderman & Blaze mob spawners, God Apples, and rare auction relics',
      },
    ];

    const flowData: PieSliceData[] = [
      {
        name: 'Instant Market Buys',
        value: 54.2,
        color: '#10b981',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.542) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.542).toLocaleString()} TC`,
        description: 'Players depositing Donut Cash to acquire instant TotemCoin liquidity',
      },
      {
        name: 'Instant Market Sells',
        value: 28.6,
        color: '#f43f5e',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.286) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.286).toLocaleString()} TC`,
        description: 'Withdrawing casino winnings and trading TC for server Donut Cash',
      },
      {
        name: 'P2P Limit Swaps',
        value: 17.2,
        color: '#818cf8',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.172) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.172).toLocaleString()} TC`,
        description: 'Custom orderbook depth and peer-to-peer matched limit trades',
      },
    ];

    const tierData: PieSliceData[] = [
      {
        name: 'Whales (>10M Donut)',
        value: 46.5,
        color: '#c084fc',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.465) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.465).toLocaleString()} TC`,
        description: 'High-roller syndicate deposits and high-stakes crash/blackjack liquidity',
      },
      {
        name: 'Mid-Tier (1M–10M)',
        value: 36.2,
        color: '#34d399',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.362) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.362).toLocaleString()} TC`,
        description: 'Active grinders and regular competitive minigame players',
      },
      {
        name: 'Retail (<1M Donut)',
        value: 17.3,
        color: '#fb923c',
        donutValueFormatted: `$${((dynamicTotalDonut * 0.173) / 1000000).toFixed(1)}M Donut`,
        tcValueFormatted: `${Math.round(dynamicTotalTC * 0.173).toLocaleString()} TC`,
        description: 'Micro-conversions, daily bonus claims, and casual community tipping',
      },
    ];

    return {
      ASSETS: assetData,
      FLOW: flowData,
      TIERS: tierData,
      totalDonut: dynamicTotalDonut,
      totalTC: dynamicTotalTC,
    };
  }, [currentRate]);

  const activeData = datasets[pieMode];
  const activeSlice = activeData[activeIndex] || activeData[0];

  // Custom Active Shape with expanded outer radius and safe fallback values
  const renderActiveShape = (props: any) => {
    const {
      cx = 0,
      cy = 0,
      innerRadius = 0,
      outerRadius = 0,
      startAngle = 0,
      endAngle = 0,
      fill = '#a855f7'
    } = props || {};

    return (
      <g>
        <Sector
          cx={cx}
          cy={cy}
          innerRadius={Math.max(0, innerRadius - 2)}
          outerRadius={outerRadius + 8}
          startAngle={startAngle}
          endAngle={endAngle}
          fill={fill}
          style={{ filter: `drop-shadow(0px 0px 8px ${fill}80)` }}
        />
        <Sector
          cx={cx}
          cy={cy}
          startAngle={startAngle}
          endAngle={endAngle}
          innerRadius={outerRadius + 12}
          outerRadius={outerRadius + 14}
          fill={fill}
        />
      </g>
    );
  };

  return (
    <div className="bg-[#0e0524]/90 border border-purple-500/30 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl relative overflow-hidden">
      {/* Glow */}
      <div className="absolute top-0 left-1/4 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-purple-900/40 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-purple-500/20 rounded-2xl border border-purple-500/40 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.25)]">
            <PieIcon className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-white tracking-tight uppercase">
                Market Volume Breakdown
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                Composition Share
              </span>
            </div>
            <p className="text-xs text-purple-200/70 font-mono">
              Visualizing trading volume distribution across assets, buy/sell flow directions, and player tiers.
            </p>
          </div>
        </div>

        {/* Perspective Mode Switcher */}
        <div className="flex items-center gap-1 bg-[#140833] p-1 rounded-xl border border-purple-900/40">
          <button
            onClick={() => {
              setPieMode('ASSETS');
              setActiveIndex(0);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              pieMode === 'ASSETS'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-purple-300/60 hover:text-white'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>By Asset</span>
          </button>
          <button
            onClick={() => {
              setPieMode('FLOW');
              setActiveIndex(0);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              pieMode === 'FLOW'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-purple-300/60 hover:text-white'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Order Flow</span>
          </button>
          <button
            onClick={() => {
              setPieMode('TIERS');
              setActiveIndex(0);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              pieMode === 'TIERS'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-purple-300/60 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Trader Tiers</span>
          </button>
        </div>
      </div>

      {/* Main Content Grid: Pie Chart on Left, Interactive Cards on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Recharts Interactive Donut / Pie Chart */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center relative min-h-[300px]">
          <div className="w-full h-72 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  activeIndex={activeIndex}
                  activeShape={renderActiveShape}
                  data={activeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={105}
                  paddingAngle={4}
                  dataKey="value"
                  onMouseEnter={(_, index) => setActiveIndex(index)}
                  onClick={(_, index) => setActiveIndex(index)}
                  cursor="pointer"
                >
                  {activeData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      stroke="#0e0524"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data: PieSliceData = payload[0].payload;
                      return (
                        <div className="bg-[#0b041a]/95 border border-purple-500/50 p-3 rounded-xl text-xs font-mono shadow-xl backdrop-blur-md text-white space-y-1">
                          <div className="font-bold flex items-center gap-1.5" style={{ color: data.color }}>
                            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: data.color }} />
                            <span>{data.name}</span>
                          </div>
                          <div className="text-white font-black text-sm">
                            {data.value}% <span className="text-[10px] text-purple-300/70 font-normal">of 24H Volume</span>
                          </div>
                          <div className="text-[11px] text-emerald-400 font-bold">
                            {data.donutValueFormatted}
                          </div>
                          <div className="text-[10px] text-purple-300 font-bold">
                            {data.tcValueFormatted}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Donut Stat Counter */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight" style={{ color: activeSlice.color }}>
                {activeSlice.value}%
              </span>
              <span className="text-[10px] uppercase font-mono text-purple-200/80 font-bold max-w-[90px] text-center truncate">
                {activeSlice.name}
              </span>
            </div>
          </div>

          <span className="text-[11px] font-mono text-purple-300/60 text-center mt-1">
            Hover or click any segment to inspect liquidity depth
          </span>
        </div>

        {/* Right: Detailed Slice Breakdown List */}
        <div className="lg:col-span-6 space-y-2.5 font-mono">
          <div className="flex items-center justify-between text-xs text-purple-300/70 pb-1 border-b border-purple-900/30 px-1">
            <span>CATEGORY SEGMENT</span>
            <span>24H SHARE &amp; VOLUME</span>
          </div>

          {activeData.map((item, idx) => {
            const isSelected = activeIndex === idx;
            return (
              <div
                key={item.name}
                onClick={() => setActiveIndex(idx)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#18093d] border-purple-400/80 shadow-[0_0_20px_rgba(168,85,247,0.25)] ring-1 ring-purple-400/40'
                    : 'bg-[#140833]/70 border-purple-900/30 hover:border-purple-500/40 hover:bg-[#160a38]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3.5 h-3.5 rounded-md shrink-0 shadow-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{item.name}</span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-purple-500/30 text-purple-200 border border-purple-400/50">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-purple-300/60 font-sans line-clamp-1 mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm font-black font-mono text-white flex items-center justify-end gap-1">
                      <span style={{ color: item.color }}>{item.value}%</span>
                    </div>
                    <div className="text-[11px] text-emerald-400 font-bold">
                      {item.donutValueFormatted}
                    </div>
                  </div>
                </div>

                {/* Progress bar visual */}
                <div className="w-full bg-black/40 h-1.5 rounded-full overflow-hidden mt-2.5">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.value}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Donut Cash Valuation Highlight Note */}
      <div className="bg-[#140833] border border-emerald-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2.5 text-emerald-300">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Market Dynamic Link:</strong> When the TotemCoin index climbs, Donut Cash unit purchasing power and asset valuation scale up proportionally.
          </span>
        </div>
        <div className="text-emerald-400 font-bold shrink-0 bg-emerald-950/60 px-3 py-1 rounded-xl border border-emerald-500/40">
          1M Donut = {currentRate.toFixed(4)} TC (+{((currentRate / 0.87 - 1) * 100).toFixed(1)}%)
        </div>
      </div>
    </div>
  );
};
