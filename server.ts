import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigShape {
  projectId?: string;
}

function loadFirebaseProjectId(): string | undefined {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return undefined;
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfigShape;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return undefined;
    }
    return parsed.projectId;
  } catch {
    return undefined;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
if (firebaseProjectId) {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId });
  void adminApp;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ludo-friends' });
  });

  app.post('/api/dice/roll', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Authorization Bearer token.' });
        return;
      }

      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        res.status(401).json({ error: 'Invalid Bearer token.' });
        return;
      }

      if (!firebaseProjectId) {
        res.status(503).json({ error: 'Firebase project is not configured.' });
        return;
      }

      const decoded = await getAuth().verifyIdToken(idToken);
      const roll = crypto.randomInt(1, 7);
      const rollNonce = `${decoded.uid.slice(0, 8)}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

      res.json({
        roll,
        rollNonce,
        uid: decoded.uid,
        issuedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Token verification failed.';
      res.status(401).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`LUDO FRIENDS server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
