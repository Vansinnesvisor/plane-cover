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

// Живые метрики, обновляемые на каждом STEP_UPDATE (во время расчёта).
export interface LiveStats {
  method: string;
  circles: number;
  square: number;
  cost: number;
  uncovered: number;
  iter: number;
  totalIter: number;
  bestX?: number;
  bestY?: number;
  elapsedMs?: number;
}

// Создаёт реактивное состояние симуляции.
export function useSimulationState() {
  const config: Ref<SimulationConfig> = shallowRef<SimulationConfig>({
    ...defaultSimulationConfig,
    settingsList: defaultSimulationConfig.settingsList.map(
      (setting) => new TableSettings(setting.Number, setting.Radius, setting.Cost),
    ),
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

  // Живые метрики (обновляются на каждом STEP_UPDATE из воркера).
  const liveStats = shallowRef<LiveStats | null>(null);

  // Сброс живых метрик (при старте нового расчёта).
  const resetLiveStats = (): void => {
    liveStats.value = null;
  };

  // Настройки радиусов: добавление, очистка и обновление списка
  const radiusSettings = {
    add: (): void => {
      const list = config.value.settingsList;
      config.value = {
        ...config.value,
        settingsList: [...list, new TableSettings(list.length + 1, 30, 1000)],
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

  // Форматирование времени из мс в mm:ss (как C# Stopwatch.Elapsed.ToString("mm\:ss")).
  const formatMs = (ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  // Вычисляемая карточка текущих показателей:
  // - во время расчёта (isRunning) берёт liveStats;
  // - после завершения — последний результат из resultsHistory.
  const stats = computed<SimulationStats>(() => {
    if (isRunning.value && liveStats.value) {
      const ls = liveStats.value;
      return {
        method: ls.method,
        circles: ls.circles.toString(),
        square: Number(ls.square).toFixed(2),
        time: ls.elapsedMs != null ? formatMs(ls.elapsedMs) : '—',
        bestX: ls.bestX != null ? ls.bestX.toString() : '—',
        bestY: ls.bestY != null ? ls.bestY.toString() : '—',
        experiment: ls.totalIter > 0 ? `${ls.iter}/${ls.totalIter}` : '—',
        area: `${config.value.canvasWidth}x${config.value.canvasHeight}`,
        uncovered: ls.uncovered.toString(),
      };
    }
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
    liveStats,
    resetLiveStats,
  };
}
