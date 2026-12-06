import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { UserAccount, UserRole } from '../types/concam.ts';

declare global {
  var _concamSessionSecret: string | undefined;
}

const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8h (règle 4.3 CONCAM)

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!global._concamSessionSecret) {
    global._concamSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return global._concamSessionSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function safeCompareSecret(input: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(input).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export interface SessionPayload {
  userId: string;
  role: UserRole;
  effectiveRole?: UserRole;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_DURATION_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.userId !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserAccount;
  effectiveUser?: UserAccount;
  sessionPayload?: SessionPayload;
}

export function createAuthMiddleware(
  resolveUsers: () => Promise<UserAccount[]>
): (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void> {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
      return;
    }
    try {
      const users = await resolveUsers();
      const authUser = users.find((u) => u.id === payload.userId);
      if (!authUser || !authUser.actif) {
        res.status(401).json({ error: 'Compte introuvable ou désactivé.' });
        return;
      }

      let effectiveUser = authUser;
      if (
        payload.effectiveRole &&
        payload.effectiveRole !== authUser.role &&
        (authUser.role === 'directrice' || authUser.role === 'administrateur')
      ) {
        const impersonated = users.find((u) => u.role === payload.effectiveRole);
        if (impersonated) {
          effectiveUser = impersonated;
        }
      }

      req.authUser = authUser;
      req.effectiveUser = effectiveUser;
      req.sessionPayload = payload;
      next();
    } catch (err) {
      console.error('Auth middleware error:', err);
      res.status(500).json({ error: 'Erreur de vérification de session.' });
    }
  };
}
