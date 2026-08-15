import React, { useState, useEffect } from 'react';
import { NavTab, UserProfile, MarketItem, OrderBookEntry, AppTheme } from './types';
import { apiFetch } from './lib/apiClient';
import { INITIAL_MARKET_ITEMS, INITIAL_ORDER_BOOK } from './data/mockData';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { HomeView } from './components/views/HomeView';
import { MarketView } from './components/views/MarketView';
import { DepositView } from './components/views/DepositView';
import { WithdrawView } from './components/views/WithdrawView';
import { RedeemView } from './components/views/RedeemView';
import { RewardsView } from './components/views/RewardsView';
import { GamesView } from './components/views/GamesView';
import { ChatView } from './components/views/ChatView';
import { CommunityView } from './components/views/CommunityView';
import { EventsView } from './components/views/EventsView';
import { LeaderboardView } from './components/views/LeaderboardView';
import { TransactionsView } from './components/views/TransactionsView';
import { ProfileView } from './components/views/ProfileView';
import { AdminView } from './components/views/AdminView';
import { OwnerView } from './components/views/OwnerView';
import { AuthModal } from './components/auth/AuthModal';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { Bell, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('totem_current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [baseRate, setBaseRate] = useState<number>(0.87);

  // Theme State with localStorage Persistence
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem('totem_theme') as AppTheme;
      return saved === 'minimalist' || saved === 'purple' ? saved : 'purple';
    } catch {
      return 'purple';
    }
  });

  const handleToggleTheme = (newTheme?: AppTheme) => {
    const nextTheme: AppTheme = newTheme || (theme === 'minimalist' ? 'purple' : 'minimalist');
    setTheme(nextTheme);
    try {
      localStorage.setItem('totem_theme', nextTheme);
    } catch (e) {
      console.error('Failed to save theme in localStorage', e);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('totem_theme', theme);
    } catch (e) {
      console.error('Failed to persist theme', e);
    }
    if (theme === 'minimalist') {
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
  }, [theme]);

  // Auth Modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  // Real-time Push Notifications State
  const [activeToast, setActiveToast] = useState<{ title: string; message: string; type: string } | null>(null);

  // Audio Toggles
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(false);

  // Market static state
  const [marketItems] = useState<MarketItem[]>(INITIAL_MARKET_ITEMS);
  const [orderBook] = useState<OrderBookEntry[]>(INITIAL_ORDER_BOOK);

  // Fetch Current Auth User
  const fetchCurrentUser = React.useCallback(async () => {
    try {
      const token = localStorage.getItem('totem_token');
      if (!token || token === 'null' || token === 'undefined') {
        setCurrentUser(prev => {
          if (prev !== null) {
            localStorage.removeItem('totem_current_user');
          }
          return null;
        });
        return;
      }
      const res = await apiFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        if (data && data.user) {
          setCurrentUser(data.user);
          localStorage.setItem('totem_current_user', JSON.stringify(data.user));
        }
      } else if (res.status === 401 || res.status === 403) {
        // Explicit invalid token / ban / unauthorized response from server
        setCurrentUser(null);
        localStorage.removeItem('totem_token');
        localStorage.removeItem('totem_current_user');
      }
      // On 500 or temporary errors, preserve currentUser from localStorage/state so user isn't kicked out
    } catch (e) {
      console.error('Failed to load auth state', e);
    }
  }, []);

  // Fetch Current Exchange Rate
  const fetchRate = async () => {
    try {
      const res = await apiFetch('/api/economy/rate');
      if (res.ok) {
        const data = await res.json();
        setBaseRate(data.base_rate || data.rate || 0.87);
      }
    } catch (e) {
      console.error('Failed to fetch exchange rate', e);
    }
  };

  // WebSocket Subscriber for Live Balance & Price Alerts
  useEffect(() => {
    const token = localStorage.getItem('totem_token');
    if (!token || !currentUser) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    let socket: WebSocket;
    let reconnectTimer: NodeJS.Timeout;

    function connect() {
      socket = new WebSocket(`${protocol}//${host}`);

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'AUTH', token }));
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'BALANCE_UPDATE') {
            setCurrentUser(prev => {
              if (!prev) return null;
              return { ...prev, tc_balance: message.payload.balanceTC };
            });
          } else if (message.type === 'PRICE_ALERT_TRIGGERED') {
            const { title, message: alertMsg, type } = message.payload;
            setActiveToast({ title, message: alertMsg, type });
            
            setTimeout(() => {
              setActiveToast(prev => {
                if (prev && prev.message === alertMsg) {
                  return null;
                }
                return prev;
              });
            }, 8000);
          }
        } catch (err) {
          console.error('Failed to parse WS message:', err);
        }
      };

      socket.onclose = () => {
        reconnectTimer = setTimeout(connect, 5000);
      };

      socket.onerror = () => {
        socket.close();
      };
    }

    connect();

    return () => {
      if (socket) socket.close();
      clearTimeout(reconnectTimer);
    };
  }, [currentUser?.id]);

  useEffect(() => {
    fetchCurrentUser();
    fetchRate();
    
    const interval = setInterval(() => {
      fetchCurrentUser();
      fetchRate();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error('Logout error:', e);
    }
    localStorage.removeItem('totem_token');
    localStorage.removeItem('totem_current_user');
    setCurrentUser(null);
    setActiveTab('home');
  };

  const handleAuthSuccess = (user: UserProfile, token?: string) => {
    if (token) {
      localStorage.setItem('totem_token', token);
    }
    setCurrentUser(user);
    setAuthModalOpen(false);
  };

  return (
    <div
      className={`w-full h-screen flex flex-col lg:flex-row overflow-hidden font-sans transition-colors duration-200 ${
        theme === 'minimalist' ? 'bg-[#09090b] text-zinc-100' : 'bg-[#09011a] text-purple-100'
      }`}
      style={theme === 'minimalist' ? {} : { backgroundImage: 'radial-gradient(circle at 50% 50%, #1a0b3c 0%, #09011a 100%)' }}
      data-theme={theme}
    >
      {/* Sleek Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
      />

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header holding Balance and Account usual like old */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          currentUser={currentUser}
          baseRate={baseRate}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          onLogout={handleLogout}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        {/* Top Center Announcement Banner */}
        <AnnouncementBanner />

        {/* View Switcher */}
        <div className="flex-1 overflow-y-auto">
        {activeTab === 'home' && (
          <HomeView
            currentUser={currentUser}
            baseRate={baseRate}
            setActiveTab={setActiveTab}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
          />
        )}

        {activeTab === 'market' && (
          <MarketView
            items={marketItems}
            orderBook={orderBook}
            baseRate={baseRate}
            setActiveTab={setActiveTab}
            currentUser={currentUser}
            onRefreshUser={fetchCurrentUser}
            onTriggerToast={(toast) => {
              setActiveToast(toast);
              setTimeout(() => {
                setActiveToast(prev => (prev && prev.message === toast.message ? null : prev));
              }, 8000);
            }}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
          />
        )}

        {activeTab === 'deposit' && currentUser && (
          <DepositView
            currentUser={currentUser}
            baseRate={baseRate}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onRefreshUser={fetchCurrentUser}
          />
        )}

        {activeTab === 'withdraw' && currentUser && (
          <WithdrawView
            currentUser={currentUser}
            baseRate={baseRate}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onRefreshUser={fetchCurrentUser}
          />
        )}

        {/* {activeTab === 'redeem' && (
          <RedeemView
            currentUser={currentUser}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onRefreshUser={fetchCurrentUser}
          />
        )} */}

        {activeTab === 'rewards' && currentUser && (
          <RewardsView
            currentUser={currentUser}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onRefreshUser={fetchCurrentUser}
          />
        )}

        {(activeTab === 'deposit' || activeTab === 'withdraw' || activeTab === 'rewards') && !currentUser && (
          <div className="max-w-md mx-auto my-12 p-8 bg-[#12042d]/90 border border-purple-500/30 rounded-2xl text-center space-y-4">
            <h2 className="text-xl font-bold text-white">Login Required</h2>
            <p className="text-xs text-purple-200/70">
              Please sign in to access your financial dashboard and claim rewards.
            </p>
            <button
              onClick={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              className="px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase rounded-xl"
            >
              LOGIN TO CONTINUE
            </button>
          </div>
        )}

        {activeTab === 'games' && currentUser && (
          <GamesView
            currentUser={currentUser}
            onRefreshUser={fetchCurrentUser}
          />
        )}

        {activeTab === 'games' && !currentUser && (
          <div className="max-w-md mx-auto my-12 p-8 bg-[#12042d]/90 border border-purple-500/30 rounded-2xl text-center space-y-4">
            <h2 className="text-xl font-bold text-white">Login Required</h2>
            <p className="text-xs text-purple-200/70">
              Please sign in to play virtual games and wager TotemCoin.
            </p>
            <button
              onClick={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              className="px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase rounded-xl"
            >
              LOGIN TO PLAY
            </button>
          </div>
        )}

        {activeTab === 'chat' && currentUser && (
          <ChatView currentUser={currentUser} />
        )}

        {activeTab === 'chat' && !currentUser && (
          <div className="max-w-md mx-auto my-12 p-8 bg-[#12042d]/90 border border-purple-500/30 rounded-2xl text-center space-y-4">
            <h2 className="text-xl font-bold text-white">Login Required</h2>
            <p className="text-xs text-purple-200/70">
              Please sign in to participate in DonutSMP Global Chat.
            </p>
            <button
              onClick={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              className="px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase rounded-xl"
            >
              LOGIN TO CHAT
            </button>
          </div>
        )}

        {activeTab === 'community' && (
          <CommunityView currentUser={currentUser} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'events' && (
          <EventsView currentUser={currentUser} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'leaderboard' && <LeaderboardView />}

        {activeTab === 'transactions' && currentUser && (
          <TransactionsView currentUser={currentUser} />
        )}

        {activeTab === 'profile' && currentUser && (
          <ProfileView
            currentUser={currentUser}
            baseRate={baseRate}
            onRefreshUser={fetchCurrentUser}
            setActiveTab={setActiveTab}
            onTriggerToast={(toast) => {
              setActiveToast(toast);
              setTimeout(() => {
                setActiveToast(prev => (prev && prev.message === toast.message ? null : prev));
              }, 8000);
            }}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        )}

        {activeTab === 'admin' && currentUser && (
          <AdminView currentUser={currentUser} onRefreshUser={fetchCurrentUser} />
        )}

        {activeTab === 'owner' && currentUser && (
          <OwnerView currentUser={currentUser} />
        )}
        </div>
      </div>

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Real-time Push Notification Toast */}
      <AnimatePresence>
        {activeToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="fixed bottom-6 right-6 z-50 max-w-sm w-full bg-[#0d0421] border-2 border-emerald-500/80 rounded-2xl shadow-[0_0_30px_rgba(16,185,129,0.3)] p-4 text-white flex items-start gap-3.5"
          >
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/40">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div className="flex-1 space-y-1">
              <h4 className="text-sm font-black uppercase tracking-tight text-white flex items-center justify-between">
                <span>{activeToast.title}</span>
              </h4>
              <p className="text-xs text-purple-200/90 leading-relaxed font-medium">
                {activeToast.message}
              </p>
            </div>
            <button
              onClick={() => setActiveToast(null)}
              className="p-1 hover:bg-white/10 rounded-lg text-purple-300 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
