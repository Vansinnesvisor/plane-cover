<template>
  <div class="panel left">
    <!-- Общие параметры -->
    <div class="block common">
      <div class="block-title">Общие параметры:</div>
      <div class="field-row">
        <label>Ширина области:</label>
        <input
          type="text"
          class="input-small"
          :value="config.canvasWidth.toString()"
          :disabled="isRunning"
          @input="updateConfig('canvasWidth', $event)"
        />
      </div>
      <div class="field-row">
        <label>Высота области:</label>
        <input
          type="text"
          class="input-small"
          :value="config.canvasHeight.toString()"
          :disabled="isRunning"
          @input="updateConfig('canvasHeight', $event)"
        />
      </div>
      <div class="field-row">
        <label>Количество препятствий:</label>
        <input
          type="text"
          class="input-small"
          :value="config.obstaclesCount.toString()"
          :disabled="isRunning"
          @input="updateConfig('obstaclesCount', $event)"
        />
      </div>
      <div class="field-row">
        <label>Минимальный радиус:</label>
        <input
          type="text"
          class="input-small"
          :value="config.minCircleRadius.toString()"
          :disabled="isRunning"
          @input="updateConfig('minCircleRadius', $event)"
        />
      </div>
      <div class="field-row">
        <label>Максимальный радиус:</label>
        <input
          type="text"
          class="input-small"
          :value="config.maxCircleRadius.toString()"
          :disabled="isRunning"
          @input="updateConfig('maxCircleRadius', $event)"
        />
      </div>
      <div class="field-row">
        <label>Начальная точка X:</label>
        <input
          type="text"
          class="input-small"
          :value="config.initPointX.toString()"
          :disabled="isRunning"
          @input="updateConfig('initPointX', $event)"
        />
      </div>
      <div class="field-row">
        <label>Начальная точка Y:</label>
        <input
          type="text"
          class="input-small"
          :value="config.initPointY.toString()"
          :disabled="isRunning"
          @input="updateConfig('initPointY', $event)"
        />
      </div>
      <div class="field-row">
        <label>Число экспериментов:</label>
        <input
          type="text"
          class="input-small"
          :value="config.experimentsCount.toString()"
          :disabled="isRunning"
          @input="updateConfig('experimentsCount', $event)"
        />
      </div>
      <div class="field-row">
        <label>Итераций алгоритмов:</label>
        <input
          type="text"
          class="input-small"
          :value="config.numIterations.toString()"
          :disabled="isRunning"
          @input="updateConfig('numIterations', $event)"
        />
      </div>
      <div class="field-row">
        <label>Гексагональная сетка:</label>
        <input
          type="checkbox"
          class="checkbox"
          :checked="config.useHexagonGrid"
          :disabled="isRunning"
          @change="updateConfig('useHexagonGrid', $event)"
        />
      </div>
    </div>

    <!-- Метод роя частиц -->
    <div class="block pso">
      <div class="block-title">Метод роя частиц:</div>
      <div class="field-row">
        <select
          class="input-full"
          :value="config.psoSelectIndex"
          :disabled="isRunning"
          @change="updateConfig('psoSelectIndex', $event)"
        >
          <option v-for="m in psoMethods" :key="m.value" :value="psoMethods.indexOf(m)">
            {{ m.label }}
          </option>
        </select>
      </div>
      <div class="field-row">
        <label>Коэффициент инерции:</label>
        <input
          type="text"
          class="input-small"
          :value="config.inertiaWeight.toString()"
          :disabled="isRunning"
          @input="updateConfig('inertiaWeight', $event)"
        />
      </div>
      <div class="field-row">
        <label>Когнитивный коэффициент:</label>
        <input
          type="text"
          class="input-small"
          :value="config.cognitiveWeight.toString()"
          :disabled="isRunning"
          @input="updateConfig('cognitiveWeight', $event)"
        />
      </div>
      <div class="field-row">
        <label>Социальный коэффициент:</label>
        <input
          type="text"
          class="input-small"
          :value="config.socialWeight.toString()"
          :disabled="isRunning"
          @input="updateConfig('socialWeight', $event)"
        />
      </div>
      <div class="field-row">
        <label>Количество частиц:</label>
        <input
          type="text"
          class="input-small"
          :value="config.swarmSize.toString()"
          :disabled="isRunning"
          @input="updateConfig('swarmSize', $event)"
        />
      </div>
    </div>

    <!-- Вороний алгоритм поиска -->
    <div class="block csa">
      <div class="block-title">Вороний алгоритм поиска:</div>
      <div class="field-row">
        <label>Длина полёта:</label>
        <input
          type="text"
          class="input-small"
          :value="config.crowFlyLength.toString()"
          :disabled="isRunning"
          @input="updateConfig('crowFlyLength', $event)"
        />
      </div>
      <div class="field-row">
        <label>Осведомленность:</label>
        <input
          type="text"
          class="input-small"
          :value="config.crowAwareness.toString()"
          :disabled="isRunning"
          @input="updateConfig('crowAwareness', $event)"
        />
      </div>
      <div class="field-row">
        <label>Размер стаи:</label>
        <input
          type="text"
          class="input-small"
          :value="config.crowSize.toString()"
          :disabled="isRunning"
          @input="updateConfig('crowSize', $event)"
        />
      </div>
    </div>

    <!-- Имитация отжига -->
    <div class="block sa">
      <div class="block-title">Имитация отжига:</div>
      <div class="field-row">
        <label>Температура:</label>
        <input
          type="text"
          class="input-small"
          :value="config.annealingTemperature.toString()"
          :disabled="isRunning"
          @input="updateConfig('annealingTemperature', $event)"
        />
      </div>
      <div class="field-row">
        <label>Коэффициент охлаждения:</label>
        <input
          type="text"
          class="input-small"
          :value="config.annealingAlpha.toString()"
          :disabled="isRunning"
          @input="updateConfig('annealingAlpha', $event)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits, computed } from 'vue';
import type { SimulationConfig } from '../types/simulation-config';

const props = defineProps<{
  config: SimulationConfig;
  isRunning: boolean;
}>();

const emit = defineEmits(['update:config']);

const psoMethods = computed(() => [
  { label: 'Базовый', value: 'МРЧ 1' },
  { label: 'Инерционный (статический)', value: 'МРЧ 2' },
  { label: 'Инерционный (динамический)', value: 'МРЧ 3' },
  { label: 'Канонический', value: 'МРЧ 4' },
  { label: 'Инерционный + Канонический', value: 'МРЧ 5' },
  { label: 'Полноинформированный', value: 'МРЧ 6' },
]);

const parseIntegerInput = (raw: string, fallback: number): number => {
  const cleaned = raw.replace(',', '.').trim();
  if (!/^[+-]?\d+$/.test(cleaned)) return fallback;
  const parsed = Number(cleaned);
  return Number.isInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647
    ? parsed
    : fallback;
};

const parseDecimalInput = (raw: string, fallback: number): number => {
  const cleaned = raw.replace(',', '.').trim();
  if (cleaned === '') return fallback;
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const updateConfig = (key: keyof SimulationConfig, event: Event): void => {
  const input = event.target as HTMLInputElement;
  let value: string | number | boolean = input.value;

  const currentValue = (props.config as unknown as Record<string, string | number | boolean>)[key];

  if (key === 'useHexagonGrid') {
    value = (input as HTMLInputElement).checked;
  } else if (
    key === 'psoSelectIndex' ||
    key === 'canvasWidth' ||
    key === 'canvasHeight' ||
    key === 'obstaclesCount' ||
    key === 'minCircleRadius' ||
    key === 'maxCircleRadius' ||
    key === 'initPointX' ||
    key === 'initPointY' ||
    key === 'experimentsCount' ||
    key === 'numIterations' ||
    key === 'swarmSize' ||
    key === 'crowSize'
  ) {
    value = parseIntegerInput(value.toString(), Number(currentValue));
  } else {
    value = parseDecimalInput(value.toString(), Number(currentValue));
  }

  emit('update:config', { ...props.config, [key]: value } as SimulationConfig);
};
</script>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  padding: 0;
  gap: 5px;
  overflow-y: auto;
  background: transparent;
  border: none;
}

.block {
  padding: 4px;
}

.block-title {
  font-weight: 700;
  font-size: 13px;
  margin-bottom: 4px;
  color: #111827;
}

.block.common {
  background: #b8ccf0;
}
.block.pso {
  background: #b5e6a2;
}
.block.csa {
  background: #f7f29e;
}
.block.sa {
  background: #f5b5b5;
}

.field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 12px;
}

.field-row label {
  flex: 1;
  margin-right: 8px;
  white-space: nowrap;
  color: #374151;
}

.field-row .input-small {
  width: 45px;
  padding: 2px 6px;
  font-size: 12px;
}

.field-row .input-full {
  width: 100%;
  padding: 2px 6px;
  font-size: 12px;
}

.field-row .checkbox {
  width: 14px;
  height: 14px;
}
</style>
