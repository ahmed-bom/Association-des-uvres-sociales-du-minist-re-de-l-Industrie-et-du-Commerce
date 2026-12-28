import fs from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { authRoutes } from './src/routes/auth.js';
import { adminRoutes } from './src/routes/admin.js';
import { promotionRoutes } from './src/routes/promotions.js';
import { loadUser } from './src/middleware/auth.js';
import { rateLimit } from './src/middleware/rateLimit.js';
import { uploadPath, uploadsDir } from './src/services/uploads.js';
import { bootstrap } from './src/bootstrap.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
fs.mkdirSync(uploadsDir, { recursive: true });
await bootstrap();

const app = new Hono();

app.use(logger());
app.use(loadUser);
app.use('/api/auth/*', rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }));
app.route('/api/auth', authRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api', promotionRoutes);

// Promotion images uploaded by admins.
app.get('/uploads/:file', (c) => {
  const file = uploadPath(c.req.param('file'));
  if (!fs.existsSync(file)) return c.json({ error: { code: 'not_found', message: 'Image introuvable' } }, 404);
  return c.body(fs.readFileSync(file), 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
});

app.use(serveStatic({ root: './public' }));

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`AOS-MIC démarré sur http://localhost:${info.port}`);
});
