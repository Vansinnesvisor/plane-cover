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
