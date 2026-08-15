import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { firestoreDb, doc, getDoc, setDoc, collection, getDocs, query, where } from './firebase.js';

const defaultDataDir = path.join(process.cwd(), 'data');
let DATA_DIR = defaultDataDir;
let DB_FILE = path.join(DATA_DIR, 'db.json');

function ensureDataDir() {
  DATA_DIR = defaultDataDir;
  DB_FILE = path.join(DATA_DIR, 'db.json');
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (e) {
    DATA_DIR = '/tmp';
    DB_FILE = path.join(DATA_DIR, 'totem_db.json');
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }
}

export interface UserDB {
  id: string;
  username: string;
  email: string;
  minecraft_username: string;
  password_hash: string;
  role: 'user' | 'moderator' | 'admin' | 'owner';
  badge?: string;
  tc_balance: number;
  total_deposited: number;
  total_withdrawn: number;
  total_won: number;
  total_lost: number;
  total_wagered: number;
  games_played: number;
  current_streak: number;
  max_streak: number;
  is_banned: boolean;
  is_suspended: boolean;
  muted_until: string | null;
  permissions: string[]; // Granular permissions
  created_at: string;
  last_login: string;
  last_daily_claim?: string | null;
  daily_streak?: number;
}

export interface PriceAlertDB {
  id: string;
  user_id: string;
  target_rate: number;
  direction: 'ABOVE' | 'BELOW';
  is_active: boolean;
  created_at: string;
  item_id?: string | null;
}

export interface DepositDB {
  id: string;
  user_id: string;
  username: string;
  minecraft_username: string;
  email: string;
  donut_amount: number;
  tc_amount: number;
  rate: number;
  proof: string;
  note: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  created_at: string;
  processed_by?: string;
  processed_at?: string;
  reject_reason?: string;
}

export interface WithdrawalDB {
  id: string;
  user_id: string;
  username: string;
  minecraft_username: string;
  donut_username: string;
  tc_amount: number;
  donut_amount: number;
  rate: number;
  note: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  created_at: string;
  processed_by?: string;
  processed_at?: string;
  reject_reason?: string;
}

export interface TransactionDB {
  id: string;
  user_id: string;
  username: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'GAME_WIN' | 'GAME_LOSS' | 'ADMIN_ADJUST' | 'REDEEM' | 'CONVERT';
  amount_tc: number;
  amount_donut: number;
  balance_before: number;
  balance_after: number;
  description: string;
  status: 'COMPLETED' | 'PENDING' | 'REJECTED';
  created_at: string;
}

export interface MarketSettingsDB {
  base_rate: number; // e.g. 0.87 per 1M Donut
  current_rate: number;
  volatility: number;
  is_paused: boolean;
  min_rate: number;
  max_rate: number;
  last_updated: string;
}

export interface GameSessionDB {
  id: string;
  user_id: string;
  username: string;
  game: 'Coinflip' | 'Dice' | 'Roulette' | 'Crash' | 'Mines' | 'HighLow' | 'Jackpot' | 'Double or Nothing';
  wager_tc: number;
  multiplier: number;
  payout_tc: number;
  result: 'WIN' | 'LOSS';
  game_data: any;
  created_at: string;
}

export interface GameSettingsDB {
  coinflip_enabled: boolean;
  dice_enabled: boolean;
  roulette_enabled: boolean;
  crash_enabled: boolean;
  mines_enabled: boolean;
  highlow_enabled: boolean;
  min_bet: number;
  max_bet: number;
  max_payout: number;
  maintenance_mode: boolean;
  house_edge_percent?: number;
  reward_multiplier?: number;
  surge_active?: boolean;
  daily_reward_tc?: number;
  chat_slowmode?: boolean;
  chat_locked?: boolean;
  discord_webhook_url?: string;
  global_win_probability?: number; // Legacy
  win_probabilities?: {
    roulette: number;
    crash: number;
    mines: number;
    blackjack: number;
  };
}

export interface ChatMessageDB {
  id: string;
  user_id: string;
  username: string;
  text: string;
  timestamp: string;
  badge?: string;
  is_deleted: boolean;
  reply_to?: string;
}

export interface RedeemCodeDB {
  code: string;
  tc_reward: number;
  max_uses: number;
  current_uses: number;
  expires_at: string | null;
  created_by: string;
  created_at: string;
  is_active: boolean;
}

export interface RedeemUsageDB {
  id: string;
  code: string;
  user_id: string;
  username: string;
  tc_reward: number;
  redeemed_at: string;
}

export interface NotificationDB {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert';
  is_read: boolean;
  created_at: string;
}

export interface AnnouncementDB {
  id: string;
  title: string;
  message: string;
  type: 'Information' | 'Update' | 'Warning' | 'Event';
  is_active: boolean;
  created_at: string;
}

export interface EventDB {
  id: string;
  title: string;
  description: string;
  reward_tc: number;
  category: 'DOUBLE_XP' | 'TOURNAMENT' | 'GIVEAWAY' | 'DROP_PARTY';
  badge?: string;
  start_time: string;
  end_time: string;
  is_active: boolean;
  participants: string[];
  claimed_users: string[];
  created_by: string;
  created_at: string;
}

export interface ForumPostDB {
  id: string;
  user_id: string;
  username: string;
  role: string;
  title: string;
  content: string;
  category: 'GENERAL' | 'STRATEGY' | 'TRADING' | 'SUGGESTIONS';
  likes: string[];
  replies_count: number;
  created_at: string;
}

export interface AuditLogDB {
  id: string;
  user_id: string;
  username: string;
  action: string;
  details: string;
  previous_value?: string;
  new_value?: string;
  reason?: string;
  ip?: string;
  created_at: string;
}

export interface MinesSession {
  id?: string;
  user_id: string;
  wager: number;
  mines: number;
  mine_locations: number[];
  revealed_tiles: number[];
  is_active: boolean;
  is_test_mode?: boolean;
  start_time: string;
  current_multiplier?: number;
}

export interface BlackjackSession {
  user_id: string;
  wager: number;
  player_hand: { suit: string; value: string; rank: number }[];
  dealer_hand: { suit: string; value: string; rank: number }[];
  is_active: boolean;
  start_time: string;
}

export interface SystemStateDB {
  maintenance_mode: boolean;
  withdrawals_frozen: boolean;
  god_mode: boolean;
  quantum_skew: boolean;
  house_liquidity: number;
}

export interface DatabaseSchema {
  users: UserDB[];
  deposits: DepositDB[];
  withdrawals: WithdrawalDB[];
  transactions: TransactionDB[];
  market_settings: MarketSettingsDB;
  market_history: { timestamp: string; rate: number }[];
  game_sessions: GameSessionDB[];
  active_mines_sessions: Record<string, MinesSession>;
  active_blackjack_sessions: Record<string, BlackjackSession>;
  game_settings: GameSettingsDB;
  chat_messages: ChatMessageDB[];
  redeem_codes: RedeemCodeDB[];
  redeem_usage: RedeemUsageDB[];
  notifications: NotificationDB[];
  price_alerts: PriceAlertDB[];
  announcements: AnnouncementDB[];
  audit_logs: AuditLogDB[];
  events: EventDB[];
  forum_posts: ForumPostDB[];
  system_state: SystemStateDB;
}

let dbMemoryCache: DatabaseSchema | null = null;



export function loadDB(forceReload: boolean = false): DatabaseSchema {
  if (dbMemoryCache && !forceReload) return dbMemoryCache;
  ensureDataDir();

  if (!fs.existsSync(DB_FILE)) {
    console.log('[loadDB] DB_FILE does not exist, creating default.');
    // Check backup /tmp file first before creating default DB
    const tmpBackupPath = '/tmp/totem_db.json';
    if (fs.existsSync(tmpBackupPath)) {
      try {
        const tmpRaw = fs.readFileSync(tmpBackupPath, 'utf-8');
        const tmpParsed: DatabaseSchema = JSON.parse(tmpRaw);
        if (tmpParsed && Array.isArray(tmpParsed.users) && tmpParsed.users.length > 0) {
          dbMemoryCache = tmpParsed;
          try {
            fs.writeFileSync(DB_FILE, JSON.stringify(tmpParsed, null, 2), 'utf-8');
          } catch (e) {}
          return tmpParsed;
        }
      } catch (e) {}
    }
    const initialDB = createDefaultDB();
    dbMemoryCache = initialDB;
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf-8');
    } catch (e) {}
    return initialDB;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed: DatabaseSchema = JSON.parse(raw);
    console.log(`[loadDB] Loaded DB from file, ${parsed.users.length} users.`);

    // Check backup /tmp file to ensure no users or records were missed
    const tmpBackupPath = '/tmp/totem_db.json';
    let dirty = false;
    if (DB_FILE !== tmpBackupPath && fs.existsSync(tmpBackupPath)) {
      try {
        const tmpRaw = fs.readFileSync(tmpBackupPath, 'utf-8');
        const tmpParsed: DatabaseSchema = JSON.parse(tmpRaw);
        if (tmpParsed && Array.isArray(tmpParsed.users)) {
          tmpParsed.users.forEach(tu => {
            if (!parsed.users.some(u => u.id === tu.id || u.username.toLowerCase() === tu.username.toLowerCase())) {
                parsed.users.push(tu);
                dirty = true;
            }
          });
          // Save the merged DB
          if (dirty) fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
        }
      } catch (e) {}
    }

    // If still no users, attempt to recover from Firestore
    if (parsed.users.length === 0 && firestoreDb && !firestoreQuotaExhausted) {
        console.log('[loadDB] Local DB empty, attempting to recover from Firestore (background)...');
        performFirestoreSync().catch(console.error);
    }

    parsed.users.forEach(u => {
      if (u.current_streak === undefined) u.current_streak = 0;
      if (u.max_streak === undefined) u.max_streak = 0;
    });

    if (!parsed.price_alerts) {
      parsed.price_alerts = [];
      dirty = true;
    }

    if (!parsed.active_mines_sessions) {
      parsed.active_mines_sessions = {};
      dirty = true;
    }

    if (!parsed.active_blackjack_sessions) {
      parsed.active_blackjack_sessions = {};
      dirty = true;
    }

    if (!parsed.redeem_usage) {
      parsed.redeem_usage = [];
      dirty = true;
    }

    if (!parsed.notifications) {
      parsed.notifications = [];
      dirty = true;
    }

    if (!parsed.announcements) {
      parsed.announcements = [];
      dirty = true;
    }

    if (!parsed.audit_logs) {
      parsed.audit_logs = [];
      dirty = true;
    }

    if (!parsed.game_settings.discord_webhook_url) {
      parsed.game_settings.discord_webhook_url = "https://discord.com/api/webhooks/1536712023969370162/Q8_tYDvVv8ivgSTmk_KA2xRf5qlJdWDmtTlZxZOUdLwwC9NgvHH8URmZTE1GHYDEMCCY";
      dirty = true;
    }

    // Ensure owner account exists and has owner role and permissions
    const ownerEmail = 'nroxxy98@gmail.com';
    const ownerEmail2 = 'nroxxytwo@gmail.com';
    const salt = bcrypt.genSaltSync(10);
    const ownerHash = bcrypt.hashSync('aastha2026', salt);
    const now = new Date().toISOString();
    const defaultPermissions = [
      'market.view', 'market.manage',
      'deposits.view', 'deposits.approve', 'deposits.reject',
      'withdrawals.view', 'withdrawals.approve', 'withdrawals.reject',
      'games.view', 'games.manage',
      'users.view', 'users.manage',
      'chat.moderate', 'codes.manage',
      'audit.view', 'settings.manage'
    ];

    let ownerUser = parsed.users.find(u => 
      u.email.toLowerCase() === ownerEmail.toLowerCase() || 
      u.email.toLowerCase() === ownerEmail2.toLowerCase() ||
      u.username.toLowerCase() === 'llaserboom1' || 
      u.username.toLowerCase() === 'nroxxu'
    );

    if (ownerUser) {
      if (ownerUser.role !== 'owner') {
        ownerUser.role = 'owner';
        ownerUser.permissions = defaultPermissions;
        ownerUser.is_banned = false;
        ownerUser.is_suspended = false;
        dirty = true;
      }
    } else {
      parsed.users.unshift({
        id: 'user_owner_nroxxy',
        username: 'Llaserboom1',
        email: ownerEmail,
        minecraft_username: 'Llaserboom1',
        password_hash: ownerHash,
        role: 'owner',
        tc_balance: 100.0,
        total_deposited: 100.0,
        total_withdrawn: 0,
        total_won: 0,
        total_lost: 0,
        total_wagered: 0,
        games_played: 0,
        current_streak: 0,
        max_streak: 0,
        is_banned: false,
        is_suspended: false,
        muted_until: null,
        permissions: defaultPermissions,
        created_at: now,
        last_login: now,
      });
      dirty = true;
    }

    if (!parsed.events) {
      parsed.events = [
        {
          id: 'evt_double_xp_1',
          title: '🔥 Double XP Weekend Surge',
          description: 'Gain 2x Level XP on every wager across Jackpot, Crash, Mines, Coin Flip, and Roulette! Plus 10 TC event claim reward!',
          reward_tc: 10,
          category: 'DOUBLE_XP',
          badge: 'ACTIVE',
          start_time: new Date().toISOString(),
          end_time: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          is_active: true,
          participants: [],
          claimed_users: [],
          created_by: 'Llaserboom1',
          created_at: new Date().toISOString(),
        },
        {
          id: 'evt_high_roller_1',
          title: '🏆 DonutSMP High Roller Tournament',
          description: 'Top wagerers on DonutSMP TotemCoin this week win an exclusive 50 TC Bonus reward and Legend Badge!',
          reward_tc: 50,
          category: 'TOURNAMENT',
          badge: 'FEATURED',
          start_time: new Date().toISOString(),
          end_time: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          is_active: true,
          participants: [],
          claimed_users: [],
          created_by: 'Llaserboom1',
          created_at: new Date().toISOString(),
        }
      ];
      dirty = true;
    }

    if (!parsed.forum_posts) {
      parsed.forum_posts = [
        {
          id: 'post_1',
          user_id: 'user_owner_nroxxy',
          username: 'Llaserboom1',
          role: 'owner',
          title: 'Welcome to TotemCoin Official Platform!',
          content: 'Convert your DonutSMP in-game money into TC, play arena games, and participate in daily events! In-game payment command is /pay Llaserboom1 [amount].',
          category: 'GENERAL',
          likes: ['user_owner_nroxxy'],
          replies_count: 5,
          created_at: new Date().toISOString(),
        }
      ];
      dirty = true;
    }

    if (dirty) {
      fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
    }

    dbMemoryCache = parsed;
    return dbMemoryCache!;
  } catch (e) {
    console.error('Failed to parse DB file, resetting to default', e);
    const initialDB = createDefaultDB();
    saveDB(initialDB);
    dbMemoryCache = initialDB;
    return initialDB;
  }
}

let isFirestoreSynced = false;
let firestoreQuotaExhausted = false;

function isFirestoreUnavailableError(err: any): boolean {
  if (!err) return false;
  const msg = typeof err === 'string' ? err : err.message || String(err);
  const code = err.code;
  // Code 5/not-found is often just a missing document, which is NOT a reason to stop using Firestore
  // Code 8/RESOURCE_EXHAUSTED is a true quota issue
  return (
    code === 8 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota') ||
    msg.includes('Datastore or Cloud Firestore database') ||
    msg.includes('database (default) does not exist') ||
    msg.includes('Request failed with error')
  );
}

export async function saveUserToFirestore(user: UserDB): Promise<void> {
  if (!firestoreDb || firestoreQuotaExhausted || !user || !user.id) return;
  try {
    const userDocRef = doc(firestoreDb, 'users', user.id);
    await setDoc(userDocRef, JSON.parse(JSON.stringify(user)), { merge: true });
  } catch (err: any) {
    if (isFirestoreUnavailableError(err)) {
      if (!firestoreQuotaExhausted) {
        firestoreQuotaExhausted = true;
        console.log('ℹ️ [Firestore] Notice: Firestore database is not created or unavailable for this project. Seamlessly using local disk database.');
      }
    } else {
      console.error('⚠️ [Firestore] Notice saving user:', user.username, err?.message || err);
    }
  }
}

export async function saveTransactionToFirestore(txn: TransactionDB): Promise<void> {
  if (!firestoreDb || firestoreQuotaExhausted || !txn || !txn.id) return;
  try {
    const txnDocRef = doc(firestoreDb, 'transactions', txn.id);
    await setDoc(txnDocRef, JSON.parse(JSON.stringify(txn)), { merge: true });
  } catch (err: any) {
    if (isFirestoreUnavailableError(err)) {
      if (!firestoreQuotaExhausted) {
        firestoreQuotaExhausted = true;
        console.log('ℹ️ [Firestore] Notice: Firestore database is not created or unavailable for this project. Seamlessly using local disk database.');
      }
    } else {
      console.error('⚠️ [Firestore] Notice saving transaction:', txn.id, err?.message || err);
    }
  }
}

export async function findUserInFirestore(identifier: string): Promise<UserDB | null> {
  if (!firestoreDb || firestoreQuotaExhausted || !identifier) return null;
  const clean = identifier.trim().toLowerCase();

  try {
    // 1. Try getDoc directly by user ID first
    if (clean.startsWith('user_')) {
      const userDocRef = doc(firestoreDb, 'users', clean);
      const userSnap = await getDoc(userDocRef);
      if (userSnap.exists()) {
        const uData = userSnap.data() as UserDB;
        if (uData && uData.id) {
          syncUserToLocalMemory(uData);
          return uData;
        }
      }
    }

    // 2. Query 'users' collection with targeted filters
    const usersColRef = collection(firestoreDb, 'users');
    
    // Check by username
    const usernameQuery = query(usersColRef, where('username', '==', identifier));
    const usernameSnap = await getDocs(usernameQuery);
    if (!usernameSnap.empty) {
      const uData = usernameSnap.docs[0].data() as UserDB;
      syncUserToLocalMemory(uData);
      return uData;
    }

    // Check by email
    const emailQuery = query(usersColRef, where('email', '==', clean));
    const emailSnap = await getDocs(emailQuery);
    if (!emailSnap.empty) {
      const uData = emailSnap.docs[0].data() as UserDB;
      syncUserToLocalMemory(uData);
      return uData;
    }

    // Check by minecraft_username
    const mcQuery = query(usersColRef, where('minecraft_username', '==', identifier));
    const mcSnap = await getDocs(mcQuery);
    if (!mcSnap.empty) {
      const uData = mcSnap.docs[0].data() as UserDB;
      syncUserToLocalMemory(uData);
      return uData;
    }

    // 3. Check system_state/app_db doc in Firestore as ultimate fallback
    const sysDocRef = doc(firestoreDb, 'system_state', 'app_db');
    const sysSnap = await getDoc(sysDocRef);
    if (sysSnap.exists()) {
      const sysData = sysSnap.data() as DatabaseSchema;
      if (sysData && Array.isArray(sysData.users)) {
        const found = sysData.users.find(
          (u) =>
            u.id === identifier ||
            u.username?.toLowerCase() === clean ||
            u.email?.toLowerCase() === clean ||
            (u.minecraft_username && u.minecraft_username.toLowerCase() === clean)
        );
        if (found) {
          syncUserToLocalMemory(found);
          return found;
        }
      }
    }
  } catch (err: any) {
    if (isFirestoreUnavailableError(err)) {
      firestoreQuotaExhausted = true;
    } else {
      console.error('⚠️ [Firestore] Notice finding user:', identifier, err?.message || err);
    }
  }
  return null;
}

function syncUserToLocalMemory(user: UserDB) {
  const db = loadDB();
  const existingIdx = db.users.findIndex(
    (u) => u.id === user.id || u.username.toLowerCase() === user.username.toLowerCase()
  );
  if (existingIdx >= 0) {
    db.users[existingIdx] = user;
  } else {
    db.users.push(user);
  }
  saveDB(db);
}

export async function initFirestoreDB(): Promise<DatabaseSchema> {
  const localDb = loadDB();
  if (firestoreDb && !firestoreQuotaExhausted) {
    try {
      const mergedUsersMap = new Map<string, UserDB>();

      // 1. Seed localDb users
      localDb.users.forEach((u) => mergedUsersMap.set(u.id, u));

      // 2. Read users subcollection from Firestore
      try {
        const usersCol = collection(firestoreDb, 'users');
        const usersSnap = await getDocs(usersCol);
        console.log(`[Firestore] Found ${usersSnap.size} users in 'users' collection.`);
        if (!usersSnap.empty) {
          usersSnap.docs.forEach((docSnap) => {
            const fu = docSnap.data() as UserDB;
            if (fu && fu.id) {
              mergedUsersMap.set(fu.id, fu);
            }
          });
        }
      } catch (e: any) {
        console.error('[Firestore] Error reading users collection:', e);
        if (isFirestoreUnavailableError(e)) {
          firestoreQuotaExhausted = true;
          console.log('ℹ️ [Firestore] Notice: Firestore database is not created or unavailable for this project. Using local database persistence.');
          dbMemoryCache = localDb;
          return localDb;
        }
      }

      if (firestoreQuotaExhausted) {
        return localDb;
      }

      // 3. Read system_state/app_db doc from Firestore
      const docRef = doc(firestoreDb, 'system_state', 'app_db');
      const snap = await getDoc(docRef);
      let firestoreData: DatabaseSchema | null = null;

      if (snap.exists()) {
        firestoreData = snap.data() as DatabaseSchema;
        if (firestoreData && Array.isArray(firestoreData.users)) {
          firestoreData.users.forEach((fu) => {
            if (fu && fu.id) {
              mergedUsersMap.set(fu.id, fu);
            }
          });
        }
      }

      const allUsers = Array.from(mergedUsersMap.values());
      const baseDb = firestoreData || localDb;
      baseDb.users = allUsers;

      dbMemoryCache = baseDb;
      ensureDataDir();
      fs.writeFileSync(DB_FILE, JSON.stringify(baseDb, null, 2), 'utf-8');

      // Sync backup file
      try {
        fs.writeFileSync('/tmp/totem_db.json', JSON.stringify(baseDb, null, 2), 'utf-8');
      } catch (e) {}

      // Write users back to Firestore 'users' collection to guarantee persistence
      for (const u of allUsers) {
        saveUserToFirestore(u).catch(() => {});
      }

      console.log(`🔥 [Firestore] Connected! Loaded & restored ${allUsers.length} user accounts.`);
      isFirestoreSynced = true;
      return baseDb;
    } catch (err: any) {
      if (isFirestoreUnavailableError(err)) {
        firestoreQuotaExhausted = true;
        console.log('ℹ️ [Firestore] Notice: Firestore database is not created or unavailable for this project. Using local database persistence.');
      } else {
        console.error('⚠️ [Firestore] Connection notice during startup:', err?.message || err);
      }
    }
  }
  return localDb;
}

let isSyncingToFirestore = false;
let hasPendingFirestoreSync = false;
let firestoreDebounceTimeout: NodeJS.Timeout | null = null;

async function performFirestoreSync() {
  if (!firestoreDb || !dbMemoryCache || firestoreQuotaExhausted) return;
  if (isSyncingToFirestore) {
    hasPendingFirestoreSync = true;
    return;
  }

  isSyncingToFirestore = true;
  hasPendingFirestoreSync = false;

  try {
    // 1. Sync system state document (God doc)
    const docRef = doc(firestoreDb, 'system_state', 'app_db');
    // Slice large arrays to prevent hitting the 1MB Firestore document limit
    const snapshotData = JSON.parse(JSON.stringify(dbMemoryCache));
    if (snapshotData.transactions) snapshotData.transactions = snapshotData.transactions.slice(0, 100);
    if (snapshotData.game_sessions) snapshotData.game_sessions = snapshotData.game_sessions.slice(0, 100);
    if (snapshotData.audit_logs) snapshotData.audit_logs = snapshotData.audit_logs.slice(0, 100);
    if (snapshotData.chat_messages) snapshotData.chat_messages = snapshotData.chat_messages.slice(0, 50);
    
    await setDoc(docRef, snapshotData);

    // 2. Sync active user docs to 'users' collection
    if (Array.isArray(dbMemoryCache.users)) {
      for (const u of dbMemoryCache.users) {
        if (u && u.id) {
          const userDocRef = doc(firestoreDb, 'users', u.id);
          await setDoc(userDocRef, JSON.parse(JSON.stringify(u)), { merge: true });
        }
      }
    }

    // 3. Sync recent transactions to 'transactions' collection
    if (Array.isArray(dbMemoryCache.transactions)) {
      for (const t of dbMemoryCache.transactions.slice(0, 50)) {
        if (t && t.id) {
          const txDocRef = doc(firestoreDb, 'transactions', t.id);
          await setDoc(txDocRef, JSON.parse(JSON.stringify(t)), { merge: true });
        }
      }
    }
  } catch (err: any) {
    if (isFirestoreUnavailableError(err)) {
      firestoreQuotaExhausted = true;
      console.log('ℹ️ [Firestore] Notice: Firestore database is not created or unavailable. Using local database persistence.');
    } else {
      console.error('⚠️ [Firestore] Sync notice:', err?.message || err);
    }
  } finally {
    isSyncingToFirestore = false;
    if (hasPendingFirestoreSync && !firestoreQuotaExhausted) {
      hasPendingFirestoreSync = false;
      scheduleFirestoreSync(1000);
    }
  }
}

function scheduleFirestoreSync(delayMs: number = 800) {
  if (firestoreDebounceTimeout) {
    clearTimeout(firestoreDebounceTimeout);
  }
  firestoreDebounceTimeout = setTimeout(() => {
    firestoreDebounceTimeout = null;
    performFirestoreSync();
  }, delayMs);
}

export async function saveDB(db: DatabaseSchema, immediate: boolean = false): Promise<void> {
  ensureDataDir();
  dbMemoryCache = db;

  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
    console.log('Successfully wrote to DB file:', DB_FILE);
  } catch (err) {
    console.error('Failed writing primary DB file:', err);
  }

  // Dual backup persistence to /tmp/totem_db.json
  const tmpBackupPath = '/tmp/totem_db.json';
  if (DB_FILE !== tmpBackupPath) {
    try {
      if (!fs.existsSync('/tmp')) fs.mkdirSync('/tmp', { recursive: true });
      fs.writeFileSync(tmpBackupPath, JSON.stringify(db, null, 2), 'utf-8');
    } catch (e) {
      // ignore backup write error
    }
  }

  // Cloud sync to Firestore
  if (firestoreDb && !firestoreQuotaExhausted) {
    if (immediate) {
      await performFirestoreSync();
    } else {
      scheduleFirestoreSync(500);
    }
  }
}

function createDefaultDB(): DatabaseSchema {
  const salt = bcrypt.genSaltSync(10);
  const ownerHash = bcrypt.hashSync('aastha2026', salt);
  const adminHash = bcrypt.hashSync('admin123!', salt);
  const userHash = bcrypt.hashSync('user123!', salt);

  const now = new Date().toISOString();

  const defaultPermissions = [
    'market.view', 'market.manage',
    'deposits.view', 'deposits.approve', 'deposits.reject',
    'withdrawals.view', 'withdrawals.approve', 'withdrawals.reject',
    'games.view', 'games.manage',
    'users.view', 'users.manage',
    'chat.moderate', 'codes.manage',
    'audit.view', 'settings.manage'
  ];

  return {
    users: [
      {
        id: 'user_owner_nroxxy',
        username: 'Llaserboom1',
        email: 'nroxxy98@gmail.com',
        minecraft_username: 'Llaserboom1',
        password_hash: ownerHash,
        role: 'owner',
        tc_balance: 100.0,
        total_deposited: 100.0,
        total_withdrawn: 0,
        total_won: 5000.0,
        total_lost: 2000.0,
        total_wagered: 7000.0,
        current_streak: 5,
        max_streak: 12,
        games_played: 100,
        is_banned: false,
        is_suspended: false,
        muted_until: null,
        permissions: defaultPermissions,
        created_at: now,
        last_login: now,
      },
      {
        id: 'user_owner_1',
        username: 'owner',
        email: 'owner@totemcoin.org',
        minecraft_username: 'Owner_Totem',
        password_hash: ownerHash,
        role: 'owner',
        tc_balance: 1000.0,
        total_deposited: 1000.0,
        total_withdrawn: 0,
        total_won: 500.0,
        total_lost: 200.0,
        total_wagered: 700.0,
        current_streak: 3,
        max_streak: 5,
        games_played: 25,
        is_banned: false,
        is_suspended: false,
        muted_until: null,
        permissions: defaultPermissions,
        created_at: now,
        last_login: now,
      },
      {
        id: 'user_admin_1',
        username: 'admin',
        email: 'admin@totemcoin.org',
        minecraft_username: 'Admin_Donut',
        password_hash: adminHash,
        role: 'admin',
        tc_balance: 500.0,
        total_deposited: 500.0,
        total_withdrawn: 0,
        total_won: 250.0,
        total_lost: 100.0,
        total_wagered: 350.0,
        current_streak: 2,
        max_streak: 4,
        games_played: 15,
        is_banned: false,
        is_suspended: false,
        muted_until: null,
        permissions: defaultPermissions,
        created_at: now,
        last_login: now,
      },
      {
        id: 'user_notch88',
        username: 'Notch88',
        email: 'notch@minecraft.net',
        minecraft_username: 'Notch88',
        password_hash: userHash,
        role: 'user',
        tc_balance: 12.48,
        total_deposited: 25.0,
        total_withdrawn: 10.0,
        total_won: 15.5,
        total_lost: 18.02,
        total_wagered: 33.52,
        current_streak: 0,
        max_streak: 2,
        games_played: 12,
        is_banned: false,
        is_suspended: false,
        muted_until: null,
        permissions: [],
        created_at: now,
        last_login: now,
      },
    ],
    deposits: [
      {
        id: 'dep_1001',
        user_id: 'user_notch88',
        username: 'Notch88',
        minecraft_username: 'Notch88',
        email: 'notch@minecraft.net',
        donut_amount: 10000000, // 10M Donut
        tc_amount: 8.70, // 10M * 0.87 / 1M = 8.70 TC
        rate: 0.87,
        proof: 'TXN_DONUT_9941',
        note: 'First deposit via TotemBot in-game',
        status: 'COMPLETED',
        created_at: new Date(Date.now() - 86400000).toISOString(),
        processed_by: 'admin',
        processed_at: new Date(Date.now() - 82400000).toISOString(),
      },
    ],
    withdrawals: [],
    transactions: [
      {
        id: 'txn_init_100',
        user_id: 'user_notch88',
        username: 'Notch88',
        type: 'DEPOSIT',
        amount_tc: 8.70,
        amount_donut: 10000000,
        balance_before: 3.78,
        balance_after: 12.48,
        description: 'Approved deposit of 10,000,000 Donut Cash (8.70 TC)',
        status: 'COMPLETED',
        created_at: new Date(Date.now() - 82400000).toISOString(),
      },
    ],
    market_settings: {
      base_rate: 0.1600, // 1,000,000 Donut = 0.16 TC
      current_rate: 0.1600,
      volatility: 0.008,
      is_paused: false,
      min_rate: 0.05,
      max_rate: 1.50,
      last_updated: now,
    },
    market_history: [
      { timestamp: new Date(Date.now() - 3600000 * 24).toISOString(), rate: 0.1420 },
      { timestamp: new Date(Date.now() - 3600000 * 18).toISOString(), rate: 0.1480 },
      { timestamp: new Date(Date.now() - 3600000 * 12).toISOString(), rate: 0.1520 },
      { timestamp: new Date(Date.now() - 3600000 * 6).toISOString(), rate: 0.1560 },
      { timestamp: now, rate: 0.1600 },
    ],
    game_sessions: [
      {
        id: 'gm_101',
        user_id: 'user_notch88',
        username: 'Notch88',
        game: 'Coinflip',
        wager_tc: 2.0,
        multiplier: 2.0,
        payout_tc: 4.0,
        result: 'WIN',
        game_data: { side: 'heads', rolled: 'heads' },
        created_at: new Date(Date.now() - 3600000).toISOString(),
      },
    ],
    active_mines_sessions: {},
    active_blackjack_sessions: {},
    game_settings: {
      coinflip_enabled: true,
      dice_enabled: true,
      roulette_enabled: true,
      crash_enabled: true,
      mines_enabled: true,
      highlow_enabled: true,
      min_bet: 0.1,
      max_bet: 500.0,
      max_payout: 5000.0,
      maintenance_mode: false,
      house_edge_percent: 2.0,
      reward_multiplier: 1.0,
      surge_active: false,
      daily_reward_tc: 1.5,
      chat_slowmode: false,
      chat_locked: false,
      global_win_probability: 50,
      win_probabilities: {
        roulette: 50,
        crash: 50,
        mines: 50,
        blackjack: 50
      },
    },
    chat_messages: [
      {
        id: 'msg_1',
        user_id: 'user_owner_1',
        username: 'owner',
        text: 'Welcome to TotemCoin DonutSMP Economy! Exchange rate set to 1M Donut = 0.87 TC.',
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        badge: 'OWNER',
        is_deleted: false,
      },
      {
        id: 'msg_2',
        user_id: 'user_notch88',
        username: 'Notch88',
        text: 'Just deposited 10M Donut Cash and received 8.70 TC instantly!',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        badge: 'VIP',
        is_deleted: false,
      },
    ],
    redeem_codes: [
      {
        code: 'TOTEM-WELCOME-100',
        tc_reward: 1.0,
        max_uses: 100,
        current_uses: 1,
        expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
        created_by: 'owner',
        created_at: now,
        is_active: true,
      },
    ],
    redeem_usage: [
      {
        id: 'use_1',
        code: 'TOTEM-WELCOME-100',
        user_id: 'user_notch88',
        username: 'Notch88',
        tc_reward: 1.0,
        redeemed_at: new Date(Date.now() - 80000000).toISOString(),
      },
    ],
    notifications: [
      {
        id: 'notif_1',
        user_id: 'user_notch88',
        title: 'Deposit Approved',
        message: 'Your deposit of 10,000,000 Donut Cash (8.70 TC) has been approved!',
        type: 'success',
        is_read: false,
        created_at: new Date(Date.now() - 82400000).toISOString(),
      },
    ],
    price_alerts: [],
    announcements: [
      {
        id: 'anc_1',
        title: 'DonutSMP Season 14 Launch',
        message: 'Official exchange rate configured: 1,000,000 Donut Cash = 0.87 TC.',
        type: 'Event',
        is_active: true,
        created_at: now,
      },
    ],
    events: [],
    forum_posts: [],
    system_state: { maintenance_mode: false, withdrawals_frozen: false, god_mode: false, quantum_skew: false, house_liquidity: 10000000 },
    audit_logs: [
      {
        id: 'audit_1',
        user_id: 'user_owner_1',
        username: 'owner',
        action: 'CONVERSION_RATE_INITIALIZED',
        details: 'Set default base conversion rate to 0.87 TC per 1M Donut Cash',
        created_at: now,
      },
    ],
  };
}

// Helper to securely change user balance with precision rounding and live WS broadcast
export function changeUserBalance(user: any, amount: number): number {
  const oldBalance = user.tc_balance || 0;
  user.tc_balance = parseFloat((oldBalance + amount).toFixed(4));
  if (user.tc_balance < 0) user.tc_balance = 0;

  // Sync updated balance to Firestore immediately
  saveUserToFirestore(user).catch(() => {});

  // Live WS Broadcast!
  if (typeof (global as any).sendLiveBalanceUpdate === 'function') {
    try {
      (global as any).sendLiveBalanceUpdate(user.id, user.tc_balance);
    } catch (err) {
      console.error('Failed to send live balance update:', err);
    }
  }
  return user.tc_balance;
}

