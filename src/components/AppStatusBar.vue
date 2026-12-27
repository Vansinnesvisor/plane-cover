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

<style scoped>
.status-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 28px;
  padding: 0 10px;
  background: #ffffff;
  border-top: 1px solid #cbd5e1;
  overflow: hidden;
  user-select: none;
}

.progress-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: #93c5fd;
  z-index: 0;
  transition: width 0.15s linear;
  width: 0%;
}

.status-text {
  position: relative;
  z-index: 1;
  color: #111827;
  font-size: 13px;
}

.status-dim {
  position: relative;
  z-index: 1;
  color: #111827;
  font-size: 13px;
  white-space: nowrap;
}
</style>
