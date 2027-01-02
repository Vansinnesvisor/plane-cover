<template>
  <div class="block table-block">
    <div class="block-title">Результаты:</div>
    <div class="table-wrap">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Method</th>
              <th>Circles</th>
              <th>Square</th>
              <th>Cost</th>
              <th>Time</th>
              <th>BestX</th>
              <th>BestY</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in results" :key="r.Method + r.Time">
              <td>{{ r.Method }}</td>
              <td>{{ r.Circles }}</td>
              <td>{{ Number(r.Square).toFixed(2) }}</td>
              <td>{{ Number(r.Cost).toFixed(2) }}</td>
              <td>{{ r.Time }}</td>
              <td>{{ Number(r.BestX).toFixed(2) }}</td>
              <td>{{ Number(r.BestY).toFixed(2) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <div class="table-buttons">
      <button class="btn" @click="emit('clear-results')">Очистить</button>
      <button class="btn save-btn" @click="emit('save-results')">Сохранить</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits } from 'vue';
import type { TableResults } from '../types/table-settings';

defineProps<{
  results: TableResults[];
}>();

const emit = defineEmits(['clear-results', 'save-results']);
</script>
