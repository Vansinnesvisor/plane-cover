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

<style scoped>
.table-block {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: #d0e1ff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  box-sizing: border-box;
}

.table-wrap {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
}

.table-scroll {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: auto;
  display: block;
}

.data-table {
  width: max-content;
  min-width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}

.data-table th,
.data-table td {
  border: 1px solid #dee9ec;
  padding: 3px 5px;
  white-space: nowrap;
  text-align: left;
}

.data-table th {
  background: #f8fafc;
  font-weight: bold;
  position: sticky;
  top: 0;
  z-index: 1;
}

.table-buttons {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
  width: 100%;
  padding-top: 6px;
  padding-right: 8px;
  padding-bottom: 8px;
  padding-left: 8px;
  border-top: 1px solid #dee9ec;
  background: #f8fafc;
  box-sizing: border-box;
}

.table-buttons .btn {
  flex: 1;
  width: 100%;
  box-sizing: border-box;
}

.btn {
  width: 100%;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #111827;
  transition:
    background 0.15s,
    border-color 0.15s;
}

.btn:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
}

.btn.save-btn {
  background: #dfe8f7;
}
</style>
