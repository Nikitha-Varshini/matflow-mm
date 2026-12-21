import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';

export type UserRole = 'Administrator' | 'Purchase Manager' | 'Store Manager';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Use env JWT_SECRET when provided; otherwise generate a cryptographically secure ephemeral secret.
const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
  ? process.env.JWT_SECRET.trim()
  : crypto.randomBytes(32).toString('hex');

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
      department: user.department,
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: number | string };
    const userId = Number(payload.sub);
    if (!Number.isFinite(userId)) {
      res.status(401).json({ error: 'Invalid session token.' });
      return;
    }
    const row = db
      .prepare('SELECT id, full_name, email, role, department, is_active FROM users WHERE id = ?')
      .get(userId) as (AuthUser & { is_active: number }) | undefined;

    if (!row || !row.is_active) {
      res.status(401).json({ error: 'Account not found or inactive.' });
      return;
    }

    req.user = {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      role: row.role,
      department: row.department,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
