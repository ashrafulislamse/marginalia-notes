import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createDb } from './db.js';

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, '..');

const port = Number(process.env.PORT || 3000);
const db = createDb(process.env.DB_FILE || resolve(serverRoot, 'data/notes.db'));

// Serve the built SPA when it exists; fall back to ./public for `npm start`
// straight out of a fresh clone (before `npm run build`).
const builtSpa = resolve(serverRoot, '../web/dist');
const publicDir =
  process.env.PUBLIC_DIR || (existsSync(builtSpa) ? builtSpa : resolve(serverRoot, 'public'));

const app = createApp(db, {
  publicDir,
  // `dev` only flips on the Vite dev-server CORS exception; production is same-origin.
  dev: process.env.NODE_ENV !== 'production',
});

const server = app.listen(port, () => {
  console.log(`Marginalia listening on http://localhost:${port}`);
  console.log(`Serving static files from ${publicDir}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
