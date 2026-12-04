import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db.js';

describe('notes API', () => {
  let db;
  let app;

  before(() => {
    db = createDb(':memory:');
    // No publicDir: this suite exercises the API only.
    app = createApp(db, { publicDir: '__none__' });
  });

  after(() => db.close());

  const newNote = (overrides = {}) =>
    request(app)
      .post('/api/notes')
      .send({ title: 'Standup notes', content: 'Ship the pre-task.', ...overrides });

  it('reports health', async () => {
    const res = await request(app).get('/api/health').expect(200);
    assert.equal(res.body.ok, true);
  });

  it('creates a note and returns it with server-owned fields', async () => {
    const res = await newNote().expect(201);

    assert.equal(res.body.title, 'Standup notes');
    assert.equal(res.body.pinned, false);
    assert.match(res.body.id, /^[0-9a-f-]{36}$/);
    assert.ok(Date.parse(res.body.createdAt));
    assert.equal(res.body.createdAt, res.body.updatedAt);
  });

  it('trims the title and defaults the body to an empty string', async () => {
    const res = await request(app)
      .post('/api/notes')
      .send({ title: '   Spaced out   ' })
      .expect(201);

    assert.equal(res.body.title, 'Spaced out');
    assert.equal(res.body.content, '');
  });

  it('lists newest and pinned first', async () => {
    const older = (await newNote({ title: 'Older' })).body;
    const pinned = (await newNote({ title: 'Pinned' })).body;

    await request(app)
      .patch(`/api/notes/${pinned.id}`)
      .send({ pinned: true })
      .expect(200);

    const { body } = await request(app).get('/api/notes').expect(200);
    const titles = body.items.map((n) => n.title);

    assert.equal(titles[0], 'Pinned');
    assert.ok(titles.indexOf(older.title) < titles.indexOf('Standup notes'));
  });

  it('searches title and body, case-insensitively', async () => {
    await newNote({ title: 'Groceries', content: 'Oat milk and coffee beans' });

    const byTitle = await request(app).get('/api/notes?q=grocer').expect(200);
    assert.equal(byTitle.body.items.length, 1);

    const byBody = await request(app).get('/api/notes?q=COFFEE').expect(200);
    assert.equal(byBody.body.items[0].title, 'Groceries');
  });

  it('reads a single note', async () => {
    const created = (await newNote({ title: 'Read me' })).body;
    const res = await request(app).get(`/api/notes/${created.id}`).expect(200);
    assert.equal(res.body.id, created.id);
  });

  it('updates only the fields it is given', async () => {
    const created = (await newNote({ title: 'Draft', content: 'v1' })).body;

    const res = await request(app)
      .patch(`/api/notes/${created.id}`)
      .send({ content: 'v2 — much better' })
      .expect(200);

    assert.equal(res.body.title, 'Draft');
    assert.equal(res.body.content, 'v2 — much better');
    assert.ok(Date.parse(res.body.updatedAt) >= Date.parse(created.updatedAt));
  });

  it('soft deletes, hides from reads, and restores', async () => {
    const created = (await newNote({ title: 'Temporary' })).body;

    await request(app).delete(`/api/notes/${created.id}`).expect(204);
    await request(app).get(`/api/notes/${created.id}`).expect(404);

    const listed = await request(app).get('/api/notes?q=Temporary').expect(200);
    assert.equal(listed.body.items.length, 0);

    const restored = await request(app)
      .post(`/api/notes/${created.id}/restore`)
      .expect(200);
    assert.equal(restored.body.title, 'Temporary');
  });

  it('rejects invalid payloads with 422 instead of a crash', async () => {
    await request(app).post('/api/notes').send({ title: '   ' }).expect(422);
    await request(app).post('/api/notes').send({ title: 42 }).expect(422);
    await request(app).post('/api/notes').send({ title: 'x', content: 7 }).expect(422);
    await request(app)
      .post('/api/notes')
      .send({ title: 'x'.repeat(121) })
      .expect(422);
    await request(app).post('/api/notes').send({}).expect(422);
    await request(app).patch('/api/notes/missing').send({}).expect(422);
  });

  it('returns 404 for unknown notes and routes', async () => {
    await request(app).get('/api/notes/nope').expect(404);
    await request(app).patch('/api/notes/nope').send({ title: 'x' }).expect(404);
    await request(app).delete('/api/notes/nope').expect(404);
    await request(app).get('/api/nope').expect(404);
  });

  it('rejects malformed JSON with 400', async () => {
    await request(app)
      .post('/api/notes')
      .set('Content-Type', 'application/json')
      .send('{"title": ')
      .expect(400);
  });

  it('never lets SQL in the query string escape', async () => {
    const res = await request(app).get('/api/notes?q=%27%20OR%201%3D1%20--').expect(200);
    assert.equal(res.body.items.length, 0);
  });
});
