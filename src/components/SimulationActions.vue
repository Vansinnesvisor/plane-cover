<template>
  <div class="block actions">
    <div class="block-title">Действия:</div>
    <button class="btn" :disabled="isRunning" @click="emit('generate-plan')">
      Сгенерировать план
    </button>
    <button class="btn" :disabled="isRunning" @click="emit('run-std')">Покрытие области</button>
    <button class="btn" :disabled="isRunning" @click="emit('run-pso')">Метод роя частиц</button>
    <button class="btn" :disabled="isRunning" @click="emit('run-csa')">
      Вороний алгоритм поиска
    </button>
    <button class="btn" :disabled="isRunning" @click="emit('run-sa')">Имитация отжига</button>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits } from 'vue';

defineProps<{
  isRunning: boolean;
}>();

const emit = defineEmits(['generate-plan', 'run-std', 'run-pso', 'run-csa', 'run-sa']);
</script>

<style scoped>
.actions {
  background: #dce1e7;
  padding: 10px;
  margin-bottom: 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.btn {
  width: 100%;
  padding: 6px 12px;
  margin-bottom: 6px;
  font-size: 13px;
  cursor: pointer;
  background: #dfe8f7;
  border: 1px solid #999;
  border-radius: 2px;
  color: #000;
  transition:
    background 0.15s,
    border-color 0.15s;
}

.btn:hover:not(:disabled) {
  background: #cfd8f0;
  border-color: #7a7a7a;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: #f8fafc;
}

.block-title {
  font-weight: 700;
  font-size: 13px;
  color: #111827;
  margin-bottom: 6px;
}

.btn.clear-btn {
  background: #f1b9b9;
}

.btn.clear-btn:hover:not(:disabled) {
  background: #e8a0a0;
}
</style>
