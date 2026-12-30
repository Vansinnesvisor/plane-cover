/**
 * Web Worker для запуска всех алгоритмов покрытия (перенесено логики из PlaneCover/MainWindow.xaml.cs:
 * ParticleSwarm.Solve, CrowSwarm.Solve, SimulatedAnnealing.StartAnnealing, Grid.RunCovering).
 *
 * Воркер запускается в отдельном потоке, чтобы основной поток браузера не зависал во время расчётов.
 * Сообщения:
 *  - STEP_UPDATE — на каждой итерации: координаты кругов, процент прогресса, текущие метрики.
 *  - COMPLETE — по завершении: итоговое время и строка для таблицы результатов.
 *
 * Использование в основном потоке (через Blob для file:// протокола):
 *   import workerCode from './workers/solver.worker.ts?raw'
 *   const blob = new Blob([workerCode], { type: 'application/javascript' })
 *   const worker = new Worker(URL.createObjectURL(blob))
 */

declare const self: {
  onmessage: ((e: MessageEvent<SolverRequest>) => void) | null;
  postMessage: (message: unknown) => void;
  close: () => void;
};

import { Grid, solvePso, solveCsa, solveSa } from '../core/index';
import type { CoveringParams, PsoParams, CsaParams, SaParams } from '../types/grid-types';

// ============================================================================
// Типы сообщений между основным потоком и воркером
// ============================================================================

type SolverRequest =
  | { type: 'RUN_STD'; params: CoveringParams; experiments: number }
  | { type: 'RUN_PSO'; params: PsoParams & CoveringParams; experiments: number }
  | { type: 'RUN_CSA'; params: CsaParams & CoveringParams; experiments: number }
  | { type: 'RUN_SA'; params: SaParams & CoveringParams; experiments: number }
  | { type: 'BUILD_GRID'; params: CoveringParams }
  | { type: 'STOP' };

type StepUpdate = {
  type: 'STEP_UPDATE';
  method: string;
  iter: number;
  totalIter: number;
  progress: number; // 0..100
  circles: { x: number; y: number; rad: number; cost: number }[];
  metrics: { circles: number; square: number; cost: number; uncovered: number };
  // Промежуточные значения лучших координат и затраченного времени (как в WPF).
  // Обновляются на каждой итерации алгоритма для живого отображения в карточке «Результаты».
  bestX?: number;
  bestY?: number;
  elapsedMs?: number;
};

type CompleteMessage = {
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
  };
};

type BuildGridResult = {
  type: 'BUILD_GRID_RESULT';
  method: string;
  circles: { x: number; y: number; rad: number; cost: number }[];
  metrics: { circles: number; square: number; cost: number; uncovered: number };
};

// Результат отдельного эксперимента в серии (как в C#: results.AddResults на каждом шаге цикла).
type ExperimentCompleteMessage = {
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
  circleCoords: { x: number; y: number; rad: number; cost: number }[]; // для обновления холста
};

// ============================================================================
// Форматирование времени (как C# Stopwatch.Elapsed.ToString("mm\:ss"))
// ============================================================================

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}:${ss}`;
}

// ============================================================================
// Извлечение кругов из сетки для передачи в основной поток
// ============================================================================

function extractCircles(grid: Grid): { x: number; y: number; rad: number; cost: number }[] {
  const out: { x: number; y: number; rad: number; cost: number }[] = [];
  for (let i = 0; i < grid.rowCount; i++) {
    for (let j = 0; j < grid.columnCount; j++) {
      const c = grid.getPoint(i, j);
      if (c !== null) {
        out.push({ x: c.X, y: c.Y, rad: c.rad, cost: c.cost });
      }
    }
  }
  return out;
}

// ============================================================================
// Обработчик сообщений от основного потока
// ============================================================================

self.onmessage = (e: MessageEvent<SolverRequest>) => {
  const request = e.data;

  console.log('[Solver] WORKER_RECEIVED', { type: request.type });

  if (request.type === 'STOP') {
    self.close();
    return;
  }

  const startTime = performance.now();

  let solveMethod = '';

  try {
    let resultGrid: Grid;

    switch (request.type) {
      case 'RUN_STD': {
        solveMethod = 'СТД';
        const { params, experiments } = request;
        let bestGrid: Grid | null = null;
        let bestN = Number.MAX_VALUE;
        let bestSquare = Number.MAX_VALUE;
        let bestCost = Number.MAX_VALUE;

        for (let exp = 0; exp < experiments; exp++) {
          const expStart = performance.now();
          const grid = new Grid(params);
          grid.runCovering(params.useHexagonGrid, params.intersectsCoef);
          grid.circleCount();

          // FindAndCover пока есть непокрытые пиксели выше порога (как в WPF: while (uncovered > threshold))
          // Если за проход не добавлено ни одного круга, remaining точки не покрываемы — прерываем цикл,
          // чтобы избежать бесконечного цикла (в C# FindAndCover возвращает количество добавленных кругов).
          // В оригинале WPF на этапе финального допокрытия FindAndCover вызывается с константой 2,
          // а не с intersectsCoef из UI (см. MainWindow.xaml.cs:309).
          while (grid.countUncoveredPixels() > params.uncoveredPixelsThreshold) {
            const uncovered = grid.getUncoveredPixels();
            const added = grid.findAndCover(uncovered, 2);
            grid.circleCount();
            if (added === 0) {
              break;
            }
          }

          grid.circleCount();
          const expElapsedMs = performance.now() - expStart;
          const expTimeString = formatTime(expElapsedMs);

          // Каждый эксперимент серии — отдельная строка в таблице «Результаты» (как в C#:
          // results.AddResults на каждой итерации цикла экспериментов).
          self.postMessage({
            type: 'EXPERIMENT_COMPLETE',
            method: solveMethod,
            experiment: exp + 1,
            totalExperiments: experiments,
            circles: grid.N,
            square: grid.square,
            cost: grid.cost,
            time: expTimeString,
            bestX: grid.x0,
            bestY: grid.y0,
            uncovered: grid.countUncoveredPixels(),
            circleCoords: extractCircles(grid),
          } as ExperimentCompleteMessage);

          if (grid.N <= bestN && grid.square < bestSquare && grid.cost < bestCost) {
            bestN = grid.N;
            bestSquare = grid.square;
            bestCost = grid.cost;
            bestGrid = grid.clone();
          }

          // STEP_UPDATE на каждом эксперименте
          const progress = Math.trunc(((exp + 1) / experiments) * 100);
          const elapsedMs = performance.now() - startTime;
          self.postMessage({
            type: 'STEP_UPDATE',
            method: solveMethod,
            iter: exp + 1,
            totalIter: experiments,
            progress,
            circles: extractCircles(grid),
            metrics: {
              circles: grid.N,
              square: grid.square,
              cost: grid.cost,
              uncovered: grid.countUncoveredPixels(),
            },
            bestX: grid.x0,
            bestY: grid.y0,
            elapsedMs,
          } as StepUpdate);
        }
        resultGrid = bestGrid!;
        break;
      }

      case 'RUN_PSO': {
        solveMethod = request.params.solveMethod;
        const { params, experiments } = request;
        let bestGrid: Grid | null = null;
        let bestN = Number.MAX_VALUE;
        let bestSquare = Number.MAX_VALUE;
        let bestCost = Number.MAX_VALUE;

        for (let exp = 0; exp < experiments; exp++) {
          const expStart = performance.now();
          const global = solvePso(params, (iter, numIter, globalGrid) => {
            const progress = Math.trunc((iter / numIter) * 100);
            const elapsedMs = performance.now() - expStart;
            self.postMessage({
              type: 'STEP_UPDATE',
              method: solveMethod,
              iter,
              totalIter: numIter,
              progress,
              circles: globalGrid ? extractCircles(globalGrid) : [],
              metrics: globalGrid
                ? {
                    circles: globalGrid.N,
                    square: globalGrid.square,
                    cost: globalGrid.cost,
                    uncovered: globalGrid.countUncoveredPixels(),
                  }
                : { circles: 0, square: 0, cost: 0, uncovered: 0 },
              bestX: globalGrid?.x0,
              bestY: globalGrid?.y0,
              elapsedMs,
            } as StepUpdate);
          });
          global.circleCount();

          // FindAndCover пока есть непокрытые пиксели выше порога (как в WPF)
          // В оригинале WPF на этапе финального допокрытия FindAndCover вызывается с константой 2,
          // а не с intersectsCoef из UI (см. MainWindow.xaml.cs:375).
          while (global.countUncoveredPixels() > params.uncoveredPixelsThreshold) {
            const uncovered = global.getUncoveredPixels();
            const added = global.findAndCover(uncovered, 2);
            global.circleCount();
            if (added === 0) {
              break;
            }
          }

          global.circleCount();
          const expElapsedMs = performance.now() - expStart;
          const expTimeString = formatTime(expElapsedMs);

          // Каждый эксперимент серии — отдельная строка в таблице «Результаты» (как в C#:
          // results.AddResults на каждой итерации цикла экспериментов).
          self.postMessage({
            type: 'EXPERIMENT_COMPLETE',
            method: solveMethod,
            experiment: exp + 1,
            totalExperiments: experiments,
            circles: global.N,
            square: global.square,
            cost: global.cost,
            time: expTimeString,
            bestX: global.x0,
            bestY: global.y0,
            uncovered: global.countUncoveredPixels(),
            circleCoords: extractCircles(global),
          } as ExperimentCompleteMessage);

          if (global.N <= bestN && global.square < bestSquare && global.cost < bestCost) {
            bestN = global.N;
            bestSquare = global.square;
            bestCost = global.cost;
            bestGrid = global.clone();
          }
        }
        resultGrid = bestGrid!;
        break;
      }

      case 'RUN_CSA': {
        solveMethod = 'ВАП';
        const { params, experiments } = request;
        let bestGrid: Grid | null = null;
        let bestN = Number.MAX_VALUE;
        let bestSquare = Number.MAX_VALUE;
        let bestCost = Number.MAX_VALUE;

        for (let exp = 0; exp < experiments; exp++) {
          const expStart = performance.now();
          const global = solveCsa(params, (iter, numIter, globalGrid) => {
            const progress = Math.trunc((iter / numIter) * 100);
            const elapsedMs = performance.now() - expStart;
            self.postMessage({
              type: 'STEP_UPDATE',
              method: solveMethod,
              iter,
              totalIter: numIter,
              progress,
              circles: globalGrid ? extractCircles(globalGrid) : [],
              metrics: globalGrid
                ? {
                    circles: globalGrid.N,
                    square: globalGrid.square,
                    cost: globalGrid.cost,
                    uncovered: globalGrid.countUncoveredPixels(),
                  }
                : { circles: 0, square: 0, cost: 0, uncovered: 0 },
              bestX: globalGrid?.x0,
              bestY: globalGrid?.y0,
              elapsedMs,
            } as StepUpdate);
          });
          global.circleCount();

          // FindAndCover пока есть непокрытые пиксели выше порога (как в WPF)
          // В оригинале WPF на этапе финального допокрытия FindAndCover вызывается с константой 2,
          // а не с intersectsCoef из UI (см. MainWindow.xaml.cs:421).
          while (global.countUncoveredPixels() > params.uncoveredPixelsThreshold) {
            const uncovered = global.getUncoveredPixels();
            const added = global.findAndCover(uncovered, 2);
            global.circleCount();
            if (added === 0) {
              break;
            }
          }

          global.circleCount();
          const expElapsedMs = performance.now() - expStart;
          const expTimeString = formatTime(expElapsedMs);

          // Каждый эксперимент серии — отдельная строка в таблице «Результаты» (как в C#:
          // results.AddResults на каждой итерации цикла экспериментов).
          self.postMessage({
            type: 'EXPERIMENT_COMPLETE',
            method: solveMethod,
            experiment: exp + 1,
            totalExperiments: experiments,
            circles: global.N,
            square: global.square,
            cost: global.cost,
            time: expTimeString,
            bestX: global.x0,
            bestY: global.y0,
            uncovered: global.countUncoveredPixels(),
            circleCoords: extractCircles(global),
          } as ExperimentCompleteMessage);

          if (global.N <= bestN && global.square < bestSquare && global.cost < bestCost) {
            bestN = global.N;
            bestSquare = global.square;
            bestCost = global.cost;
            bestGrid = global.clone();
          }
        }
        resultGrid = bestGrid!;
        break;
      }

      case 'RUN_SA': {
        solveMethod = 'ИО';
        const { params, experiments } = request;
        const startTemperature = params.temperature;
        let bestGrid: Grid | null = null;
        let bestN = Number.MAX_VALUE;
        let bestSquare = Number.MAX_VALUE;
        let bestCost = Number.MAX_VALUE;

        for (let exp = 0; exp < experiments; exp++) {
          const expStart = performance.now();
          const annealed = solveSa(params, (iter, temperature, globalGrid) => {
            // SA не имеет фиксированного количества итераций, прогресс по температуре
            const progress = Math.trunc(
              ((startTemperature - temperature) / startTemperature) * 100,
            );
            const elapsedMs = performance.now() - expStart;
            self.postMessage({
              type: 'STEP_UPDATE',
              method: solveMethod,
              iter,
              totalIter: 0,
              progress: Math.max(0, Math.min(100, progress)),
              circles: globalGrid ? extractCircles(globalGrid) : [],
              metrics: globalGrid
                ? {
                    circles: globalGrid.N,
                    square: globalGrid.square,
                    cost: globalGrid.cost,
                    uncovered: globalGrid.countUncoveredPixels(),
                  }
                : { circles: 0, square: 0, cost: 0, uncovered: 0 },
              bestX: globalGrid?.x0,
              bestY: globalGrid?.y0,
              elapsedMs,
            } as StepUpdate);
          });
          annealed.circleCount();

          // В оригинале WPF цикл FindAndCover для ИО закомментирован — не делаем
          // (см. MainWindow.xaml.cs annealingAlgorithmButton_Click)

          annealed.circleCount();
          const expElapsedMs = performance.now() - expStart;
          const expTimeString = formatTime(expElapsedMs);

          // Каждый эксперимент серии — отдельная строка в таблице «Результаты» (как в C#:
          // results.AddResults на каждой итерации цикла экспериментов).
          self.postMessage({
            type: 'EXPERIMENT_COMPLETE',
            method: solveMethod,
            experiment: exp + 1,
            totalExperiments: experiments,
            circles: annealed.N,
            square: annealed.square,
            cost: annealed.cost,
            time: expTimeString,
            bestX: annealed.x0,
            bestY: annealed.y0,
            uncovered: annealed.countUncoveredPixels(),
            circleCoords: extractCircles(annealed),
          } as ExperimentCompleteMessage);

          if (annealed.N <= bestN && annealed.square < bestSquare && annealed.cost < bestCost) {
            bestN = annealed.N;
            bestSquare = annealed.square;
            bestCost = annealed.cost;
            bestGrid = annealed.clone();
          }
        }
        resultGrid = bestGrid!;
        break;
      }

      case 'BUILD_GRID': {
        solveMethod = 'СЕТКА';
        const { params } = request;
        const grid = new Grid(params);
        if (params.useHexagonGrid) {
          grid.buildHexagonGrid();
        } else {
          grid.buildRandomGrid(params.intersectsCoef);
        }
        grid.circleCount();
        self.postMessage({
          type: 'BUILD_GRID_RESULT',
          method: solveMethod,
          circles: extractCircles(grid),
          metrics: {
            circles: grid.N,
            square: grid.square,
            cost: grid.cost,
            uncovered: grid.countUncoveredPixels(),
          },
        } as BuildGridResult);
        return;
      }

      default:
        self.postMessage({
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
          },
        } as CompleteMessage);
        return;
    }

    resultGrid.circleCount();
    const elapsedMs = performance.now() - startTime;
    const timeString = formatTime(elapsedMs);

    const resultRow = {
      method: solveMethod,
      circles: resultGrid.N,
      square: resultGrid.square,
      cost: resultGrid.cost,
      time: timeString,
      bestX: resultGrid.x0,
      bestY: resultGrid.y0,
      uncovered: resultGrid.countUncoveredPixels(),
    };

    self.postMessage({
      type: 'COMPLETE',
      method: solveMethod,
      timeMs: elapsedMs,
      timeString,
      resultRow,
    } as CompleteMessage);
    console.log('[Solver] RUN_STD finished', {
      method: solveMethod,
      timeMs: elapsedMs,
      circles: resultGrid.N,
    });
    console.log('[Solver] COMPLETE', {
      method: solveMethod,
      timeMs: elapsedMs,
      circles: resultGrid.N,
    });
  } catch {
    console.log('[Solver] ERROR', { method: solveMethod });
    self.postMessage({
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
      },
    } as CompleteMessage);
  }
};

// Сигнал о готовности воркера — основной поток может безопасно слать первые задачи.
console.log('[Solver] INIT');
self.postMessage({ type: 'READY' });
