import { loadDB, saveDB, changeUserBalance } from './db.js';
import crypto from 'crypto';

interface JackpotEntry {
  userId: string;
  username: string;
  avatar?: string;
  amount: number;
  tickets: number;
  joinedAt: string;
}

interface JackpotRound {
  id: string;
  roundNumber: number;
  status: 'ACTIVE' | 'LOCKED' | 'DRAWING' | 'COMPLETED';
  startTime: string;
  endTime: string;
  durationSeconds: number;
  totalPot: number;
  totalTickets: number;
  entries: JackpotEntry[];
  winner: {
    userId: string;
    username: string;
    amountWon: number;
    winningTicket: number;
    totalTickets: number;
    probability: number;
  } | null;
  completedAt?: string;
}

interface JackpotConfig {
  minEntry: number;
  maxEntry: number;
  roundDurationSeconds: number;
  maxPlayers: number;
  maxPotSize: number;
  enabled: boolean;
  maintenanceMode: boolean;
  houseFeePercent: number;
  testMode: boolean;
}

class JackpotEngine {
  private currentRound: JackpotRound;
  private completedRounds: JackpotRound[] = [];
  private roundNumberCounter: number = 10490;
  private timerInterval: NodeJS.Timeout | null = null;
  private wss: any = null;
  private config: JackpotConfig = {
    minEntry: 5,
    maxEntry: 10000,
    roundDurationSeconds: 60,
    maxPlayers: 50,
    maxPotSize: 100000,
    enabled: true,
    maintenanceMode: false,
    houseFeePercent: 1.0,
    testMode: false
  };

  constructor() {
    const now = new Date();
    const endTime = new Date(now.getTime() + this.config.roundDurationSeconds * 1000);
    
    this.currentRound = {
      id: `jp_${Date.now()}`,
      roundNumber: this.roundNumberCounter++,
      status: 'ACTIVE',
      startTime: now.toISOString(),
      endTime: endTime.toISOString(),
      durationSeconds: this.config.roundDurationSeconds,
      totalPot: 1250.50,
      totalTickets: 1250,
      entries: [
        { userId: 'user_bot_1', username: 'Player123', amount: 500, tickets: 500, joinedAt: new Date(now.getTime() - 30000).toISOString() },
        { userId: 'user_bot_2', username: 'Player456', amount: 350, tickets: 350, joinedAt: new Date(now.getTime() - 20000).toISOString() },
        { userId: 'user_bot_3', username: 'TotemKing', amount: 400.50, tickets: 400.50, joinedAt: new Date(now.getTime() - 10000).toISOString() }
      ],
      winner: null
    };

    // Seed historical completed rounds
    this.completedRounds = [
      {
        id: 'jp_hist_1',
        roundNumber: 10489,
        status: 'COMPLETED',
        startTime: new Date(now.getTime() - 120000).toISOString(),
        endTime: new Date(now.getTime() - 60000).toISOString(),
        durationSeconds: 60,
        totalPot: 940.25,
        totalTickets: 940,
        entries: [],
        winner: {
          userId: 'user_bot_4',
          username: 'CryptoTotem',
          amountWon: 930.85,
          winningTicket: 450,
          totalTickets: 940,
          probability: 47.87
        },
        completedAt: new Date(now.getTime() - 60000).toISOString()
      },
      {
        id: 'jp_hist_2',
        roundNumber: 10488,
        status: 'COMPLETED',
        startTime: new Date(now.getTime() - 240000).toISOString(),
        endTime: new Date(now.getTime() - 120000).toISOString(),
        durationSeconds: 60,
        totalPot: 1420.00,
        totalTickets: 1420,
        entries: [],
        winner: {
          userId: 'user_bot_5',
          username: 'DiamondPick',
          amountWon: 1405.80,
          winningTicket: 1100,
          totalTickets: 1420,
          probability: 77.46
        },
        completedAt: new Date(now.getTime() - 120000).toISOString()
      }
    ];

    this.startTimer();
  }

  public setWss(wssInstance: any) {
    this.wss = wssInstance;
  }

  public getConfig(): JackpotConfig {
    return this.config;
  }

  public updateConfig(newConfig: Partial<JackpotConfig>) {
    this.config = { ...this.config, ...newConfig };
  }

  public getStatus() {
    const now = new Date().getTime();
    const end = new Date(this.currentRound.endTime).getTime();
    const remainingSeconds = Math.max(0, Math.floor((end - now) / 1000));

    return {
      currentRound: {
        ...this.currentRound,
        remainingSeconds
      },
      history: this.completedRounds.slice(0, 10),
      config: this.config
    };
  }

  private startTimer() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      if (!this.config.enabled || this.config.maintenanceMode) return;

      const now = new Date().getTime();
      const end = new Date(this.currentRound.endTime).getTime();

      if (now >= end && this.currentRound.status === 'ACTIVE') {
        this.lockAndDrawRound();
      }
    }, 1000);
  }

  private broadcast(data: any) {
    if (!this.wss || !this.wss.clients) return;
    const msg = JSON.stringify(data);
    this.wss.clients.forEach((client: any) => {
      if (client.readyState === 1) { // OPEN
        try {
          client.send(msg);
        } catch (e) {}
      }
    });
  }

  public async enterRound(userId: string, username: string, amount: number, avatar?: string): Promise<{ success: boolean; error?: string; round?: any }> {
    if (!this.config.enabled) return { success: false, error: 'Jackpot game is currently disabled' };
    if (this.config.maintenanceMode) return { success: false, error: 'Jackpot is in maintenance mode' };
    if (this.currentRound.status !== 'ACTIVE') return { success: false, error: 'Round is currently locking or drawing winner' };

    if (amount < this.config.minEntry) return { success: false, error: `Minimum entry is ${this.config.minEntry} TC` };
    if (amount > this.config.maxEntry) return { success: false, error: `Maximum entry is ${this.config.maxEntry} TC` };

    const db = loadDB();
    const user = db.users.find(u => u.id === userId);
    if (!user) return { success: false, error: 'User not found' };
    if (user.tc_balance < amount) return { success: false, error: 'Insufficient TC balance' };

    // Deduct balance and record transaction
    const balanceBefore = user.tc_balance;
    changeUserBalance(user, -amount);
    const balanceAfter = user.tc_balance;

    db.transactions.push({
      id: `tx_jp_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      user_id: user.id,
      username: user.username,
      type: 'GAME_LOSS',
      amount_tc: -amount,
      amount_donut: -amount * 1000000,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      description: `Jackpot entry round #${this.currentRound.roundNumber}`,
      status: 'COMPLETED',
      created_at: new Date().toISOString()
    });
    saveDB(db);

    // Add or update entry in current round
    const existingIndex = this.currentRound.entries.findIndex(e => String(e.userId) === String(userId));
    if (existingIndex >= 0) {
      this.currentRound.entries[existingIndex].amount += amount;
      this.currentRound.entries[existingIndex].tickets += amount;
    } else {
      this.currentRound.entries.push({
        userId,
        username,
        avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`,
        amount,
        tickets: amount,
        joinedAt: new Date().toISOString()
      });
    }

    this.currentRound.totalPot += amount;
    this.currentRound.totalTickets += amount;

    // Broadcast tick update
    this.broadcast({
      type: 'JACKPOT_UPDATE',
      payload: this.getStatus()
    });

    return { success: true, round: this.getStatus() };
  }

  public async lockAndDrawRound(forcedWinnerId?: string) {
    if (this.currentRound.status !== 'ACTIVE') return;
    this.currentRound.status = 'LOCKED';
    this.broadcast({ type: 'JACKPOT_STATUS', payload: { status: 'LOCKED', round: this.getStatus() } });

    // If no entries, extend round
    if (this.currentRound.entries.length === 0) {
      const now = new Date();
      this.currentRound.endTime = new Date(now.getTime() + this.config.roundDurationSeconds * 1000).toISOString();
      this.currentRound.status = 'ACTIVE';
      return;
    }

    // Step 2: Shuffling & Drawing
    setTimeout(() => {
      this.currentRound.status = 'DRAWING';
      this.broadcast({ type: 'JACKPOT_STATUS', payload: { status: 'DRAWING', round: this.getStatus() } });

      setTimeout(async () => {
        // Select winner server-side securely
        let winningEntry: JackpotEntry;
        let winningTicketNumber = 1;

        if (forcedWinnerId) {
          winningEntry = this.currentRound.entries.find(e => e.userId === forcedWinnerId) || this.currentRound.entries[0];
          winningTicketNumber = 1;
        } else {
          // Weighted random pick based on tickets
          const totalTix = this.currentRound.totalTickets;
          const randomBytes = crypto.randomBytes(4);
          const randomVal = randomBytes.readUInt32BE(0) / 0x100000000; // 0 to 1
          winningTicketNumber = Math.floor(randomVal * totalTix) + 1;

          let ticketSum = 0;
          winningEntry = this.currentRound.entries[0];
          for (const entry of this.currentRound.entries) {
            ticketSum += entry.tickets;
            if (winningTicketNumber <= ticketSum) {
              winningEntry = entry;
              break;
            }
          }
        }

        const houseFee = (this.currentRound.totalPot * this.config.houseFeePercent) / 100;
        const prizePool = this.currentRound.totalPot - houseFee;
        const probability = Number(((winningEntry.tickets / this.currentRound.totalTickets) * 100).toFixed(2));

        this.currentRound.winner = {
          userId: winningEntry.userId,
          username: winningEntry.username,
          amountWon: Number(prizePool.toFixed(2)),
          winningTicket: winningTicketNumber,
          totalTickets: this.currentRound.totalTickets,
          probability
        };
        this.currentRound.status = 'COMPLETED';
        this.currentRound.completedAt = new Date().toISOString();

        // Credit winner in database (unless testMode is active for test winner simulation)
        if (!this.config.testMode) {
          const db = loadDB();
          const winnerUser = db.users.find(u => u.id === winningEntry.userId);
          if (winnerUser) {
            const balanceBefore = winnerUser.tc_balance;
            changeUserBalance(winnerUser, prizePool);
            const balanceAfter = winnerUser.tc_balance;

            winnerUser.total_won = (winnerUser.total_won || 0) + prizePool;

            db.transactions.push({
              id: `tx_jp_win_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
              user_id: winnerUser.id,
              username: winnerUser.username,
              type: 'GAME_WIN',
              amount_tc: prizePool,
              amount_donut: prizePool * 1000000,
              balance_before: balanceBefore,
              balance_after: balanceAfter,
              description: `Jackpot Round #${this.currentRound.roundNumber} Win!`,
              status: 'COMPLETED',
              created_at: new Date().toISOString()
            });

            db.game_sessions.push({
              id: `gs_jp_${Date.now()}`,
              user_id: winnerUser.id,
              username: winnerUser.username,
              game: 'Jackpot',
              wager_tc: winningEntry.amount,
              multiplier: Number((prizePool / winningEntry.amount).toFixed(2)),
              payout_tc: prizePool,
              result: 'WIN',
              game_data: { roundNumber: this.currentRound.roundNumber, totalPot: this.currentRound.totalPot },
              created_at: new Date().toISOString()
            });
            saveDB(db);
          }
        }

        // Push to history
        this.completedRounds.unshift(JSON.parse(JSON.stringify(this.currentRound)));
        if (this.completedRounds.length > 50) this.completedRounds.pop();

        // Broadcast winner announcement
        this.broadcast({
          type: 'JACKPOT_WINNER',
          payload: this.getStatus()
        });

        // Automatically start next round after 6 seconds
        setTimeout(() => {
          const now = new Date();
          const endTime = new Date(now.getTime() + this.config.roundDurationSeconds * 1000);
          this.currentRound = {
            id: `jp_${Date.now()}`,
            roundNumber: this.roundNumberCounter++,
            status: 'ACTIVE',
            startTime: now.toISOString(),
            endTime: endTime.toISOString(),
            durationSeconds: this.config.roundDurationSeconds,
            totalPot: 0,
            totalTickets: 0,
            entries: [],
            winner: null
          };
          this.broadcast({
            type: 'JACKPOT_UPDATE',
            payload: this.getStatus()
          });
        }, 6000);

      }, 3500); // rolling duration
    }, 2000); // shuffling duration
  }
}

export const jackpotEngine = new JackpotEngine();
