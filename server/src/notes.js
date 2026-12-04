import { randomUUID } from 'node:crypto';

const MAX_TITLE = 120;
const MAX_CONTENT = 20_000;

const rowToNote = (row) => ({
  id: row.id,
  title: row.title,
  content: row.content,
  pinned: Boolean(row.pinned),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/**
 * Validates a create/update payload.
 * Returns { value } on success or { error } with a human-readable message.
 */
export function validateNote(input, { partial = false } = {}) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const value = {};

  if (!partial || input.title !== undefined) {
    if (typeof input.title !== 'string') {
      return { error: '`title` must be a string.' };
    }
    const title = input.title.trim();
    if (title.length === 0) return { error: '`title` cannot be empty.' };
    if (title.length > MAX_TITLE) {
      return { error: `\`title\` must be ${MAX_TITLE} characters or fewer.` };
    }
    value.title = title;
  }

  if (input.content !== undefined) {
    if (typeof input.content !== 'string') {
      return { error: '`content` must be a string.' };
    }
    if (input.content.length > MAX_CONTENT) {
      return { error: `\`content\` must be ${MAX_CONTENT} characters or fewer.` };
    }
    value.content = input.content;
  } else if (!partial) {
    value.content = '';
  }

  if (input.pinned !== undefined) {
    if (typeof input.pinned !== 'boolean') {
      return { error: '`pinned` must be a boolean.' };
    }
    value.pinned = input.pinned;
  }

  if (partial && Object.keys(value).length === 0) {
    return { error: 'Nothing to update. Send `title`, `content` or `pinned`.' };
  }

  return { value };
}

export function createNotesRepository(db) {
  const statements = {
    listLive: db.prepare(
      `SELECT * FROM notes
        WHERE deleted_at IS NULL
        ORDER BY pinned DESC, updated_at DESC`,
    ),
    searchLive: db.prepare(
      `SELECT * FROM notes
        WHERE deleted_at IS NULL
          AND (title LIKE @term OR content LIKE @term)
        ORDER BY pinned DESC, updated_at DESC`,
    ),
    findLive: db.prepare(
      'SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL',
    ),
    insert: db.prepare(
      `INSERT INTO notes (id, title, content, pinned, created_at, updated_at)
       VALUES (@id, @title, @content, @pinned, @createdAt, @updatedAt)`,
    ),
    update: db.prepare(
      `UPDATE notes
          SET title = @title, content = @content, pinned = @pinned,
              updated_at = @updatedAt
        WHERE id = @id AND deleted_at IS NULL`,
    ),
    softDelete: db.prepare(
      'UPDATE notes SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL',
    ),
    restore: db.prepare(
      'UPDATE notes SET deleted_at = NULL, updated_at = ? WHERE id = ?',
    ),
  };

  return {
    list(query = '') {
      const term = query.trim();
      const rows = term
        ? statements.searchLive.all({ term: `%${term}%` })
        : statements.listLive.all();
      return rows.map(rowToNote);
    },

    find(id) {
      const row = statements.findLive.get(id);
      return row ? rowToNote(row) : null;
    },

    create({ title, content = '' }) {
      const now = new Date().toISOString();
      const row = {
        id: randomUUID(),
        title,
        content,
        pinned: 0,
        createdAt: now,
        updatedAt: now,
      };
      statements.insert.run(row);
      return this.find(row.id);
    },

    update(id, patch) {
      const current = this.find(id);
      if (!current) return null;

      statements.update.run({
        id,
        title: patch.title ?? current.title,
        content: patch.content ?? current.content,
        pinned: patch.pinned === undefined ? Number(current.pinned) : Number(patch.pinned),
        updatedAt: new Date().toISOString(),
      });
      return this.find(id);
    },

    /** Returns true when a live note was deleted. */
    remove(id) {
      return statements.softDelete.run(new Date().toISOString(), id).changes > 0;
    },

    /** Returns the restored note, or null when no such note exists. */
    restore(id) {
      const changed = statements.restore.run(new Date().toISOString(), id).changes > 0;
      return changed ? this.find(id) : null;
    },
  };
}
