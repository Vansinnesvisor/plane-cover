/**
 * Типы данных для сетки покрытия (перенесено из PlaneCover/Grid.cs 1-в-1, адаптировано под TypeScript).
 */

import { Circle } from './circle';
import { TableSettings } from './table-settings';

/**
 * Состояние сетки покрытия.
 * pixels — плоский Uint8Array(width * height): 1 = разрешено (белый), 0 = препятствие.
 */
export interface GridState {
  x0: number;
  y0: number;
  xf: number;
  yf: number;
  rowCount: number;
  columnCount: number;
  minRad: number;
  maxRad: number;
  settingsList: TableSettings[];
  pixels: Uint8Array;
  width: number;
  height: number;
  grid: (Circle | null)[][];
  N: number;
  square: number;
  cost: number;
}

/**
 * Параметры запуска алгоритма покрытия.
 */
export interface CoveringParams {
  minRad: number;
  maxRad: number;
  settingsList: TableSettings[];
  pixels: Uint8Array;
  width: number;
  height: number;
  x0: number;
  y0: number;
  intersectsCoef: number;
  useHexagonGrid: boolean;
  uncoveredPixelsThreshold: number;
  /** Seed для генератора случайных чисел. При одинаковом seed и одинаковых входных данных
   * RUN_STD выдаёт идентичное расположение кругов (детерминизм). Если не указан — 0. */
  seed?: number;
}

/**
 * Результат работы одного алгоритма покрытия.
 */
export interface CoveringResult {
  method: string;
  circles: number;
  square: number;
  cost: number;
  time: string;
  bestX: number;
  bestY: number;
  grid: (Circle | null)[][];
  gridState: GridState;
}

/**
 * Параметры метода роя частиц (PSO).
 */
export interface PsoParams {
  w: number;
  c1: number;
  c2: number;
  numParticles: number;
  numIter: number;
  solveMethod: string;
}

/**
 * Параметры вороватьного алгоритма поиска (CSA).
 */
export interface CsaParams {
  fl: number;
  ap: number;
  numCrows: number;
  numIter: number;
}

/**
 * Параметры имитации отжига (SA).
 */
export interface SaParams {
  temperature: number;
  alpha: number;
}
