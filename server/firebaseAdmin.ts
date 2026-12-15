import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

export interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

export async function optionalFirebaseAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) {
      try {
        req.firebaseUser = await adminAuth.verifyIdToken(token);
      } catch {
        // Leave undefined if invalid/expired so downstream routes can decide whether to require auth
      }
    }
  }
  next();
}

export function requireVerifiedFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.firebaseUser?.uid) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (!req.firebaseUser.email_verified) {
    res.status(403).json({
      error: 'Please verify your email address before accessing workspace services.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }
  next();
}
