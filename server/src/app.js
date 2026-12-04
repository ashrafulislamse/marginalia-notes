import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createNotesRepository, validateNote } from './notes.js';

/** Tiny dependency-free rate limiter: 300 requests / minute / IP. */
function rateLimit({ windowMs = 60_000, max = 300 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const entry = hits.get(key);

    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: 'Too many requests. Slow down.' });
    }
    next();
  };
}

export function createApp(db, { publicDir = resolve('public'), dev = false } = {}) {
  const app = express();
  const notes = createNotesRepository(db);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '256kb' }));

  if (dev) {
    app.use(cors({ origin: 'http://localhost:5173' }));
  }

  app.use('/api', rateLimit());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  app.get('/api/notes', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ items: notes.list(q) });
  });

  app.post('/api/notes', (req, res) => {
    const { value, error } = validateNote(req.body ?? {});
    if (error) return res.status(422).json({ error });

    res.status(201).json(notes.create(value));
  });

  app.get('/api/notes/:id', (req, res) => {
    const note = notes.find(req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json(note);
  });

  app.patch('/api/notes/:id', (req, res) => {
    const { value, error } = validateNote(req.body ?? {}, { partial: true });
    if (error) return res.status(422).json({ error });

    const note = notes.update(req.params.id, value);
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json(note);
  });

  app.delete('/api/notes/:id', (req, res) => {
    if (!notes.remove(req.params.id)) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    res.status(204).end();
  });

  // Undo support: deletion is soft, so the client can bring a note back.
  app.post('/api/notes/:id/restore', (req, res) => {
    const note = notes.restore(req.params.id);
    if (!note) return res.status(404).json({ error: 'Note not found or already live.' });
    res.json(note);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route.' });
  });

  if (existsSync(publicDir)) {
    app.use(express.static(publicDir, { maxAge: '1h', index: 'index.html' }));
    app.get('*', (_req, res) => res.sendFile(resolve(publicDir, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON body.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  return app;
}
