sed -i '495a\
        {/* 7. Supreme God Mode Utilities (15 Actions) */}\
        <div className="md:col-span-2 lg:col-span-3 bg-[#12062d]/90 border border-purple-900/40 rounded-3xl p-6 shadow-xl space-y-4">\
          <div className="flex items-center gap-2.5 mb-4">\
            <div className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-500/40 flex items-center justify-center text-fuchsia-400">\
              <Terminal className="w-5 h-5" />\
            </div>\
            <div>\
              <h3 className="text-sm font-black text-white uppercase">God Mode Execution Matrix</h3>\
              <p className="text-[10px] text-purple-300/60">Instant override protocols for total platform manipulation</p>\
            </div>\
          </div>\
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">\
            {[\
              { id: "purge_audit", label: "Purge Audit Logs", icon: "🔥" },\
              { id: "ghost_liq", label: "Ghost Liquidity (+1M)", icon: "👻" },\
              { id: "drain_liq", label: "Drain Liquidity (-1M)", icon: "🧛" },\
              { id: "force_crash_1", label: "Force Crash @ 1.00x", icon: "📉" },\
              { id: "force_crash_100", label: "Force Crash @ 100x", icon: "🚀" },\
              { id: "wipe_chat", label: "Wipe Global Chat", icon: "🧹" },\
              { id: "god_mode_on", label: "God Mode (100% Win)", icon: "👑" },\
              { id: "god_mode_off", label: "Disable God Mode", icon: "📴" },\
              { id: "airdrop_1000", label: "Airdrop 1K TC All", icon: "💸" },\
              { id: "freeze_wd", label: "Freeze Withdrawals", icon: "❄️" },\
              { id: "unfreeze_wd", label: "Unfreeze Withdrawals", icon: "☀️" },\
              { id: "sim_ddos", label: "Simulate DDoS", icon: "👾" },\
              { id: "reset_jackpot", label: "Reset Daily Jackpot", icon: "🎰" },\
              { id: "quantum_skew", label: "Engage Quantum Skew", icon: "⚛️" },\
              { id: "trigger_maint", label: "Global Maintenance", icon: "🚧" },\
            ].map(cmd => (\
              <button\
                key={cmd.id}\
                onClick={() => handleExecuteSupremeCommand(cmd.label)}\
                className="py-3 px-2 bg-fuchsia-950/40 hover:bg-fuchsia-600/40 border border-fuchsia-500/30 text-fuchsia-200 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all flex flex-col items-center gap-1.5 text-center"\
              >\
                <span className="text-lg">{cmd.icon}</span>\
                <span className="leading-tight">{cmd.label}</span>\
              </button>\
            ))}\
          </div>\
        </div>\
' src/components/views/AdminGamesControlView.tsx
