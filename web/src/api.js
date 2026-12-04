const BASE = import.meta.env.VITE_API_URL ?? '';

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status}).`);
  }
  return payload;
}

export const api = {
  list: (q = '') => request(`/api/notes${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  create: (note) => request('/api/notes', { method: 'POST', body: note }),
  update: (id, patch) => request(`/api/notes/${id}`, { method: 'PATCH', body: patch }),
  remove: (id) => request(`/api/notes/${id}`, { method: 'DELETE' }),
  restore: (id) => request(`/api/notes/${id}/restore`, { method: 'POST' }),
};
