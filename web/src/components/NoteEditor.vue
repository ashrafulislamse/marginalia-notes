<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import Icon from './Icon.vue';
import { relativeTime, wordCount } from '../format.js';

const props = defineProps({
  note: { type: Object, default: null },
  status: { type: String, default: 'idle' },
  now: { type: Number, default: () => Date.now() },
  hasNotes: { type: Boolean, default: false },
});

const emit = defineEmits(['edit', 'pin', 'remove', 'back', 'create']);

const titleEl = ref(null);
const bodyEl = ref(null);

const words = computed(() => (props.note ? wordCount(props.note.content) : 0));

const statusLabel = computed(
  () =>
    ({
      idle: 'Up to date',
      saving: 'Saving…',
      saved: 'Saved',
      error: 'Save failed',
    })[props.status] ?? 'Up to date',
);

function focusIfFresh() {
  const note = props.note;
  if (!note) return;
  if (note.title !== 'Untitled note' || note.content !== '') return;
  titleEl.value?.focus();
  titleEl.value?.select();
}

watch(
  () => props.note?.id,
  async (id) => {
    if (!id) return;
    await nextTick();
    focusIfFresh();
  },
  { flush: 'post' },
);

onMounted(async () => {
  await nextTick();
  focusIfFresh();
});
</script>

<template>
  <section class="editor-shell" aria-label="Editor">
    <header v-if="note" class="editor-bar">
      <button
        type="button"
        class="icon-btn back-btn"
        aria-label="Back to notes"
        @click="$emit('back')"
      >
        <Icon name="arrowLeft" :size="18" />
      </button>

      <div class="editor-bar__spacer" />

      <template>
        <span class="status" :data-state="status" aria-live="polite">
          <span class="status__dot" />
          {{ statusLabel }}
        </span>

        <button
          type="button"
          class="icon-btn"
          :class="{ 'is-on': note.pinned }"
          :aria-pressed="note.pinned"
          :aria-label="note.pinned ? 'Unpin note' : 'Pin note'"
          :title="note.pinned ? 'Unpin note' : 'Pin note'"
          @click="$emit('pin')"
        >
          <Icon name="pin" :size="16" />
        </button>

        <button
          type="button"
          class="icon-btn is-danger"
          aria-label="Delete note"
          title="Delete note"
          @click="$emit('remove')"
        >
          <Icon name="trash" :size="16" />
        </button>
      </template>
    </header>

    <Transition name="fade" mode="out-in">
      <div v-if="!note" key="blank" class="blank">
        <div class="blank__inner">
          <span class="blank__mark"><Icon name="note" :size="20" /></span>
          <h2>Nothing open</h2>
          <p v-if="hasNotes">Choose a note on the left, or start a fresh page.</p>
          <p v-else>Start a fresh page — it saves as you type.</p>
          <button type="button" class="new-note" @click="$emit('create')">
            <Icon name="plus" :size="15" /> New note
          </button>
        </div>
      </div>

      <div v-else :key="note.id" class="editor-scroll">
        <Transition name="swap" appear>
          <div class="editor">
            <p class="editor__kicker">
              {{ note.pinned ? 'Pinned note' : 'Note' }}
            </p>

            <input
              ref="titleEl"
              class="editor__title"
              :value="note.title"
              placeholder="Untitled note"
              maxlength="120"
              aria-label="Note title"
              spellcheck="false"
              @input="$emit('edit', { title: $event.target.value })"
              @keydown.enter.prevent="bodyEl?.focus()"
            />

            <p class="editor__byline">
              Edited {{ relativeTime(note.updatedAt, now) }} · {{ words }}
              {{ words === 1 ? 'word' : 'words' }}
            </p>

            <div class="rule" />

            <textarea
              ref="bodyEl"
              class="editor__body"
              :value="note.content"
              placeholder="Start writing. Everything saves as you type."
              aria-label="Note body"
              spellcheck="true"
              @input="$emit('edit', { content: $event.target.value })"
            />
          </div>
        </Transition>
      </div>
    </Transition>
  </section>
</template>
