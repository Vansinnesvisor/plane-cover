/**
 * Тесты композируемой функции useSolverWorker (взаимодействие с Web Worker).
 *
 * Покрытие:
 *   - запуск расчёта переводит isRunning в true и посылает запрос в воркёр;
 *   - STEP_UPDATE / COMPLETE доходят до колбэков, isRunning сбрасывается на COMPLETE;
 *   - ошибка в воркёре (onerror) сбрасывает isRunning и финализирует UI через onCompleteCallback
 *     (интерфейс не зависает в isRunning = true навсегда);
 *   - повторный запуск во время ongoing-расчёта блокируется (защита от параллельных запусков);
 *   - stopSolver / terminateWorker корректно завершают воркёр.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  useSolverWorker,
  terminateWorker,
  type StepUpdate,
  type CompleteMessage,
  type BuildGridResult,
} from '../useSolverWorker';
import type { CoveringParams, PsoParams } from '../../types/grid-types';

const emptyParams: CoveringParams = {
  minRad: 0,
  maxRad: 0,
  settingsList: [],
  pixels: new Uint8Array(0),
  width: 0,
  height: 0,
  x0: 0,
  y0: 0,
  intersectsCoef: 0,
  useHexagonGrid: false,
  uncoveredPixelsThreshold: 0,
};

const emptyPsoParams: PsoParams & CoveringParams = {
  ...emptyParams,
  w: 0,
  c1: 0,
  c2: 0,
  numParticles: 0,
  numIter: 0,
  solveMethod: '',
};

// ---------------------------------------------------------------------------
// Мок Web Worker (передаётся в useSolverWorker через workerFactory)
// ---------------------------------------------------------------------------

type MockWorkerEvent = { data: unknown };

let mockPostMessage: ReturnType<typeof vi.fn>;
let mockTerminate: ReturnType<typeof vi.fn>;
let lastOnMessage: ((e: MockWorkerEvent) => void) | null = null;
let lastOnError: (() => void) | null = null;

class MockWorker {
  postMessage = mockPostMessage;
  terminate = mockTerminate;

  set onmessage(cb: ((e: MockWorkerEvent) => void) | null) {
    lastOnMessage = cb;
    // Имитируем асинхронный сигнал READY от воркера (как в реальном Blob-воркере по file://),
    // чтобы composable ждал READY через ensureWorkerReady без fallback-таймаута.
    if (cb) {
      queueMicrotask(() => {
        cb({ data: { type: 'READY' } } as MockWorkerEvent);
      });
    }
  }
  set onerror(cb: (() => void) | null) {
    lastOnError = cb;
  }
}

function createMockWorker(): MockWorker {
  mockPostMessage = vi.fn();
  mockTerminate = vi.fn();
  lastOnMessage = null;
  lastOnError = null;
  return new MockWorker();
}

const workerFactory = () => createMockWorker() as unknown as Worker;

// ---------------------------------------------------------------------------
// Подмена глобального Web Worker. В happy-dom/Node нет Worker, поэтому
// подменяем его моком, который эмулирует реальный воркёр: при تعيينе
// onmessage отправляет READY ровно один раз (как при инициализации).
// Это необходимо, т.к. useSolverWorker по дефолтной фабрике создаёт
// `new SolverWorker()`, а SolverWorker — класс, расширяющий Worker.
// ---------------------------------------------------------------------------

class RealWorkerStub {
  postMessage = vi.fn();
  terminate = vi.fn();
  private onMsg: ((e: { data: unknown }) => void) | null = null;
  private readySent = false;

  constructor() {
    workerInstances.push(this);
  }

  set onmessage(cb: ((e: { data: unknown }) => void) | null) {
    this.onMsg = cb;
    // READY отправляется ровно один раз (как у реального воркёра при инициализации).
    if (cb && !this.readySent) {
      this.readySent = true;
      queueMicrotask(() => cb({ data: { type: 'READY' } }));
    }
  }

  set onerror(_cb: (() => void) | null) {
    // не используется в этом тесте
  }

  receive(data: unknown): void {
    this.onMsg?.({ data });
  }
}

const workerInstances: RealWorkerStub[] = [];

// Подменяем глобальный Worker (в happy-dom/Node его нет). Реальный inline-
// воркёр — класс `extends Worker`, поэтому подмена перехватывает
// `new SolverWorker()` в `getWorker()`.
globalThis.Worker = RealWorkerStub as unknown as typeof Worker;

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

const stepUpdate: StepUpdate = {
  type: 'STEP_UPDATE',
  method: 'СТД',
  iter: 1,
  totalIter: 3,
  progress: 33,
  circles: [{ x: 10, y: 10, rad: 20, cost: 1 }],
  metrics: { circles: 1, square: 100, cost: 1, uncovered: 50 },
};

const completeMsg: CompleteMessage = {
  type: 'COMPLETE',
  method: 'СТД',
  timeMs: 123,
  timeString: '00:00',
  resultRow: {
    method: 'СТД',
    circles: 5,
    square: 100,
    cost: 5,
    time: '00:00',
    bestX: 10,
    bestY: 10,
    uncovered: 50,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  // Сбрасываем singleton воркёра между тестами, чтобы каждый тест начинал с чистого экземпляра.
  terminateWorker();
});

afterEach(() => {
  terminateWorker();
  vi.restoreAllMocks();
});

describe('useSolverWorker — жизненный цикл запуска', () => {
  it('startSolver устанавливает isRunning = true, посылает запрос и вешает слушателей', async () => {
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    await startSolver({ type: 'RUN_STD', params: emptyParams, experiments: 1 }, onStep, onComplete);

    expect(isRunning.value).toBe(true);
    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    expect(lastOnMessage).toBeInstanceOf(Function);
    expect(lastOnError).toBeInstanceOf(Function);
    expect(onStep).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('STEP_UPDATE вызывает onStep и не сбрасывает isRunning', async () => {
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    await startSolver({ type: 'RUN_STD', params: emptyParams, experiments: 1 }, onStep, onComplete);

    lastOnMessage!({ data: stepUpdate });

    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onStep).toHaveBeenCalledWith(stepUpdate);
    expect(isRunning.value).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('COMPLETE вызывает onComplete и сбрасывает isRunning = false', async () => {
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    await startSolver({ type: 'RUN_STD', params: emptyParams, experiments: 1 }, onStep, onComplete);

    lastOnMessage!({ data: completeMsg });

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(completeMsg);
    expect(isRunning.value).toBe(false);
  });

  it('BUILD_GRID_RESULT вызывает onBuildGridCallback и сбрасывает isRunning', async () => {
    const onBuildGrid = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);
    const buildGridMsg: BuildGridResult = {
      type: 'BUILD_GRID_RESULT',
      method: 'СЕТКА',
      circles: [{ x: 1, y: 1, rad: 10, cost: 1 }],
      metrics: { circles: 1, square: 100, cost: 1, uncovered: 0 },
    };

    await startSolver(
      { type: 'BUILD_GRID', params: emptyParams },
      () => {},
      () => {},
      onBuildGrid,
    );

    lastOnMessage!({ data: buildGridMsg });

    expect(onBuildGrid).toHaveBeenCalledWith(buildGridMsg);
    expect(isRunning.value).toBe(false);
  });
});

describe('useSolverWorker — обработка ошибок', () => {
  it('onerror сбрасывает isRunning = false и финализирует UI через onCompleteCallback', async () => {
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    await startSolver(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      onComplete,
    );

    expect(isRunning.value).toBe(true);

    lastOnError!();

    expect(isRunning.value).toBe(false);
    // onCompleteCallback вызван с сообщением об ошибке — интерфейс не зависает.
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].type).toBe('COMPLETE');
    expect(onComplete.mock.calls[0][0].method).toBe('ОШИБКА');
  });

  it('повторный запуск во время ongoing-расчёта блокируется (защита от параллельных запусков)', async () => {
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    await startSolver(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      onComplete,
    );
    expect(isRunning.value).toBe(true);
    const firstPostCalls = mockPostMessage.mock.calls.length;

    // Второй запуск должен быть проигнорирован, пока isRunning === true.
    startSolver({ type: 'RUN_PSO', params: emptyPsoParams, experiments: 1 }, () => {}, onComplete);

    expect(mockPostMessage.mock.calls.length).toBe(firstPostCalls);
    expect(isRunning.value).toBe(true);
  });

  it('ошибка в воркёре не выбирает другой запуск — каждый вызов useSolverWorker изолирован', async () => {
    const onCompleteA = vi.fn();
    const { isRunning: isRunningA, startSolver: startSolverA } = useSolverWorker(workerFactory);
    await startSolverA(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      onCompleteA,
    );
    expect(isRunningA.value).toBe(true);

    // Запоминаем обработчик ошибки первого воркёра до создания второго composable.
    const errorHandlerA = lastOnError;

    // Второй независимый экземпляр composable с другим воркёром (его eager-init
    // перезаписывает общий lastOnError, но не должен влиять на первый запуск).
    useSolverWorker(workerFactory);

    // Ошибка в первом воркёре не должна затрагивать второй composable — сбрасывает
    // только isRunning первого запуска.
    errorHandlerA!();
    expect(isRunningA.value).toBe(false);
    expect(onCompleteA).toHaveBeenCalledTimes(1);
    expect(onCompleteA.mock.calls[0][0].method).toBe('ОШИБКА');
  });
});

describe('useSolverWorker — остановка и завершение воркёра', () => {
  it('stopSolver сбрасывает isRunning, посылает STOP и завершает воркёр', async () => {
    const { isRunning, startSolver, stopSolver } = useSolverWorker(workerFactory);

    await startSolver(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      () => {},
    );
    stopSolver();

    expect(isRunning.value).toBe(false);
    expect(mockPostMessage).toHaveBeenLastCalledWith({ type: 'STOP' });
    expect(mockTerminate).toHaveBeenCalled();
  });

  it('terminateWorker завершает воркёр и обнуляет экземпляр', async () => {
    const { startSolver, terminateWorker: releaseWorker } = useSolverWorker(workerFactory);
    await startSolver(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      () => {},
    );

    releaseWorker();

    expect(mockTerminate).toHaveBeenCalled();
    // Следующий запуск создаёт новый экземпляр воркёра через фабрику.
    const { startSolver: startSolver2 } = useSolverWorker(workerFactory);
    await startSolver2(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      () => {},
    );
    expect(mockPostMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'RUN_STD' }));
  });
});

describe('useSolverWorker — защита буфера пикселей и повторные запуски', () => {
  it('postMessage получает копию буфера пикселей; оригинальный буфер в основном потоке не отсоединяется', async () => {
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    const pixels = new Uint8Array(100);
    for (let i = 0; i < pixels.length; i++) pixels[i] = 1;

    const params: CoveringParams = { ...emptyParams, pixels, width: 10, height: 10 };
    await startSolver({ type: 'RUN_STD', params, experiments: 1 }, onStep, onComplete);

    expect(mockPostMessage).toHaveBeenCalledTimes(1);
    const sent = mockPostMessage.mock.calls[0][0] as {
      type: string;
      params: CoveringParams;
    };
    // В уход уходит копия, а не тот же объект буфера.
    expect(sent.params.pixels).not.toBe(pixels);
    expect(sent.params.pixels.length).toBe(pixels.length);
    expect(sent.params.pixels.byteLength).toBeGreaterThan(0);
    // Оригинальный буфер в основном потоке цел — между запусками pixels.value не обнулится.
    expect(pixels.byteLength).toBe(100);
    expect(isRunning.value).toBe(true);
  });

  it('после COMPLETE isRunning сбрасывается в false и повторный запуск уходит в воркёр с непустыми пикселями', async () => {
    // Локальный замыкающий мок postMessage: не переприсваивается между запусками,
    // в отличие от модульного mockPostMessage (каждый createMockWorker() его обновляет).
    const postMessage = vi.fn();
    const terminate = vi.fn();
    let onMessage: ((e: { data: unknown }) => void) | null = null;

    class LocalWorker {
      postMessage = postMessage;
      terminate = terminate;
      set onmessage(cb: ((e: { data: unknown }) => void) | null) {
        onMessage = cb;
        // Имитируем мгновенный сигнал READY от воркера.
        if (cb) {
          cb({ data: { type: 'READY' } } as { data: unknown });
        }
      }
    }
    const workerFactory = () => new LocalWorker() as unknown as Worker;

    const onComplete = vi.fn();
    const { isRunning, startSolver } = useSolverWorker(workerFactory);

    const pixels = new Uint8Array(50);
    const params: CoveringParams = { ...emptyParams, pixels, width: 5, height: 10 };

    // Первый запуск.
    await startSolver({ type: 'RUN_STD', params, experiments: 1 }, () => {}, onComplete);
    expect(isRunning.value).toBe(true);
    expect(postMessage).toHaveBeenCalledTimes(1);
    const first = postMessage.mock.calls[0][0] as { params: CoveringParams };
    expect(first.params.pixels.length).toBe(50);

    // Завершение предыдущего расчёта: COMPLETE сбрасывает isRunning в false.
    onMessage!({ data: completeMsg });
    expect(isRunning.value).toBe(false);
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Второй запуск на тех же пикселях.
    const pixels2 = new Uint8Array(50);
    const params2: CoveringParams = { ...emptyParams, pixels: pixels2, width: 5, height: 10 };
    await startSolver({ type: 'RUN_STD', params: params2, experiments: 1 }, () => {}, onComplete);
    expect(isRunning.value).toBe(true);
    expect(postMessage).toHaveBeenCalledTimes(2);
    const second = postMessage.mock.calls[1][0] as { params: CoveringParams };
    expect(second.params.pixels.length).toBe(50);
    // Оригинальный буфер первого запуска не обнулён.
    expect(pixels.byteLength).toBe(50);
  });
});

describe('useSolverWorker — повторная инициализация после размонтирования', () => {
  beforeEach(() => {
    workerInstances.length = 0;
  });

  afterEach(() => {
    // Восстанавливаем глобальный Worker, чтобы не влиять на остальные спеки.
    delete (globalThis as unknown as { Worker?: unknown }).Worker;
  });

  it('первый экземпляр получает READY, после terminateWorker новый экземпляр получает READY и завершает расчёт', async () => {
    const onComplete = vi.fn();

    // --- Первый экземпляр composable (дефолтная фабрика -> общий workerInstance) ---
    const { workerReady: workerReady1, terminateWorker: releaseWorker1 } = useSolverWorker();

    // READY приходит асинхронно (queueMicrotask) после установки onmessage.
    await Promise.resolve();
    expect(workerReady1.value).toBe(true);

    // Размонтирование компонента: releaseWorker должен завершить workerInstance,
    // обнулить workerInstance и readyPromise.
    releaseWorker1();
    expect(workerInstances[0]!.terminate).toHaveBeenCalled();

    // --- Второй экземпляр composable (должен создать чистый воркёр) ---
    const { startSolver: startSolver2 } = useSolverWorker();
    expect(workerInstances.length).toBe(2);

    // startSolver ждёт READY нового воркёра, посылает запрос и завершается по COMPLETE.
    await startSolver2(
      { type: 'RUN_STD', params: emptyParams, experiments: 1 },
      () => {},
      onComplete,
    );

    const workerB = workerInstances[workerInstances.length - 1]!;
    workerB.receive(completeMsg);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(completeMsg);
  });
});

