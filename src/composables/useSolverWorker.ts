/**
 * Композируемая функция для общения основного потока с Web Worker.
 *
 * Обеспечивает запуск всех алгоритмов покрытия (СТД, МРЧ/PSO, ВАП/CSA, ИО/SA)
 * в отдельном потоке через Web Worker, чтобы не блокировать основной поток
 * браузера (особенно важен при работе по file://).
 *
 * Воркер подключается через встроенный суффикс Vite `?worker&inline` — Vite
 * сам компилирует TypeScript в валидный JS и встраивает его в сборку.
 * Это позволяет работать по file:// протоколу без ошибок CORS и без
 * SyntaxError от необработанного TS-кода.
 *
 * Сообщения от воркера:
 *   - READY — сигнал о готовности воркера принимать задачи.
 *   - STEP_UPDATE — на каждой итерации: текущие круги, прогресс, метрики.
 *   - COMPLETE — по завершении: итоговое время и строка таблицы результатов.
 *   - BUILD_GRID_RESULT — после построения предварительной сетки.
 *
 * Использование:
 *   const { startSolver, stopSolver, workerReady } = useSolverWorker();
 *
 * Тестирование:
 *   const { startSolver } = useSolverWorker(() => mockWorker);
 *   передаёт в воркёр фабрику, что позволяет подменить Worker на мок без
 *   vi.mock модуля с суффиксом ?worker&inline.
 */

import { ref, type Ref } from 'vue';
import type { CoveringParams, PsoParams, CsaParams, SaParams } from '../types/grid-types';
import SolverWorker from '../workers/solver.worker?worker&inline';

type SolverRequest =
  | { type: 'RUN_STD'; params: CoveringParams; experiments: number }
  | { type: 'RUN_PSO'; params: PsoParams & CoveringParams; experiments: number }
  | { type: 'RUN_CSA'; params: CsaParams & CoveringParams; experiments: number }
  | { type: 'RUN_SA'; params: SaParams & CoveringParams; experiments: number }
  | { type: 'BUILD_GRID'; params: CoveringParams }
  | { type: 'STOP' };

export type StepUpdate = {
  type: 'STEP_UPDATE';
  method: string;
  iter: number;
  totalIter: number;
  progress: number; // 0..100
  circles: Array<{ x: number; y: number; rad: number; cost: number }>;
  metrics: { circles: number; square: number; cost: number; uncovered: number };
  // Промежуточные значения лучших координат и затраченного времени (как в WPF).
  // Обновляются на каждой итерации алгоритма для живого отображения в карточке «Результаты».
  bestX?: number;
  bestY?: number;
  elapsedMs?: number;
};

export type CompleteMessage = {
  type: 'COMPLETE';
  method: string;
  timeMs: number;
  timeString: string;
  resultRow: {
    method: string;
    circles: number;
    square: number;
    cost: number;
    time: string;
    bestX: number;
    bestY: number;
    uncovered: number;
  };
};

// Результат отдельного эксперимента в серии (воркер шлёт EXPERIMENT_COMPLETE на каждом шаге цикла).
export type ExperimentCompleteMessage = {
  type: 'EXPERIMENT_COMPLETE';
  method: string;
  experiment: number; // 1-based индекс эксперимента
  totalExperiments: number;
  circles: number; // N кругов этого эксперимента
  square: number;
  cost: number;
  time: string;
  bestX: number;
  bestY: number;
  uncovered: number;
  circleCoords: Array<{ x: number; y: number; rad: number; cost: number }>; // для обновления холста
};

// Сообщение завершения (финальное COMPLETE или промежуточное EXPERIMENT_COMPLETE).
export type SolverFinishMessage = CompleteMessage | ExperimentCompleteMessage;

export type BuildGridResult = {
  type: 'BUILD_GRID_RESULT';
  method: string;
  circles: Array<{ x: number; y: number; rad: number; cost: number }>;
  metrics: { circles: number; square: number; cost: number; uncovered: number };
};

let workerInstance: Worker | null = null;

const getWorker = (): Worker => {
  if (!workerInstance) {
    workerInstance = new SolverWorker();
  }
  return workerInstance;
};

export function terminateWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
}

export function useSolverWorker(workerFactory: () => Worker = () => getWorker()) {
  const isRunning: Ref<boolean> = ref(false);
  const workerReady: Ref<boolean> = ref(false);

  let onStepCallback: ((update: StepUpdate) => void) | null = null;
  let onCompleteCallback: ((msg: SolverFinishMessage) => void) | null = null;
  let onBuildGridCallback: ((msg: BuildGridResult) => void) | null = null;

  // Ссылка на воркёр текущего composable-экземпляра.
  let currentWorker: Worker | null = null;

  // Уникальный идентификатор текущего запуска.
  let currentRunId = 0;

  // Промис готовности воркера. Резолвится ИСКЛЮЧИТЕЛЬНО при получении { type: 'READY' }.
  // Нет 300 мс fallback-а: postMessage отправляется только после реального READY,
  // чтобы сообщение не попало в неинициализированный воркёр (особенно по file://,
  // где инициализация Blob-воркера может занять >300 мс).
  let readyPromise: Promise<void> | null = null;

  const workerErrorMessage = (): CompleteMessage => ({
    type: 'COMPLETE',
    method: 'ОШИБКА',
    timeMs: 0,
    timeString: '00:00',
    resultRow: {
      method: 'ОШИБКА',
      circles: 0,
      square: 0,
      cost: 0,
      time: '00:00',
      bestX: 0,
      bestY: 0,
      uncovered: 0,
    },
  });

  /**
   * Инициализирует воркера заранее (при создании composable) и ждёт сигнала READY.
   * Резолвится только при получении { type: 'READY' } от воркера. При ошибке воркёра
   * до READY промис отклоняется.
   */
  const ensureWorkerReady = (): Promise<void> => {
    if (readyPromise) {
      return readyPromise;
    }

    console.log('[Solver] INIT');

    readyPromise = new Promise((resolve, reject) => {
      const worker = workerFactory();
      currentWorker = worker;

      const handleMessage = (e: MessageEvent) => {
        if (e.data?.type === 'READY') {
          workerReady.value = true;
          console.log('[Solver] WORKER_READY');
          resolve();
        }
      };

      const handleError = () => {
        if (!workerReady.value) {
          console.log('[Solver] ошибка воркёра при инициализации');
        }
        workerReady.value = true;
        // Не отклоняем промис при ошибке воркёра на этапе инициализации —
        // READY может ещё прийти. Если не придёт, startSolver повесится на await,
        // что корректно: без READY мы не шлём postMessage, и isRunning не станет true.
        reject(new Error('Worker error during initialization'));
      };

      worker.onmessage = handleMessage;
      worker.onerror = handleError;
    });

    return readyPromise;
  };

  // Инициализируем воркера сразу при создании composable.
  ensureWorkerReady();

  const ensureWorkerListeners = (runId: number, worker: Worker): void => {
    worker.onmessage = (
      e: MessageEvent<StepUpdate | CompleteMessage | ExperimentCompleteMessage | BuildGridResult>,
    ) => {
      const msg = e.data;
      console.log('[Solver] WORKER_RECEIVED', {
        type: msg.type,
        method: (msg as CompleteMessage | ExperimentCompleteMessage).method,
      });
      if (msg.type === 'STEP_UPDATE' && onStepCallback && runId === currentRunId) {
        onStepCallback(msg);
      } else if (
        msg.type === 'EXPERIMENT_COMPLETE' &&
        onCompleteCallback &&
        runId === currentRunId
      ) {
        // Промежуточный результат отдельного эксперимента в серии — добавляет строку
        // в таблицу «Результаты», но НЕ сбрасывает isRunning (серия ещё идёт).
        onCompleteCallback(msg);
      } else if (
        (msg.type === 'COMPLETE' || msg.type === 'BUILD_GRID_RESULT') &&
        runId === currentRunId
      ) {
        // Завершающее сообщение считаем только для актуального запуска.
        isRunning.value = false;
        workerReady.value = true;
        console.log('[Solver] COMPLETE', {
          type: msg.type,
          method: (msg as CompleteMessage).method,
        });
        if (msg.type === 'COMPLETE' && onCompleteCallback) {
          onCompleteCallback(msg);
        } else if (msg.type === 'BUILD_GRID_RESULT' && onBuildGridCallback) {
          onBuildGridCallback(msg);
        }
      }
    };
    worker.onerror = () => {
      if (runId !== currentRunId) return;
      isRunning.value = false;
      workerReady.value = true;
      console.log('[Solver] WORKER_ERROR');
      // Финализируем состояние UI даже при необработанной ошибке воркёра,
      // чтобы интерфейс не завис в состоянии isRunning = true навсегда.
      if (onCompleteCallback) {
        onCompleteCallback(workerErrorMessage());
      }
    };
  };

  /**
   * Освобождает ресурсы воркера. Терминирует воркёр ТОЛЬКО если
   * isRunning.value === true (реально прерываем зависший расчёт).
   * Если расчёт не запущен — не трогаем воркёр, чтобы он остался живым
   * для следующей сессии.
   */
  const releaseWorker = (): void => {
    if (currentWorker && isRunning.value) {
      currentWorker.terminate();
      currentWorker = null;
    }
    // При размонтировании компонента гарантированно завершаем общий воркёр-синглтон
    // (workerInstance), чтобы следующий экземпляр useSolverWorker создал новый чистый
    // воркёр и корректно получил сигнал READY вместо зависания на await ensureWorkerReady().
    if (workerInstance) {
      workerInstance.terminate();
      workerInstance = null;
    }
    readyPromise = null;
    workerReady.value = false;
  };

  const startSolver = async (
    request: SolverRequest,
    onStep: (update: StepUpdate) => void,
    onComplete: (msg: SolverFinishMessage) => void,
    onBuildGrid?: (msg: BuildGridResult) => void,
    onStart?: () => void,
  ): Promise<void> => {
    // Запуск блокируется, если уже идёт расчёт.
    if (isRunning.value) {
      console.log('[Solver] запуск заблокирован: уже идёт расчёт', { type: request.type });
      return;
    }
    onStepCallback = onStep;
    onCompleteCallback = onComplete;
    onBuildGridCallback = onBuildGrid ?? null;

    try {
      // Сначала гарантированно дожидаемся готовности воркера (READY). Нет fallback-таймаута:
      // postMessage отправится только после реального READY, и сообщение не потеряется.
      await ensureWorkerReady();

      const worker = currentWorker;
      if (!worker) {
        console.error('[Solver] воркёр не инициализирован, отменяем запуск', {
          type: request.type,
        });
        return;
      }

      // Уникальный идентификатор этого запуска — инкрементируется один раз.
      const runId = ++currentRunId;

      ensureWorkerListeners(runId, worker);

      // Защитная копия буфера пикселей перед отправкой в воркёр.
      if ('params' in request) {
        const params = request.params as CoveringParams;
        if (params.pixels) {
          params.pixels = new Uint8Array(params.pixels);
        }
      }

      // isRunning ставим в true ТОЛЬКО непосредственно перед postMessage,
      // чтобы при любой ошибке до отправки флаг оставался false.
      isRunning.value = true;

      // Вызываем onStart ПРЯМО ПЕРЕД postMessage — это гарантирует, что
      // состояние UI (круги, прогресс, статус) очищено в момент отправки нового
      // запроса, а не до возможного ожидания готовности воркера. Это предотвращает
      // остаточное отображение кругов предыдущего эксперимента при смене алгоритма.
      onStart?.();

      console.log('[Solver] SEND_REQUEST', { type: request.type });
      worker.postMessage(request);
    } catch (err) {
      isRunning.value = false;
      console.error('[Solver] ошибка при отправке запроса в воркёр', { type: request.type, err });
      if (onCompleteCallback) {
        onCompleteCallback(workerErrorMessage());
      }
    }
  };

  const stopSolver = (): void => {
    // Терминируем воркёр только если реально идёт расчёт.
    // Если isRunning === false — не трогаем воркёр, пусть остаётся живым для повторного использования.
    if (!isRunning.value) {
      console.log('[Solver] stopSolver проигнорирован: расчёт не запущен');
      return;
    }
    isRunning.value = false;
    console.log('[Solver] остановка воркера (stopSolver)');
    if (currentWorker) {
      try {
        currentWorker.postMessage({ type: 'STOP' } as SolverRequest);
      } catch {
        // Воркер уже мог быть завершён — игнорируем.
      }
      currentWorker.terminate();
      currentWorker = null;
      // Обнуляем singletон, чтобы следующий getWorker() создал новый воркёр.
      workerInstance = null;
    }
    releaseWorker();
  };

  return {
    isRunning,
    workerReady,
    startSolver,
    stopSolver,
    terminateWorker: releaseWorker,
  };
}
