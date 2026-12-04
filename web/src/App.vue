<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
import Icon from './components/Icon.vue';
import NoteEditor from './components/NoteEditor.vue';
import NoteList from './components/NoteList.vue';
import ToastStack from './components/ToastStack.vue';
import { api } from './api.js';

const notes = ref([]);
const query = ref('');
const activeId = ref(null);
const loading = ref(true);
const loadError = ref('');
const pane = ref('list');
const status = ref('idle');
const confirmTarget = ref(null);
const toasts = ref([]);
const searchEl = ref(null);
const now = ref(Date.now());

const active = computed(() => notes.value.find((n) => n.id === activeId.value) ?? null);

/* ---------------- toasts ---------------- */
let toastSeq = 0;
const toastTimers = new Set();

function pushToast(message, action = null, ttl = 6000) {
  const id = ++toastSeq;
  toasts.value.push({ id, message, action });
  toastTimers.add(setTimeout(() => dismissToast(id), ttl));
}

function dismissToast(id) {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

/* ---------------- loading ---------------- */
let listSeq = 0;

async function loadNotes(q = query.value) {
  const seq = ++listSeq;
  loading.value = true;

  try {
    const { items } = await api.list(q);
    if (seq !== listSeq) return;
    notes.value = items;
    loadError.value = '';
  } catch (err) {
    if (seq !== listSeq) return;
    loadError.value = err.message;
  } finally {
    if (seq === listSeq) loading.value = false;
  }
}

/* ---------------- autosave ---------------- */
// Saves are queued per note, so switching notes mid-typing cannot
// drop an edit or write one note's text into another.
const pendingById = new Map();
const inFlight = new Set();
const timers = new Map();
let failed = false;

function syncStatus() {
  if (failed) status.value = 'error';
  else if (pendingById.size || inFlight.size) status.value = 'saving';
  else if (status.value !== 'idle') status.value = 'saved';
}

function edit(patch) {
  const note = active.value;
  if (!note) return;

  Object.assign(note, patch);
  note.updatedAt = new Date().toISOString();

  pendingById.set(note.id, { ...(pendingById.get(note.id) ?? {}), ...patch });
  failed = false;
  syncStatus();

  clearTimeout(timers.get(note.id));
  timers.set(
    note.id,
    setTimeout(() => {
      timers.delete(note.id);
      flushSave(note.id);
    }, 650),
  );
}

async function flushSave(id) {
  if (!id) return;

  clearTimeout(timers.get(id));
  timers.delete(id);

  const patch = pendingById.get(id);
  if (!patch || inFlight.has(id)) return;

  pendingById.delete(id);
  inFlight.add(id);
  syncStatus();

  try {
    const saved = await api.update(id, patch);
    const local = notes.value.find((n) => n.id === id);
    if (local) local.updatedAt = saved.updatedAt;
    failed = false;
  } catch (err) {
    failed = true;
    pendingById.set(id, { ...patch, ...(pendingById.get(id) ?? {}) });
    pushToast(`Save failed — ${err.message}`, {
      label: 'Retry',
      run: () => flushSave(id),
    });
  } finally {
    inFlight.delete(id);
    syncStatus();
    if (!failed && pendingById.has(id)) flushSave(id);
  }
}

function flushAll() {
  for (const id of [...pendingById.keys()]) flushSave(id);
}

/* ---------------- actions ---------------- */
function select(id) {
  if (id !== activeId.value) {
    flushAll();
    activeId.value = id;
    status.value = pendingById.size ? 'saving' : 'idle';
  }
  pane.value = 'editor';
}

async function create() {
  flushAll();

  try {
    const note = await api.create({ title: 'Untitled note', content: '' });
    notes.value.unshift(note);
    activeId.value = note.id;
    pane.value = 'editor';
    status.value = 'idle';

    if (query.value) {
      query.value = '';
      await loadNotes('');
    }

    await nextTick();
  } catch (err) {
    pushToast(`Could not create a note — ${err.message}`);
  }
}

function togglePin() {
  if (!active.value) return;
  edit({ pinned: !active.value.pinned });
  flushSave(active.value.id);
}

function askRemove() {
  if (active.value) confirmTarget.value = active.value;
}

async function confirmRemove() {
  const target = confirmTarget.value;
  confirmTarget.value = null;
  if (!target) return;

  pendingById.delete(target.id);
  clearTimeout(timers.get(target.id));
  timers.delete(target.id);

  try {
    await api.remove(target.id);
    notes.value = notes.value.filter((n) => n.id !== target.id);

    if (activeId.value === target.id) {
      activeId.value = null;
      pane.value = 'list';
    }

    pushToast(
      `Deleted “${truncate(target.title)}”`,
      { label: 'Undo', run: () => restore(target.id) },
      8000,
    );
  } catch (err) {
    pushToast(`Could not delete — ${err.message}`);
  }
}

async function restore(id) {
  try {
    await api.restore(id);
    await loadNotes();
    const restored = notes.value.find((n) => n.id === id);
    if (restored) {
      activeId.value = id;
      pane.value = 'editor';
    }
    pushToast('Note restored');
  } catch (err) {
    pushToast(`Could not restore — ${err.message}`);
  }
}

const truncate = (text, max = 28) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/* ---------------- search ---------------- */
let searchTimer = null;

watch(query, (value) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    flushAll();
    loadNotes(value);
  }, 220);
});

function focusSearch() {
  pane.value = 'list';
  searchEl.value?.focus();
  searchEl.value?.select();
}

/* ---------------- keyboard ---------------- */
function onKeydown(event) {
  const modifier = event.metaKey || event.ctrlKey;

  if (modifier && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    focusSearch();
    return;
  }

  if (modifier && event.key.toLowerCase() === 's') {
    event.preventDefault();
    flushAll();
    return;
  }

  if (event.key !== 'Escape') return;

  if (confirmTarget.value) {
    confirmTarget.value = null;
    return;
  }

  if (document.activeElement === searchEl.value) {
    if (query.value) query.value = '';
    else searchEl.value.blur();
    return;
  }

  if (pane.value === 'editor' && window.matchMedia('(max-width: 860px)').matches) {
    flushAll();
    pane.value = 'list';
  }
}

/* ---------------- lifecycle ---------------- */
let ticker = null;

onMounted(async () => {
  await loadNotes('');

  // On a wide screen there is room for both panes, so open the most
  // recent note instead of showing an empty editor beside a full list.
  if (!activeId.value && notes.value.length && window.matchMedia('(min-width: 860px)').matches) {
    activeId.value = notes.value[0].id;
  }

  window.addEventListener('keydown', onKeydown);

  // Keeps "2 min ago" honest without refetching.
  ticker = setInterval(() => {
    now.value = Date.now();
  }, 30_000);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  clearInterval(ticker);
  clearTimeout(searchTimer);
  for (const t of timers.values()) clearTimeout(t);
  for (const t of toastTimers) clearTimeout(t);
});

// Best-effort flush when the tab is hidden; the queued PATCH fires on the
// next tick if the page survives, and the server keeps whatever landed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushAll();
});
</script>

<template>
  <div class="shell" :data-pane="pane">
    <aside class="sidebar">
      <header class="brand">
        <span class="brand__mark" aria-hidden="true">M</span>
        <div>
          <h1 class="brand__name">Marginalia</h1>
          <p class="brand__tag">notes, quietly kept</p>
        </div>
      </header>

      <div class="sidebar__tools">
        <label class="search">
          <Icon name="search" :size="15" />
          <input
            ref="searchEl"
            v-model="query"
            type="search"
            placeholder="Search notes"
            aria-label="Search notes"
          />
          <kbd>⌘K</kbd>
        </label>

        <button type="button" class="new-note" @click="create">
          <Icon name="plus" :size="15" /> New note
        </button>
      </div>

      <div class="list-head">
        <h2>{{ query ? 'Results' : 'Notes' }}</h2>
        <span>{{ notes.length }}</span>
      </div>

      <NoteList
        :notes="notes"
        :active-id="activeId"
        :query="query"
        :loading="loading"
        :error="loadError"
        :now="now"
        @select="select"
        @retry="loadNotes()"
      />

      <footer class="sidebar__foot">
        <span><span class="dot" />SQLite · autosave</span>
        <span>v1.0</span>
      </footer>
    </aside>

    <NoteEditor
      :note="active"
      :status="status"
      :now="now"
      :has-notes="notes.length > 0"
      @edit="edit"
      @pin="togglePin"
      @remove="askRemove"
      @create="create"
      @back="pane = 'list'"
    />

    <ConfirmDialog
      v-if="confirmTarget"
      title="Delete this note?"
      :body="`“${truncate(confirmTarget.title, 60)}” will be removed. You can undo right after.`"
      confirm-label="Delete note"
      @confirm="confirmRemove"
      @cancel="confirmTarget = null"
    />

    <ToastStack
      :toasts="toasts"
      @dismiss="dismissToast"
      @action="(toast) => { dismissToast(toast.id); toast.action.run(); }"
    />
  </div>
</template>
