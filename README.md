# Marginalia

A small, fast notes app: **Vue 3** single-page frontend, **Express** REST API, **SQLite** storage.

**Live demo:** https://marginalia.insightzing.com

![Marginalia — a note open in the app](docs/screenshot.png)

> Marginalia (n. plural) — notes written in the margins of a page. The UI is built around that
> idea: paper-toned surfaces, a serif display face, and as little chrome as possible between you
> and the text.

---

## What it does

- Create a note with a title and body.
- Browse every note in a list, newest first, with pinned notes on top.
- Search titles and bodies as you type (server-side `LIKE`, case-insensitive).
- Edit inline — title and body autosave ~650 ms after you stop typing, with a save indicator.
- Delete from a confirmation dialog, with an **Undo** toast (deletes are soft).
- Pin/unpin a note to keep it at the top.
- Responsive: two panes on desktop, one pane at a time on mobile.
- Light and dark themes from `prefers-color-scheme`.

## Stack

| Layer    | Choice                                   | Why |
|----------|------------------------------------------|-----|
| Frontend | Vue 3 (`<script setup>`), Vite           | Vue is the team's core framework; Vite keeps the build under a second. |
| Backend  | Node.js 20+, Express 4                   | Smallest thing that cleanly expresses a REST resource. |
| Database | SQLite via `better-sqlite3`              | File-based, zero setup, synchronous API — ideal for a single-node app. |
| Tests    | `node:test` + `supertest`                | No test framework dependency; the API is exercised over real HTTP. |
| Styling  | Hand-written CSS custom properties       | Full control of the type scale, no utility-class noise, ~12 kB. |

No frontend state library, no ORM, no CSS framework. The whole client is ~100 kB of JS.

## Quick start

```bash
git clone <this repo> marginalia && cd marginalia
npm install            # installs the server and web workspaces
npm run build          # builds the Vue app into web/dist
npm start              # http://localhost:3000
```

The Express server serves the built SPA and the API from the same origin, so there is no CORS
configuration and no second process in production.

### Development

Two terminals:

```bash
npm run dev:api        # Express on :3000 (node --watch)
npm run dev:web        # Vite on :5173 with /api proxied to :3000
```

`NODE_ENV` is not `production` in dev, which enables the CORS exception for `localhost:5173`.

### Tests

```bash
npm test
```

12 API tests over an in-memory database — create, list ordering, search, read, partial update,
soft delete + restore, validation, 404s, malformed JSON and SQL-injection-shaped input.

## API

`GET /api/health` → `{ ok, uptime }`

| Method | Path                     | Body                            | Result |
|--------|--------------------------|---------------------------------|--------|
| GET    | `/api/notes?q=`          | —                               | `{ items: Note[] }` |
| POST   | `/api/notes`             | `{ title, content? }`           | `201 Note` |
| GET    | `/api/notes/:id`         | —                               | `Note` or `404` |
| PATCH  | `/api/notes/:id`         | any of `title`, `content`, `pinned` | `Note` or `404` |
| DELETE | `/api/notes/:id`         | —                               | `204` or `404` |
| POST   | `/api/notes/:id/restore` | —                               | `Note` (undo) |

`Note` = `{ id, title, content, pinned, createdAt, updatedAt }`. Timestamps are ISO-8601 UTC.

Validation returns `422` with `{ error }` for empty/oversized titles, non-string bodies, or an
empty PATCH. Unknown routes return `404` JSON; malformed JSON returns `400`.

## Data model

```sql
CREATE TABLE notes (
  id         TEXT PRIMARY KEY,       -- UUID v4
  title      TEXT NOT NULL,
  content    TEXT NOT NULL DEFAULT '',
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT                    -- soft delete; NULL means live
);
```

Deleting sets `deleted_at` instead of removing the row. That is what makes the Undo toast
possible without keeping a copy of the note in the browser, and it keeps the door open for a
trash view later. Live rows are read through a partial index on
`(deleted_at, pinned DESC, updated_at DESC)`.

## Design decisions

- **Same-origin deploy.** One process serves the SPA and the API. Fewer moving parts, no CORS in
  production, and the API is reachable at the same host the reviewer already has open.
- **Autosave with a debounce, not a Save button.** Notes are small; losing a sentence is worse
  than an extra PATCH. The status pill shows `Saving… → Saved` and flips to a red error state if
  the request fails, so the failure is visible instead of silent.
- **Soft delete + Undo.** A confirmation dialog alone still punishes a misclick. The dialog
  prevents accidents; the toast makes the remaining ones reversible.
- **Server owns identity and time.** The client never sends `id`, `createdAt` or `updatedAt`;
  the API ignores them if present. That keeps one source of truth and makes the API safe to call
  from anything, not just this UI.
- **Hand-rolled validation** instead of a schema library: the payload is three fields. A
  dependency would have cost more than the 40 lines it replaced.
- **Rate limit at the edge of `/api`** (300 req/min/IP, in-memory) — cheap insurance for a demo
  that is publicly reachable.

## Deployment

The app is a single Node process with a writable SQLite file, so it runs anywhere that can run
`npm start`:

- **Docker** (bonus requirement): `docker compose up --build` → http://localhost:3000, with the
  database on a named volume so it survives restarts.
- **Node host** (how the live demo runs): `npm install && npm run build && npm start`, with
  `PORT` and `DB_FILE` set by the platform.

Environment variables: `PORT` (default `3000`), `DB_FILE` (default `server/data/notes.db`),
`PUBLIC_DIR` (optional override for the built SPA).

## Development process (AI use)

I used an AI coding agent as a pair programmer for scaffolding and for reviewing my own work,
and kept the decisions myself. Three concrete examples:

**1. Design direction — from generic dashboard to a "paper" surface**

- *Prompt:* "Give me a notes app UI that feels like a printed book page: warm paper background,
  serif display type for titles, one accent colour, and no card-grid dashboard look. Provide CSS
  custom properties for light and dark themes."
- *Output:* a token set (paper/ink/muted/accent) plus a sidebar + editor layout using pure black
  text, 8 px radii and a gradient primary button.
- *What I changed:* replaced `#000` with a warm near-black (`#17140f`), cut the gradient button
  for a flat accent, reduced the corner radius, and removed two decorative shadows. I also added
  explicit `:focus-visible` rings and a `prefers-reduced-motion` block, which the output did not
  include.
- *Why:* the pure-black text and gradient button read as a SaaS dashboard, not paper. Flat
  surfaces and one accent keep the eye on the text; the accessibility bits are non-negotiable.

**2. API shape — PATCH instead of PUT, soft delete, explicit status codes**

- *Prompt:* "Design a REST API for notes with create, list, search, update and delete. The client
  autosaves single fields. Show validation and error handling in Express."
- *Output:* a `PUT /notes/:id` that replaced the whole document, hard `DELETE`, and `400` for
  every validation failure.
- *What I changed:* switched update to `PATCH` with partial validation (so autosave can send only
  the field that changed), made delete a soft delete plus a `POST /:id/restore`, and split `400`
  (malformed JSON) from `422` (well-formed but invalid). Added the rule that the server ignores
  client-supplied `id`/timestamps.
- *Why:* a full-document `PUT` from a debounced autosave can clobber a concurrent edit and sends
  the whole body on every keystroke pause. Soft delete is what makes Undo honest. The status-code
  split lets the UI tell "you sent bad JSON" apart from "your title is empty".

**3. Tests — from happy paths to the failure modes**

- *Prompt:* "Write supertest tests for this Express notes API, one per endpoint."
- *Output:* five tests covering create/list/get/update/delete on the happy path only.
- *What I changed:* added ordering (pinned then newest), case-insensitive search, partial update,
  restore-after-delete, 422 validation, 404 for unknown note *and* unknown route, malformed JSON,
  and a `q=%27%20OR%201` style input to prove the parameterised query holds. Moved the suite onto
  an in-memory database so runs are isolated.
- *Why:* the happy path is the part least likely to break. The tests that earn their keep are the
  ones around validation and deletion, which is where this app's behaviour is actually defined.

## Project structure

```
.
├── server/
│   ├── src/
│   │   ├── app.js          # Express app: routes, validation, static SPA
│   │   ├── notes.js        # repository + validateNote()
│   │   ├── db.js           # SQLite connection and schema
│   │   └── index.js        # process entry: config, listen, shutdown
│   └── test/notes.test.js  # 12 API tests (node:test + supertest)
├── web/
│   └── src/
│       ├── App.vue         # shell, list, editor, keyboard shortcuts
│       ├── api.js          # fetch wrapper with error normalisation
│       ├── format.js       # relative timestamps
│       ├── styles.css      # design tokens and layout
│       └── components/     # NoteList, NoteEditor, ConfirmDialog, ToastStack, Icon
├── Dockerfile
└── docker-compose.yml
```

## Keyboard

`⌘K` / `Ctrl+K` focus search · `⌘S` / `Ctrl+S` save immediately · `Esc` close a dialog, clear the search, or leave the editor.

## What I would do next

- A trash view backed by the existing `deleted_at` column, with a retention window.
- Optimistic updates for pin/delete (the API is already idempotent enough for it).
- Full-text search with SQLite FTS5 once notes grow past a few thousand rows.
- Auth + per-user rows if this ever became multi-tenant.
