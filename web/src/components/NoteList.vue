<script setup>
import Icon from './Icon.vue';
import { relativeTime } from '../format.js';

defineProps({
  notes: { type: Array, required: true },
  activeId: { type: String, default: null },
  query: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  now: { type: Number, default: () => Date.now() },
});

defineEmits(['select', 'retry']);

function snippet(note) {
  const lines = note.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.join(' · ').slice(0, 110);
}
</script>

<template>
  <ul class="list" aria-label="Notes" :aria-busy="loading">
    <li v-if="notes.length === 0">
      <div class="list__empty">
        <template v-if="error">
          {{ error }}
          <br />
          <button type="button" class="btn" style="margin-top: 12px" @click="$emit('retry')">
            Try again
          </button>
        </template>
        <template v-else-if="loading">Loading your notes…</template>
        <template v-else-if="query">
          Nothing matches “{{ query }}”.<br />Try fewer words.
        </template>
        <template v-else>
          No notes yet.<br />Start with the button above.
        </template>
      </div>
    </li>

    <li v-for="note in notes" :key="note.id">
      <button
        type="button"
        class="note-item"
        :class="{ 'is-active': note.id === activeId }"
        :aria-current="note.id === activeId ? 'true' : undefined"
        @click="$emit('select', note.id)"
      >
        <span class="note-item__title">
          <Icon v-if="note.pinned" name="pin" :size="12" />
          {{ note.title }}
        </span>
        <span class="note-item__snippet" :class="{ 'is-blank': !note.content.trim() }">
          {{ snippet(note) || 'Empty note' }}
        </span>
        <span class="note-item__meta">{{ relativeTime(note.updatedAt, now) }}</span>
      </button>
    </li>
  </ul>
</template>
