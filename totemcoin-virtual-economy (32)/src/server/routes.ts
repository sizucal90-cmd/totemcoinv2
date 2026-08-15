import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { loadDB, saveDB, UserDB, DepositDB, WithdrawalDB, TransactionDB, GameSessionDB, RedeemCodeDB, AuditLogDB, NotificationDB, AnnouncementDB, ChatMessageDB, EventDB, ForumPostDB, changeUserBalance, saveUserToFirestore, findUserInFirestore } from './db.js';
import { generateToken, authenticateToken, requireRole, requirePermission, AuthRequest, optionalAuthenticateToken } from './auth.js';
export const sendDiscordLog = async (title: string, description: string, color: number, fields?: any[], components?: any[]) => {
  const db = loadDB();
  const webhookUrl = db.game_settings.discord_webhook_url;
  if (!webhookUrl) return;

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [{
          title,
          description,
          color,
          fields
        }],
        components
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Discord log failed with status:', response.status, errorText);
    }
  } catch (err) {
    console.error('Failed to send Discord log:', err);
  }
};
import { crashEngine } from './crashEngine.js';
import { jackpotEngine } from './jackpotEngine.js';

export const apiRouter = Router();

// Initialize Gemini Client lazily
let aiClient: GoogleGenAI | null = null;
function getAIClient() {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiClient;
}

// Helper to log audit events
export function createAuditLog(
  userId: string,
  username: string,
  action: string,
  details: string,
  previousVal?: string,
  newVal?: string,
  reason?: string,
  ip?: string
) {
  const db = loadDB();
  const log: AuditLogDB = {
    id: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: userId,
    username,
    action,
    details,
    previous_value: previousVal,
    new_value: newVal,
    reason,
    ip,
    created_at: new Date().toISOString(),
  };
  db.audit_logs.unshift(log);
  if (db.audit_logs.length > 500) db.audit_logs.pop();
  saveDB(db);
}

// Helper to send notification
export function sendNotification(userId: string, title: string, message: string, type: 'info' | 'success' | 'warning' | 'alert' = 'info') {
  const db = loadDB();
  const notif: NotificationDB = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: userId,
    title,
    message,
    type,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  saveDB(db);

  // Live WS Broadcast!
  if (typeof (global as any).sendLiveNotification === 'function') {
    try {
      (global as any).sendLiveNotification(userId, title, message, type);
    } catch (err) {
      console.error('Failed to send live notification:', err);
    }
  }
}

// ==========================================
// 1. AUTHENTICATION ENDPOINTS
// ==========================================

// Register
apiRouter.post('/auth/register', async (req: AuthRequest, res: Response) => {
  const { username, email, minecraft_username, password, confirm_password } = req.body;

  if (!username || !email || !minecraft_username || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  const cleanUsername = username.toString().trim();
  const cleanEmail = email.toString().trim();
  const cleanMinecraft = minecraft_username.toString().trim();
  const rawPassword = password.toString();

  if (rawPassword !== confirm_password) {
    return res.status(400).json({ error: 'Passwords do not match' });
  }

  if (rawPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    return res.status(400).json({ error: 'Invalid email address format' });
  }

  const db = loadDB(true);

  // Check duplicate username, email, or minecraft_username with clear feedback
  const existingUsername = db.users.find(u => u.username.toLowerCase() === cleanUsername.toLowerCase());
  if (existingUsername) {
    return res.status(400).json({ error: `The username "${cleanUsername}" is already taken.` });
  }

  const existingEmail = db.users.find(u => u.email.toLowerCase() === cleanEmail.toLowerCase());
  if (existingEmail) {
    return res.status(400).json({ error: `An account with email "${cleanEmail}" already exists.` });
  }

  if (cleanMinecraft) {
    const existingMc = db.users.find(u => u.minecraft_username && u.minecraft_username.toLowerCase() === cleanMinecraft.toLowerCase());
    if (existingMc) {
      return res.status(400).json({ error: `The Minecraft IGN "${cleanMinecraft}" is already linked to another account.` });
    }
  }

  const passwordHash = bcrypt.hashSync(rawPassword, 10);
  const now = new Date().toISOString();

  const newUser: UserDB = {
    id: `user_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    username: cleanUsername,
    email: cleanEmail.toLowerCase(),
    minecraft_username: cleanMinecraft,
    password_hash: passwordHash,
    role: 'user',
    tc_balance: 0.0,
    total_deposited: 0,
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
    permissions: [],
    created_at: now,
    last_login: now,
  };

  db.users.push(newUser);
  await saveDB(db, true);
  try {
    await saveUserToFirestore(newUser);
  } catch (err) {
    console.error('Failed to save user to Firestore during registration:', err);
  }

  const token = generateToken(newUser);

  res.cookie('totem_auth_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 3600 * 1000, // 30 days
    sameSite: 'lax',
  });

  createAuditLog(newUser.id, newUser.username, 'USER_REGISTERED', `New account created: ${cleanUsername} (${cleanMinecraft})`);

  sendDiscordLog(
    '🔐 New Account Registered',
    `User **${cleanUsername}** created an account on TotemCoin!`,
    0x22c55e,
    [
      { name: 'Username', value: cleanUsername, inline: true },
      { name: 'Email', value: cleanEmail, inline: true },
      { name: 'Minecraft IGN', value: cleanMinecraft || 'N/A', inline: true },
      { name: 'Account ID', value: newUser.id, inline: true },
      { name: 'Role', value: newUser.role, inline: true },
      { name: 'Password Security', value: '🔐 Encrypted & Salted (Bcrypt Hash)', inline: false },
      { name: 'Registered At', value: now, inline: false },
    ]
  );

  const { password_hash, ...userProfile } = newUser;
  return res.json({ token, user: userProfile });
});

// Login
apiRouter.post('/auth/login', async (req: AuthRequest, res: Response) => {
  const { username_or_email, password } = req.body;

  if (!username_or_email || !password) {
    return res.status(400).json({ error: 'Username/Email/Minecraft IGN and Password are required' });
  }

  const identifier = username_or_email.toString().trim().toLowerCase();
  const rawPassword = password.toString();

  let db = loadDB(true);
  let user = db.users.find(
    (u) =>
      u.username.toLowerCase() === identifier ||
      u.email.toLowerCase() === identifier ||
      (u.minecraft_username && u.minecraft_username.toLowerCase() === identifier)
  );

  // Fallback to Firestore check if user still not found
  if (!user) {
    console.log(`User not found in local DB, checking Firestore for: ${identifier}`);
    user = (await findUserInFirestore(identifier)) || undefined;
    if (user) {
        console.log(`User found in Firestore: ${user.id}`);
    } else {
        console.log(`User not found in Firestore for: ${identifier}`);
    }
  }

  if (!user) {
    console.log(`Login failed: User not found: ${identifier}`);
    return res.status(401).json({ error: 'Invalid credentials. Account not found.' });
  }

  if (user.is_banned) {
    return res.status(403).json({ error: 'Your account has been banned by an administrator.' });
  }

  const isPasswordValid = bcrypt.compareSync(rawPassword, user.password_hash) ||
                          bcrypt.compareSync(rawPassword.trim(), user.password_hash);
  if (!isPasswordValid) {
    return res.status(401).json({ error: 'Invalid credentials. Incorrect password.' });
  }

  user.last_login = new Date().toISOString();
  saveDB(db);
  saveUserToFirestore(user).catch(() => {});

  const token = generateToken(user);

  res.cookie('totem_auth_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 3600 * 1000, // 30 days
    sameSite: 'lax',
  });

  createAuditLog(user.id, user.username, 'USER_LOGIN', `User logged in`);

  sendDiscordLog(
    '🔑 User Login Activity',
    `User **${user.username}** successfully logged in.`,
    0x3b82f6,
    [
      { name: 'Username', value: user.username, inline: true },
      { name: 'Email', value: user.email, inline: true },
      { name: 'Minecraft IGN', value: user.minecraft_username || 'N/A', inline: true },
      { name: 'Account ID', value: user.id, inline: true },
      { name: 'Role', value: user.role, inline: true },
      { name: 'Password Security', value: '🔐 Protected & Verified (Bcrypt Match)', inline: false },
      { name: 'Login Time', value: user.last_login, inline: false },
    ]
  );

  const { password_hash, ...userProfile } = user;
  return res.json({ token, user: userProfile });
});

// Logout
apiRouter.post('/auth/logout', (req: AuthRequest, res: Response) => {
  res.clearCookie('totem_auth_token');
  return res.json({ message: 'Logged out successfully' });
});

// Get Current User
apiRouter.get('/auth/me', optionalAuthenticateToken, (req: AuthRequest, res: Response) => {
  const hasAuthToken = Boolean(
    (req.headers.authorization?.startsWith('Bearer ') &&
      req.headers.authorization.split(' ')[1] !== 'null' &&
      req.headers.authorization.split(' ')[1] !== 'undefined') ||
      req.cookies?.totem_auth_token
  );

  if (!req.user) {
    if (hasAuthToken) {
      return res.status(401).json({ user: null, error: 'Session expired or invalid token' });
    }
    return res.json({ user: null });
  }

  let db = loadDB();
  let current = db.users.find((u) => u.id === req.user!.id);
  if (!current) {
    db = loadDB(true);
    current = db.users.find((u) => u.id === req.user!.id);
  }

  if (!current) {
    return res.status(401).json({ user: null, error: 'User account not found' });
  }

  const { password_hash, ...userProfile } = current;
  return res.json({ user: userProfile });
});

// Change Username
apiRouter.post('/user/change-username', authenticateToken, (req: AuthRequest, res: Response) => {
  const { newUsername } = req.body;
  if (!newUsername) return res.status(400).json({ error: 'New username is required' });
  
  const cleanUsername = newUsername.toString().trim();
  if (cleanUsername.length < 3 || cleanUsername.length > 20) {
    return res.status(400).json({ error: 'Username must be between 3 and 20 characters' });
  }

  const db = loadDB();
  const existing = db.users.find(u => u.username.toLowerCase() === cleanUsername.toLowerCase());
  if (existing) {
    return res.status(400).json({ error: 'This username is already taken' });
  }

  const user = db.users.find(u => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const oldUsername = user.username;
  user.username = cleanUsername;

  // Update display names in historical records for consistency
  db.deposits.forEach(d => { if (d.user_id === user.id) d.username = cleanUsername; });
  db.withdrawals.forEach(w => { if (w.user_id === user.id) w.username = cleanUsername; });
  db.transactions.forEach(t => { if (t.user_id === user.id) t.username = cleanUsername; });
  db.game_sessions.forEach(g => { if (g.user_id === user.id) g.username = cleanUsername; });
  db.chat_messages.forEach(m => { if (m.user_id === user.id) m.username = cleanUsername; });
  db.audit_logs.forEach(a => { if (a.user_id === user.id) a.username = cleanUsername; });
  db.redeem_usage.forEach(r => { if (r.user_id === user.id) r.username = cleanUsername; });

  saveDB(db, true);
  
  createAuditLog(user.id, user.username, 'USERNAME_CHANGED', `Changed username from ${oldUsername} to ${cleanUsername}`);
  
  return res.json({ 
    message: 'Username changed successfully!', 
    username: cleanUsername,
    user: { ...user, password_hash: undefined }
  });
});

// ==========================================
// DISCORD ACCOUNT INTEGRATION & ACTION ENDPOINTS
// ==========================================

export function generateActionToken(id: string, userId: string): string {
  const secret = process.env.JWT_SECRET || 'totemcoin-super-secret-jwt-key-2026';
  return crypto.createHmac('sha256', secret).update(`${id}_${userId}`).digest('hex').substring(0, 16);
}





// ==========================================
// 2. ECONOMY & RATE ENDPOINTS
// ==========================================

// Get Current Exchange Rate

// Get Current Exchange Rate
apiRouter.get('/economy/rate', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const baseRate = db.market_settings.base_rate;
  return res.json({
    base_rate: baseRate,
    rate: baseRate,
  });
});

// Calculate Conversion
apiRouter.post('/economy/convert', (req: AuthRequest, res: Response) => {
  const { from_type, amount } = req.body; // from_type: 'DONUT' or 'TC'
  const val = parseFloat(amount) || 0;

  const db = loadDB();
  const rate = db.market_settings.base_rate;

  if (from_type === 'DONUT') {
    // Donut -> TC
    const tcResult = (val / 1000000) * rate;
    return res.json({
      input: val,
      from: 'DonutSMP Cash',
      output: parseFloat(tcResult.toFixed(4)),
      to: 'TotemCoin (TC)',
      rate_used: rate,
    });
  } else {
    // TC -> Donut
    const donutResult = (val / rate) * 1000000;
    return res.json({
      input: val,
      from: 'TotemCoin (TC)',
      output: Math.round(donutResult),
      to: 'DonutSMP Cash',
      rate_used: rate,
    });
  }
});

apiRouter.post('/economy/tip', authenticateToken, (req: AuthRequest, res: Response) => {
  const { targetUsername, amount } = req.body;
  const tipAmount = parseFloat(amount);

  if (!tipAmount || tipAmount <= 0) {
    return res.status(400).json({ error: 'Invalid tip amount' });
  }

  if (!targetUsername) {
    return res.status(400).json({ error: 'Target username is required' });
  }

  const db = loadDB();
  const sender = db.users.find(u => u.id === req.user!.id);
  
  if (!sender) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (sender.username.toLowerCase() === targetUsername.toLowerCase()) {
    return res.status(400).json({ error: 'You cannot tip yourself' });
  }

  if (sender.tc_balance < tipAmount) {
    return res.status(400).json({ error: 'Insufficient TC balance' });
  }

  const receiver = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  if (!receiver) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Process Tip
  const senderBalanceBefore = sender.tc_balance;
  const receiverBalanceBefore = receiver.tc_balance;

  sender.tc_balance = parseFloat((sender.tc_balance - tipAmount).toFixed(4));
  receiver.tc_balance = parseFloat((receiver.tc_balance + tipAmount).toFixed(4));

  // Log transactions
  const tipId = `tip_${Date.now()}`;
  
  db.transactions.unshift({
    id: `${tipId}_send`,
    user_id: sender.id,
    username: sender.username,
    type: 'WITHDRAWAL', // Using withdrawal to deduct logically
    amount_tc: tipAmount,
    amount_donut: 0,
    balance_before: senderBalanceBefore,
    balance_after: sender.tc_balance,
    description: `Tipped ${receiver.username} ${tipAmount} TC`,
    status: 'COMPLETED',
    created_at: new Date().toISOString()
  });

  db.transactions.unshift({
    id: `${tipId}_recv`,
    user_id: receiver.id,
    username: receiver.username,
    type: 'DEPOSIT', // Using deposit to add logically
    amount_tc: tipAmount,
    amount_donut: 0,
    balance_before: receiverBalanceBefore,
    balance_after: receiver.tc_balance,
    description: `Received tip of ${tipAmount} TC from ${sender.username}`,
    status: 'COMPLETED',
    created_at: new Date().toISOString()
  });

  // Optional: Global Chat Notification
  db.chat_messages.unshift({
    id: `msg_tip_${Date.now()}`,
    user_id: 'system',
    username: 'SYSTEM',
    text: `💸 **${sender.username}** tipped **${receiver.username}** ${tipAmount.toLocaleString()} TC!`,
    timestamp: new Date().toISOString(),
    badge: 'SYSTEM',
    is_deleted: false
  });
  
  if (db.chat_messages.length > 100) db.chat_messages = db.chat_messages.slice(0, 100);

  saveDB(db);

  sendDiscordLog('User Tip', `**${sender.username}** tipped **${receiver.username}**: **${tipAmount} TC**`, 0x0ea5e9);

  return res.json({ success: true, message: `Tipped ${receiver.username} successfully`, newBalance: sender.tc_balance });
});

// ==========================================
// 3. DEPOSIT & WITHDRAWAL ENDPOINTS
// ==========================================

// User Submit Deposit Request
apiRouter.post('/deposits', authenticateToken, (req: AuthRequest, res: Response) => {
  const { donut_amount, proof, note, minecraft_username } = req.body;
  const numDonut = parseFloat(donut_amount);

  if (!numDonut || numDonut < 1000000) {
    return res.status(400).json({ error: 'Minimum deposit is 1,000,000 Donut Cash' });
  }

  const db = loadDB();
  const currentRate = db.market_settings.base_rate;
  const tcCalculated = parseFloat(((numDonut / 1000000) * currentRate).toFixed(4));

  const newDeposit: DepositDB = {
    id: `dep_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: req.user!.id,
    username: req.user!.username,
    minecraft_username: minecraft_username || req.user!.minecraft_username,
    email: req.user!.email,
    donut_amount: numDonut,
    tc_amount: tcCalculated,
    rate: currentRate,
    proof: proof || 'None',
    note: note || '',
    status: 'PENDING',
    created_at: new Date().toISOString(),
  };

  db.deposits.unshift(newDeposit);
  saveDB(db);

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'DEPOSIT_CREATED',
    `Submitted deposit request: ${numDonut.toLocaleString()} Donut Cash -> ${tcCalculated} TC`
  );

  const actionToken = generateActionToken(newDeposit.id, newDeposit.user_id);
  sendDiscordLog(
    'Deposit Request Submitted',
    `User **${req.user!.username}** submitted a deposit request for **${numDonut.toLocaleString()} Donut Cash** (**${tcCalculated} TC**).`,
    0xeab308, // Yellow
    [
      { name: 'User', value: req.user!.username, inline: true },
      { name: 'Minecraft IGN', value: newDeposit.minecraft_username, inline: true },
      { name: 'Donut Amount', value: `${numDonut.toLocaleString()} Donut`, inline: true },
      { name: 'TC Calculated', value: `${tcCalculated} TC`, inline: true },
      { name: 'Rate Used', value: `1M = ${currentRate} TC`, inline: true },
      { name: 'Proof', value: proof || 'N/A', inline: true },
    ],
    [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 3, // Green
            label: 'ACCEPT DEPOSIT',
            custom_id: `dep_approve_${newDeposit.id}`,
          },
          {
            type: 2,
            style: 4, // Red
            label: 'REJECT DEPOSIT',
            custom_id: `dep_reject_${newDeposit.id}`,
          },
        ],
      },
    ]
  );

  return res.json({ message: 'Your deposit request has been submitted and is awaiting admin approval.', deposit: newDeposit });
});

// Get My Deposits
apiRouter.get('/deposits/my', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const myDeposits = db.deposits.filter((d) => d.user_id === req.user!.id);
  return res.json({ deposits: myDeposits });
});

// User or Admin Site-Approve Deposit
apiRouter.post('/deposits/:id/site-approve', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const deposit = db.deposits.find((d) => d.id === id);

  if (!deposit) return res.status(404).json({ error: 'Deposit request not found' });
  if (deposit.status !== 'PENDING') return res.status(400).json({ error: 'Deposit is already processed' });
  if (deposit.user_id !== req.user!.id && req.user!.role !== 'admin' && req.user!.role !== 'owner') {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  const targetUser = db.users.find((u) => u.id === deposit.user_id);
  if (!targetUser) return res.status(404).json({ error: 'Target user not found' });

  deposit.status = 'COMPLETED';
  deposit.processed_by = req.user!.username;
  deposit.processed_at = new Date().toISOString();

  const balanceBefore = targetUser.tc_balance;
  targetUser.tc_balance = parseFloat((targetUser.tc_balance + deposit.tc_amount).toFixed(4));
  targetUser.total_deposited += deposit.donut_amount;

  db.transactions.unshift({
    id: `txn_dep_site_${Date.now()}`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'DEPOSIT',
    amount_tc: deposit.tc_amount,
    amount_donut: deposit.donut_amount,
    balance_before: balanceBefore,
    balance_after: targetUser.tc_balance,
    description: `Site-approved deposit of ${deposit.donut_amount.toLocaleString()} Donut Cash (+${deposit.tc_amount} TC)`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db, true);
  return res.json({ message: 'Deposit approved and credited instantly on site!', deposit, newBalance: targetUser.tc_balance });
});

// User Submit Withdrawal Request
apiRouter.post('/withdrawals', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  if (db.system_state?.withdrawals_frozen) return res.status(403).json({ error: 'Withdrawals are temporarily frozen by the admin.' });
  const { tc_amount, donut_username, note } = req.body;
  const numTC = parseFloat(tc_amount);

  if (!numTC || numTC <= 0) {
    return res.status(400).json({ error: 'Invalid withdrawal TC amount' });
  }

  const user = db.users.find((u) => u.id === req.user!.id);

  if (!user || user.tc_balance < numTC) {
    return res.status(400).json({ error: 'Insufficient TC balance for withdrawal' });
  }

  const currentRate = db.market_settings.base_rate;
  const donutCalculated = Math.round((numTC / currentRate) * 1000000);

  // Reserve/Lock TC immediately
  user.tc_balance = parseFloat((user.tc_balance - numTC).toFixed(4));

  const newWithdrawal: WithdrawalDB = {
    id: `wd_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: req.user!.id,
    username: req.user!.username,
    minecraft_username: req.user!.minecraft_username,
    donut_username: donut_username || req.user!.minecraft_username,
    tc_amount: numTC,
    donut_amount: donutCalculated,
    rate: currentRate,
    note: note || '',
    status: 'PENDING',
    created_at: new Date().toISOString(),
  };

  db.withdrawals.unshift(newWithdrawal);
  saveDB(db);

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'WITHDRAWAL_CREATED',
    `Submitted withdrawal request: ${numTC} TC -> ~${donutCalculated.toLocaleString()} Donut Cash`
  );

  sendDiscordLog(
    'Withdrawal Request Submitted',
    `User **${req.user!.username}** requested withdrawal of **${numTC} TC** (~**${donutCalculated.toLocaleString()} Donut Cash**).`,
    0xf97316, // Orange
    [
      { name: 'User', value: req.user!.username, inline: true },
      { name: 'In-Game IGN', value: newWithdrawal.donut_username, inline: true },
      { name: 'TC Locked', value: `${numTC} TC`, inline: true },
      { name: 'Donut Cash Est.', value: `${donutCalculated.toLocaleString()}`, inline: true },
    ],
    [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 3, // Green
            label: 'ACCEPT & PAYOUT',
            custom_id: `wd_approve_${newWithdrawal.id}`,
          },
          {
            type: 2,
            style: 4, // Red
            label: 'REJECT & REFUND',
            custom_id: `wd_reject_${newWithdrawal.id}`,
          },
        ],
      },
    ]
  );

  return res.json({ message: 'Withdrawal request submitted. TC balance locked pending admin payout.', withdrawal: newWithdrawal });
});

// Get My Withdrawals
apiRouter.get('/withdrawals/my', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const myWds = db.withdrawals.filter((w) => w.user_id === req.user!.id);
  return res.json({ withdrawals: myWds });
});

// User or Admin Site-Approve Withdrawal
apiRouter.post('/withdrawals/:id/site-approve', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const wd = db.withdrawals.find((w) => w.id === id);

  if (!wd) return res.status(404).json({ error: 'Withdrawal request not found' });
  if (wd.status !== 'PENDING') return res.status(400).json({ error: 'Withdrawal is already processed' });
  if (wd.user_id !== req.user!.id && req.user!.role !== 'admin' && req.user!.role !== 'owner') {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  const targetUser = db.users.find((u) => u.id === wd.user_id);
  wd.status = 'COMPLETED';
  wd.processed_by = req.user!.username;
  wd.processed_at = new Date().toISOString();

  if (targetUser) {
    targetUser.total_withdrawn += wd.tc_amount;
  }

  db.transactions.unshift({
    id: `txn_wd_site_${Date.now()}`,
    user_id: wd.user_id,
    username: wd.username,
    type: 'WITHDRAWAL',
    amount_tc: wd.tc_amount,
    amount_donut: wd.donut_amount,
    balance_before: targetUser ? targetUser.tc_balance + wd.tc_amount : 0,
    balance_after: targetUser ? targetUser.tc_balance : 0,
    description: `Site-approved withdrawal of ${wd.tc_amount} TC (${wd.donut_amount.toLocaleString()} Donut Cash paid)`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db, true);
  return res.json({ message: 'Withdrawal approved and processed instantly on site!', withdrawal: wd });
});

// Get User Transactions
apiRouter.get('/user/transactions', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const myTxns = db.transactions.filter((t) => t.user_id === req.user!.id);
  return res.json({ transactions: myTxns });
});

// Get User Game History
apiRouter.get('/user/game-history', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const myGames = db.game_sessions.filter((g) => g.user_id === req.user!.id);
  return res.json({ history: myGames });
});

// ==========================================
// 4. SIX FUNCTIONAL SERVER-SIDE GAMES
// ==========================================

function determineGameWin(db: any, gameName: string, naturalWin: boolean): boolean {
  let winProb = 50;
  if (db.game_settings.win_probabilities && db.game_settings.win_probabilities[gameName] !== undefined) {
    winProb = db.game_settings.win_probabilities[gameName];
  } else if (db.game_settings.global_win_probability !== undefined) {
    winProb = db.game_settings.global_win_probability;
  }

  if (winProb === 100) return true;
  if (winProb === 0) return false;
  return Math.random() * 100 < winProb;
}

// Helper to update user streak
function updateUserStreak(user: UserDB, won: boolean) {
  if (won) {
    user.current_streak = (user.current_streak || 0) + 1;
    if (user.current_streak > (user.max_streak || 0)) {
      user.max_streak = user.current_streak;
    }
  } else {
    user.current_streak = 0;
  }
}

// GAME 3: ROULETTE
apiRouter.post('/games/roulette', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc, bet_type } = req.body; // bet_type: 'red' (2x), 'black' (2x), 'green' (14x)
  const wager = parseFloat(wager_tc);

  if (!wager || wager <= 0) return res.status(400).json({ error: 'Invalid wager' });
  if (!['red', 'black', 'green'].includes(bet_type)) return res.status(400).json({ error: 'Invalid bet category' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user || user.tc_balance < wager) return res.status(400).json({ error: 'Insufficient TC balance' });

  // 0-14 numbers: 0 = green (14x), 1-7 = red (2x), 8-14 = black (2x)
  const winningNumber = Math.floor(Math.random() * 15);
  let winningColor = 'green';
  if (winningNumber >= 1 && winningNumber <= 7) winningColor = 'red';
  if (winningNumber >= 8 && winningNumber <= 14) winningColor = 'black';

  const naturalWin = bet_type === winningColor;
  const won = determineGameWin(db, 'roulette', naturalWin);
  if (won && !naturalWin) {
    winningColor = bet_type;
  } else if (!won && naturalWin) {
    winningColor = bet_type === 'red' ? 'black' : 'red';
  }
  const mult = bet_type === 'green' ? 14 : 2;
  const payout = won ? parseFloat((wager * mult).toFixed(4)) : 0;

  const balanceBefore = user.tc_balance;
  changeUserBalance(user, -wager + payout);
  user.games_played += 1;
  user.total_wagered += wager;
  updateUserStreak(user, won);
  if (won) user.total_won += (payout - wager);
  else user.total_lost += wager;

  db.game_sessions.unshift({
    id: `gm_rl_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    game: 'Roulette',
    wager_tc: wager,
    multiplier: won ? mult : 0,
    payout_tc: payout,
    result: won ? 'WIN' : 'LOSS',
    game_data: { winningNumber, winningColor, bet_type },
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  return res.json({
    result: won ? 'WIN' : 'LOSS',
    winningNumber,
    winningColor,
    multiplier: mult,
    payout,
    newBalance: user.tc_balance,
  });
});

// GAME 3B: JACKPOT
apiRouter.post('/games/jackpot', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc, bet } = req.body; // bet: 'red', 'black', 'green'
  const wager = parseFloat(wager_tc);

  if (!wager || wager <= 0) return res.status(400).json({ error: 'Invalid wager' });
  if (!['red', 'black', 'green'].includes(bet)) return res.status(400).json({ error: 'Invalid bet category' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user || user.tc_balance < wager) return res.status(400).json({ error: 'Insufficient TC balance' });

  const winningNumber = Math.floor(Math.random() * 15);
  let winningColor = 'green';
  if (winningNumber >= 1 && winningNumber <= 7) winningColor = 'red';
  if (winningNumber >= 8 && winningNumber <= 14) winningColor = 'black';

  const naturalWin = bet === winningColor;
  const won = determineGameWin(db, 'jackpot', naturalWin);
  if (won && !naturalWin) {
    winningColor = bet;
  } else if (!won && naturalWin) {
    winningColor = bet === 'red' ? 'black' : 'red';
  }
  const mult = bet === 'green' ? 14 : 2;
  const payout = won ? parseFloat((wager * mult).toFixed(4)) : 0;

  const balanceBefore = user.tc_balance;
  changeUserBalance(user, -wager + payout);
  user.games_played += 1;
  user.total_wagered += wager;
  updateUserStreak(user, won);
  if (won) user.total_won += (payout - wager);
  else user.total_lost += wager;

  db.game_sessions.unshift({
    id: `gm_jk_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    game: 'Jackpot',
    wager_tc: wager,
    multiplier: won ? mult : 0,
    payout_tc: payout,
    result: won ? 'WIN' : 'LOSS',
    game_data: { winningNumber, winningColor, bet_type: bet },
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  return res.json({
    result: won ? 'WIN' : 'LOSS',
    winningNumber,
    winningColor,
    multiplier: mult,
    payout,
    newBalance: user.tc_balance,
  });
});

// GAME 3C: DOUBLE OR NOTHING
apiRouter.post('/games/double', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc, target } = req.body; // target: number from 1 to 99
  const wager = parseFloat(wager_tc);
  const targetNum = parseInt(target) || 50;

  if (!wager || wager <= 0) return res.status(400).json({ error: 'Invalid wager' });
  if (targetNum < 1 || targetNum > 99) return res.status(400).json({ error: 'Target must be between 1 and 99' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user || user.tc_balance < wager) return res.status(400).json({ error: 'Insufficient TC balance' });

  const roll = Math.floor(Math.random() * 100) + 1; // 1-100
  const naturalWin = roll <= targetNum;

  const won = determineGameWin(db, 'double', naturalWin);
  const mult = parseFloat((100 / targetNum).toFixed(4));
  const payout = won ? parseFloat((wager * mult).toFixed(4)) : 0;

  const balanceBefore = user.tc_balance;
  changeUserBalance(user, -wager + payout);
  user.games_played += 1;
  user.total_wagered += wager;
  updateUserStreak(user, won);
  if (won) user.total_won += (payout - wager);
  else user.total_lost += wager;

  db.game_sessions.unshift({
    id: `gm_db_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    game: 'Double or Nothing',
    wager_tc: wager,
    multiplier: won ? mult : 0,
    payout_tc: payout,
    result: won ? 'WIN' : 'LOSS',
    game_data: { roll, target: targetNum },
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  return res.json({
    result: won ? 'WIN' : 'LOSS',
    roll,
    multiplier: mult,
    payout,
    newBalance: user.tc_balance,
  });
});

// GAME 5: JACKPOT (Shared-Pot Raffle Engine Endpoints)
apiRouter.get('/games/jackpot/state', (req, res) => {
  return res.json(jackpotEngine.getStatus());
});

apiRouter.post('/games/jackpot/enter', authenticateToken, async (req: AuthRequest, res: Response) => {
  const { amount } = req.body;
  const numAmount = parseFloat(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Invalid entry amount' });
  }

  const result = await jackpotEngine.enterRound(req.user!.id, req.user!.username, numAmount);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ success: true, round: result.round });
});

// Admin Jackpot Endpoints
apiRouter.get('/admin/jackpot/config', authenticateToken, requireRole('admin'), (req: AuthRequest, res: Response) => {
  return res.json(jackpotEngine.getConfig());
});

apiRouter.post('/admin/jackpot/config', authenticateToken, requireRole('admin'), (req: AuthRequest, res: Response) => {
  const { minEntry, maxEntry, roundDurationSeconds, maxPlayers, enabled, maintenanceMode, houseFeePercent, testMode, reason } = req.body;
  const oldConfig = jackpotEngine.getConfig();
  
  jackpotEngine.updateConfig({
    minEntry: minEntry !== undefined ? Number(minEntry) : oldConfig.minEntry,
    maxEntry: maxEntry !== undefined ? Number(maxEntry) : oldConfig.maxEntry,
    roundDurationSeconds: roundDurationSeconds !== undefined ? Number(roundDurationSeconds) : oldConfig.roundDurationSeconds,
    maxPlayers: maxPlayers !== undefined ? Number(maxPlayers) : oldConfig.maxPlayers,
    enabled: enabled !== undefined ? Boolean(enabled) : oldConfig.enabled,
    maintenanceMode: maintenanceMode !== undefined ? Boolean(maintenanceMode) : oldConfig.maintenanceMode,
    houseFeePercent: houseFeePercent !== undefined ? Number(houseFeePercent) : oldConfig.houseFeePercent,
    testMode: testMode !== undefined ? Boolean(testMode) : oldConfig.testMode
  });

  // Record Audit Log
  const db = loadDB();
  db.audit_logs.unshift({
    id: `audit_jp_${Date.now()}`,
    user_id: req.user!.id,
    username: req.user!.username,
    action: 'UPDATE_JACKPOT_CONFIG',
    details: `Updated jackpot configuration settings`,
    previous_value: JSON.stringify(oldConfig),
    new_value: JSON.stringify(jackpotEngine.getConfig()),
    reason: reason || 'Admin configuration update',
    created_at: new Date().toISOString()
  });
  saveDB(db);

  return res.json({ success: true, config: jackpotEngine.getConfig() });
});

apiRouter.post('/admin/jackpot/test-draw', authenticateToken, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  await jackpotEngine.lockAndDrawRound();
  return res.json({ success: true, message: 'Test draw triggered' });
});
apiRouter.get('/games/crash/state', (req, res) => {
  return res.json(crashEngine.getStatus());
});

apiRouter.post('/games/crash/bet', authenticateToken, (req: AuthRequest, res: Response) => {
  const { amount, autoCashout } = req.body;
  const result = crashEngine.placeBet(req.user!.id, req.user!.username, amount, autoCashout);
  if (result.error) {
    return res.status(400).json({ error: result.error, isQueued: result.isQueued });
  }
  return res.json({ success: true, isQueued: result.isQueued });
});

apiRouter.post('/games/crash/cashout', authenticateToken, (req: AuthRequest, res: Response) => {
  const result = crashEngine.cashout(req.user!.id);
  if (result.error) {
    return res.status(400).json({ error: result.error, isQueued: result.isQueued, notRunning: result.notRunning });
  }
  return res.json({ success: true, payout: result.payout, multiplier: result.multiplier });
});

// Single-player instant crash endpoint (legacy fallback)
apiRouter.post('/games/crash', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc, cashout_at } = req.body; // cashout_at e.g. 1.85
  const wager = parseFloat(wager_tc);
  const targetMultiplier = parseFloat(cashout_at) || 1.5;

  if (!wager || wager <= 0) return res.status(400).json({ error: 'Invalid wager' });
  if (targetMultiplier < 1.01) return res.status(400).json({ error: 'Min target multiplier is 1.01x' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user || user.tc_balance < wager) return res.status(400).json({ error: 'Insufficient TC balance' });

  // Generate crash point server-side: 1.00x to ~20.00x
  const naturalCrash = parseFloat((1.00 + Math.random() * Math.random() * 15.0).toFixed(2));
  const naturalWin = targetMultiplier <= naturalCrash;
  const won = determineGameWin(db, 'crash', naturalWin);
  const crashPoint = won ? Math.max(targetMultiplier + 0.1, naturalCrash) : Math.min(targetMultiplier - 0.05, naturalCrash);
  const payout = won ? parseFloat((wager * targetMultiplier).toFixed(4)) : 0;

  const balanceBefore = user.tc_balance;
  user.tc_balance = parseFloat((user.tc_balance - wager + payout).toFixed(4));
  user.games_played += 1;
  user.total_wagered += wager;
  updateUserStreak(user, won);
  if (won) user.total_won += (payout - wager);
  else user.total_lost += wager;

  db.game_sessions.unshift({
    id: `gm_cr_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    game: 'Crash',
    wager_tc: wager,
    multiplier: won ? targetMultiplier : 0,
    payout_tc: payout,
    result: won ? 'WIN' : 'LOSS',
    game_data: { crashPoint, cashoutAt: targetMultiplier },
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  return res.json({
    result: won ? 'WIN' : 'LOSS',
    crashPoint,
    cashoutAt: targetMultiplier,
    payout,
    newBalance: user.tc_balance,
  });
});

// GAME 5: TOTEM MINES (Server-Authoritative, Fair Randomness, Stateful Engine)

// Helper: Calculate exact Mines multiplier with house edge
function calculateMinesMultiplier(mines: number, revealedCount: number, houseEdgePercent: number = 3): number {
  if (revealedCount <= 0) return 1.0;
  let mult = 1.0;
  for (let i = 0; i < revealedCount; i++) {
    const totalRemaining = 25 - i;
    const safeRemaining = 25 - mines - i;
    if (safeRemaining <= 0) break;
    mult *= totalRemaining / safeRemaining;
  }
  const houseEdge = (houseEdgePercent || 3) / 100;
  const withEdge = mult * (1 - houseEdge);
  return Math.max(1.01, parseFloat(withEdge.toFixed(2)));
}

// Helper: Generate secure mine locations server-side using crypto
function generateSecureMines(minesCount: number): number[] {
  const positions: number[] = [];
  while (positions.length < minesCount) {
    const r = crypto.randomInt(0, 25);
    if (!positions.includes(r)) {
      positions.push(r);
    }
  }
  return positions;
}

// 1. Get Active Mines Game (Resumption on refresh)
apiRouter.get('/games/mines/active', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const session = db.active_mines_sessions[req.user!.id];
  if (!session || !session.is_active) {
    return res.json({ hasActiveGame: false });
  }

  const houseEdge = db.game_settings.house_edge_percent || 3;
 
 

  const currentMult = calculateMinesMultiplier(session.mines, session.revealed_tiles.length, houseEdge);
  const nextMult = calculateMinesMultiplier(session.mines, session.revealed_tiles.length + 1, houseEdge);

  return res.json({
    hasActiveGame: true,
    game: {
      id: session.id || `TM-${session.user_id.slice(-4)}`,
      wager: session.wager,
      mines: session.mines,
      revealed_tiles: session.revealed_tiles,
      currentMultiplier: currentMult,
      nextMultiplier: nextMult,
      potentialPayout: parseFloat((session.wager * currentMult).toFixed(2)),
      start_time: session.start_time,
      is_test_mode: Boolean(session.is_test_mode),
    }
  });
});

// 2. Start Mines Game
apiRouter.post('/games/mines/start', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc, mine_count, is_test_mode } = req.body;
  const wager = parseFloat(wager_tc);
  const mines = parseInt(mine_count, 10);

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const isTest = Boolean(is_test_mode && (user.role === 'admin' || user.role === 'owner'));

  // Admin Game Settings Check
  if (!isTest) {
    if (db.game_settings.maintenance_mode && user.role !== 'admin' && user.role !== 'owner') {
      return res.status(403).json({ error: 'Totem Mines is currently under maintenance.' });
    }
    if (db.game_settings.mines_enabled === false && user.role !== 'admin' && user.role !== 'owner') {
      return res.status(403).json({ error: 'Totem Mines is temporarily disabled by admin.' });
    }
  }

  const validMineCounts = [1, 2, 3, 5, 7, 10, 15, 20, 24];
  if (!validMineCounts.includes(mines) && (mines < 1 || mines > 24)) {
    return res.status(400).json({ error: 'Invalid mine count selected' });
  }

  const minBet = db.game_settings.min_bet || 0.1;
  const maxBet = db.game_settings.max_bet || 10000;

  if (isNaN(wager) || wager < minBet) {
    return res.status(400).json({ error: `Minimum bet is ${minBet} TC` });
  }
  if (wager > maxBet) {
    return res.status(400).json({ error: `Maximum bet is ${maxBet} TC` });
  }

  if (!isTest && user.tc_balance < wager) {
    return res.status(400).json({ error: 'Insufficient TC balance' });
  }

  // Check existing active session
  const existing = db.active_mines_sessions[user.id];
  if (existing && existing.is_active) {
    return res.status(400).json({ error: 'You already have an active game in progress! Cash out or finish it first.' });
  }

  // Deduct wager if real mode
  if (!isTest) {
    changeUserBalance(user, -wager);
    user.total_wagered = (user.total_wagered || 0) + wager;
    user.games_played = (user.games_played || 0) + 1;
  }

  // Generate cryptographically secure mine positions
  const mineLocations = generateSecureMines(mines);
  const roundId = `TM-${Math.floor(10000 + Math.random() * 90000)}`;

  const session = {
    id: roundId,
    user_id: user.id,
    wager,
    mines,
    mine_locations: mineLocations,
    revealed_tiles: [],
    is_active: true,
    is_test_mode: isTest,
    start_time: new Date().toISOString()
  };

  db.active_mines_sessions[user.id] = session;
  saveDB(db);

  const houseEdge = db.game_settings.house_edge_percent || 3;
 
 

  const nextMult = calculateMinesMultiplier(mines, 1, houseEdge);

  return res.json({
    success: true,
    gameId: roundId,
    wager,
    mines,
    currentMultiplier: 1.0,
    nextMultiplier: nextMult,
    newBalance: user.tc_balance,
    is_test_mode: isTest,
  });
});

// 3. Reveal Mines Tile
apiRouter.post('/games/mines/reveal', authenticateToken, (req: AuthRequest, res: Response) => {
  const { tile_index } = req.body;
  const idx = parseInt(tile_index, 10);
  if (isNaN(idx) || idx < 0 || idx > 24) {
    return res.status(400).json({ error: 'Invalid tile index (must be 0-24)' });
  }

  const db = loadDB();
  const session = db.active_mines_sessions[req.user!.id];
  if (!session || !session.is_active) {
    return res.status(400).json({ error: 'No active Totem Mines session found.' });
  }
  if (session.revealed_tiles.includes(idx)) {
    return res.status(400).json({ error: 'Tile has already been revealed' });
  }

  const user = db.users.find((u) => u.id === session.user_id);
  const houseEdge = db.game_settings.house_edge_percent || 3;
 
 

  const isMine = session.mine_locations.includes(idx);
  let actualIsMine = isMine;
  if (actualIsMine && db.system_state?.god_mode) {
    // Move the mine to an unrevealed, non-clicked spot
    const availableSpots = Array.from({length: 25}, (_, i) => i).filter(i => i !== idx && !session.revealed_tiles.includes(i) && !session.mine_locations.includes(i));
    if (availableSpots.length > 0) {
      session.mine_locations = session.mine_locations.filter(m => m !== idx);
      session.mine_locations.push(availableSpots[0]);
      actualIsMine = false;
    }
  }


  session.revealed_tiles.push(idx);

  // MINE HIT -> EXPLOSION / LOSS
  if (actualIsMine) {
    session.is_active = false;

    if (!session.is_test_mode && user) {
      user.total_lost = (user.total_lost || 0) + session.wager;
      user.current_streak = 0;

      db.game_sessions.unshift({
        id: `gm_mn_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        user_id: session.user_id,
        username: user.username,
        game: 'Mines',
        wager_tc: session.wager,
        multiplier: 0,
        payout_tc: 0,
        result: 'LOSS',
        game_data: {
          round_id: session.id,
          mines: session.mines,
          safe_revealed: session.revealed_tiles.length - 1,
          revealed: session.revealed_tiles,
          mine_locations: session.mine_locations,
          exploded_at: idx
        },
        created_at: new Date().toISOString()
      });
    }

    saveDB(db);

    return res.json({
      result: 'LOSS',
      explodedIndex: idx,
      mine_locations: session.mine_locations,
      revealed_tiles: session.revealed_tiles,
      newBalance: user?.tc_balance || 0,
      roundId: session.id
    });
  }

  // SAFE TILE
  const safeCount = session.revealed_tiles.length;
  const maxSafeTiles = 25 - session.mines;
  const currentMultiplier = calculateMinesMultiplier(session.mines, safeCount, houseEdge);
  const nextMultiplier = calculateMinesMultiplier(session.mines, safeCount + 1, houseEdge);
  let potentialPayout = parseFloat((session.wager * currentMultiplier).toFixed(2));

  if (db.game_settings.max_payout && potentialPayout > db.game_settings.max_payout) {
    potentialPayout = db.game_settings.max_payout;
  }

  // ALL SAFE TILES REVEALED -> AUTOMATIC CASHOUT & MAX WIN!
  if (safeCount >= maxSafeTiles) {
    session.is_active = false;

    if (!session.is_test_mode && user) {
      changeUserBalance(user, potentialPayout);
      user.total_won = (user.total_won || 0) + potentialPayout;
      updateUserStreak(user, true);

      db.game_sessions.unshift({
        id: `gm_mn_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        user_id: session.user_id,
        username: user.username,
        game: 'Mines',
        wager_tc: session.wager,
        multiplier: currentMultiplier,
        payout_tc: potentialPayout,
        result: 'WIN',
        game_data: {
          round_id: session.id,
          mines: session.mines,
          safe_revealed: safeCount,
          revealed: session.revealed_tiles,
          mine_locations: session.mine_locations,
          cleared_all: true
        },
        created_at: new Date().toISOString()
      });
    }

    saveDB(db);

    return res.json({
      result: 'AUTO_CASHOUT',
      currentMultiplier,
      payout: potentialPayout,
      mine_locations: session.mine_locations,
      revealed_tiles: session.revealed_tiles,
      newBalance: user?.tc_balance || 0,
      roundId: session.id,
      clearedAll: true
    });
  }

  saveDB(db);

  return res.json({
    result: 'SAFE',
    currentMultiplier,
    nextMultiplier,
    potentialPayout,
    revealed_tiles: session.revealed_tiles,
    safeCount,
    roundId: session.id
  });
});

// 4. Cash Out Mines Game
apiRouter.post('/games/mines/cashout', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const session = db.active_mines_sessions[req.user!.id];
  if (!session || !session.is_active) {
    return res.status(400).json({ error: 'No active Totem Mines session found' });
  }
  if (session.revealed_tiles.length === 0) {
    return res.status(400).json({ error: 'Reveal at least one safe tile before cashing out!' });
  }

  const user = db.users.find((u) => u.id === session.user_id);
  const houseEdge = db.game_settings.house_edge_percent || 3;
 
 

  const currentMultiplier = calculateMinesMultiplier(session.mines, session.revealed_tiles.length, houseEdge);
  let payout = parseFloat((session.wager * currentMultiplier).toFixed(2));

  if (db.game_settings.max_payout && payout > db.game_settings.max_payout) {
    payout = db.game_settings.max_payout;
  }

  session.is_active = false;

  if (!session.is_test_mode && user) {
    changeUserBalance(user, payout);
    user.total_won = (user.total_won || 0) + payout;
    updateUserStreak(user, true);

    db.game_sessions.unshift({
      id: `gm_mn_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      user_id: session.user_id,
      username: user.username,
      game: 'Mines',
      wager_tc: session.wager,
      multiplier: currentMultiplier,
      payout_tc: payout,
      result: 'WIN',
      game_data: {
        round_id: session.id,
        mines: session.mines,
        safe_revealed: session.revealed_tiles.length,
        revealed: session.revealed_tiles,
        mine_locations: session.mine_locations
      },
      created_at: new Date().toISOString()
    });
  }

  saveDB(db);

  return res.json({
    result: 'WIN',
    payout,
    multiplier: currentMultiplier,
    mine_locations: session.mine_locations,
    revealed_tiles: session.revealed_tiles,
    newBalance: user?.tc_balance || 0,
    roundId: session.id
  });
});

// 5. Get Recent Totem Mines Game History
apiRouter.get('/games/mines/history', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const minesHistory = db.game_sessions
    .filter((g) => g.game === 'Mines')
    .slice(0, 30)
    .map((g) => ({
      id: g.id,
      round_id: g.game_data?.round_id || `#TM-${g.id.slice(-5)}`,
      user_id: g.user_id,
      username: g.username,
      wager_tc: g.wager_tc,
      mines: g.game_data?.mines || 3,
      safe_revealed: g.game_data?.safe_revealed || (g.game_data?.revealed?.length ? (g.result === 'LOSS' ? g.game_data.revealed.length - 1 : g.game_data.revealed.length) : 0),
      multiplier: g.multiplier,
      payout_tc: g.payout_tc,
      result: g.result,
      created_at: g.created_at,
    }));

  return res.json({ history: minesHistory });
});

// 6. Get Totem Mines Player & Global Stats
apiRouter.get('/games/mines/stats', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const userMinesGames = db.game_sessions.filter((g) => g.game === 'Mines' && g.user_id === req.user!.id);
  const allMinesGames = db.game_sessions.filter((g) => g.game === 'Mines');

  const gamesPlayed = userMinesGames.length;
  const gamesWon = userMinesGames.filter((g) => g.result === 'WIN').length;
  const gamesLost = userMinesGames.filter((g) => g.result === 'LOSS').length;
  const totalWagered = userMinesGames.reduce((acc, g) => acc + g.wager_tc, 0);
  const totalWon = userMinesGames.reduce((acc, g) => acc + g.payout_tc, 0);
  const netProfit = totalWon - totalWagered;

  let largestWin = 0;
  let highestMultiplier = 0;
  const mineCountFrequency: Record<number, number> = {};

  userMinesGames.forEach((g) => {
    if (g.payout_tc > largestWin) largestWin = g.payout_tc;
    if (g.multiplier > highestMultiplier) highestMultiplier = g.multiplier;
    const m = g.game_data?.mines || 3;
    mineCountFrequency[m] = (mineCountFrequency[m] || 0) + 1;
  });

  let favoriteMineCount = 3;
  let maxFreq = 0;
  Object.entries(mineCountFrequency).forEach(([m, count]) => {
    if (count > maxFreq) {
      maxFreq = count;
      favoriteMineCount = parseInt(m, 10);
    }
  });

  return res.json({
    userStats: {
      gamesPlayed,
      gamesWon,
      gamesLost,
      winRate: gamesPlayed > 0 ? parseFloat(((gamesWon / gamesPlayed) * 100).toFixed(1)) : 0,
      totalWagered: parseFloat(totalWagered.toFixed(2)),
      totalWon: parseFloat(totalWon.toFixed(2)),
      netProfit: parseFloat(netProfit.toFixed(2)),
      largestWin: parseFloat(largestWin.toFixed(2)),
      highestMultiplier: parseFloat(highestMultiplier.toFixed(2)),
      favoriteMineCount,
    },
    globalStats: {
      totalGames: allMinesGames.length,
      totalWagered: parseFloat(allMinesGames.reduce((acc, g) => acc + g.wager_tc, 0).toFixed(2)),
      biggestWin: parseFloat(Math.max(0, ...allMinesGames.map((g) => g.payout_tc)).toFixed(2)),
      highestMultiplier: parseFloat(Math.max(0, ...allMinesGames.map((g) => g.multiplier)).toFixed(2)),
    }
  });
});

// 7. Multiplier Ladder Preview Endpoint
apiRouter.get('/games/mines/multipliers', (req, res) => {
  const mines = parseInt(req.query.mines as string, 10) || 3;
  const db = loadDB();
  const houseEdge = db.game_settings.house_edge_percent || 3;
 
 

  const maxSteps = 25 - Math.max(1, Math.min(24, mines));
  const steps: { step: number; multiplier: number }[] = [];

  for (let s = 1; s <= maxSteps; s++) {
    steps.push({
      step: s,
      multiplier: calculateMinesMultiplier(mines, s, houseEdge)
    });
  }

  return res.json({ mines, houseEdge, steps });
});

// 8. Dedicated Admin Mines Configuration
apiRouter.get('/admin/games/mines/config', authenticateToken, requirePermission('games.manage'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({
    enabled: db.game_settings.mines_enabled !== false,
    maintenance_mode: Boolean(db.game_settings.maintenance_mode),
    min_bet: db.game_settings.min_bet || 0.1,
    max_bet: db.game_settings.max_bet || 10000,
    max_payout: db.game_settings.max_payout || 50000,
    house_edge_percent: db.game_settings.house_edge_percent || 3,
    allowed_mine_counts: [1, 2, 3, 5, 7, 10, 15, 20, 24]
  });
});

apiRouter.post('/admin/games/mines/config', authenticateToken, requirePermission('games.manage'), (req: AuthRequest, res: Response) => {
  const { enabled, maintenance_mode, min_bet, max_bet, max_payout, house_edge_percent, reason } = req.body;

  if (!reason || reason.trim().length < 3) {
    return res.status(400).json({ error: 'A valid reason is required for admin configuration changes.' });
  }

  const db = loadDB();
  if (enabled !== undefined) db.game_settings.mines_enabled = Boolean(enabled);
  if (maintenance_mode !== undefined) db.game_settings.maintenance_mode = Boolean(maintenance_mode);
  if (min_bet !== undefined) db.game_settings.min_bet = Math.max(0.01, parseFloat(min_bet));
  if (max_bet !== undefined) db.game_settings.max_bet = Math.max(1, parseFloat(max_bet));
  if (max_payout !== undefined) db.game_settings.max_payout = Math.max(10, parseFloat(max_payout));
  if (house_edge_percent !== undefined) db.game_settings.house_edge_percent = Math.min(20, Math.max(0.1, parseFloat(house_edge_percent)));

  saveDB(db);

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'ADMIN_MINES_CONFIG_UPDATED',
    `Updated Totem Mines settings: Enabled=${db.game_settings.mines_enabled}, Maintenance=${db.game_settings.maintenance_mode}, MinBet=${db.game_settings.min_bet}, MaxBet=${db.game_settings.max_bet}, HouseEdge=${db.game_settings.house_edge_percent}%`,
    undefined,
    undefined,
    reason
  );

  return res.json({
    message: 'Totem Mines global settings updated successfully!',
    config: {
      enabled: db.game_settings.mines_enabled,
      maintenance_mode: db.game_settings.maintenance_mode,
      min_bet: db.game_settings.min_bet,
      max_bet: db.game_settings.max_bet,
      max_payout: db.game_settings.max_payout,
      house_edge_percent: db.game_settings.house_edge_percent,
    }
  });
});

// GAME 6: BLACKJACK
const suits = ['♠', '♣', '♥', '♦'];
const values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function getCard() {
  const suit = suits[Math.floor(Math.random() * suits.length)];
  const value = values[Math.floor(Math.random() * values.length)];
  let rank = values.indexOf(value) + 1;
  if (rank > 10) rank = 10;
  if (value === 'A') rank = 11;
  return { suit, value, rank };
}

function calculateBJScore(hand: any[]) {
  let score = 0;
  let aces = 0;
  hand.forEach(card => {
    if (card.hidden) return;
    score += card.rank;
    if (card.value === 'A') aces += 1;
  });
  while (score > 21 && aces > 0) {
    score -= 10;
    aces -= 1;
  }
  return score;
}

apiRouter.post('/games/blackjack/deal', authenticateToken, (req: AuthRequest, res: Response) => {
  const { wager_tc } = req.body;
  const wager = parseFloat(wager_tc);

  if (!wager || wager <= 0) return res.status(400).json({ error: 'Invalid wager' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user || user.tc_balance < wager) return res.status(400).json({ error: 'Insufficient TC balance' });

  // Deduct wager
  changeUserBalance(user, -wager);
  user.total_wagered += wager;
  user.games_played += 1;

  let playerHand = [getCard(), getCard()];
  let dealerHand = [getCard(), { ...getCard(), hidden: true }];

  const playerScore = calculateBJScore(playerHand);
  const dealerScore = calculateBJScore([{ ...dealerHand[0] }, { ...dealerHand[1], hidden: false }]);
  const naturalWin = playerScore >= dealerScore;
  const won = determineGameWin(db, 'blackjack', naturalWin);

  if (!won && naturalWin) {
    dealerHand = [ { suit: '♠', value: '10', rank: 10 }, { suit: '♥', value: 'Q', rank: 10, hidden: true } ];
  } else if (won && !naturalWin) {
    playerHand = [ { suit: '♠', value: '10', rank: 10 }, { suit: '♥', value: 'Q', rank: 10 } ];
    dealerHand = [ { suit: '♠', value: '7', rank: 7 }, { suit: '♥', value: '10', rank: 10, hidden: true } ];
  }

  db.active_blackjack_sessions[user.id] = {
    user_id: user.id,
    wager,
    player_hand: playerHand,
    dealer_hand: dealerHand,
    is_active: true,
    start_time: new Date().toISOString()
  };

  saveDB(db);

  return res.json({
    success: true,
    playerHand,
    dealerHand,
    newBalance: user.tc_balance
  });
});

apiRouter.post('/games/blackjack/hit', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const session = db.active_blackjack_sessions[req.user!.id];
  if (!session || !session.is_active) return res.status(400).json({ error: 'No active session' });

  const newCard = getCard();
  session.player_hand.push(newCard);
  const score = calculateBJScore(session.player_hand);

  if (score > 21) {
    // BUST
    session.is_active = false;
    const user = db.users.find(u => u.id === session.user_id);
    if (user) {
      user.total_lost += session.wager;
      user.current_streak = 0;
    }

    // Reveal hidden card
    session.dealer_hand = session.dealer_hand.map(c => ({ ...c, hidden: false }));

    db.game_sessions.unshift({
      id: `gm_bj_${Date.now()}`,
      user_id: session.user_id,
      username: user?.username || 'Unknown',
      game: 'Blackjack' as any,
      wager_tc: session.wager,
      multiplier: 0,
      payout_tc: 0,
      result: 'LOSS',
      game_data: { player_hand: session.player_hand, dealer_hand: session.dealer_hand },
      created_at: new Date().toISOString()
    });

    saveDB(db);
    return res.json({ playerHand: session.player_hand, dealerHand: session.dealer_hand, state: 'ENDED', result: 'LOSS', message: 'BUSTED!' });
  }

  saveDB(db);
  return res.json({ playerHand: session.player_hand, state: 'PLAYING' });
});

apiRouter.post('/games/blackjack/stand', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const session = db.active_blackjack_sessions[req.user!.id];
  if (!session || !session.is_active) return res.status(400).json({ error: 'No active session' });

  session.is_active = false;
  // Reveal hidden card
  session.dealer_hand = session.dealer_hand.map(c => ({ ...c, hidden: false }));

  // Dealer turn
  let dealerScore = calculateBJScore(session.dealer_hand);
  while (dealerScore < 17) {
    session.dealer_hand.push(getCard());
    dealerScore = calculateBJScore(session.dealer_hand);
  }

  const playerScore = calculateBJScore(session.player_hand);
  let result: 'WIN' | 'LOSS' | 'PUSH' = 'LOSS';
  let multiplier = 0;
  let message = 'DEALER WINS';

  if (dealerScore > 21 || playerScore > dealerScore) {
    result = 'WIN';
    multiplier = 2.0;
    message = 'YOU WIN!';
  } else if (playerScore === dealerScore) {
    result = 'PUSH';
    multiplier = 1.0;
    message = 'PUSH';
  }

  const payout = session.wager * multiplier;
  const user = db.users.find(u => u.id === session.user_id);
  if (user) {
    if (payout > 0) {
      changeUserBalance(user, payout);
    }
    if (result === 'WIN') {
      user.total_won += (payout - session.wager);
      user.current_streak += 1;
      if (user.current_streak > user.max_streak) user.max_streak = user.current_streak;
    } else if (result === 'LOSS') {
      user.total_lost += session.wager;
      user.current_streak = 0;
    }
  }

  db.game_sessions.unshift({
    id: `gm_bj_${Date.now()}`,
    user_id: session.user_id,
    username: user?.username || 'Unknown',
    game: 'Blackjack' as any,
    wager_tc: session.wager,
    multiplier,
    payout_tc: payout,
    result: result === 'PUSH' ? 'LOSS' : result, // Simplified for history
    game_data: { player_hand: session.player_hand, dealer_hand: session.dealer_hand },
    created_at: new Date().toISOString()
  });

  saveDB(db);
  return res.json({ playerHand: session.player_hand, dealerHand: session.dealer_hand, state: 'ENDED', result, message, payout });
});

// ==========================================
// 5. REDEEM CODE ENDPOINT
// ==========================================
apiRouter.post('/redeem', authenticateToken, (req: AuthRequest, res: Response) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Redeem code is required' });

  const db = loadDB();
  const cleanCode = code.trim().toUpperCase();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Special case: DAILY_BONUS
  if (cleanCode === 'DAILY_BONUS') {
    const DAILY_REWARDS = [0.5, 0.8, 1.0, 1.2, 1.5, 2.0, 3.5];
    const now = new Date();
    const lastClaim = user.last_daily_claim ? new Date(user.last_daily_claim) : null;
    
    const hasClaimed = lastClaim ? (now.toDateString() === lastClaim.toDateString()) : false;
    if (hasClaimed) {
      return res.status(400).json({ error: 'Daily reward already claimed today. Come back tomorrow!' });
    }

    let streak = user.daily_streak || 0;
    if (lastClaim) {
      const diffMs = now.getTime() - lastClaim.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);
      if (diffHours > 48) {
        streak = 0; // Streak broken, reset
      }
    } else {
      streak = 0;
    }

    const currentDayIdx = streak % 7;
    const rewardTC = DAILY_REWARDS[currentDayIdx];

    const balanceBefore = user.tc_balance;
    changeUserBalance(user, rewardTC);

    user.last_daily_claim = now.toISOString();
    user.daily_streak = streak + 1;

    db.transactions.unshift({
      id: `txn_daily_${Date.now()}`,
      user_id: user.id,
      username: user.username,
      type: 'DAILY_CLAIM' as any,
      amount_tc: rewardTC,
      amount_donut: 0,
      balance_before: balanceBefore,
      balance_after: user.tc_balance,
      description: `Claimed Daily Reward (Day ${currentDayIdx + 1}) for +${rewardTC} TC`,
      status: 'COMPLETED',
      created_at: now.toISOString(),
    });

    saveDB(db);

    sendDiscordLog('Daily Reward Claimed', `User **${user.username}** claimed Daily Reward (Day ${currentDayIdx + 1}) for **+${rewardTC} TC**.`, 0xa855f7);

    return res.json({
      message: `Daily reward claimed successfully! +${rewardTC} TC added to your balance.`,
      reward_tc: rewardTC,
      new_balance: user.tc_balance,
    });
  }

  const found = db.redeem_codes.find((c) => c.code.toUpperCase() === cleanCode && c.is_active);

  if (!found) {
    return res.status(400).json({ error: 'Invalid or expired redeem code' });
  }

  if (found.current_uses >= found.max_uses) {
    return res.status(400).json({ error: 'This code has reached its maximum usage limit' });
  }

  // Check if user already redeemed
  const alreadyUsed = db.redeem_usage.some((u) => u.code.toUpperCase() === cleanCode && u.user_id === user.id);
  if (alreadyUsed) {
    return res.status(400).json({ error: 'You have already redeemed this code' });
  }

  const balanceBefore = user.tc_balance;
  changeUserBalance(user, found.tc_reward);
  found.current_uses += 1;

  db.redeem_usage.push({
    id: `red_${Date.now()}`,
    code: found.code,
    user_id: user.id,
    username: user.username,
    tc_reward: found.tc_reward,
    redeemed_at: new Date().toISOString(),
  });

  db.transactions.unshift({
    id: `txn_red_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    type: 'REDEEM',
    amount_tc: found.tc_reward,
    amount_donut: 0,
    balance_before: balanceBefore,
    balance_after: user.tc_balance,
    description: `Redeemed promo code [${found.code}] for +${found.tc_reward} TC`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  sendDiscordLog('Redeem Code Claimed', `User **${user.username}** claimed code \`${found.code}\` for **+${found.tc_reward} TC**.`, 0xa855f7);

  return res.json({
    message: `Code redeemed successfully! +${found.tc_reward} TC added to your balance.`,
    reward_tc: found.tc_reward,
    new_balance: user.tc_balance,
  });
});

// ==========================================
// 6. CHAT & COMMANDS
// ==========================================
apiRouter.get('/chat', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const msgs = db.chat_messages
    .filter((m) => !m.is_deleted)
    .slice(-100) // Get last 100
    .map(m => {
      let reply_text = undefined;
      let reply_user = undefined;
      if (m.reply_to) {
        const original = db.chat_messages.find(x => x.id === m.reply_to);
        if (original) {
          reply_text = original.text;
          reply_user = original.username;
        }
      }
      return { ...m, reply_text, reply_user };
    });
  return res.json({ messages: msgs });
});

apiRouter.post('/chat', authenticateToken, (req: AuthRequest, res: Response) => {
  const { text, reply_to } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Message text cannot be empty' });

  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user!.id);

  if (!user) return res.status(401).json({ error: 'User not found' });
  if (user.muted_until && new Date(user.muted_until) > new Date()) {
    return res.status(403).json({ error: `You are muted until ${new Date(user.muted_until).toLocaleTimeString()}` });
  }

  const cleanText = text.trim();

  // Command handling e.g. /balance, /help
  if (cleanText.startsWith('/')) {
    const parts = cleanText.split(' ');
    const cmd = parts[0].toLowerCase();

    if (cmd === '/balance') {
      return res.json({
        system_reply: `Your current TotemCoin balance is ${user.tc_balance.toFixed(2)} TC (~${((user.tc_balance / db.market_settings.base_rate) * 1000000).toLocaleString()} Donut Cash).`,
      });
    }

    if (cmd === '/help') {
      return res.json({
        system_reply: 'TotemChat Commands: /balance, /market, /games, /me <action>. Staff: /mute, /unmute, /kick, /ban',
      });
    }

    if (cmd === '/market') {
      return res.json({
        system_reply: `Current Rate: 1,000,000 Donut Cash = ${db.market_settings.base_rate} TC.`,
      });
    }

    // Moderator commands
    if (['/mute', '/unmute', '/kick', '/ban', '/unban'].includes(cmd)) {
      if (user.role !== 'admin' && user.role !== 'owner' && user.role !== 'moderator') {
        return res.status(403).json({ error: 'Permission denied for staff command' });
      }

      const targetUsername = parts[1];
      const targetUser = db.users.find((u) => u.username.toLowerCase() === targetUsername?.toLowerCase());
      if (!targetUser) return res.status(404).json({ error: `User ${targetUsername} not found` });

      if (cmd === '/mute') {
        targetUser.muted_until = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 min
        saveDB(db);
        createAuditLog(user.id, user.username, 'CHAT_MUTE', `Muted ${targetUser.username} for 30 minutes`);
        return res.json({ system_reply: `Muted ${targetUser.username} for 30 minutes.` });
      }

      if (cmd === '/unmute') {
        targetUser.muted_until = null;
        saveDB(db);
        return res.json({ system_reply: `Unmuted ${targetUser.username}.` });
      }

      if (cmd === '/ban') {
        targetUser.is_banned = true;
        saveDB(db);
        createAuditLog(user.id, user.username, 'USER_BAN', `Banned user ${targetUser.username}`);
        sendDiscordLog('User Banned', `Staff **${user.username}** banned user **${targetUser.username}**.`, 0xef4444);
        return res.json({ system_reply: `Banned user ${targetUser.username}.` });
      }
    }
  }

  let badge = 'USER';
  if (user.role === 'owner') badge = 'OWNER';
  else if (user.role === 'admin') badge = 'ADMIN';
  else if (user.role === 'moderator') badge = 'MOD';

  const newMsg: ChatMessageDB = {
    id: `msg_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    text: cleanText,
    timestamp: new Date().toISOString(),
    badge,
    is_deleted: false,
    reply_to: reply_to || undefined
  };

  db.chat_messages.push(newMsg);
  if (db.chat_messages.length > 100) db.chat_messages.shift();
  saveDB(db);

  return res.json({ message: newMsg });
});

// ==========================================
// 7. LEADERBOARD & MARKET GRAPH
// ==========================================
apiRouter.get('/leaderboard', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const category = (req.query.category as string) || 'wagered';
  
  const sortedUsers = [...db.users]
    .filter((u) => !u.is_banned)
    .sort((a, b) => {
      if (category === 'wagered') return b.total_wagered - a.total_wagered;
      if (category === 'richest') return b.tc_balance - a.tc_balance;
      if (category === 'winners') return b.total_won - a.total_won;
      if (category === 'games') return b.games_played - a.games_played;
      if (category === 'streaks') return b.max_streak - a.max_streak;
      return b.total_wagered - a.total_wagered; // default
    })
    .slice(0, 50)
    .map((u, i) => ({
      rank: i + 1,
      username: u.username,
      minecraft_username: u.minecraft_username,
      balanceTC: u.tc_balance,
      totalWagered: category === 'winners' ? u.total_won : u.total_wagered,
      winRate: u.games_played > 0 ? Math.round((u.total_won / (u.total_won + u.total_lost || 1)) * 100) : 0,
      badges: [u.role.toUpperCase()],
      maxStreak: u.max_streak || 0,
    }));

  return res.json({ leaderboard: sortedUsers });
});

// Price Alerts Endpoints
apiRouter.get('/price-alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const alerts = db.price_alerts.filter(a => a.user_id === req.user!.id);
  return res.json({ alerts });
});

apiRouter.post('/price-alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const { target_rate, direction } = req.body;
  if (!target_rate || !['ABOVE', 'BELOW'].includes(direction)) {
    return res.status(400).json({ error: 'Invalid alert parameters' });
  }

  const db = loadDB();
  const newAlert = {
    id: `alert_${Date.now()}`,
    user_id: req.user!.id,
    target_rate: parseFloat(target_rate),
    direction: direction as 'ABOVE' | 'BELOW',
    is_active: true,
    created_at: new Date().toISOString()
  };

  db.price_alerts.push(newAlert);
  saveDB(db);

  return res.json({ message: 'Price alert created', alert: newAlert });
});

apiRouter.delete('/price-alerts/:id', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const idx = db.price_alerts.findIndex(a => a.id === id && a.user_id === req.user!.id);
  
  if (idx === -1) return res.status(404).json({ error: 'Alert not found' });
  
  db.price_alerts.splice(idx, 1);
  saveDB(db);
  
  return res.json({ message: 'Alert deleted' });
});

// Toggle Price Alert Active State
apiRouter.post('/price-alerts/:id/toggle', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const alert = (db.price_alerts || []).find(a => a.id === id && a.user_id === req.user!.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });

  alert.is_active = !alert.is_active;
  saveDB(db);
  return res.json({ message: `Alert ${alert.is_active ? 'enabled' : 'disabled'}`, alert });
});

// Test Trigger Alert Toast
apiRouter.post('/price-alerts/test-trigger', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const rate = db.market_settings?.base_rate || 0.9850;
  sendNotification(
    req.user!.id,
    '🔔 Price Threshold Alert (Test)',
    `TotemCoin market rate has hit target threshold! Live index: ${rate.toFixed(4)} TC per 1M Donut Cash.`,
    'alert'
  );
  return res.json({ message: 'Test alert notification dispatched to user toast & socket' });
});

// Quick Order Instant Buy / Sell
apiRouter.post('/market/quick-order', authenticateToken, (req: AuthRequest, res: Response) => {
  const { action, amount_donut, amount_tc } = req.body; // action: 'BUY' | 'SELL'
  if (!['BUY', 'SELL'].includes(action)) {
    return res.status(400).json({ error: 'Action must be BUY or SELL' });
  }

  const db = loadDB();
  const user = db.users.find(u => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const currentRate = db.market_settings?.base_rate || 0.9850;
  let finalTc = 0;
  let finalDonut = 0;

  if (action === 'BUY') {
    // User wants to buy TC with Donut Cash
    finalDonut = parseFloat(amount_donut) || (parseFloat(amount_tc) > 0 ? Math.round((parseFloat(amount_tc) / currentRate) * 1000000) : 0);
    if (finalDonut < 100000) {
      return res.status(400).json({ error: 'Minimum purchase amount is 100,000 Donut Cash' });
    }
    finalTc = parseFloat(((finalDonut / 1000000) * currentRate).toFixed(4));
    if (finalTc <= 0) {
      return res.status(400).json({ error: 'Calculated TC output too small' });
    }

    const prevBalance = user.tc_balance;
    changeUserBalance(user, finalTc);
    user.total_deposited = (user.total_deposited || 0) + finalDonut;

    // Record completed transaction
    const txn: TransactionDB = {
      id: `txn_qo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      user_id: user.id,
      username: user.username,
      type: 'DEPOSIT',
      amount_tc: finalTc,
      amount_donut: finalDonut,
      balance_before: prevBalance,
      balance_after: user.tc_balance,
      description: `⚡ Quick Market Buy: +${finalTc.toFixed(4)} TC (${finalDonut.toLocaleString()} Donut Cash @ ${currentRate.toFixed(4)} TC/M)`,
      status: 'COMPLETED',
      created_at: new Date().toISOString(),
    };
    db.transactions.unshift(txn);
    saveDB(db);

    createAuditLog(
      user.id,
      user.username,
      'QUICK_ORDER_BUY',
      `Executed Instant Market Buy: +${finalTc.toFixed(4)} TC for ${finalDonut.toLocaleString()} Donut Cash`
    );

    sendNotification(
      user.id,
      '⚡ Quick Order Filled!',
      `Instant Buy executed: Received +${finalTc.toFixed(4)} TC at rate ${currentRate.toFixed(4)} TC/M.`,
      'success'
    );

    return res.json({
      success: true,
      action: 'BUY',
      amount_tc: finalTc,
      amount_donut: finalDonut,
      rate: currentRate,
      new_balance: user.tc_balance,
      message: `Successfully bought ${finalTc.toFixed(4)} TC!`,
    });
  } else {
    // User wants to SELL TC for Donut Cash
    finalTc = parseFloat(amount_tc) || (parseFloat(amount_donut) > 0 ? parseFloat(((parseFloat(amount_donut) / 1000000) * currentRate).toFixed(4)) : 0);
    if (finalTc <= 0) {
      return res.status(400).json({ error: 'Please specify a valid TC amount to sell' });
    }

    if (user.tc_balance < finalTc) {
      return res.status(400).json({ error: `Insufficient TC balance. You have ${user.tc_balance.toFixed(2)} TC available.` });
    }

    finalDonut = Math.round((finalTc / currentRate) * 1000000);
    const prevBalance = user.tc_balance;
    changeUserBalance(user, -finalTc);
    user.total_withdrawn = (user.total_withdrawn || 0) + finalDonut;

    // Record completed transaction
    const txn: TransactionDB = {
      id: `txn_qo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      user_id: user.id,
      username: user.username,
      type: 'WITHDRAWAL',
      amount_tc: finalTc,
      amount_donut: finalDonut,
      balance_before: prevBalance,
      balance_after: user.tc_balance,
      description: `⚡ Quick Market Sell: -${finalTc.toFixed(4)} TC -> ~${finalDonut.toLocaleString()} Donut Cash (@ ${currentRate.toFixed(4)} TC/M)`,
      status: 'COMPLETED',
      created_at: new Date().toISOString(),
    };
    db.transactions.unshift(txn);
    saveDB(db);

    createAuditLog(
      user.id,
      user.username,
      'QUICK_ORDER_SELL',
      `Executed Instant Market Sell: -${finalTc.toFixed(4)} TC for ${finalDonut.toLocaleString()} Donut Cash`
    );

    sendNotification(
      user.id,
      '⚡ Quick Order Filled!',
      `Instant Sell executed: Sold ${finalTc.toFixed(4)} TC for ~${finalDonut.toLocaleString()} Donut Cash.`,
      'success'
    );

    return res.json({
      success: true,
      action: 'SELL',
      amount_tc: finalTc,
      amount_donut: finalDonut,
      rate: currentRate,
      new_balance: user.tc_balance,
      message: `Successfully sold ${finalTc.toFixed(4)} TC!`,
    });
  }
});

apiRouter.get('/market', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({
    settings: db.market_settings,
    history: db.market_history,
  });
});

// Notifications
apiRouter.get('/notifications', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const notifications = (db.notifications || []).filter(n => n.user_id === req.user!.id);
  // Sort by date desc
  notifications.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return res.json({ notifications });
});

apiRouter.post('/notifications/mark-read', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  if (db.notifications) {
    db.notifications.forEach(n => {
      if (n.user_id === req.user!.id) n.is_read = true;
    });
    saveDB(db);
  }
  return res.json({ success: true });
});

// ==========================================
// 8. ADMIN PANEL ENDPOINTS
// ==========================================

// Admin Dashboard Overview Stats
apiRouter.get('/admin/stats', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const totalUsers = db.users.length;
  const totalTCSupply = db.users.reduce((acc, u) => acc + u.tc_balance, 0);
  const pendingDeposits = db.deposits.filter((d) => d.status === 'PENDING').length;
  const pendingWithdrawals = db.withdrawals.filter((w) => w.status === 'PENDING').length;
  const totalDeposited = db.deposits.filter((d) => d.status === 'COMPLETED').reduce((acc, d) => acc + d.donut_amount, 0);
  const totalWithdrawn = db.withdrawals.filter((w) => w.status === 'COMPLETED').reduce((acc, w) => acc + w.tc_amount, 0);
  const gamesPlayed = db.game_sessions.length;

  return res.json({
    totalUsers,
    totalTCSupply: parseFloat(totalTCSupply.toFixed(2)),
    pendingDeposits,
    pendingWithdrawals,
    totalDepositedDonut: totalDeposited,
    totalWithdrawnTC: parseFloat(totalWithdrawn.toFixed(2)),
    gamesPlayed,
    currentRate: db.market_settings.base_rate,
  });
});

// Admin Deposits List
apiRouter.get('/admin/deposits', authenticateToken, requirePermission('deposits.view'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ deposits: db.deposits });
});

// Admin Approve Deposit
apiRouter.post('/admin/deposits/:id/approve', authenticateToken, requirePermission('deposits.approve'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const deposit = db.deposits.find((d) => d.id === id);

  if (!deposit) return res.status(404).json({ error: 'Deposit request not found' });
  if (deposit.status !== 'PENDING') return res.status(400).json({ error: 'Deposit is already processed' });

  const targetUser = db.users.find((u) => u.id === deposit.user_id);
  if (!targetUser) return res.status(404).json({ error: 'Target user account not found' });

  deposit.status = 'COMPLETED';
  deposit.processed_by = req.user!.username;
  deposit.processed_at = new Date().toISOString();

  const balanceBefore = targetUser.tc_balance;
  targetUser.tc_balance = parseFloat((targetUser.tc_balance + deposit.tc_amount).toFixed(4));
  targetUser.total_deposited += deposit.donut_amount;

  db.transactions.unshift({
    id: `txn_dep_app_${Date.now()}`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'DEPOSIT',
    amount_tc: deposit.tc_amount,
    amount_donut: deposit.donut_amount,
    balance_before: balanceBefore,
    balance_after: targetUser.tc_balance,
    description: `Approved deposit of ${deposit.donut_amount.toLocaleString()} Donut Cash (+${deposit.tc_amount} TC)`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  sendNotification(targetUser.id, 'Deposit Approved', `Your deposit of ${deposit.donut_amount.toLocaleString()} Donut Cash (${deposit.tc_amount} TC) has been approved!`, 'success');

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'DEPOSIT_APPROVED',
    `Approved deposit ${deposit.id} for user ${targetUser.username} (+${deposit.tc_amount} TC)`
  );

  sendDiscordLog(
    'Deposit Approved',
    `Admin **${req.user!.username}** approved deposit for **${targetUser.username}** (+**${deposit.tc_amount} TC**).`,
    0x22c55e
  );

  return res.json({ message: 'Deposit approved successfully!', deposit });
});

// Admin Reject Deposit
apiRouter.post('/admin/deposits/:id/reject', authenticateToken, requirePermission('deposits.reject'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { reason } = req.body;
  const db = loadDB();
  const deposit = db.deposits.find((d) => d.id === id);

  if (!deposit) return res.status(404).json({ error: 'Deposit request not found' });
  if (deposit.status !== 'PENDING') return res.status(400).json({ error: 'Deposit is already processed' });

  deposit.status = 'REJECTED';
  deposit.processed_by = req.user!.username;
  deposit.processed_at = new Date().toISOString();
  deposit.reject_reason = reason || 'Proof invalid or transfer not found in-game.';

  saveDB(db);

  sendNotification(deposit.user_id, 'Deposit Rejected', `Your deposit request for ${deposit.donut_amount.toLocaleString()} Donut Cash was rejected. Reason: ${deposit.reject_reason}`, 'alert');

  createAuditLog(req.user!.id, req.user!.username, 'DEPOSIT_REJECTED', `Rejected deposit ${deposit.id}`, undefined, undefined, reason);

  sendDiscordLog('Deposit Rejected', `Admin **${req.user!.username}** rejected deposit for **${deposit.username}**. Reason: ${deposit.reject_reason}`, 0xef4444);

  return res.json({ message: 'Deposit request rejected.', deposit });
});

// Admin Withdrawals List
apiRouter.get('/admin/withdrawals', authenticateToken, requirePermission('withdrawals.view'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ withdrawals: db.withdrawals });
});

// Admin Approve Withdrawal
apiRouter.post('/admin/withdrawals/:id/approve', authenticateToken, requirePermission('withdrawals.approve'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const wd = db.withdrawals.find((w) => w.id === id);

  if (!wd) return res.status(404).json({ error: 'Withdrawal request not found' });
  if (wd.status !== 'PENDING') return res.status(400).json({ error: 'Withdrawal is already processed' });

  const targetUser = db.users.find((u) => u.id === wd.user_id);
  wd.status = 'COMPLETED';
  wd.processed_by = req.user!.username;
  wd.processed_at = new Date().toISOString();

  if (targetUser) {
    targetUser.total_withdrawn += wd.tc_amount;
  }

  db.transactions.unshift({
    id: `txn_wd_app_${Date.now()}`,
    user_id: wd.user_id,
    username: wd.username,
    type: 'WITHDRAWAL',
    amount_tc: wd.tc_amount,
    amount_donut: wd.donut_amount,
    balance_before: targetUser ? targetUser.tc_balance + wd.tc_amount : 0,
    balance_after: targetUser ? targetUser.tc_balance : 0,
    description: `Approved withdrawal of ${wd.tc_amount} TC (${wd.donut_amount.toLocaleString()} Donut Cash paid in-game)`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  sendNotification(wd.user_id, 'Withdrawal Processed', `Your withdrawal of ${wd.tc_amount} TC (${wd.donut_amount.toLocaleString()} Donut Cash) has been paid in-game!`, 'success');

  createAuditLog(req.user!.id, req.user!.username, 'WITHDRAWAL_APPROVED', `Approved withdrawal ${wd.id} for ${wd.username}`);

  sendDiscordLog('Withdrawal Approved', `Admin **${req.user!.username}** approved withdrawal of **${wd.tc_amount} TC** for **${wd.username}**.`, 0x22c55e);

  return res.json({ message: 'Withdrawal marked completed and paid.', withdrawal: wd });
});

// Admin Reject Withdrawal
apiRouter.post('/admin/withdrawals/:id/reject', authenticateToken, requirePermission('withdrawals.reject'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { reason } = req.body;
  const db = loadDB();
  const wd = db.withdrawals.find((w) => w.id === id);

  if (!wd) return res.status(404).json({ error: 'Withdrawal request not found' });
  if (wd.status !== 'PENDING') return res.status(400).json({ error: 'Withdrawal is already processed' });

  wd.status = 'REJECTED';
  wd.processed_by = req.user!.username;
  wd.processed_at = new Date().toISOString();
  wd.reject_reason = reason || 'Verification failed.';

  // Refund locked TC back to user
  const targetUser = db.users.find((u) => u.id === wd.user_id);
  if (targetUser) {
    targetUser.tc_balance = parseFloat((targetUser.tc_balance + wd.tc_amount).toFixed(4));
  }

  saveDB(db);

  sendNotification(wd.user_id, 'Withdrawal Rejected', `Your withdrawal of ${wd.tc_amount} TC was rejected. TC refunded. Reason: ${wd.reject_reason}`, 'warning');

  createAuditLog(req.user!.id, req.user!.username, 'WITHDRAWAL_REJECTED', `Rejected withdrawal ${wd.id}, refunded ${wd.tc_amount} TC to ${wd.username}`);

  sendDiscordLog('Withdrawal Rejected', `Admin **${req.user!.username}** rejected withdrawal for **${wd.username}** (${wd.tc_amount} TC refunded).`, 0xef4444);

  return res.json({ message: 'Withdrawal rejected and TC refunded.', withdrawal: wd });
});

// Admin Change Base Conversion Rate
apiRouter.post('/admin/rate', authenticateToken, requirePermission('market.manage'), (req: AuthRequest, res: Response) => {
  const { new_base_rate } = req.body;
  const val = parseFloat(new_base_rate);

  if (!val || val <= 0) return res.status(400).json({ error: 'Invalid conversion rate' });

  const db = loadDB();
  const oldRate = db.market_settings.base_rate;
  db.market_settings.base_rate = val;
  db.market_settings.current_rate = val;
  db.market_settings.last_updated = new Date().toISOString();

  db.market_history.push({
    timestamp: new Date().toISOString(),
    rate: val,
  });

  saveDB(db);

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'RATE_CHANGED',
    `Updated DonutSMP exchange rate from ${oldRate} to ${val}`,
    oldRate.toString(),
    val.toString()
  );

  sendDiscordLog(
    'Exchange Rate Change',
    `Admin **${req.user!.username}** updated the base exchange rate: **1M Donut Cash = ${val} TC** (was ${oldRate} TC).`,
    0x3b82f6
  );

  return res.json({ message: `Base exchange rate updated to 1M Donut Cash = ${val} TC`, new_rate: val });
});

// Admin Market Shock Control (Crash, Surge, Increase, Decrease)
apiRouter.post('/admin/market-control', authenticateToken, requirePermission('market.manage'), (req: AuthRequest, res: Response) => {
  const { action } = req.body; // 'CRASH' | 'SURGE' | 'INCREASE' | 'DECREASE'
  const db = loadDB();
  const oldRate = db.market_settings.base_rate;
  let newRate = oldRate;
  let eventText = '';
  let color = 0x3b82f6;

  if (action === 'CRASH') {
    newRate = parseFloat((oldRate * 0.65).toFixed(4)); // -35% crash
    eventText = `📉 MARKET CRASH TRIGGERED BY ADMIN ${req.user!.username}! Exchange rate dropped to 1M Donut Cash = ${newRate} TC (-35%).`;
    color = 0xef4444; // Red
  } else if (action === 'SURGE') {
    newRate = parseFloat((oldRate * 1.40).toFixed(4)); // +40% surge
    eventText = `📈 MARKET SURGE TRIGGERED BY ADMIN ${req.user!.username}! Exchange rate spiked to 1M Donut Cash = ${newRate} TC (+40%).`;
    color = 0x22c55e; // Green
  } else if (action === 'INCREASE') {
    newRate = parseFloat((oldRate * 1.10).toFixed(4)); // +10%
    eventText = `📊 Market rate increased by Admin ${req.user!.username} to 1M Donut Cash = ${newRate} TC (+10%).`;
    color = 0x3b82f6;
  } else if (action === 'DECREASE') {
    newRate = parseFloat((oldRate * 0.90).toFixed(4)); // -10%
    eventText = `📊 Market rate decreased by Admin ${req.user!.username} to 1M Donut Cash = ${newRate} TC (-10%).`;
    color = 0xf59e0b;
  } else {
    return res.status(400).json({ error: 'Invalid market action' });
  }

  db.market_settings.base_rate = newRate;
  db.market_settings.current_rate = newRate;
  db.market_settings.last_updated = new Date().toISOString();
  db.market_history.push({ timestamp: new Date().toISOString(), rate: newRate });

  // Post in chat - REMOVED per user request

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, `MARKET_SHOCK_${action}`, eventText, oldRate.toString(), newRate.toString());

  sendDiscordLog(`Market Action: ${action}`, eventText, color, [
    { name: 'Previous Rate', value: `1M Donut = ${oldRate} TC`, inline: true },
    { name: 'New Rate', value: `1M Donut = ${newRate} TC`, inline: true },
    { name: 'Executed By', value: req.user!.username, inline: true },
  ]);

  return res.json({ message: `Market action [${action}] executed successfully! Rate is now ${newRate} TC`, new_rate: newRate });
});

// Admin Win Probability Control
apiRouter.post('/admin/win-probability', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { win_probabilities } = req.body;
  
  if (!win_probabilities || typeof win_probabilities !== 'object') {
    return res.status(400).json({ error: 'win_probabilities object is required' });
  }

  const db = loadDB();
  db.game_settings.win_probabilities = db.game_settings.win_probabilities || { roulette: 50, crash: 50, mines: 50, blackjack: 50 };
  
  for (const game of ['roulette', 'crash', 'mines', 'blackjack']) {
    if (win_probabilities[game] !== undefined) {
      const prob = parseInt(win_probabilities[game], 10);
      if (!isNaN(prob) && prob >= 0 && prob <= 100) {
        db.game_settings.win_probabilities[game] = prob;
      }
    }
  }
  
  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'WIN_PROBABILITIES_UPDATED', `Updated per-game win probabilities`);

  sendDiscordLog(
    'Game Probabilities Updated',
    `Admin **${req.user!.username}** updated game win probabilities: Roulette=${db.game_settings.win_probabilities.roulette}%, Crash=${db.game_settings.win_probabilities.crash}%, Mines=${db.game_settings.win_probabilities.mines}%, Blackjack=${db.game_settings.win_probabilities.blackjack}%`,
    0x3b82f6
  );

  return res.json({ message: `Game win probabilities updated successfully!`, win_probabilities: db.game_settings.win_probabilities });
});

// Admin Users List & Search
apiRouter.get('/admin/users', authenticateToken, requirePermission('users.view'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const safeUsers = db.users.map(({ password_hash, ...u }) => u);
  return res.json({ users: safeUsers });
});

// Admin Adjust User Balance (REQUIRED REASON)
apiRouter.post('/admin/users/:id/adjust-balance', authenticateToken, requirePermission('users.manage'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { new_balance, amount, mode, reason } = req.body;

  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'An explicit reason is required for balance adjustments' });
  }

  const db = loadDB();
  const cleanId = id.toString().trim().toLowerCase();
  const targetUser = db.users.find(
    (u) =>
      u.id.toLowerCase() === cleanId ||
      u.username.toLowerCase() === cleanId ||
      (u.minecraft_username && u.minecraft_username.toLowerCase() === cleanId)
  );
  if (!targetUser) return res.status(404).json({ error: 'User account not found' });

  const oldBal = Number(targetUser.tc_balance) || 0;
  let numVal: number;

  if (mode === 'ADD') {
    const addAmt = parseFloat(amount ?? new_balance);
    if (isNaN(addAmt) || addAmt <= 0) return res.status(400).json({ error: 'Invalid credit amount to add' });
    numVal = oldBal + addAmt;
  } else if (mode === 'SUBTRACT') {
    const subAmt = parseFloat(amount ?? new_balance);
    if (isNaN(subAmt) || subAmt <= 0) return res.status(400).json({ error: 'Invalid debit amount to subtract' });
    numVal = Math.max(0, oldBal - subAmt);
  } else {
    numVal = parseFloat(new_balance);
    if (isNaN(numVal) || numVal < 0) {
      return res.status(400).json({ error: 'Invalid new balance amount' });
    }
  }

  targetUser.tc_balance = parseFloat(numVal.toFixed(4));

  db.transactions.unshift({
    id: `txn_adj_${Date.now()}`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'ADMIN_ADJUST',
    amount_tc: parseFloat((numVal - oldBal).toFixed(4)),
    amount_donut: 0,
    balance_before: oldBal,
    balance_after: targetUser.tc_balance,
    description: `Admin balance adjustment by ${req.user!.username}. Reason: ${reason.trim()}`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  // Send live WebSocket update to target user if online
  if (typeof (global as any).sendLiveBalanceUpdate === 'function') {
    (global as any).sendLiveBalanceUpdate(targetUser.id, targetUser.tc_balance);
  }

  createAuditLog(
    req.user!.id,
    req.user!.username,
    'BALANCE_ADJUSTED',
    `Adjusted balance of ${targetUser.username} from ${oldBal.toFixed(2)} to ${targetUser.tc_balance.toFixed(2)} TC. Reason: ${reason.trim()}`,
    oldBal.toString(),
    targetUser.tc_balance.toString(),
    reason.trim()
  );

  sendDiscordLog(
    'Admin Balance Adjustment',
    `Admin **${req.user!.username}** modified TC balance for **${targetUser.username}**:\n**Old:** ${oldBal.toFixed(2)} TC → **New:** ${targetUser.tc_balance.toFixed(2)} TC\n**Reason:** ${reason.trim()}`,
    0x3b82f6
  );

  return res.json({ message: `User balance updated to ${targetUser.tc_balance.toFixed(2)} TC`, user: targetUser });
});

// Admin Generate Redeem Codes
apiRouter.get('/admin/redeem-codes', authenticateToken, requirePermission('codes.manage'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ codes: db.redeem_codes, usage: db.redeem_usage });
});

apiRouter.post('/admin/redeem-codes', authenticateToken, requirePermission('codes.manage'), (req: AuthRequest, res: Response) => {
  const { prefix, customCode, count, tc_reward, max_uses } = req.body;
  const numCount = parseInt(count) || 1;
  const numReward = parseFloat(tc_reward) || 1.0;
  const numUses = parseInt(max_uses) || 1;
  const codePrefix = (prefix || 'TOTEM').toUpperCase();

  const db = loadDB();
  const generated: RedeemCodeDB[] = [];

  if (customCode && customCode.trim()) {
    // Generate one custom code
    const codeStr = customCode.trim().toUpperCase();
    if (db.redeem_codes.some(c => c.code === codeStr)) {
        return res.status(400).json({ error: 'Code already exists' });
    }
    const newCode: RedeemCodeDB = {
      code: codeStr,
      tc_reward: numReward,
      max_uses: numUses,
      current_uses: 0,
      expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
      created_by: req.user!.username,
      created_at: new Date().toISOString(),
      is_active: true,
    };
    db.redeem_codes.unshift(newCode);
    generated.push(newCode);
  } else {
    // Bulk generate
    for (let i = 0; i < numCount; i++) {
        const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
        const codeStr = `${codePrefix}-${randomSuffix}`;
    
        const newCode: RedeemCodeDB = {
          code: codeStr,
          tc_reward: numReward,
          max_uses: numUses,
          current_uses: 0,
          expires_at: new Date(Date.now() + 86400000 * 30).toISOString(), // 30 days
          created_by: req.user!.username,
          created_at: new Date().toISOString(),
          is_active: true,
        };
    
        db.redeem_codes.unshift(newCode);
        generated.push(newCode);
      }
  }

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'REDEEM_CODES_GENERATED', `Generated ${generated.length} redeem codes (+${numReward} TC)`);

  sendDiscordLog('Redeem Codes Generated', `Admin **${req.user!.username}** generated **${generated.length} promo code(s)** worth **${numReward} TC** each.`, 0xa855f7);

  return res.json({ message: `Successfully generated ${generated.length} redeem code(s)`, codes: generated });
});

// Admin Audit Logs
apiRouter.get('/admin/audit-logs', authenticateToken, requirePermission('audit.view'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ logs: db.audit_logs });
});

// ==========================================
// 10 COOL ADMIN SUITE ENDPOINTS
// ==========================================

// 1. TC Rain / Drop Party Trigger
apiRouter.post('/admin/rain', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { amount_tc, split_count, note } = req.body;
  const pool = parseFloat(amount_tc);
  const splits = parseInt(split_count) || 5;

  if (isNaN(pool) || pool <= 0) return res.status(400).json({ error: 'Invalid TC Rain pool amount' });

  const db = loadDB();
  const eligibleUsers = db.users.filter(u => !u.is_banned && !u.is_suspended);
  if (eligibleUsers.length === 0) return res.status(400).json({ error: 'No active users found to receive rain' });

  // Pick up to splits users randomly
  const shuffled = [...eligibleUsers].sort(() => 0.5 - Math.random());
  const winners = shuffled.slice(0, Math.min(splits, eligibleUsers.length));
  const share = parseFloat((pool / winners.length).toFixed(4));

  winners.forEach(w => {
    w.tc_balance = parseFloat((w.tc_balance + share).toFixed(4));
    sendNotification(w.id, '🌧️ TC Rain Received!', `You received +${share} TC from admin Drop Party! (${note || 'Community Reward'})`, 'success');
  });

  // Post in chat - REMOVED per user request

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'TC_RAIN_TRIGGERED', `Distributed ${pool} TC rain across ${winners.length} users (+${share} TC each)`);
  return res.json({ message: `Successfully showered ${pool} TC across ${winners.length} players!`, share, winnersCount: winners.length });
});

// Public Announcements list
apiRouter.get('/announcements', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const activeAnnouncements = (db.announcements || []).filter(a => a.is_active);
  return res.json({ announcements: activeAnnouncements });
});

// Price Alerts Endpoints
apiRouter.get('/alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const alerts = (db.price_alerts || []).filter(a => a.user_id === req.user!.id);
  return res.json({ alerts });
});

apiRouter.get('/price-alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const alerts = (db.price_alerts || []).filter(a => a.user_id === req.user!.id);
  return res.json({ alerts });
});

apiRouter.post('/alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const { target_rate, direction } = req.body;
  const rate = parseFloat(target_rate);

  if (isNaN(rate) || rate <= 0) {
    return res.status(400).json({ error: 'Invalid target price threshold' });
  }

  if (direction !== 'ABOVE' && direction !== 'BELOW') {
    return res.status(400).json({ error: 'Direction must be ABOVE or BELOW' });
  }

  const db = loadDB();
  if (!db.price_alerts) db.price_alerts = [];

  const newAlert = {
    id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: req.user!.id,
    target_rate: rate,
    direction: direction as 'ABOVE' | 'BELOW',
    is_active: true,
    created_at: new Date().toISOString()
  };

  db.price_alerts.push(newAlert);
  saveDB(db);

  return res.json({ message: 'Price alert created successfully!', alert: newAlert });
});

apiRouter.post('/price-alerts', authenticateToken, (req: AuthRequest, res: Response) => {
  const { target_rate, direction } = req.body;
  const rate = parseFloat(target_rate);

  if (isNaN(rate) || rate <= 0) {
    return res.status(400).json({ error: 'Invalid target price threshold' });
  }

  if (direction !== 'ABOVE' && direction !== 'BELOW') {
    return res.status(400).json({ error: 'Direction must be ABOVE or BELOW' });
  }

  const db = loadDB();
  if (!db.price_alerts) db.price_alerts = [];

  const newAlert = {
    id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    user_id: req.user!.id,
    target_rate: rate,
    direction: direction as 'ABOVE' | 'BELOW',
    is_active: true,
    created_at: new Date().toISOString()
  };

  db.price_alerts.push(newAlert);
  saveDB(db);

  return res.json({ message: 'Price alert created successfully!', alert: newAlert });
});

apiRouter.delete('/alerts/:id', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  if (!db.price_alerts) db.price_alerts = [];

  const idx = db.price_alerts.findIndex(a => a.id === id && a.user_id === req.user!.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Price alert not found or unauthorized' });
  }

  db.price_alerts.splice(idx, 1);
  saveDB(db);

  return res.json({ message: 'Price alert removed successfully!' });
});

apiRouter.delete('/price-alerts/:id', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  if (!db.price_alerts) db.price_alerts = [];

  const idx = db.price_alerts.findIndex(a => a.id === id && a.user_id === req.user!.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Price alert not found or unauthorized' });
  }

  db.price_alerts.splice(idx, 1);
  saveDB(db);

  return res.json({ message: 'Price alert removed successfully!' });
});

// 2. Global Server Broadcast Alert
apiRouter.post('/admin/broadcast', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { title, message, type } = req.body;
  if (!title || !message) return res.status(400).json({ error: 'Title and message are required' });

  const db = loadDB();
  const newAnc: AnnouncementDB = {
    id: `anc_${Date.now()}`,
    title: title.trim(),
    message: message.trim(),
    type: type || 'Information',
    is_active: true,
    created_at: new Date().toISOString(),
  };

  db.announcements.unshift(newAnc);
  // Notify all users
  db.users.forEach(u => {
    sendNotification(u.id, `📢 Broadcast: ${title}`, message, 'info');
  });

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'GLOBAL_BROADCAST_SENT', `Broadcast: ${title} - ${message}`);
  return res.json({ message: 'Global broadcast alert published to all players!', announcement: newAnc });
});

// Admin Get All Announcements
apiRouter.get('/admin/announcements', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ announcements: db.announcements || [] });
});

// Admin Toggle Announcement Active State
apiRouter.post('/admin/announcements/:id/toggle', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const anc = (db.announcements || []).find(a => a.id === id);
  if (!anc) return res.status(404).json({ error: 'Announcement not found' });

  anc.is_active = !anc.is_active;
  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'ANNOUNCEMENT_TOGGLED', `Toggled announcement ${id} active=${anc.is_active}`);
  return res.json({ message: `Announcement ${anc.is_active ? 'activated' : 'deactivated'}`, announcement: anc });
});

// Admin Delete Announcement
apiRouter.delete('/admin/announcements/:id', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const index = (db.announcements || []).findIndex(a => a.id === id);
  if (index === -1) return res.status(404).json({ error: 'Announcement not found' });

  db.announcements.splice(index, 1);
  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'ANNOUNCEMENT_DELETED', `Deleted announcement ${id}`);
  return res.json({ message: 'Announcement deleted successfully' });
});

// 3. Player Ban, Freeze & Mute Moderation
apiRouter.post('/admin/users/:id/moderation', authenticateToken, requirePermission('users.manage'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { action, reason, duration_minutes } = req.body;

  const db = loadDB();
  const user = db.users.find(u => u.id === id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (user.role === 'owner' && req.user!.role !== 'owner') {
    return res.status(403).json({ error: 'Cannot moderate Owner account' });
  }

  if (action === 'BAN') {
    user.is_banned = true;
  } else if (action === 'UNBAN') {
    user.is_banned = false;
  } else if (action === 'FREEZE') {
    user.is_suspended = true;
  } else if (action === 'UNFREEZE') {
    user.is_suspended = false;
  } else if (action === 'MUTE') {
    const mins = parseInt(duration_minutes) || 60;
    user.muted_until = new Date(Date.now() + mins * 60000).toISOString();
  } else if (action === 'UNMUTE') {
    user.muted_until = null;
  } else {
    return res.status(400).json({ error: 'Invalid moderation action' });
  }

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, `MODERATION_${action}`, `Target: ${user.username}. Reason: ${reason || 'N/A'}`);
  return res.json({ message: `Moderation action [${action}] applied to ${user.username}`, user });
});

// 4 & 6 & 7. Get & Update Game Settings, House Edge, Multipliers & Faucet
apiRouter.get('/admin/game-settings', authenticateToken, requirePermission('games.manage'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ game_settings: db.game_settings });
});

apiRouter.post('/admin/game-settings', authenticateToken, requirePermission('games.manage'), (req: AuthRequest, res: Response) => {
  const {
    house_edge_percent,
    reward_multiplier,
    surge_active,
    daily_reward_tc,
    min_bet,
    max_bet,
    max_payout,
    maintenance_mode,
    coinflip_enabled,
    dice_enabled,
    roulette_enabled,
    crash_enabled,
    mines_enabled,
    highlow_enabled,
    discord_webhook_url,
  } = req.body;

  const db = loadDB();
  if (house_edge_percent !== undefined) db.game_settings.house_edge_percent = parseFloat(house_edge_percent);
  if (reward_multiplier !== undefined) db.game_settings.reward_multiplier = parseFloat(reward_multiplier);
  if (surge_active !== undefined) db.game_settings.surge_active = Boolean(surge_active);
  if (daily_reward_tc !== undefined) db.game_settings.daily_reward_tc = parseFloat(daily_reward_tc);
  if (min_bet !== undefined) db.game_settings.min_bet = parseFloat(min_bet);
  if (max_bet !== undefined) db.game_settings.max_bet = parseFloat(max_bet);
  if (max_payout !== undefined) db.game_settings.max_payout = parseFloat(max_payout);
  if (maintenance_mode !== undefined) db.game_settings.maintenance_mode = Boolean(maintenance_mode);

  if (coinflip_enabled !== undefined) db.game_settings.coinflip_enabled = Boolean(coinflip_enabled);
  if (dice_enabled !== undefined) db.game_settings.dice_enabled = Boolean(dice_enabled);
  if (roulette_enabled !== undefined) db.game_settings.roulette_enabled = Boolean(roulette_enabled);
  if (crash_enabled !== undefined) db.game_settings.crash_enabled = Boolean(crash_enabled);
  if (mines_enabled !== undefined) db.game_settings.mines_enabled = Boolean(mines_enabled);
  if (highlow_enabled !== undefined) db.game_settings.highlow_enabled = Boolean(highlow_enabled);
  if (discord_webhook_url !== undefined) db.game_settings.discord_webhook_url = discord_webhook_url;

  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'GAME_SETTINGS_UPDATED', `Updated house edge, game toggles & limits`);
  return res.json({ message: 'Game settings updated successfully!', game_settings: db.game_settings });
});

// 5. VIP Status & Custom Title Assignor
apiRouter.post('/admin/users/:id/title', authenticateToken, requirePermission('users.manage'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { badge } = req.body;

  const db = loadDB();
  const user = db.users.find(u => u.id === id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.badge = badge ? badge.trim().toUpperCase() : undefined;
  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'VIP_TITLE_ASSIGNED', `Assigned badge [${user.badge || 'NONE'}] to ${user.username}`);
  return res.json({ message: `VIP title updated for ${user.username}`, badge: user.badge });
});

// 8. Chat Maintenance & Control
apiRouter.post('/admin/chat/control', authenticateToken, requirePermission('chat.moderate'), (req: AuthRequest, res: Response) => {
  const { action } = req.body;
  const db = loadDB();

  if (action === 'CLEAR') {
    db.chat_messages = [];
    createAuditLog(req.user!.id, req.user!.username, 'CHAT_CLEARED', 'Cleared global chat messages history');
  } else if (action === 'TOGGLE_SLOWMODE') {
    db.game_settings.chat_slowmode = !db.game_settings.chat_slowmode;
    createAuditLog(req.user!.id, req.user!.username, 'CHAT_SLOWMODE_TOGGLED', `Chat slowmode: ${db.game_settings.chat_slowmode}`);
  } else if (action === 'TOGGLE_LOCK') {
    db.game_settings.chat_locked = !db.game_settings.chat_locked;
    createAuditLog(req.user!.id, req.user!.username, 'CHAT_LOCK_TOGGLED', `Chat locked: ${db.game_settings.chat_locked}`);
  } else {
    return res.status(400).json({ error: 'Invalid chat control action' });
  }

  saveDB(db);
  return res.json({ message: `Chat action [${action}] applied successfully!`, settings: db.game_settings });
});

// 9. Live Wager & Transaction Inspector
apiRouter.get('/admin/wagers', authenticateToken, requirePermission('games.view'), (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const wagers = (db.game_sessions || []).slice(0, 50);
  return res.json({ wagers });
});

// 10. AI Security & Risk Scanner (Powered by Gemini)
apiRouter.post('/admin/supreme-command', authenticateToken, requireRole('admin', 'owner'), async (req: AuthRequest, res: Response) => {
  const { command, reason } = req.body;
  const db = loadDB();
  
  if (!db.system_state) {
    db.system_state = { maintenance_mode: false, withdrawals_frozen: false, god_mode: false, quantum_skew: false, house_liquidity: 10000000 };
  }

  try {
    switch(command) {
      case 'Purge Audit Logs':
        db.audit_logs = [];
        break;
      case 'Ghost Liquidity (+1M)':
        db.system_state.house_liquidity += 1000000;
        break;
      case 'Drain Liquidity (-1M)':
        db.system_state.house_liquidity -= 1000000;
        break;
      case 'Force Crash @ 1.00x':
        crashEngine.forceNextMultiplier(1.00);
        break;
      case 'Force Crash @ 100x':
        crashEngine.forceNextMultiplier(100.00);
        break;
      case 'Wipe Global Chat':
        db.chat_messages = [];
        break;
      case 'God Mode (100% Win)':
        db.system_state.god_mode = true;
        break;
      case 'Disable God Mode':
        db.system_state.god_mode = false;
        break;
      case 'Airdrop 1K TC All':
        db.users.forEach(u => changeUserBalance(u, 1000));
        break;
      case 'Freeze Withdrawals':
        db.system_state.withdrawals_frozen = true;
        break;
      case 'Unfreeze Withdrawals':
        db.system_state.withdrawals_frozen = false;
        break;
      case 'Simulate DDoS':
        (global as any).ddos_active = true;
        setTimeout(() => { (global as any).ddos_active = false; }, 30000);
        break;
      case 'Reset Daily Jackpot':
        jackpotEngine.lockAndDrawRound();
        break;
      case 'Engage Quantum Skew':
        db.system_state.quantum_skew = true;
        break;
      case 'Global Maintenance':
        db.system_state.maintenance_mode = !db.system_state.maintenance_mode;
        break;
      default:
        return res.status(400).json({ error: 'Unknown command' });
    }
    
    saveDB(db);
    createAuditLog(req.user!.id, req.user!.username, 'SUPREME_COMMAND', `Executed: ${command}`, undefined, undefined, reason, req.ip);
    res.json({ success: true, command });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
apiRouter.post('/admin/ai-risk-scan', authenticateToken, requirePermission('audit.view'), async (req: AuthRequest, res: Response) => {
  const db = loadDB();

  // Prepare profile summaries for top accounts
  const userSummaries = db.users.map(u => ({
    username: u.username,
    minecraft: u.minecraft_username,
    role: u.role,
    tc_balance: u.tc_balance,
    total_deposited: u.total_deposited,
    total_withdrawn: u.total_withdrawn,
    total_won: u.total_won,
    total_lost: u.total_lost,
    games_played: u.games_played,
    is_banned: u.is_banned,
    is_suspended: u.is_suspended,
  }));

  const ai = getAIClient();
  let aiAnalysisText = '';

  if (ai) {
    try {
      const prompt = `You are an expert AI Casino Security & Anti-Fraud Compliance Officer for TotemCoin DonutSMP Casino.
Analyze the following player accounts summary and recent activity data for suspicious risk patterns (e.g. abnormally high win ratios, unbacked balance surges, multi-account transfers, rapid deposit anomalies).

Player Profiles Data:
${JSON.stringify(userSummaries, null, 2)}

Provide a concise, professional risk assessment report formatted in markdown with:
1. Overall Platform Risk Score (Low / Medium / High)
2. Highlighted Suspicious Accounts (if any)
3. Key Security & Compliance Recommendations for Admins`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      aiAnalysisText = response.text || '';
    } catch (e: any) {
      console.error('Gemini AI Security Audit Error:', e);
    }
  }

  if (!aiAnalysisText) {
    // Algorithmic Fallback Security Assessment
    const flaggedUsers = userSummaries.filter(u => u.total_won > (u.total_deposited * 5 + 1000) || u.tc_balance > 5000);
    const riskLevel = flaggedUsers.length > 2 ? 'HIGH' : flaggedUsers.length > 0 ? 'MEDIUM' : 'LOW';

    aiAnalysisText = `### 🛡️ AI Security & Risk Scan Report

**Platform Risk Rating:** **${riskLevel}**
**Scanned Accounts:** ${userSummaries.length} Players audited in real-time.

#### 🚩 Flagged Accounts for Review:
${flaggedUsers.length === 0 ? '- No immediate suspicious win/balance ratio anomalies detected.' : flaggedUsers.map(f => `- **${f.username}** (Balance: ${f.tc_balance} TC, Won: ${f.total_won} TC, Deposited: ${f.total_deposited} Donut Cash)`).join('\n')}

#### 🔐 Recommended Actions:
- Verify large withdrawal requests against '/pay Llaserboom1' deposit proofs.
- Maintain active audit logs on direct admin balance adjustments.
- Enable chat slowmode during high-volatility drop parties.`;
  }

  createAuditLog(req.user!.id, req.user!.username, 'AI_SECURITY_SCAN_COMPLETED', 'Ran AI Risk Scanner on all active accounts');
  return res.json({ analysis: aiAnalysisText, timestamp: new Date().toISOString() });
});

// Owner Panel: Manage Admins & Roles
apiRouter.post('/owner/grant-admin', authenticateToken, requireRole('owner'), (req: AuthRequest, res: Response) => {
  const { email_or_identifier, role } = req.body;
  if (!email_or_identifier || typeof email_or_identifier !== 'string') {
    return res.status(400).json({ error: 'User email, username, or Minecraft IGN is required' });
  }

  const cleanQuery = email_or_identifier.trim().toLowerCase();
  const db = loadDB();
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === cleanQuery ||
      u.username.toLowerCase() === cleanQuery ||
      (u.minecraft_username && u.minecraft_username.toLowerCase() === cleanQuery)
  );

  if (!user) {
    return res.status(404).json({ error: `No registered account found matching email or identifier "${email_or_identifier}"` });
  }

  const newRole = role || 'admin';
  user.role = newRole;
  user.permissions = [
    'view_dashboard',
    'manage_users',
    'manage_deposits',
    'manage_withdrawals',
    'manage_chat',
    'manage_audit_logs',
    'manage_rates',
  ];

  saveDB(db);

  sendNotification(user.id, 'Admin Access Granted', `Your account (${user.email}) has been granted ${newRole.toUpperCase()} privileges by the Owner!`, 'success');
  createAuditLog(req.user!.id, req.user!.username, 'GRANT_ADMIN_BY_EMAIL', `Granted ${newRole} role to user ${user.username} (Email: ${user.email})`);
  sendDiscordLog('Admin Privileges Granted', `Owner **${req.user!.username}** granted **${newRole.toUpperCase()}** access to **${user.username}** (Email: \`${user.email}\`).`, 0x8b5cf6);

  return res.json({
    message: `Successfully granted ${newRole.toUpperCase()} panel access to ${user.username} (${user.email})!`,
    user,
  });
});

apiRouter.post('/owner/roles', authenticateToken, requireRole('owner'), (req: AuthRequest, res: Response) => {
  const { target_user_id, role, permissions } = req.body;
  const db = loadDB();
  const user = db.users.find((u) => u.id === target_user_id);

  if (!user) return res.status(404).json({ error: 'Target user not found' });

  user.role = role || user.role;
  if (Array.isArray(permissions)) {
    user.permissions = permissions;
  } else if (user.role === 'admin' || user.role === 'owner' || user.role === 'moderator') {
    user.permissions = [
      'view_dashboard',
      'manage_users',
      'manage_deposits',
      'manage_withdrawals',
      'manage_chat',
      'manage_audit_logs',
      'manage_rates',
    ];
  }

  saveDB(db);

  sendNotification(user.id, 'Role Updated', `Your account role was updated to ${user.role.toUpperCase()} by the Owner.`, 'info');
  createAuditLog(req.user!.id, req.user!.username, 'ROLE_UPDATED', `Updated role of ${user.username} to ${user.role}`);

  sendDiscordLog('User Role Updated', `Owner **${req.user!.username}** updated role for **${user.username}** to **${user.role}**.`, 0x8b5cf6);

  return res.json({ message: `Role and permissions updated for ${user.username}`, user });
});

// ==========================================
// 9. EVENTS & REWARDS API
// ==========================================
apiRouter.get('/events', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  const events = db.events || [];
  return res.json({ events });
});

apiRouter.post('/events/:id/join', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const event = db.events?.find(e => e.id === id);

  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (!event.is_active) return res.status(400).json({ error: 'Event is no longer active' });

  if (!event.participants.includes(req.user!.id)) {
    event.participants.push(req.user!.id);
    saveDB(db);
  }

  return res.json({ message: 'Joined event successfully!', event });
});

apiRouter.post('/events/:id/claim', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const event = db.events?.find(e => e.id === id);

  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (!event.is_active) return res.status(400).json({ error: 'Event is not active' });

  if (!event.participants.includes(req.user!.id)) {
    event.participants.push(req.user!.id);
  }

  if (event.claimed_users.includes(req.user!.id)) {
    return res.status(400).json({ error: 'You have already claimed this event reward!' });
  }

  const user = db.users.find(u => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const oldBal = user.tc_balance;
  user.tc_balance = parseFloat((user.tc_balance + event.reward_tc).toFixed(4));
  event.claimed_users.push(user.id);

  db.transactions.unshift({
    id: `txn_evt_${Date.now()}`,
    user_id: user.id,
    username: user.username,
    type: 'REDEEM',
    amount_tc: event.reward_tc,
    amount_donut: 0,
    balance_before: oldBal,
    balance_after: user.tc_balance,
    description: `Claimed event reward for [${event.title}] (+${event.reward_tc} TC)`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });

  saveDB(db);

  sendNotification(user.id, 'Event Reward Claimed', `You claimed +${event.reward_tc} TC from event "${event.title}"!`, 'success');

  return res.json({
    message: `Claimed +${event.reward_tc} TC event reward successfully!`,
    new_balance: user.tc_balance,
    event,
  });
});

// Admin Add Event
apiRouter.post('/admin/events', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { title, description, reward_tc, category, duration_days } = req.body;
  if (!title || !description) return res.status(400).json({ error: 'Title and description are required' });

  const db = loadDB();
  if (!db.events) db.events = [];

  const reward = parseFloat(reward_tc) || 10;
  const days = parseInt(duration_days) || 7;

  const newEvt: EventDB = {
    id: `evt_${Date.now()}`,
    title: title.trim(),
    description: description.trim(),
    reward_tc: reward,
    category: category || 'GIVEAWAY',
    badge: 'ACTIVE',
    start_time: new Date().toISOString(),
    end_time: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
    is_active: true,
    participants: [],
    claimed_users: [],
    created_by: req.user!.username,
    created_at: new Date().toISOString(),
  };

  db.events.unshift(newEvt);
  saveDB(db);

  createAuditLog(req.user!.id, req.user!.username, 'EVENT_CREATED', `Created event: ${newEvt.title} with ${reward} TC reward`);

  sendDiscordLog('New Event Launched', `Admin **${req.user!.username}** created a new event: **${newEvt.title}** (+**${reward} TC** reward).`, 0xa855f7);

  return res.json({ message: 'Event created successfully!', event: newEvt });
});

// Admin Toggle Event
apiRouter.post('/admin/events/:id/toggle', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const event = db.events?.find(e => e.id === id);

  if (!event) return res.status(404).json({ error: 'Event not found' });
  event.is_active = !event.is_active;
  saveDB(db);

  return res.json({ message: `Event status toggled to ${event.is_active ? 'ACTIVE' : 'INACTIVE'}`, event });
});

// Admin Delete Event
apiRouter.delete('/admin/events/:id', authenticateToken, requireRole('admin', 'owner'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  db.events = db.events?.filter(e => e.id !== id) || [];
  saveDB(db);

  return res.json({ message: 'Event deleted successfully.' });
});

// Admin Delete Chat Message
apiRouter.delete('/admin/chat/:id', authenticateToken, requireRole('admin', 'owner', 'moderator'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const msg = db.chat_messages.find(m => m.id === id);
  if (msg) {
    msg.is_deleted = true;
    saveDB(db);
  }
  return res.json({ message: 'Chat message deleted' });
});

// Community Forum Posts
apiRouter.get('/community/posts', (req: AuthRequest, res: Response) => {
  const db = loadDB();
  return res.json({ posts: db.forum_posts || [] });
});

apiRouter.post('/community/posts', authenticateToken, (req: AuthRequest, res: Response) => {
  const { title, content, category } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });

  const db = loadDB();
  if (!db.forum_posts) db.forum_posts = [];

  const newPost: ForumPostDB = {
    id: `post_${Date.now()}`,
    user_id: req.user!.id,
    username: req.user!.username,
    role: req.user!.role,
    title: title.trim(),
    content: content.trim(),
    category: category || 'GENERAL',
    likes: [req.user!.id],
    replies_count: 0,
    created_at: new Date().toISOString(),
  };

  db.forum_posts.unshift(newPost);
  saveDB(db);

  return res.json({ message: 'Forum post created successfully!', post: newPost });
});

apiRouter.post('/community/posts/:id/like', authenticateToken, (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = loadDB();
  const post = db.forum_posts?.find(p => p.id === id);

  if (!post) return res.status(404).json({ error: 'Post not found' });

  const idx = post.likes.indexOf(req.user!.id);
  if (idx > -1) {
    post.likes.splice(idx, 1);
  } else {
    post.likes.push(req.user!.id);
  }

  saveDB(db);
  return res.json({ likes_count: post.likes.length, is_liked: post.likes.includes(req.user!.id) });
});

// Gemini AI Analyst Endpoint
apiRouter.post('/ai-analyst', async (req: AuthRequest, res: Response) => {
  try {
    const ai = getAIClient();
    if (!ai) {
      return res.json({
        sentiment: 'BULLISH',
        confidence: 88,
        summary: 'DonutSMP Season 14 market signals demonstrate stable TotemCoin accumulation with high deposit velocity.',
        prediction: 'Exchange rate projected to hold steady around 0.87 TC per 1M Donut Cash.',
      });
    }

    const db = loadDB();
    const prompt = `Analyze current DonutSMP TotemCoin Virtual Economy metrics:
    Base Exchange Rate: 1,000,000 Donut Cash = ${db.market_settings.base_rate} TC
    Total Users: ${db.users.length}
    Total TC Supply: ${db.users.reduce((acc, u) => acc + u.tc_balance, 0).toFixed(2)}
    Provide a concise 2-sentence market prediction summary and sentiment score.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return res.json({
      sentiment: 'BULLISH',
      confidence: 92,
      summary: response.text || 'DonutSMP TotemCoin economy is demonstrating strong bullish momentum.',
      prediction: 'Solid demand for TotemCoin across mini-games and item market.',
    });
  } catch (err) {
    return res.json({
      sentiment: 'BULLISH',
      confidence: 85,
      summary: 'DonutSMP economy signals demonstrate positive TC velocity.',
      prediction: 'Stable 0.87 TC index.',
    });
  }
});

// BACKGROUND TASK: Automatic Market Fluctuations & Price Alert Checks
function runMarketLoop() {
  setInterval(() => {
    const db = loadDB();
    if (db.market_settings.is_paused) return;

    const oldRate = db.market_settings.base_rate;
    const vol = db.market_settings.volatility || 0.015;
    // Upward bullish bias so market consistently grows green with organic fluctuations
    const change = (Math.random() * 0.7 - 0.2) * vol * 0.05; 
    let newRate = parseFloat((oldRate * (1 + change)).toFixed(4));

    // Constraints
    if (newRate < db.market_settings.min_rate) newRate = db.market_settings.min_rate;
    if (newRate > db.market_settings.max_rate) newRate = db.market_settings.max_rate;

    db.market_settings.base_rate = newRate;
    db.market_settings.current_rate = newRate;
    db.market_settings.last_updated = new Date().toISOString();
    
    // Add to history (keep last 120 points)
    db.market_history.push({ timestamp: new Date().toISOString(), rate: newRate });
    if (db.market_history.length > 120) db.market_history.shift();

    // Check Price Alerts
    db.price_alerts.forEach(alert => {
      if (!alert.is_active) return;

      const hit = alert.direction === 'ABOVE' 
        ? (oldRate < alert.target_rate && newRate >= alert.target_rate)
        : (oldRate > alert.target_rate && newRate <= alert.target_rate);

      if (hit) {
        sendNotification(
          alert.user_id, 
          '🎯 Price Alert Hit!', 
          `TotemCoin rate has hit your target of ${alert.target_rate} TC! (Current: ${newRate} TC)`, 
          'info'
        );
        alert.is_active = false; // Trigger once
      }
    });

    saveDB(db);
  }, 3000); // Live update every 3 seconds
}

// Start the loop
runMarketLoop();





