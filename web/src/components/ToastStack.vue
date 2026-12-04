<script setup>
defineProps({
  toasts: { type: Array, required: true },
});

defineEmits(['dismiss', 'action']);
</script>

<template>
  <Teleport to="body">
    <div class="toasts" role="status" aria-live="polite">
      <TransitionGroup name="rise">
        <div v-for="toast in toasts" :key="toast.id" class="toast">
          <span class="toast__text">{{ toast.message }}</span>
          <button v-if="toast.action" type="button" @click="$emit('action', toast)">
            {{ toast.action.label }}
          </button>
          <button type="button" aria-label="Dismiss" @click="$emit('dismiss', toast.id)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.rise-enter-active,
.rise-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.rise-enter-from,
.rise-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
