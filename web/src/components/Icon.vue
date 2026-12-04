<script setup>
const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 16 },
});

const paths = {
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'm20 20-3.6-3.6'],
  plus: ['M12 5v14', 'M5 12h14'],
  pin: ['M9 4h6l-.9 5.4 2.9 2.9H7l2.9-2.9L9 4Z', 'M12 12.3V20'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'm6 7 1 13h10l1-13', 'M10 11v5.5', 'M14 11v5.5'],
  arrowLeft: ['M19 12H5', 'm12 19-7-7 7-7'],
  note: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z', 'M14 3v5h5'],
  undo: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  check: ['m5 13 4 4L19 7'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  alert: ['M12 3 2.5 20h19L12 3Z', 'M12 9v5', 'M12 17.2v.1'],
};
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="(d, i) in paths[props.name]" :key="i" :d="d" />
  </svg>
</template>
