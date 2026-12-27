<template>
  <div class="block results-metrics">
    <div class="block-title">Результаты:</div>
    <div class="metric-row">
      <span class="metric-label">Используемый метод:</span>
      <span class="metric-value">{{ stats.method }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Количество кругов:</span>
      <span class="metric-value">{{ stats.circles }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Площадь кругов:</span>
      <span class="metric-value">{{ stats.square }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Время выполнения:</span>
      <span class="metric-value">{{ stats.time }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Оптимизация координаты X:</span>
      <span class="metric-value">{{ stats.bestX }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Оптимизация координаты Y:</span>
      <span class="metric-value">{{ stats.bestY }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Эксперимент:</span>
      <span class="metric-value">{{ stats.experiment }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Площадь области:</span>
      <span class="metric-value">{{ stats.area }}</span>
    </div>
    <div class="metric-row">
      <span class="metric-label">Непокрытая площадь:</span>
      <span class="metric-value">{{ stats.uncovered }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps } from 'vue';

interface SimulationStats {
  method: string;
  circles: string;
  square: string;
  time: string;
  bestX: string;
  bestY: string;
  experiment: string;
  area: string;
  uncovered: string;
}

defineProps<{
  stats: SimulationStats;
}>();
</script>

<style scoped>
.results-metrics {
  background: #d0e1ff;
  padding: 10px;
  margin-bottom: 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.metric-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 1.25;
}

.metric-label {
  flex: 1;
  color: #374151;
}

.block-title {
  font-weight: 700;
  font-size: 13px;
  margin-bottom: 4px;
  color: #111827;
}

.metric-value {
  font-weight: bold;
  min-width: 40px;
  text-align: right;
  color: #111827;
}
</style>
