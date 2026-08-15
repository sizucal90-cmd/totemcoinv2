import { WebSocket, WebSocketServer } from 'ws';
import { loadDB, saveDB, changeUserBalance } from './db.js';

interface PlayerBet {
  userId: string;
  username: string;
  amount: number;
  autoCashout: number | null;
  cashedOutMultiplier: number | null;
  payout: number | null;
}

export class CrashEngine {
  public state: 'PREPARING' | 'IN_PROGRESS' | 'CRASHED' = 'PREPARING';
  public multiplier: number = 1.0;
  public timer: number = 10.0; // Countdown
  public history: number[] = [1.25, 4.5, 12.08, 1.05, 2.3, 1.45, 8.9, 1.12, 1.16, 26.28];
  public players: PlayerBet[] = [];
  public pendingPlayers: PlayerBet[] = [];
  private crashPoint: number = 0;
  public forcedCrashPoint: number | null = null;
  private startTime: number = 0;
  private interval: NodeJS.Timeout | null = null;
  private wss: WebSocketServer | null = null;

  constructor() {
    this.reset();
  }

  public setWss(wss: WebSocketServer) {
    this.wss = wss;
  }

  public forceNextMultiplier(multiplier: number) {
    this.forcedCrashPoint = multiplier;
  }

  private generateCrashPoint() {
    const houseEdge = 0.04;
    const db = loadDB();
    const skew = db.system_state?.quantum_skew ? 0.15 : 0; // 15% house edge on quantum skew
    const r = Math.random();
    const e = 100 * (1 - (houseEdge + skew));
    let point = Math.max(1.00, Math.floor((e / (1 - r))) / 100);
    if (point > 1000) point = 1000;
    return point;
  }
  private reset() {
    this.state = 'PREPARING';
    this.timer = 8.0;
    this.multiplier = 1.0;
    this.players = [...this.pendingPlayers];
    this.pendingPlayers = [];
    this.crashPoint = this.forcedCrashPoint !== null ? this.forcedCrashPoint : this.generateCrashPoint();
    this.forcedCrashPoint = null;
    
    // Crash point logic with house edge
  }

  public start() {
    if (this.interval) return;
    this.interval = setInterval(() => this.tick(), 100);
  }

  private tick() {
    if (this.state === 'PREPARING') {
      this.timer = Math.max(0, parseFloat((this.timer - 0.1).toFixed(1)));
      if (this.timer <= 0) {
        this.state = 'IN_PROGRESS';
        this.startTime = Date.now();
      }
    } else if (this.state === 'IN_PROGRESS') {
      const elapsed = Date.now() - this.startTime;
      // Exponential growth curve
      this.multiplier = Math.floor(100 * Math.pow(Math.E, 0.000065 * elapsed)) / 100;
      
      if (this.multiplier >= this.crashPoint) {
        this.multiplier = this.crashPoint;
        this.state = 'CRASHED';
        this.history.unshift(parseFloat(this.multiplier.toFixed(2)));
        if (this.history.length > 25) this.history.pop();
        
        // Mark remaining active players as lost
        const db = loadDB();
        let dbChanged = false;
        this.players.forEach(p => {
          if (!p.cashedOutMultiplier) {
            p.payout = 0;
            const user = db.users.find(u => String(u.id) === String(p.userId));
            if (user) {
              user.total_lost = (user.total_lost || 0) + p.amount;
              user.current_streak = 0;
              
              db.game_sessions.unshift({
                id: `gm_cr_loss_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
                user_id: user.id,
                username: user.username,
                game: 'Crash',
                wager_tc: p.amount,
                multiplier: 0,
                payout_tc: 0,
                result: 'LOSS',
                game_data: { crash_point: this.multiplier },
                created_at: new Date().toISOString(),
              });
              dbChanged = true;
            }
          }
        });
        if (dbChanged) {
          saveDB(db);
        }

        setTimeout(() => this.reset(), 4000);
      } else {
        // Auto-cashout check
        this.players.forEach(p => {
          if (!p.cashedOutMultiplier && p.autoCashout && this.multiplier >= p.autoCashout) {
            this.cashout(p.userId);
          }
        });
      }
    }

    this.broadcast();
  }

  public getStatus() {
    return {
      state: this.state,
      multiplier: parseFloat(this.multiplier.toFixed(2)),
      timer: parseFloat(this.timer.toFixed(1)),
      history: this.history,
      players: this.players,
      pendingPlayers: this.pendingPlayers,
    };
  }

  private broadcast() {
    if (!this.wss) return;
    const data = JSON.stringify({
      type: 'CRASH_TICK',
      payload: this.getStatus()
    });
    this.wss.clients.forEach(client => {
      if (client.readyState === 1) { // OPEN
        try {
          client.send(data);
        } catch (e) {
          // ignore
        }
      }
    });
  }

  public placeBet(userId: string, username: string, amountRaw: any, autoCashoutRaw: any) {
    const uid = String(userId);
    const amount = typeof amountRaw === 'number' ? amountRaw : parseFloat(amountRaw);
    const autoCashout = autoCashoutRaw ? parseFloat(autoCashoutRaw) : null;

    if (isNaN(amount) || amount <= 0) return { error: 'Invalid amount' };

    // Check if already in active round or queue
    if (this.players.some(p => String(p.userId) === uid) || this.pendingPlayers.some(p => String(p.userId) === uid)) {
      return { error: 'Bet already placed for this or next round', alreadyBet: true };
    }

    const db = loadDB();
    const user = db.users.find(u => String(u.id) === uid);
    if (!user || user.tc_balance < amount) return { error: 'Insufficient TC balance' };

    changeUserBalance(user, -amount);
    user.total_wagered = (user.total_wagered || 0) + amount;
    user.games_played = (user.games_played || 0) + 1;
    saveDB(db);

    const bet: PlayerBet = {
      userId: uid,
      username: username || user.username || 'Player',
      amount,
      autoCashout: autoCashout && autoCashout > 1.01 ? parseFloat(autoCashout.toFixed(2)) : null,
      cashedOutMultiplier: null,
      payout: null,
    };

    if (this.state === 'PREPARING') {
      this.players.push(bet);
    } else {
      this.pendingPlayers.push(bet);
    }

    return { success: true, isQueued: this.state !== 'PREPARING' };
  }

  public cashout(userId: string) {
    const uid = String(userId);

    // If game is not in progress
    if (this.state !== 'IN_PROGRESS') {
      return { error: 'Game not running', notRunning: true };
    }

    const player = this.players.find(p => String(p.userId) === uid);
    if (!player) {
      // Check if user has a queued bet for next round
      if (this.pendingPlayers.some(p => String(p.userId) === uid)) {
        return { error: 'Your bet is queued for next round', isQueued: true };
      }
      return { error: 'No active bet in current round', notInRound: true };
    }
    
    // If already cashed out, return success with current details (prevents race-condition errors)
    if (player.cashedOutMultiplier) {
      return { success: true, payout: player.payout, multiplier: player.cashedOutMultiplier, alreadyCashedOut: true };
    }

    player.cashedOutMultiplier = parseFloat(this.multiplier.toFixed(2));
    player.payout = parseFloat((player.amount * player.cashedOutMultiplier).toFixed(4));

    const db = loadDB();
    const user = db.users.find(u => String(u.id) === uid);
    if (user) {
      changeUserBalance(user, player.payout);
      user.total_won = (user.total_won || 0) + player.payout;
      user.current_streak = (user.current_streak || 0) + 1;
      if (user.current_streak > (user.max_streak || 0)) user.max_streak = user.current_streak;
      
      db.game_sessions.unshift({
        id: `gm_cr_win_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        user_id: user.id,
        username: user.username,
        game: 'Crash',
        wager_tc: player.amount,
        multiplier: player.cashedOutMultiplier,
        payout_tc: player.payout,
        result: 'WIN',
        game_data: { crash_point: player.cashedOutMultiplier },
        created_at: new Date().toISOString(),
      });
      saveDB(db);
    }

    return { success: true, payout: player.payout, multiplier: player.cashedOutMultiplier };
  }
}

export const crashEngine = new CrashEngine();
