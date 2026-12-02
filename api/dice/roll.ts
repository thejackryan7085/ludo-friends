import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

if (firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id') {
  if (!getApps().length) {
    initializeApp({ projectId: firebaseConfig.projectId });
  } else {
    getApp();
  }
}

export default async function handler(
  req: IncomingMessage & { method?: string; headers: Record<string, string | string[] | undefined> },
  res: ServerResponse & { status?: (code: number) => unknown; json?: (body: unknown) => void }
) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.statusCode = 401;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Missing Authorization Bearer token' }));
      return;
    }

    const token = authHeader.slice(7).trim();
    const decoded = await getAuth().verifyIdToken(token);
    const roll = crypto.randomInt(1, 7);
    const rollNonce = `${decoded.uid.slice(0, 8)}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        roll,
        rollNonce,
        uid: decoded.uid,
        issuedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unauthorized',
      })
    );
  }
}
