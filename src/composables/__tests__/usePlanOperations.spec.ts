/**
 * Тесты операций симуляции (src/composables/usePlanOperations.ts).
 *
 * Покрытие:
 *   - запуск алгоритма без пикселей → alert, воркер не запускается;
 *   - запуск при пустой таблице радиусов → alert;
 *   - запуск при некорректных размерах области (width/height <= 0) → alert;
 *   - успешный запуск передаёт запрос в startSolver, а COMPLETE обновляет
 *     историю, статус и прогресс;
 *   - buildGrid проходит ту же валидацию;
 *   - generateRandomPlan / generateMartemianovo / clearArea корректно меняют состояние.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSimulationState } from '../useSimulationState';
import { usePlanOperations } from '../usePlanOperations';
import { defaultSimulationConfig, SimulationConfig } from '../../types/simulation-config';
import { mountComposable } from './mountComposable';
import { TableResults, TableSettings } from '../../types/table-settings';
import type { CompleteMessage } from '../useSolverWorker';
import type { ExperimentCompleteMessage } from '../useSolverWorker';

// ---------------------------------------------------------------------------
// Мок модуля useSolverWorker (без vi.mock hoisting-проблем — через vi.hoisted)
// ---------------------------------------------------------------------------

const {
  startSolver,
  stopSolver,
  terminateWorker: mockTerminateWorker,
} = vi.hoisted(() => ({
  startSolver: vi.fn(),
  stopSolver: vi.fn(),
  terminateWorker: vi.fn(),
}));

const mockIsRunning = vi.hoisted(() => ({ value: false }) as { value: boolean });

vi.mock('../useSolverWorker', () => ({
  useSolverWorker: vi.fn(() => ({
    isRunning: mockIsRunning,
    startSolver,
    stopSolver,
    terminateWorker: mockTerminateWorker,
  })),
  terminateWorker: mockTerminateWorker,
}));

// Сборник функций размонтирования composable (чтобы onUnmounted вызывался в контексте компонента).
const unmounts: (() => void)[] = [];

// ---------------------------------------------------------------------------
// Мок парсинка изображений (FileReader/Image/OffscreenCanvas не нужны в тесте)
// ---------------------------------------------------------------------------

const mockParseImageFile = vi.hoisted(() => vi.fn());

vi.mock('../../utils/fileHandlers', () => ({
  parseImageFile: mockParseImageFile,
  exportResultsToCsv: vi.fn(),
  exportSettingsToCsv: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

function makeState(
  overrides: Partial<SimulationConfig> = {},
): ReturnType<typeof useSimulationState> {
  const state = useSimulationState();
  state.config.value = {
    ...defaultSimulationConfig,
    ...overrides,
  };
  return state;
}

function validPixels(width = 10, height = 10): Uint8Array {
  const p = new Uint8Array(width * height);
  for (let i = 0; i < p.length; i++) p[i] = 1;
  return p;
}

const completeRow: CompleteMessage['resultRow'] = {
  method: 'СТД',
  circles: 5,
  square: 100.0,
  cost: 5.0,
  time: '00:01',
  bestX: 10,
  bestY: 10,
  uncovered: 50,
};

beforeEach(() => {
  vi.clearAllMocks();
  startSolver.mockClear();
  mockTerminateWorker.mockClear();
  stopSolver.mockClear();
  mockIsRunning.value = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  // Размонтируем все composable, чтобы onUnmounted вызвался в контексте компонента.
  unmounts.forEach((unmount) => unmount());
  unmounts.length = 0;
});

describe('usePlanOperations — валидация перед запуском', () => {
  it('при старте с пустыми пикселями буфер автоинициализируется белым и воркер запускается', () => {
    const state = makeState();
    state.pixels.value = null;
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    // Буфер автоинициализируется чистым белым размером width * height.
    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.pixels.value!.length).toBe(
      state.config.value.canvasWidth * state.config.value.canvasHeight,
    );

    ops.runStdAlgorithm();

    expect(alertSpy).not.toHaveBeenCalled();
    expect(startSolver).toHaveBeenCalledTimes(1);
    window.alert = originalAlert;
  });

  it('запуск при пустой таблице радиусов показывает alert и не запускает воркер', () => {
    const state = makeState({ settingsList: [] });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    ops.runStdAlgorithm();

    expect(alertSpy).toHaveBeenCalledWith(
      'Задайте хотя бы одну настройку радиуса в таблице настроек перед запуском',
    );
    expect(startSolver).not.toHaveBeenCalled();
    window.alert = originalAlert;
  });

  it.each([
    ['canvasWidth', 0],
    ['canvasWidth', -5],
    ['canvasHeight', 0],
    ['canvasHeight', -10],
  ])('запуск при некорректном размере %s = %d показывает alert', (key, value) => {
    const state = makeState({ [key]: value });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    ops.runStdAlgorithm();

    expect(alertSpy).toHaveBeenCalledWith(
      'Некорректные размеры области: ширина и высота должны быть больше нуля',
    );
    expect(startSolver).not.toHaveBeenCalled();
    window.alert = originalAlert;
  });

  it('запуск при experimentsCount = 0 показывает alert и не запускает воркер', () => {
    const state = makeState({ experimentsCount: 0 });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    ops.runStdAlgorithm();

    expect(alertSpy).toHaveBeenCalledWith(
      'Некорректное количество экспериментов: введите значение больше или равное 1',
    );
    expect(startSolver).not.toHaveBeenCalled();
    window.alert = originalAlert;
  });

  it('запуск при experimentsCount < 1 (отрицательное) показывает alert и не запускает воркер', () => {
    const state = makeState({ experimentsCount: -2 });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    ops.runStdAlgorithm();

    expect(alertSpy).toHaveBeenCalledWith(
      'Некорректное количество экспериментов: введите значение больше или равное 1',
    );
    expect(startSolver).not.toHaveBeenCalled();
    window.alert = originalAlert;
  });

  it('buildGrid проходит ту же валидацию (пустые настройки радиусов)', () => {
    const state = makeState({ settingsList: [] });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);
    const originalAlert = window.alert;
    const alertSpy = vi.fn();
    window.alert = alertSpy;

    ops.buildGrid();

    expect(alertSpy).toHaveBeenCalledWith(
      'Задайте хотя бы одну настройку радиуса в таблице настроек перед запуском',
    );
    expect(startSolver).not.toHaveBeenCalled();
    window.alert = originalAlert;
  });
});

describe('usePlanOperations — успешный запуск и обработка COMPLETE', () => {
  it('сортирует сам список RadiusSettings и вычисляет границы min/max по радиусу', () => {
    const state = makeState({
      settingsList: [new TableSettings(1, 70, 7000), new TableSettings(2, 10, 1000)],
    });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();

    const [request] = startSolver.mock.calls[0];
    expect(request.params.settingsList.map((setting: TableSettings) => setting.Radius)).toEqual([
      10, 70,
    ]);
    expect(state.config.value.settingsList.map((setting) => setting.Radius)).toEqual([10, 70]);
    expect(request.params.minRad).toBe(10);
    expect(request.params.maxRad).toBe(70);
  });

  it('запуск СТД передаёт RUN_STD запрос с параметрами и колбэками', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();

    expect(startSolver).toHaveBeenCalledTimes(1);
    const [request, onStep, onComplete, , onStart] = startSolver.mock.calls[0];
    expect(request.type).toBe('RUN_STD');
    expect(request.experiments).toBe(defaultSimulationConfig.experimentsCount);
    expect(request.params.width).toBe(defaultSimulationConfig.canvasWidth);
    // C# сортирует settingsList перед алгоритмом; TS передаёт и сохраняет тот же порядок.
    expect(request.params.settingsList).toStrictEqual(defaultSimulationConfig.settingsList);
    expect(state.config.value.settingsList).toStrictEqual(defaultSimulationConfig.settingsList);
    expect(typeof onStep).toBe('function');
    expect(typeof onComplete).toBe('function');
    expect(typeof onStart).toBe('function');
  });

  it('COMPLETE добавляет результат в историю, обновляет статус и прогресс', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();
    const onComplete = startSolver.mock.calls[0][2];

    // В реальном потоке каждый эксперимент предшествует финальному COMPLETE через EXPERIMENT_COMPLETE.
    const experimentRow: ExperimentCompleteMessage = {
      type: 'EXPERIMENT_COMPLETE',
      method: 'СТД',
      experiment: 1,
      totalExperiments: 1,
      circles: completeRow.circles,
      square: completeRow.square,
      cost: completeRow.cost,
      time: completeRow.time,
      bestX: completeRow.bestX,
      bestY: completeRow.bestY,
      uncovered: completeRow.uncovered,
      circleCoords: [],
    };
    onComplete(experimentRow);

    const msg: CompleteMessage = {
      type: 'COMPLETE',
      method: 'СТД',
      timeMs: 500,
      timeString: '00:01',
      resultRow: completeRow,
    };
    onComplete(msg);

    expect(state.resultsHistory.value).toHaveLength(1);
    const row = state.resultsHistory.value[0];
    expect(row.Method).toBe('СТД');
    expect(row.Circles).toBe(5);
    expect(row.Square).toBe(100.0);
    expect(row.Time).toBe('00:01');
    expect(state.statusText.value).toBe('Завершён: 00:01');
    expect(state.progress.value).toBe(100);
  });

  it('регрессия дублей: experimentsCount = 1 — после EXPERIMENT_COMPLETE + COMPLETE ровно 1 запись', () => {
    const state = makeState({ experimentsCount: 1 });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();
    const onComplete = startSolver.mock.calls[0][2];

    const experimentRow: ExperimentCompleteMessage = {
      type: 'EXPERIMENT_COMPLETE',
      method: 'СТД',
      experiment: 1,
      totalExperiments: 1,
      circles: 5,
      square: 100.0,
      cost: 5.0,
      time: '00:01',
      bestX: 10,
      bestY: 10,
      uncovered: 50,
      circleCoords: [{ x: 10, y: 10, rad: 20, cost: 1 }],
    };
    onComplete(experimentRow);

    const finalMsg: CompleteMessage = {
      type: 'COMPLETE',
      method: 'СТД',
      timeMs: 500,
      timeString: '00:01',
      resultRow: completeRow,
    };
    onComplete(finalMsg);

    expect(state.resultsHistory.value).toHaveLength(1);
    expect(state.statusText.value).toBe('Завершён: 00:01');
    expect(state.progress.value).toBe(100);
  });

  it('регрессия дублей: experimentsCount = 3 — после 3×EXPERIMENT_COMPLETE + COMPLETE ровно 3 записи', () => {
    const state = makeState({ experimentsCount: 3 });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();
    const onComplete = startSolver.mock.calls[0][2];

    const experimentRow = (experiment: number): ExperimentCompleteMessage => ({
      type: 'EXPERIMENT_COMPLETE',
      method: 'СТД',
      experiment,
      totalExperiments: 3,
      circles: experiment * 2,
      square: experiment * 50,
      cost: experiment * 2.5,
      time: `00:0${experiment}`,
      bestX: experiment * 10,
      bestY: experiment * 10,
      uncovered: 100 - experiment * 10,
      circleCoords: [{ x: experiment * 10, y: experiment * 10, rad: 20, cost: 1 }],
    });

    onComplete(experimentRow(1));
    onComplete(experimentRow(2));
    onComplete(experimentRow(3));

    const finalMsg: CompleteMessage = {
      type: 'COMPLETE',
      method: 'СТД',
      timeMs: 1500,
      timeString: '00:03',
      resultRow: {
        ...completeRow,
        circles: 6,
        square: 150.0,
        cost: 7.5,
        time: '00:03',
      },
    };
    onComplete(finalMsg);

    expect(state.resultsHistory.value).toHaveLength(3);
    expect(state.resultsHistory.value[0].Circles).toBe(2);
    expect(state.resultsHistory.value[1].Circles).toBe(4);
    expect(state.resultsHistory.value[2].Circles).toBe(6);
    expect(state.circles.value).toEqual([{ x: 30, y: 30, rad: 20, cost: 1 }]);
    expect(state.statusText.value).toBe('Завершён: 00:03');
    expect(state.progress.value).toBe(100);
  });

  it('серия экспериментов (experimentsCount = 3): каждый EXPERIMENT_COMPLETE добавляет свою строку в историю и обновляет холст', () => {
    const state = makeState({ experimentsCount: 3 });
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runStdAlgorithm();
    const onComplete = startSolver.mock.calls[0][2];

    const experimentRow = (experiment: number): ExperimentCompleteMessage => ({
      type: 'EXPERIMENT_COMPLETE',
      method: 'СТД',
      experiment,
      totalExperiments: 3,
      circles: experiment * 2,
      square: experiment * 50,
      cost: experiment * 2.5,
      time: `00:0${experiment}`,
      bestX: experiment * 10,
      bestY: experiment * 10,
      uncovered: 100 - experiment * 10,
      circleCoords: [{ x: experiment * 10, y: experiment * 10, rad: 20, cost: 1 }],
    });

    // Приходят 3 промежуточных результата — по одному на каждый эксперимент.
    onComplete(experimentRow(1));
    onComplete(experimentRow(2));
    onComplete(experimentRow(3));

    expect(state.resultsHistory.value).toHaveLength(3);
    expect(state.resultsHistory.value[0].Method).toBe('СТД');
    expect(state.resultsHistory.value[0].Circles).toBe(2);
    expect(state.resultsHistory.value[1].Circles).toBe(4);
    expect(state.resultsHistory.value[2].Circles).toBe(6);
    // Холст обновляется кругами последнего эксперимента.
    expect(state.circles.value).toEqual([{ x: 30, y: 30, rad: 20, cost: 1 }]);
    // Статус отражает последний эксперимент.
    expect(state.statusText.value).toContain('эксперимент 3/3');
  });

  it('PSO запуск передаёт расширенные параметры роя', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.runPsoAlgorithm();

    expect(startSolver).toHaveBeenCalledTimes(1);
    const [request] = startSolver.mock.calls[0];
    expect(request.type).toBe('RUN_PSO');
    expect(request.params.w).toBe(defaultSimulationConfig.inertiaWeight);
    expect(request.params.numParticles).toBe(defaultSimulationConfig.swarmSize);
  });
});

describe('usePlanOperations — генерация и сброс', () => {
  it('generateRandomPlan устанавливает пиксели, полигоны, очищает круги', () => {
    const state = makeState();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.generateRandomPlan();

    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.pixels.value!.length).toBe(
      state.config.value.canvasWidth * state.config.value.canvasHeight,
    );
    expect(state.obstaclePolygons.value).toBeInstanceOf(Array);
    expect(state.circles.value).toEqual([]);
    expect(state.progress.value).toBe(0);
    expect(state.statusText.value).toContain('План сгенерирован');
  });

  it('generateMartemianovo устанавливает фиксированный размер 409x603', () => {
    const state = makeState();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.generateMartemianovo();

    expect(state.config.value.canvasWidth).toBe(409);
    expect(state.config.value.canvasHeight).toBe(603);
    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.circles.value).toEqual([]);
  });

  it('clearArea обнуляет пиксели (белый буфер), полигоны, круги и историю', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    state.resultsHistory.value = [new TableResults('СТД', 1, 1, 1, '00:00', 0, 0, 50)];
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    ops.clearArea();

    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.pixels.value!.length).toBe(
      state.config.value.canvasWidth * state.config.value.canvasHeight,
    );
    // Весь буфер заведён в 1 (чистый белый лист).
    for (let i = 0; i < state.pixels.value!.length; i++) {
      expect(state.pixels.value![i]).toBe(1);
    }
    expect(state.obstaclePolygons.value).toBeNull();
    expect(state.circles.value).toEqual([]);
    expect(state.resultsHistory.value).toEqual([]);
    expect(state.progress.value).toBe(0);
    expect(state.statusText.value).toBe('Область очищена');
  });
});

describe('usePlanOperations — регрессия: последовательные запуски (баг «круги только один раз»)', () => {
  // Пиксели под текущий размер области (длина должна совпадать с width * height).
  function pixelsForState(state: ReturnType<typeof useSimulationState>): Uint8Array {
    const { canvasWidth, canvasHeight } = state.config.value;
    return validPixels(canvasWidth, canvasHeight);
  }

  it('при повторном runStd на том же плане и после генерации нового плана в воркер передаются непустые пиксели', () => {
    const state = makeState();
    state.pixels.value = pixelsForState(state);
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    // Проверяем_helper: длина пикселей совпадает с площадью области.
    expect(state.pixels.value!.length).toBe(
      state.config.value.canvasWidth * state.config.value.canvasHeight,
    );

    const expectNonEmptyPixels = (
      callIndex: number,
      expectedWidth: number,
      expectedHeight: number,
    ) => {
      expect(startSolver).toHaveBeenCalledTimes(callIndex + 1);
      const [request] = startSolver.mock.calls[callIndex];
      expect(request.params.pixels).toBeInstanceOf(Uint8Array);
      expect(request.params.pixels.length).toBe(expectedWidth * expectedHeight);
      expect(request.params.pixels.length).toBeGreaterThan(0);
    };

    // Первый запуск на текущем плане (600x600).
    ops.runStdAlgorithm();
    expectNonEmptyPixels(0, state.config.value.canvasWidth, state.config.value.canvasHeight);

    // Симулируем завершение предыдущего расчёта: COMPLETE сбрасывает isRunning в false.
    mockIsRunning.value = false;

    // Второй запуск на том же плане — пиксели по-прежнему непустые.
    ops.runStdAlgorithm();
    expectNonEmptyPixels(1, state.config.value.canvasWidth, state.config.value.canvasHeight);

    // Генерация нового плана (Мартемьяново 409x603) и третий запуск.
    ops.generateMartemianovo();
    expect(state.config.value.canvasWidth).toBe(409);
    expect(state.config.value.canvasHeight).toBe(603);
    expect(state.pixels.value!.length).toBe(409 * 603);
    expect(state.circles.value).toEqual([]);

    mockIsRunning.value = false;
    ops.runStdAlgorithm();
    expectNonEmptyPixels(2, 409, 603);
  });
});

describe('usePlanOperations — handleOpenFile (регрессия искажения растрового плана)', () => {
  it('при загрузке изображения нестандартного размера обновляет config и pixels', async () => {
    const state = makeState();
    const { result: ops, unmount: opsUnmount } = mountComposable(() => usePlanOperations(state));
    unmounts.push(opsUnmount);

    const width = 450;
    const height = 720;
    const pixels = new Uint8Array(width * height);
    mockParseImageFile.mockResolvedValue({ pixels, width, height });

    // handleOpenFile читает только file.type / file.name; parseImageFile замокан,
    // поэтому достаточно простого объекта, приведённого к File (без reliance на DOM File).
    const file = { type: 'image/png', name: 'plan.png' } as File;

    ops.handleOpenFile(file);

    // Даём промису от мокнувшего parseImageFile выполнить колбэк .then.
    await Promise.resolve();
    await Promise.resolve();

    expect(mockParseImageFile).toHaveBeenCalledWith(file);
    expect(state.config.value.canvasWidth).toBe(width);
    expect(state.config.value.canvasHeight).toBe(height);
    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.pixels.value!.length).toBe(width * height);

    expect(state.obstaclePolygons.value).toBeNull();
    expect(state.circles.value).toEqual([]);
    expect(state.statusText.value).toContain('Изображение загружено');
  });
});
