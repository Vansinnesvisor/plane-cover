<template>
  <div class="block table-block settings-table">
    <div class="block-title">Настройки:</div>
    <div class="table-wrap">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Номер</th>
              <th>Радиус</th>
              <th>Цена</th>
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
