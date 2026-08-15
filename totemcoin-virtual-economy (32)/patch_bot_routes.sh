cat << 'INNER_EOF' >> src/server/routes.ts

// ==========================================
// DISCORD BOT API INTEGRATION
// ==========================================

const requireBotAuth = (req: Request, res: Response, next: NextFunction) => {
  const botSecret = process.env.DISCORD_API_SECRET;
  const providedToken = req.headers['authorization']?.replace('Bearer ', '');
  
  if (!botSecret) {
    return res.status(500).json({ error: 'DISCORD_API_SECRET not configured on server.' });
  }
  
  if (providedToken !== botSecret) {
    return res.status(401).json({ error: 'Unauthorized Bot API Access' });
  }
  
  next();
};

apiRouter.get('/discord/balance/:username', requireBotAuth as any, (req: Request, res: Response) => {
  const { username } = req.params;
  const db = loadDB();
  const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
  
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  return res.json({ success: true, username: user.username, balance: user.tc_balance });
});

apiRouter.post('/discord/pay', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, amount, adminId, adminUsername } = req.body;
  const numAmount = parseFloat(amount);
  
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  const prevBalance = targetUser.tc_balance;
  changeUserBalance(targetUser, numAmount);
  
  db.transactions.unshift({
    id: \`txn_bot_pay_\${Date.now()}\`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'DEPOSIT',
    amount_tc: numAmount,
    amount_donut: 0,
    balance_before: prevBalance,
    balance_after: targetUser.tc_balance,
    description: \`Payment received from \${adminUsername} via Discord\`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });
  
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_PAY',
    \`Paid \${numAmount} TC to \${targetUser.username} via Discord Bot\`
  );
  
  return res.json({
    success: true,
    user: targetUser.username,
    amount: numAmount,
    newBalance: targetUser.tc_balance
  });
});

apiRouter.post('/discord/give', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, amount, adminId, adminUsername } = req.body;
  const numAmount = parseFloat(amount);
  
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  const prevBalance = targetUser.tc_balance;
  changeUserBalance(targetUser, numAmount);
  
  db.transactions.unshift({
    id: \`txn_bot_give_\${Date.now()}\`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'ADMIN_ADJUST',
    amount_tc: numAmount,
    amount_donut: 0,
    balance_before: prevBalance,
    balance_after: targetUser.tc_balance,
    description: \`Admin \${adminUsername} added \${numAmount} TC via Discord\`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });
  
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_GIVE',
    \`Gave \${numAmount} TC to \${targetUser.username} via Discord Bot\`
  );
  
  return res.json({
    success: true,
    user: targetUser.username,
    amount: numAmount,
    newBalance: targetUser.tc_balance
  });
});

apiRouter.post('/discord/remove', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, amount, adminId, adminUsername } = req.body;
  const numAmount = parseFloat(amount);
  
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  const prevBalance = targetUser.tc_balance;
  
  targetUser.tc_balance = parseFloat(Math.max(0, targetUser.tc_balance - numAmount).toFixed(4));
  
  db.transactions.unshift({
    id: \`txn_bot_remove_\${Date.now()}\`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'ADMIN_ADJUST',
    amount_tc: -numAmount,
    amount_donut: 0,
    balance_before: prevBalance,
    balance_after: targetUser.tc_balance,
    description: \`Admin \${adminUsername} removed \${numAmount} TC via Discord\`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });
  
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_REMOVE',
    \`Removed \${numAmount} TC from \${targetUser.username} via Discord Bot\`
  );
  
  return res.json({
    success: true,
    user: targetUser.username,
    amount: numAmount,
    newBalance: targetUser.tc_balance
  });
});

apiRouter.post('/discord/setbalance', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, amount, adminId, adminUsername } = req.body;
  const numAmount = parseFloat(amount);
  
  if (isNaN(numAmount) || numAmount < 0) {
    return res.status(400).json({ error: 'Amount must be greater than or equal to 0.' });
  }
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  const prevBalance = targetUser.tc_balance;
  targetUser.tc_balance = parseFloat(numAmount.toFixed(4));
  
  db.transactions.unshift({
    id: \`txn_bot_setbalance_\${Date.now()}\`,
    user_id: targetUser.id,
    username: targetUser.username,
    type: 'ADMIN_ADJUST',
    amount_tc: numAmount - prevBalance,
    amount_donut: 0,
    balance_before: prevBalance,
    balance_after: targetUser.tc_balance,
    description: \`Admin \${adminUsername} set balance to \${numAmount} TC via Discord\`,
    status: 'COMPLETED',
    created_at: new Date().toISOString(),
  });
  
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_SETBALANCE',
    \`Set balance of \${targetUser.username} to \${numAmount} TC via Discord Bot\`
  );
  
  return res.json({
    success: true,
    user: targetUser.username,
    amount: numAmount,
    newBalance: targetUser.tc_balance
  });
});

apiRouter.post('/discord/ban', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, adminId, adminUsername } = req.body;
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  targetUser.is_banned = true;
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_BAN',
    \`Banned \${targetUser.username} via Discord Bot\`
  );
  
  return res.json({ success: true, user: targetUser.username });
});

apiRouter.post('/discord/unban', requireBotAuth as any, (req: Request, res: Response) => {
  const { targetUsername, adminId, adminUsername } = req.body;
  
  const db = loadDB();
  const targetUser = db.users.find(u => u.username.toLowerCase() === targetUsername.toLowerCase());
  
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }
  
  targetUser.is_banned = false;
  saveDB(db);
  
  createAuditLog(
    adminId,
    adminUsername,
    'DISCORD_UNBAN',
    \`Unbanned \${targetUser.username} via Discord Bot\`
  );
  
  return res.json({ success: true, user: targetUser.username });
});

INNER_EOF
