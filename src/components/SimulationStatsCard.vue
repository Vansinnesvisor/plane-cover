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
