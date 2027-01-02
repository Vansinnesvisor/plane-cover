<template>
  <div class="status-bar">
    <div class="progress-fill" :style="{ width: `${Math.min(100, Math.max(0, progress))}%` }"></div>
    <span class="status-text">{{ status }}</span>
    <span class="status-dim">{{ width }} x {{ height }}</span>
  </div>
</template>

<script setup lang="ts">
import { defineProps } from 'vue';

defineProps<{
  status: string;
  progress: number;
  width: number;
  height: number;
}>();
</script>
