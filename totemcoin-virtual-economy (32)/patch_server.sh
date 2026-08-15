sed -i "/app.use('\/api', apiRouter);/i \\app.use((req, res, next) => {\\
  if ((global as any).ddos_active) {\\
    return setTimeout(() => res.status(503).send('Service Unavailable'), 5000);\\
  }\\
  if (req.path.startsWith('/api') && !req.path.startsWith('/api/auth') && !req.path.startsWith('/api/admin')) {\\
    const { loadDB } = require('./src/server/db.js');\\
    try {\\
      const db = loadDB();\\
      if (db.system_state?.maintenance_mode) {\\
        return res.status(503).json({ error: 'System is currently undergoing global maintenance. Please check back later.' });\\
      }\\
    } catch(e) {}\\
  }\\
  next();\\
});\\
" server.ts
