sed -i "/apiRouter.post('\/withdrawals', authenticateToken, (req: AuthRequest, res: Response) => {/a \\  const db = loadDB();\\
  if (db.system_state?.withdrawals_frozen) return res.status(403).json({ error: 'Withdrawals are temporarily frozen by the admin.' });" src/server/routes.ts
