/**
 * Бизнес-логика операций симуляции покрытия PlaneCover.
 *
 * Инкапсулирует генерацию планов, запуск алгоритмов покрытия через Web Worker,
 * работу с растровыми файлами и CSV, сброс состояния и обновление конфигурации.
 * Принимает состояние из useSimulationState() и использует useSolverWorker()
 * для общения с воркером.
 */

import { onUnmounted } from 'vue';
import { useSimulationState } from './useSimulationState';
import type { SimulationConfig } from '../types/simulation-config';
import type { CoveringParams, PsoParams, CsaParams, SaParams } from '../types/grid-types';
import {
  useSolverWorker,
  type StepUpdate,
  type SolverFinishMessage,
  type BuildGridResult,
} from './useSolverWorker';
import { parseImageFile, exportResultsToCsv, exportSettingsToCsv } from '../utils/fileHandlers';
import { generateRandomObstacles, generateMartemianovoPlan } from '../core/index';
import { TableResults, TableSettings } from '../types/table-settings';

// Создаёт набор операций симуляции над переданным состоянием.
// workerFactory — опциональная фабрика воркёра (для тестирования подменяется на мок).
// По умолчанию используется useSolverWorker() с модульным синглтоном.
export function usePlanOperations(
  state: ReturnType<typeof useSimulationState>,
  workerFactory?: () => Worker,
) {
  const { startSolver, stopSolver, terminateWorker } = useSolverWorker(workerFactory);

  // Текущий номер эксперимента (1-based). Обновляется в completeHandler при EXPERIMENT_COMPLETE.
  // Объявлен здесь, чтобы быть доступным и в runAlgorithm, и в completeHandler.
  let currentExperiment = 1;

  const buildParams = (): CoveringParams => {
    // C# MainWindow.xaml.cs: перед каждым запуском сортирует settingsList по Radius
    // и берёт minRad/maxRad из первого/последнего элемента.
    // В TS мы повторяем эту логику, игнорируя отдельные поля minCircleRadius/maxCircleRadius.
    const sortedSettings = [...state.config.value.settingsList].sort((a, b) => a.Radius - b.Radius);
    // В C# перед запуском каждого метода сортируется сам settingsList, а не только копия.
    state.radiusSettings.update(sortedSettings);
    const minRad = sortedSettings[0]?.Radius ?? state.config.value.minCircleRadius;
    const maxRad =
      sortedSettings[sortedSettings.length - 1]?.Radius ?? state.config.value.maxCircleRadius;

    return {
      minRad,
      maxRad,
      settingsList: sortedSettings,
      pixels: state.pixels.value || new Uint8Array(0),
      width: state.config.value.canvasWidth,
      height: state.config.value.canvasHeight,
      x0: state.config.value.initPointX,
      y0: state.config.value.initPointY,
      intersectsCoef: state.config.value.intersectsCoef,
      // Флаг типа сетки: гексагональная или обычная случайная.
      // Берется из конфига (галочка "Гексагональная сетка" в ParametersSidebar),
      // а не из state.showGrid (который управляет отображением линейки сетки на canvas).
      useHexagonGrid: state.config.value.useHexagonGrid,
      uncoveredPixelsThreshold: state.config.value.uncoveredPixelsThreshold,
    };
  };

  // Обновляет liveStats из StepUpdate (общий для всех алгоритмов).
  // experimentNum / totalExperiments — номер текущего эксперимента и всего экспериментов
  // (отличаются от update.iter/update.totalIter, которые для МРЧ/ВАП/ИО — внутренние итерации алгоритма).
  const updateLiveStatsFromStep = (
    update: StepUpdate,
    experimentNum: number,
    totalExperiments: number,
  ): void => {
    state.liveStats.value = {
      method: update.method,
      circles: update.metrics.circles,
      square: update.metrics.square,
      cost: update.metrics.cost,
      uncovered: update.metrics.uncovered,
      iter: experimentNum,
      totalIter: totalExperiments,
      bestX: update.bestX,
      bestY: update.bestY,
      elapsedMs: update.elapsedMs,
    };
  };

  // Обновляет liveStats из BuildGridResult.
  const updateLiveStatsFromBuildGrid = (msg: BuildGridResult): void => {
    state.liveStats.value = {
      method: msg.method,
      circles: msg.metrics.circles,
      square: msg.metrics.square,
      cost: msg.metrics.cost,
      uncovered: msg.metrics.uncovered,
      iter: 1,
      totalIter: 1,
    };
  };

  // Обновляет liveStats из ExperimentCompleteMessage.
  const updateLiveStatsFromExperimentComplete = (
    msg: SolverFinishMessage & { type: 'EXPERIMENT_COMPLETE' },
  ): void => {
    // Парсим время из строки mm:ss в мс для единообразия
    const parseTime = (timeStr: string): number | undefined => {
      const match = timeStr.match(/^(\d+):(\d+)$/);
      if (!match) return undefined;
      return (Number(match[1]) * 60 + Number(match[2])) * 1000;
    };
    state.liveStats.value = {
      method: msg.method,
      circles: msg.circles,
      square: msg.square,
      cost: msg.cost,
      uncovered: msg.uncovered,
      iter: msg.experiment,
      totalIter: msg.totalExperiments,
      bestX: msg.bestX,
      bestY: msg.bestY,
      elapsedMs: parseTime(msg.time),
    };
  };

  const completeHandler = (msg: SolverFinishMessage): void => {
    // Промежуточный результат отдельного эксперимента в серии (EXPERIMENT_COMPLETE)
    // — каждая итерация цикла экспериментов добавляет свою строку в таблицу «Результаты»
    // и обновляет холст (как в C#: results.AddResults на каждом шаге цикла).
    if (msg.type === 'EXPERIMENT_COMPLETE') {
      state.resultsHistory.value = [
        ...state.resultsHistory.value,
        new TableResults(
          msg.method,
          msg.circles,
          msg.square,
          msg.cost,
          msg.time,
          msg.bestX,
          msg.bestY,
          msg.uncovered,
        ),
      ];
      state.circles.value = msg.circleCoords;
      state.statusText.value = `${msg.method}: эксперимент ${msg.experiment}/${msg.totalExperiments}`;
      updateLiveStatsFromExperimentComplete(msg);
      // Увеличиваем счётчик экспериментов для следующего эксперимента
      // (как в WPF: countExperimentsLabel обновляется в начале следующего цикла).
      currentExperiment = Math.min(currentExperiment + 1, msg.totalExperiments);
      return;
    }

    // Финальное COMPLETE — не дублируем строку в таблице «Результаты»:
    // каждая строка уже добавлена на соответствующем EXPERIMENT_COMPLETE.
    // Обновляем только статус-бар и сбрасываем прогресс.
    const row = msg.resultRow;
    state.statusText.value = `Завершён: ${row.time}`;
    state.progress.value = 100;
    state.isRunning.value = false;
    // liveStats оставляем как есть (последний EXPERIMENT_COMPLETE), чтобы карточка
    // показывала финальный результат после завершения всей серии.
  };

  // Алгоритмы покрытия

  const runStdAlgorithm = (): void => {
    runAlgorithm('RUN_STD');
  };

  const runPsoAlgorithm = (): void => {
    runAlgorithm('RUN_PSO');
  };

  const runCsaAlgorithm = (): void => {
    runAlgorithm('RUN_CSA');
  };

  const runSaAlgorithm = (): void => {
    runAlgorithm('RUN_SA');
  };

  const validateBeforeRun = (): boolean => {
    const config = state.config.value;

    // Убеждаемся, что буфер пикселей соответствует текущим размерам области.
    // После смены ширины/высоты в полях ввода (без повторной генерации плана)
    // или после перезагрузки pixels.value может быть пустым или иметь неверную
    // длину — в этом случае пересоздаём чистый белый буфер width * height.
    const expectedLength = config.canvasWidth * config.canvasHeight;
    // Пересоздаём буфер только если размеры корректны (положительные), иначе
    // последующая проверка ширины/высоты сама выдаст понятную ошибку.
    if (
      expectedLength > 0 &&
      (!state.pixels.value || state.pixels.value.length !== expectedLength)
    ) {
      state.pixels.value = new Uint8Array(expectedLength).fill(1);
      console.log('[Solver] пересоздан буфер пикселей', {
        width: config.canvasWidth,
        height: config.canvasHeight,
        length: expectedLength,
      });
    }

    if (!state.pixels.value) {
      alert('Сначала сгенерируйте план или загрузите изображение');
      return false;
    }

    if (!config.settingsList || config.settingsList.length === 0) {
      alert('Задайте хотя бы одну настройку радиуса в таблице настроек перед запуском');
      return false;
    }

    if (
      !config.canvasWidth ||
      config.canvasWidth <= 0 ||
      !config.canvasHeight ||
      config.canvasHeight <= 0
    ) {
      alert('Некорректные размеры области: ширина и высота должны быть больше нуля');
      return false;
    }

    // Количество экспериментов должно быть >= 1 (иначе цикл не выполнится ни разу
    // и bestGrid останется null → падение на bestGrid!).
    if (!config.experimentsCount || config.experimentsCount < 1) {
      alert('Некорректное количество экспериментов: введите значение больше или равное 1');
      return false;
    }

    return true;
  };

  const runAlgorithm = async (
    type: 'RUN_STD' | 'RUN_PSO' | 'RUN_CSA' | 'RUN_SA',
  ): Promise<void> => {
    if (!validateBeforeRun()) {
      return;
    }

    const exps = state.config.value.experimentsCount;

    // onStart очищает холст ПРЯМО ПЕРЕД postMessage (внутри startSolver),
    // чтобы при смене алгоритма на экране не оставались круги прошлого эксперимента.
    const onStartAlgorithm = (): void => {
      state.circles.value = [];
      state.progress.value = 0;
      state.statusText.value = 'Начало расчёта…';
      state.resetLiveStats();
      state.isRunning.value = true;
      currentExperiment = 1; // Сброс счётчика экспериментов при старте
    };

    switch (type) {
      case 'RUN_STD':
        startSolver(
          { type: 'RUN_STD', params: buildParams(), experiments: exps },
          (update: StepUpdate) => {
            state.progress.value = update.progress;
            state.statusText.value = `СТД: итерация ${update.iter}/${update.totalIter}`;
            state.circles.value = update.circles;
            updateLiveStatsFromStep(update, currentExperiment, exps);
          },
          completeHandler,
          undefined,
          onStartAlgorithm,
        );
        break;

      case 'RUN_PSO': {
        const params = buildParams() as PsoParams & CoveringParams;
        params.w = state.config.value.inertiaWeight;
        params.c1 = state.config.value.cognitiveWeight;
        params.c2 = state.config.value.socialWeight;
        params.numParticles = state.config.value.swarmSize;
        params.numIter = state.config.value.numIterations;
        params.solveMethod = ['МРЧ 1', 'МРЧ 2', 'МРЧ 3', 'МРЧ 4', 'МРЧ 5', 'МРЧ 6'][
          state.config.value.psoSelectIndex
        ];
        startSolver(
          { type: 'RUN_PSO', params, experiments: exps },
          (update: StepUpdate) => {
            state.progress.value = update.progress;
            state.statusText.value = `МРЧ (${params.solveMethod}): итерация ${update.iter}/${update.totalIter}`;
            state.circles.value = update.circles;
            updateLiveStatsFromStep(update, currentExperiment, exps);
          },
          completeHandler,
          undefined,
          onStartAlgorithm,
        );
        break;
      }

      case 'RUN_CSA': {
        const params = buildParams() as CsaParams & CoveringParams;
        params.fl = state.config.value.crowFlyLength;
        params.ap = state.config.value.crowAwareness;
        params.numCrows = state.config.value.crowSize;
        params.numIter = state.config.value.numIterations;
        startSolver(
          { type: 'RUN_CSA', params, experiments: exps },
          (update: StepUpdate) => {
            state.progress.value = update.progress;
            state.statusText.value = `ВАП: итерация ${update.iter}/${update.totalIter}`;
            state.circles.value = update.circles;
            updateLiveStatsFromStep(update, currentExperiment, exps);
          },
          completeHandler,
          undefined,
          onStartAlgorithm,
        );
        break;
      }

      case 'RUN_SA': {
        const params = buildParams() as SaParams & CoveringParams;
        params.temperature = state.config.value.annealingTemperature;
        params.alpha = state.config.value.annealingAlpha;
        startSolver(
          { type: 'RUN_SA', params, experiments: exps },
          (update: StepUpdate) => {
            state.progress.value = update.progress;
            state.statusText.value = `ИО: итерация ${update.iter}`;
            state.circles.value = update.circles;
            updateLiveStatsFromStep(update, currentExperiment, exps);
          },
          completeHandler,
          undefined,
          onStartAlgorithm,
        );
        break;
      }
    }
  };

  // Построение предварительной сетки

  const buildGrid = (): void => {
    if (!validateBeforeRun()) {
      return;
    }

    state.resetLiveStats();
    state.isRunning.value = true;

    startSolver(
      { type: 'BUILD_GRID', params: buildParams() },
      () => {},
      () => {},
      (msg: BuildGridResult) => {
        state.progress.value = 100;
        state.statusText.value = `Сетка построена: ${msg.metrics.circles} кругов, непокрыто пикселей: ${msg.metrics.uncovered}`;
        state.circles.value = msg.circles;
        state.isRunning.value = false;
        updateLiveStatsFromBuildGrid(msg);
      },
    );
  };

  // Генерация планов

  const generateRandomPlan = (): void => {
    // Останавливаем любого зависшего воркера перед новой сессией.
    stopSolver();
    const { pixels: newPixels, polygons } = generateRandomObstacles(
      state.config.value.obstaclesCount,
      state.config.value.canvasWidth,
      state.config.value.canvasHeight,
    );
    state.pixels.value = newPixels;
    state.obstaclePolygons.value = polygons;
    state.circles.value = [];
    state.statusText.value = `План сгенерирован: ${state.config.value.canvasWidth}x${state.config.value.canvasHeight}, ${state.config.value.obstaclesCount} препятствий`;
    state.progress.value = 0;
  };

  const generateMartemianovo = (): void => {
    // Останавливаем любого зависшего воркера перед новой сессией.
    stopSolver();
    state.config.value = { ...state.config.value, canvasWidth: 409, canvasHeight: 603 };
    const { pixels: newPixels, polygons } = generateMartemianovoPlan();
    state.pixels.value = newPixels;
    state.obstaclePolygons.value = polygons;
    state.circles.value = [];
    state.statusText.value = `Мартемьяново: 409x603`;
    state.progress.value = 0;
  };

  // Работа с файлами

  const handleOpenFile = (file: File): void => {
    if (!file.type.startsWith('image/') && !file.name.match(/\.(png|bmp)$/i)) return;
    parseImageFile(file)
      .then((parsed) => {
        // Сначала обновляем размеры области до реальных размеров изображения,
        // иначе рендер на canvas будет читать строки с неверным stride и сдвинет
        // изображение горизонтальными полосами.
        state.config.value = {
          ...state.config.value,
          canvasWidth: parsed.width,
          canvasHeight: parsed.height,
        };
        // Сбрасываем старые векторные препятствия и круги до присвоения пикселей.
        state.obstaclePolygons.value = null;
        state.circles.value = [];
        state.pixels.value = parsed.pixels;
        state.statusText.value = `Изображение загружено: ${parsed.width}x${parsed.height}`;
        state.progress.value = 0;
        console.log('[OpenFile]', {
          width: parsed.width,
          height: parsed.height,
          total: parsed.pixels.length,
          whiteCount: parsed.pixels.filter((v) => v === 1).length,
        });
      })
      .catch((err) => {
        alert(`Ошибка загрузки изображения: ${err instanceof Error ? err.message : err}`);
      });
  };

  const savePlan = (): void => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `PlaneCover-${state.config.value.canvasWidth}x${state.config.value.canvasHeight}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    state.statusText.value = 'План сохранен';
  };

  const exitApp = (): void => {
    window.close();
  };

  // Состояние / сброс

  const clearArea = (): void => {
    // Останавливаем любого зависшего воркера перед очисткой.
    stopSolver();
    // Очищаем до чистого белого листа, а не null — чтобы кнопки алгоритмов
    // оставались активными и пиксели имели ненулевую длину width * height.
    state.pixels.value = new Uint8Array(
      state.config.value.canvasWidth * state.config.value.canvasHeight,
    ).fill(1);
    state.obstaclePolygons.value = null;
    state.circles.value = [];
    state.resultsHistory.value = [];
    state.statusText.value = 'Область очищена';
    state.progress.value = 0;
  };

  // Настройки радиусов

  const addSettingsRow = (): void => {
    state.radiusSettings.add();
  };

  const clearSettingsFromTable = (): void => {
    state.radiusSettings.clear();
  };

  const updateSettingsList = (val: TableSettings[]): void => {
    state.radiusSettings.update(val);
  };

  // Результаты

  const clearResultsFromTable = (): void => {
    state.resultsHistory.value = [];
    state.statusText.value = 'Результаты очищены';
  };

  const saveSettingsCsv = (): void => {
    exportSettingsToCsv(state.radiusSettings.list);
    state.statusText.value = 'Настройки сохранены в CSV';
  };

  const saveResultsCsv = (): void => {
    exportResultsToCsv(state.resultsHistory.value);
    state.statusText.value = 'Результаты сохранены в CSV';
  };

  // Конфигурация

  const updateConfigFromSidebar = (val: SimulationConfig): void => {
    const prevWidth = state.config.value.canvasWidth;
    const prevHeight = state.config.value.canvasHeight;
    state.config.value = val;
    // При изменении размеров области очищаем старое состояние:
    // пиксели, полигоны и круги — чтобы не оставалось устаревшего рендера.
    if (val.canvasWidth !== prevWidth || val.canvasHeight !== prevHeight) {
      state.pixels.value = null;
      state.obstaclePolygons.value = null;
      state.circles.value = [];
      state.statusText.value = `Размеры области изменены: ${val.canvasWidth}x${val.canvasHeight}`;
      state.progress.value = 0;
    }
  };

  const updateCoeffConfig = (
    key: 'intersectsCoef' | 'uncoveredPixelsThreshold',
    event: Event,
  ): void => {
    const input = event.target as HTMLInputElement;
    const cleaned = input.value.replace(',', '.').trim();
    const currentValue = (state.config.value as unknown as Record<string, number>)[key];
    const parsed = Number(cleaned);
    const isThreshold = key === 'uncoveredPixelsThreshold';
    const valid =
      cleaned !== '' &&
      !Number.isNaN(parsed) &&
      (!isThreshold || (Number.isInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647));
    const value = valid ? parsed : currentValue;
    state.config.value = { ...state.config.value, [key]: value } as SimulationConfig;
  };

  // Жизненный цикл

  // Инициализируем чистый белый буфер пикселей при старте composable, чтобы
  // кнопка «Покрытие области» работала даже на чистом листе без предварительной
  // генерации плана (после перезагрузки или нажатия «Очистить»).
  const { canvasWidth, canvasHeight } = state.config.value;
  if (canvasWidth > 0 && canvasHeight > 0) {
    state.pixels.value = new Uint8Array(canvasWidth * canvasHeight).fill(1);
  }

  onUnmounted(() => {
    terminateWorker();
  });

  return {
    buildParams,
    runStdAlgorithm,
    runPsoAlgorithm,
    runCsaAlgorithm,
    runSaAlgorithm,
    runAlgorithm,
    buildGrid,
    generateRandomPlan,
    generateMartemianovo,
    handleOpenFile,
    savePlan,
    exitApp,
    clearArea,
    addSettingsRow,
    clearSettingsFromTable,
    updateSettingsList,
    clearResultsFromTable,
    saveSettingsCsv,
    saveResultsCsv,
    updateConfigFromSidebar,
    updateCoeffConfig,
  };
}
