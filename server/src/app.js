import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { account, authRoutes } from './routes/account.js';
import { admin } from './routes/admin.js';
import { catalog } from './routes/catalog.js';
import { dealer } from './routes/dealer.js';
import { engage } from './routes/engage.js';
import { HttpError } from './util.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a host's proxy, rate limits need the visitor's address, not the proxy's.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.use(express.json({ limit: '50kb' }));
  app.use('/api', catalog, authRoutes(), account, engage, dealer, admin);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // In production the API also serves the built React app.
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }));
  }

  app.use((err, req, res, next) => {
    let { status = 500, message } = err;
    if (err.name === 'ValidationError' || err.name === 'CastError') {
      status = 400;
      message = `Check the value of: ${Object.keys(err.errors || { [err.path]: 1 }).join(', ')}`;
    }
    if (err.code === 11000) { status = 409; message = 'That already exists'; }
    if (status >= 500) console.error(err);
    // Only messages we wrote ourselves are shown for server errors.
    res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? 'Something went wrong' : message });
  });
  return app;
}
