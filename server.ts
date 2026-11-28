import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createExportRouter } from './server/exportRoutes';
import { W22_CASES, W22_MAX_OFFSET, type W22Case } from './src/agent/w22Types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  let boundPort = PORT;
  app.use('/api/export', createExportRouter(PROJECT_ROOT, () => boundPort));

  app.use('/api/xero-agent', (req, res, next) => {
    const peer = req.socket.remoteAddress;
    const host = req.get('host') ?? '';
    const origin = req.get('origin');
    const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
    const localPeer = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
    if (!localHost || !localPeer || (origin && origin !== `http://${host}` && origin !== `https://${host}`)) {
      res.status(403).json({ error: 'شغّل Xero Agent من نسخة AmberFrame المحلية.' });
      return;
    }
    next();
  });

  app.post('/api/xero-agent/w22', async (req, res) => {
    const { scenario, offset } = req.body ?? {};
    if (!req.is('application/json') || !W22_CASES.includes(scenario) || !Number.isFinite(offset) || Math.abs(offset) > W22_MAX_OFFSET) {
      res.status(400).json({ error: 'طلب فحص الإخلاء غير صالح.' });
      return;
    }

    try {
      const { auditW22 } = await import('./server/w22ContactAgent');
      res.json(auditW22(scenario as W22Case, offset));
    } catch (error) {
      console.error('Xero W22 audit failed:', error);
      res.status(500).json({ error: 'تعذّر فحص إطارات W22. راجع سجل خادم AmberFrame.' });
    }
  });

  app.post('/api/xero-agent/production-audit', async (req, res) => {
    try {
      const { isAuditPlan, auditProduction } = await import('./server/productionAudit');
      if (!req.is('application/json') || !isAuditPlan(req.body)) {
        res.status(400).json({ error: 'مخطط الحلقة غير صالح للفحص البصري.' });
        return;
      }
      res.json(auditProduction(req.body));
    } catch (error) {
      console.error('Xero production audit failed:', error);
      res.status(500).json({ error: 'تعذّر إكمال الفحص البصري للحلقة.' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, studio: 'AmberFrame Animation Studio' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: PROJECT_ROOT,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(PROJECT_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      boundPort = addr.port;
    }
    console.log(`AmberFrame Animation Studio running on http://0.0.0.0:${boundPort}`);
  });
}

void startServer();
