import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/client.js';

export interface AuthTokenPayload {
  sub: string;
  role: 'ORG' | 'ADMIN';
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      org?: {
        id: string;
        name: string;
        email: string;
        isActive: boolean;
      };
      admin?: {
        id: string;
        name: string;
        email: string;
      };
    }
  }
}

export function signToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function extractToken(req: Request, cookieName: string): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && typeof req.cookies[cookieName] === 'string') {
    return req.cookies[cookieName];
  }
  return null;
}

export async function requireOrg(req: Request, res: Response, next: NextFunction) {
  try {
    const token = extractToken(req, 'org_token');
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }

    const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
    if (decoded.role !== 'ORG') {
      res.status(403).json({ error: 'Organization access required.' });
      return;
    }

    const [org] = await query<{
      id: string;
      name: string;
      email: string;
      isActive: boolean;
    }>(
      'SELECT "id", "name", "email", "isActive" FROM "Organization" WHERE "id" = $1',
      [decoded.sub]
    );

    if (!org) {
      res.status(401).json({ error: 'Organization account no longer exists.' });
      return;
    }

    if (!org.isActive) {
      res.status(403).json({
        error: 'This organization account has been deactivated by the platform administrator.',
      });
      return;
    }

    req.org = org;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const token = extractToken(req, 'admin_token');
    if (!token) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
    if (decoded.role !== 'ADMIN') {
      res.status(403).json({ error: 'Platform admin privileges required.' });
      return;
    }

    const [admin] = await query<{ id: string; name: string; email: string }>(
      'SELECT "id", "name", "email" FROM "AdminUser" WHERE "id" = $1',
      [decoded.sub]
    );

    if (!admin) {
      res.status(401).json({ error: 'Admin account not found.' });
      return;
    }

    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
  }
}
