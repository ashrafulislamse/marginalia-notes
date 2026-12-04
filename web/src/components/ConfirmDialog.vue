<script setup>
import { onMounted, ref } from 'vue';

defineProps({
  title: { type: String, required: true },
  body: { type: String, required: true },
  confirmLabel: { type: String, default: 'Delete' },
});

const emit = defineEmits(['confirm', 'cancel']);
const cancelEl = ref(null);

onMounted(() => cancelEl.value?.focus());
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('cancel')">
      <div
        class="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-body"
        @keydown.esc.stop="emit('cancel')"
      >
        <h2 id="dialog-title">{{ title }}</h2>
        <p id="dialog-body">{{ body }}</p>

        <div class="dialog__actions">
          <button ref="cancelEl" type="button" class="btn" @click="emit('cancel')">
            Cancel
          </button>
          <button type="button" class="btn btn--danger" @click="emit('confirm')">
            {{ confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
