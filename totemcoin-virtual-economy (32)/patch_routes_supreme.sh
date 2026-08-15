cat << 'INNER_EOF' > replacement.ts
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
INNER_EOF

# Find the start line of the old route
START_LINE=$(grep -n "apiRouter.post('/admin/supreme-command'" src/server/routes.ts | cut -d: -f1)
# Delete from start line to 6 lines down
sed -i "${START_LINE},$(($START_LINE + 5))d" src/server/routes.ts
# Insert the new content
sed -i "$((START_LINE - 1))r replacement.ts" src/server/routes.ts
