/**
 * Тесты операций симуляции (src/composables/usePlanOperations.ts).
 *
 * Покрытие:
 *   - запуск алгоритма без пикселей → alert, воркёр не запускается;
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
import { defaultSimulationConfig } from '../../types/simulation-config';
import { TableResults } from '../../types/table-settings';
import type { CompleteMessage } from '../useSolverWorker';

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

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

function makeState(
  overrides: Parameters<typeof useSimulationState>[0] = {},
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
});

describe('usePlanOperations — валидация перед запуском', () => {
  it('при старте с пустыми пикселями буфер автоинициализируется белым и воркёр запускается', () => {
    const state = makeState();
    state.pixels.value = null;
    const ops = usePlanOperations(state);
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

  it('запуск при пустой таблице радиусов показывает alert и не запускает воркёр', () => {
    const state = makeState({ settingsList: [] });
    state.pixels.value = validPixels();
    const ops = usePlanOperations(state);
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
    const ops = usePlanOperations(state);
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

  it('buildGrid проходит ту же валидацию (пустые настройки радиусов)', () => {
    const state = makeState({ settingsList: [] });
    state.pixels.value = validPixels();
    const ops = usePlanOperations(state);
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
  it('запуск СТД передаёт RUN_STD запрос с параметрами и колбэками', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const ops = usePlanOperations(state);

    ops.runStdAlgorithm();

    expect(startSolver).toHaveBeenCalledTimes(1);
    const [request, onStep, onComplete, , onStart] = startSolver.mock.calls[0];
    expect(request.type).toBe('RUN_STD');
    expect(request.experiments).toBe(defaultSimulationConfig.experimentsCount);
    expect(request.params.width).toBe(defaultSimulationConfig.canvasWidth);
    expect(request.params.settingsList).toBe(defaultSimulationConfig.settingsList);
    expect(typeof onStep).toBe('function');
    expect(typeof onComplete).toBe('function');
    expect(typeof onStart).toBe('function');
  });

  it('COMPLETE добавляет результат в историю, обновляет статус и прогресс', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const ops = usePlanOperations(state);

    ops.runStdAlgorithm();
    const onComplete = startSolver.mock.calls[0][2];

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

  it('PSO запуск передаёт расширенные параметры роя', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    const ops = usePlanOperations(state);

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
    const ops = usePlanOperations(state);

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
    const ops = usePlanOperations(state);

    ops.generateMartemianovo();

    expect(state.config.value.canvasWidth).toBe(409);
    expect(state.config.value.canvasHeight).toBe(603);
    expect(state.pixels.value).toBeInstanceOf(Uint8Array);
    expect(state.circles.value).toEqual([]);
  });

  it('clearArea обнуляет пиксели (белый буфер), полигоны, круги и историю', () => {
    const state = makeState();
    state.pixels.value = validPixels();
    state.resultsHistory.value = [new TableResults('СТД', 1, 1, 1, '00:00', 0, 0)];
    const ops = usePlanOperations(state);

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

  it('при повторном runStd на том же плане и после генерации нового плана в воркёр передаются непустые пиксели', () => {
    const state = makeState();
    state.pixels.value = pixelsForState(state);
    const ops = usePlanOperations(state);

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
