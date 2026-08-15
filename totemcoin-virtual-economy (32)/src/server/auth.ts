import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { loadDB, UserDB, findUserInFirestore } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'totemcoin-super-secret-jwt-key-2026';

export interface AuthRequest extends Request {
  user?: UserDB;
}

export function generateToken(user: UserDB): string {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

export async function authenticateToken(req: AuthRequest, res: Response, next: NextFunction) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const cookieToken = req.cookies?.totem_auth_token || null;

  // Prioritize Authorization Header over Cookie
  const candidateTokens = [bearerToken, cookieToken].filter(
    (t): t is string => Boolean(t && t.trim() && t !== 'null' && t !== 'undefined')
  );

  if (candidateTokens.length === 0) {
    return res.status(401).json({ error: 'Unauthorized: No authentication token provided' });
  }

  for (const token of candidateTokens) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as { id?: string; username?: string; email?: string };
      let db = loadDB();

      let user = db.users.find(
        (u) =>
          (decoded.id && u.id === decoded.id) ||
          (decoded.username && u.username.toLowerCase() === decoded.username.toLowerCase()) ||
          (decoded.email && u.email.toLowerCase() === decoded.email.toLowerCase())
      );

      // Reload DB from disk if user not found in memory cache
      if (!user) {
        db = loadDB(true);
        user = db.users.find(
          (u) =>
            (decoded.id && u.id === decoded.id) ||
            (decoded.username && u.username.toLowerCase() === decoded.username.toLowerCase()) ||
            (decoded.email && u.email.toLowerCase() === decoded.email.toLowerCase())
        );
      }

      // Query Firestore if still not found in memory/disk
      if (!user && (decoded.id || decoded.username || decoded.email)) {
        const found = await findUserInFirestore(decoded.id || decoded.username || decoded.email || '');
        if (found) user = found;
      }

      if (user) {
        if (user.is_banned) {
          return res.status(403).json({ error: 'Your account has been banned by an administrator.' });
        }
        req.user = user;
        return next();
      }
    } catch (err) {
      // Continue to next candidate token if verification fails
    }
  }

  return res.status(401).json({ error: 'Unauthorized: User account not found or token expired' });
}

export async function optionalAuthenticateToken(req: AuthRequest, res: Response, next: NextFunction) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const cookieToken = req.cookies?.totem_auth_token || null;

  const candidateTokens = [bearerToken, cookieToken].filter(
    (t): t is string => Boolean(t && t.trim() && t !== 'null' && t !== 'undefined')
  );

  for (const token of candidateTokens) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as { id?: string; username?: string; email?: string };
      let db = loadDB();
      let user = db.users.find(
        (u) =>
          ((decoded.id && u.id === decoded.id) ||
            (decoded.username && u.username.toLowerCase() === decoded.username.toLowerCase()) ||
            (decoded.email && u.email.toLowerCase() === decoded.email.toLowerCase())) &&
          !u.is_banned
      );
      if (!user) {
        db = loadDB(true);
        user = db.users.find(
          (u) =>
            ((decoded.id && u.id === decoded.id) ||
              (decoded.username && u.username.toLowerCase() === decoded.username.toLowerCase()) ||
              (decoded.email && u.email.toLowerCase() === decoded.email.toLowerCase())) &&
            !u.is_banned
        );
      }
      if (!user && (decoded.id || decoded.username || decoded.email)) {
        const found = await findUserInFirestore(decoded.id || decoded.username || decoded.email || '');
        if (found) user = found;
      }
      if (user && !user.is_banned) {
        req.user = user;
        break;
      }
    } catch (e) {
      // Ignore
    }
  }
  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: Login required' });
    }

    if (!roles.includes(req.user.role) && req.user.role !== 'owner') {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges' });
    }

    next();
  };
}

export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: Login required' });
    }

    if (req.user.role === 'owner') {
      return next(); // Owner has all permissions
    }

    if (req.user.role === 'admin' && (req.user.permissions.includes(permission) || req.user.permissions.length === 0)) {
      return next();
    }

    if (req.user.permissions && req.user.permissions.includes(permission)) {
      return next();
    }

    return res.status(403).json({ error: `Forbidden: Missing required permission [${permission}]` });
  };
}
