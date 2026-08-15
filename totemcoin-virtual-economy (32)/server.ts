import express from 'express';
import path from 'path';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { apiRouter } from './src/server/routes.js';
import { crashEngine } from './src/server/crashEngine.js';
import { jackpotEngine } from './src/server/jackpotEngine.js';
import { initFirestoreDB, loadDB } from './src/server/db.js';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const host = request.headers.host || 'localhost';
    const url = new URL(request.url || '/', `http://${host}`);
    const pathname = url.pathname;
    
    // Handle websocket upgrades for our game and realtime channels
    if (pathname === '/ws' || pathname === '/crash' || pathname === '/' || pathname === '') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  } catch (err) {
    socket.destroy();
  }
});

const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'totemcoin-super-secret-jwt-key-2026';

app.use(express.json({
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Mount Backend API Routes FIRST
app.use((req, res, next) => {
  if ((global as any).ddos_active) {
    return setTimeout(() => res.status(503).send('Service Unavailable'), 5000);
  }
  if (req.path.startsWith('/api') && !req.path.startsWith('/api/auth') && !req.path.startsWith('/api/admin')) {
    
    try {
      const db = loadDB();
      if (db.system_state?.maintenance_mode) {
        return res.status(503).json({ error: 'System is currently undergoing global maintenance. Please check back later.' });
      }
    } catch(e) {}
  }
  next();
});

app.use('/api', apiRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'TotemCoin DonutSMP Economy Server' });
});

// WebSocket Logic
const activeConnections = new Map<string, WebSocket[]>();

// Register global helpers for live updates from HTTP endpoints
(global as any).sendLiveBalanceUpdate = (userId: string, balanceTC: number) => {
  const sockets = activeConnections.get(userId);
  if (sockets) {
    const payload = JSON.stringify({ type: 'BALANCE_UPDATE', payload: { balanceTC } });
    sockets.forEach(ws => {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      } catch (err) {
        // ignore
      }
    });
  }
};

(global as any).sendLiveNotification = (userId: string, title: string, messageText: string, notifType: string = 'info') => {
  const sockets = activeConnections.get(userId);
  if (sockets) {
    const payload = JSON.stringify({
      type: 'PRICE_ALERT_TRIGGERED',
      payload: { title, message: messageText, type: notifType }
    });
    sockets.forEach(ws => {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      } catch (err) {
        // ignore
      }
    });
  }
};

crashEngine.setWss(wss);
crashEngine.start();
jackpotEngine.setWss(wss);

wss.on('connection', (ws: any, req) => {
  let user: any = null;
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  // Immediately send initial crash engine state
  try {
    ws.send(JSON.stringify({
      type: 'CRASH_TICK',
      payload: crashEngine.getStatus()
    }));
  } catch (err) {
    // ignore
  }

  const registerUserSocket = (uid: string) => {
    const sockets = activeConnections.get(uid) || [];
    if (!sockets.includes(ws)) {
      sockets.push(ws);
      activeConnections.set(uid, sockets);
    }
  };

  ws.on('message', (data: any) => {
    try {
      const message = data.toString();
      const { type, payload, token } = JSON.parse(message);

      // Auth check
      if (token) {
        try {
          user = jwt.verify(token, JWT_SECRET);
          if (user && user.id) {
            registerUserSocket(user.id);
          }
        } catch (e) {
          ws.send(JSON.stringify({ type: 'ERROR', payload: 'Invalid token' }));
          return;
        }
      }

      if (type === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG' }));
        return;
      }

      if (type === 'AUTH') {
        if (user && user.id) {
          ws.send(JSON.stringify({ type: 'AUTH_SUCCESS', payload: { username: user.username } }));
        } else {
          ws.send(JSON.stringify({ type: 'ERROR', payload: 'Auth failed' }));
        }
        return;
      }

      if (type === 'PLACE_BET') {
        if (!user) return ws.send(JSON.stringify({ type: 'ERROR', payload: 'Not authenticated' }));
        if (!payload) return ws.send(JSON.stringify({ type: 'ERROR', payload: 'Invalid payload' }));
        const result = crashEngine.placeBet(user.id, user.username, payload.amount, payload.autoCashout);
        if (result.error) {
          ws.send(JSON.stringify({ type: 'ERROR', payload: result.error }));
        } else {
          ws.send(JSON.stringify({ type: 'BET_PLACED', payload: result }));
        }
      }

      if (type === 'CASHOUT') {
        if (!user) return ws.send(JSON.stringify({ type: 'ERROR', payload: 'Not authenticated' }));
        const result = crashEngine.cashout(user.id);
        if (result.error) {
          ws.send(JSON.stringify({ type: 'ERROR', payload: result.error }));
        } else {
          ws.send(JSON.stringify({ type: 'CASHED_OUT', payload: result }));
        }
      }
    } catch (e) {
      console.error('WS Message error:', e);
    }
  });

  ws.on('close', () => {
    if (user && user.id) {
      const sockets = activeConnections.get(user.id) || [];
      const updated = sockets.filter(s => s !== ws);
      if (updated.length > 0) {
        activeConnections.set(user.id, updated);
      } else {
        activeConnections.delete(user.id);
      }
    }
  });
});

// Ping interval to keep connections active
const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws: any) => {
    if (ws.isAlive === false) {
      return ws.terminate();
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch (e) {
      // ignore
    }
  });
}, 25000);

// Initialize database before starting
try {
  await initFirestoreDB();
  console.log('✅ Database Initialization Complete');
} catch (err) {
  console.error('❌ Database Initialization Failed:', err);
}

if (process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🛡️ TotemCoin Express Backend Server running on http://0.0.0.0:${PORT}`);
  });
}

export default app;
