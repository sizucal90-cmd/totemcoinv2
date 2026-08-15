sed -i "/apiRouter.post('\/admin\/ai-risk-scan'/i \\
apiRouter.post('/admin/supreme-command', authenticateToken, requireRole('admin', 'owner'), async (req: AuthRequest, res: Response) => {\\
  const { command, reason } = req.body;\\
  createAuditLog(req.user!.id, req.user!.username, 'SUPREME_COMMAND', \\\`Executed: \\\${command}\\\`, undefined, undefined, reason, req.ip);\\
  res.json({ success: true });\\
});\\
" src/server/routes.ts
