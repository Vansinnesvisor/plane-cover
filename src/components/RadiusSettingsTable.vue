<template>
  <div class="block table-block settings-table">
    <div class="block-title">Настройки:</div>
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Number</th>
            <th>Radius</th>
            <th>Cost</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, index) in settings" :key="s.Number">
            <td>{{ s.Number }}</td>
            <td>
              <input
                type="text"
                class="input-small"
                :value="s.Radius.toString()"
                @input="editRadius(index, $event)"
              />
            </td>
            <td>
              <input
                type="text"
                class="input-small"
                :value="s.Cost.toString()"
                @input="editCost(index, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="table-buttons">
      <button class="btn" @click="emit('add-row')">Добавить</button>
      <button class="btn" @click="emit('clear-settings')">Очистить</button>
      <button class="btn save-btn" @click="emit('save-settings')">Сохранить</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits } from 'vue';
import { TableSettings } from '../types/table-settings';

const props = defineProps<{
  settings: TableSettings[];
}>();

const emit = defineEmits(['add-row', 'clear-settings', 'save-settings', 'update-settings']);

const parseNum = (value: string, fallback: number): number => {
  const cleaned = value.replace(',', '.').trim();
  if (cleaned === '') return fallback;
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const parseRadius = (value: string, fallback: number): number => {
  const cleaned = value.trim();
  if (!/^[+-]?\d+$/.test(cleaned)) return fallback;
  const parsed = Number(cleaned);
  return Number.isInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647
    ? parsed
    : fallback;
};

const editRadius = (index: number, event: Event): void => {
  const input = event.target as HTMLInputElement;
  const value = parseRadius(input.value, props.settings[index].Radius);
  const updated = [...props.settings];
  updated[index] = new TableSettings(updated[index].Number, value, updated[index].Cost);
  emit('update-settings', updated);
};

const editCost = (index: number, event: Event): void => {
  const input = event.target as HTMLInputElement;
  const value = parseNum(input.value, props.settings[index].Cost);
  const updated = [...props.settings];
  updated[index] = new TableSettings(updated[index].Number, updated[index].Radius, value);
  emit('update-settings', updated);
};
</script>

<style scoped>
.table-block {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #d0e1ff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.table-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table th,
.data-table td {
  border: 1px solid #dee9ec;
  padding: 4px 6px;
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
  padding-top: 6px;
  padding-right: 8px;
  padding-bottom: 8px;
  padding-left: 8px;
  border-top: 1px solid #dee9ec;
  background: #f8fafc;
}

.table-buttons .btn {
  flex: 1;
}

.input-small {
  width: 50px;
  padding: 4px 8px;
  font-size: 13px;
}

.btn {
  width: 100%;
  padding: 6px 12px;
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

.btn:hover {
  background: #cfd8f0;
  border-color: #7a7a7a;
}

.btn.save-btn {
  background: #dfe8f7;
}
</style>
