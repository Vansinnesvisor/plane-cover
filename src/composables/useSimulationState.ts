/**
 * Реактивное состояние симуляции покрытия PlaneCover.
 *
 * Хранит конфигурацию симуляции, данные для канваса (пиксели, полигоны, круги),
 * флаги видимости интерфейса, статусную строку и прогресс, настройки радиусов
 * и вычисляемую карточку текущих показателей.
 */

import { ref, shallowRef, computed, type Ref } from 'vue';
import type { SimulationConfig } from '../types/simulation-config';
import { defaultSimulationConfig } from '../types/simulation-config';
import { TableResults, TableSettings } from '../types/table-settings';
import type { Point } from '../core/index';

export interface SimulationStats {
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

// Создаёт реактивное состояние симуляции.
export function useSimulationState() {
  const config: Ref<SimulationConfig> = shallowRef<SimulationConfig>({
    ...defaultSimulationConfig,
  });

  const resultsHistory = shallowRef<TableResults[]>([]);
  const pixels = shallowRef<Uint8Array | null>(null);
  const obstaclePolygons = shallowRef<Point[][] | null>(null);
  const circles = shallowRef<Array<{ x: number; y: number; rad: number; cost: number }>>([]);

  const isRunning = ref(false);
  const statusText = ref('Готово к работе');
  const progress = ref(0);

  const showGrid = ref(false);
  const showResultsTable = ref(true);
  const showSettingsTable = ref(true);

  // Настройки радиусов: добавление, очистка и обновление списка
  const radiusSettings = {
    add: (): void => {
      const list = config.value.settingsList;
      config.value = {
        ...config.value,
        settingsList: [
          ...list,
          new TableSettings(list.length + 1, config.value.maxCircleRadius, 1000),
        ],
      };
    },
    clear: (): void => {
      config.value = { ...config.value, settingsList: [] };
    },
    update: (val: TableSettings[]): void => {
      config.value = { ...config.value, settingsList: val };
    },
    get list(): TableSettings[] {
      return config.value.settingsList;
    },
  };

  // Вычисляемая карточка текущих показателей по последнему результату
  const stats = computed<SimulationStats>(() => {
    const last = resultsHistory.value[resultsHistory.value.length - 1];
    return {
      method: last?.Method ?? '—',
      circles: last?.Circles?.toString() ?? '—',
      square: last?.Square ? Number(last.Square).toFixed(2) : '—',
      time: last?.Time ?? '—',
      bestX: last?.BestX?.toString() ?? '—',
      bestY: last?.BestY?.toString() ?? '—',
      experiment: '—',
      area: `${config.value.canvasWidth}x${config.value.canvasHeight}`,
      uncovered: last?.Uncovered?.toString() ?? '—',
    };
  });

  return {
    config,
    resultsHistory,
    pixels,
    obstaclePolygons,
    circles,
    isRunning,
    statusText,
    progress,
    showGrid,
    showResultsTable,
    showSettingsTable,
    radiusSettings,
    stats,
  };
}
