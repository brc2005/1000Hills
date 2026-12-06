import { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { findUserById, getOrCreateFirebaseUser } from '../db/queries.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  role: 'customer' | 'admin';
  authProvider: 'firebase' | 'password';
  emailVerified: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  guestSessionId?: string;
}

export const resolveOptionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const guestHeader = req.headers['x-guest-session'];
  if (typeof guestHeader === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(guestHeader)) {
    req.guestSessionId = guestHeader;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return next();
  }

  // Try HMAC custom session token first when prefixed with "1kh."
  if (token.startsWith('1kh.')) {
    const payload = verifySessionToken(token);
    if (payload) {
      try {
        const dbUser = await findUserById(payload.userId);
        if (dbUser) {
          req.authUser = {
            id: dbUser.id,
            uid: dbUser.uid,
            email: dbUser.email,
            fullName: dbUser.fullName,
            phone: dbUser.phone,
            role: dbUser.role === 'admin' || payload.role === 'admin' ? 'admin' : 'customer',
            authProvider: 'password',
            emailVerified: Boolean(dbUser.emailVerified),
          };
        }
      } catch (err) {
        console.error('Session user lookup error:', err);
      }
    }
    return next();
  }

  // Otherwise verify as Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@firebase.local`;
    const dbUser = await getOrCreateFirebaseUser(
      decoded.uid,
      email,
      typeof decoded.name === 'string' ? decoded.name : undefined
    );
    req.authUser = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      fullName: dbUser.fullName,
      phone: dbUser.phone,
      role: dbUser.role === 'admin' ? 'admin' : 'customer',
      authProvider: 'firebase',
      emailVerified: Boolean(dbUser.emailVerified),
    };
  } catch (error) {
    console.error('Firebase token verification error:', error);
  }
  return next();
};

export const requireAuth = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  return next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.authUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  return next();
};
