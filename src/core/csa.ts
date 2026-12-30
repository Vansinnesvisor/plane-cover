/**
 * Вороний алгоритм поиска (CSA) — перенесено из PlaneCover/CrowSwarm.cs 1-в-1.
 *
 * Адаптации под TypeScript:
 * - Вместо window.Dispatcher.Invoke используется callback onStep(iter, numIter, globalGrid).
 * - Целочисленное деление -> Math.trunc.
 * - Random.Next(min, max) -> randomInt(min, max) [min, max - 1].
 */

import { Grid } from './covering';
import { TableSettings } from '../types/table-settings';
import type { CoveringParams, CsaParams } from '../types/grid-types';
import { Circle } from '../types/circle';
import { randomInt, randomDouble } from './random';

// Частица ворона
export class CrowParticle {
  public grid: Grid;
  public pos: Circle;
  public localPos: Circle;
  public N: number;
  public localN: number;
  public square: number;
  public localSquare: number;
  public cost: number;
  public localCost: number;

  constructor(
    cWidth: number,
    cHeight: number,
    minRad: number,
    maxRad: number,
    settingsList: TableSettings[],
    pixels: Uint8Array,
  ) {
    this.grid = new Grid({
      minRad,
      maxRad,
      settingsList,
      pixels,
      width: cWidth,
      height: cHeight,
      x0: 0,
      y0: 0,
      intersectsCoef: 0,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
    });
    const x0 = randomInt(0, Math.trunc(maxRad / 2) + 1);
    const y0 = randomInt(0, Math.trunc(maxRad / 2) + 1);
    this.pos = new Circle(x0, y0, maxRad, settingsList[settingsList.length - 1].Cost);
    // C# CrowParticle.cs:19 — localPos = pos (прямая ссылка, а не клон).
    // Последующая мутация pos меняет и localPos.
    this.localPos = this.pos;
    this.N = 0;
    this.localN = 0;
    this.square = 0;
    this.localSquare = 0;
    this.cost = 0;
    this.localCost = 0;
  }
}

/**
 * Запуск вороватьного алгоритма поиска.
 * onStep вызывается на каждой итерации с текущим прогрессом и глобальной сеткой.
 */
export function solveCsa(
  params: CsaParams & CoveringParams,
  onStep?: (iter: number, numIter: number, global: Grid | null) => void,
): Grid {
  const { fl, ap, numCrows, numIter } = params;
  const { minRad, maxRad, settingsList, pixels, width, height, intersectsCoef, useHexagonGrid } =
    params;

  let global: Grid = new Grid({
    minRad,
    maxRad,
    settingsList,
    pixels,
    width,
    height,
    x0: 0,
    y0: 0,
    intersectsCoef: 0,
    useHexagonGrid: false,
    uncoveredPixelsThreshold: 0,
  });
  global.N = Number.MAX_VALUE;
  global.square = Number.MAX_VALUE;
  global.cost = Number.MAX_VALUE;

  const crowSwarm: CrowParticle[] = [];
  const rand = randomDouble;
  let iter = 0;
  let trackedCrow = 0;
  const vmax = Math.trunc(maxRad / 2);

  // Инициализация стаи
  for (let i = 0; i < numCrows; i++) {
    crowSwarm[i] = new CrowParticle(width, height, minRad, maxRad, settingsList, pixels);
    crowSwarm[i].grid.setStart(Math.trunc(crowSwarm[i].pos.X), Math.trunc(crowSwarm[i].pos.Y));
    crowSwarm[i].grid.runCovering(useHexagonGrid, intersectsCoef);
    crowSwarm[i].N = crowSwarm[i].grid.circleCount();
    crowSwarm[i].localN = crowSwarm[i].N;
    crowSwarm[i].square = crowSwarm[i].grid.square;
    crowSwarm[i].localSquare = crowSwarm[i].square;
    crowSwarm[i].cost = crowSwarm[i].grid.cost;
    crowSwarm[i].localCost = crowSwarm[i].cost;

    if (
      crowSwarm[i].N <= global.N &&
      crowSwarm[i].square < global.square &&
      crowSwarm[i].cost < global.cost
    ) {
      global = crowSwarm[i].grid.clone();
      if (onStep) onStep(iter, numIter, global);
    }
  }

  // Главный цикл
  while (iter < numIter) {
    for (let i = 0; i < numCrows; i++) {
      do {
        trackedCrow = randomInt(0, numCrows);
      } while (trackedCrow === i);
      const Ri = rand();
      const Rj = rand();

      if (Rj >= ap) {
        crowSwarm[i].pos.X += Ri * fl * (crowSwarm[trackedCrow].localPos.X - crowSwarm[i].pos.X);
        crowSwarm[i].pos.Y += Ri * fl * (crowSwarm[trackedCrow].localPos.Y - crowSwarm[i].pos.Y);

        if (crowSwarm[i].pos.X > vmax) {
          crowSwarm[i].pos.X = vmax;
        } else if (crowSwarm[i].pos.X < 0) {
          crowSwarm[i].pos.X = 0;
        }

        if (crowSwarm[i].pos.Y > vmax) {
          crowSwarm[i].pos.Y = vmax;
        } else if (crowSwarm[i].pos.Y < 0) {
          crowSwarm[i].pos.Y = 0;
        }
      } else {
        crowSwarm[i].pos.X = randomInt(0, Math.trunc(vmax) + 1);
        crowSwarm[i].pos.Y = randomInt(0, Math.trunc(vmax) + 1);
      }

      // Fitness
      crowSwarm[i].grid.setStart(Math.trunc(crowSwarm[i].pos.X), Math.trunc(crowSwarm[i].pos.Y));
      crowSwarm[i].grid.runCovering(useHexagonGrid, intersectsCoef);
      crowSwarm[i].N = crowSwarm[i].grid.circleCount();
      crowSwarm[i].square = crowSwarm[i].grid.square;
      crowSwarm[i].cost = crowSwarm[i].grid.cost;

      if (
        crowSwarm[i].N <= crowSwarm[i].localN &&
        crowSwarm[i].square < crowSwarm[i].localSquare &&
        crowSwarm[i].cost < crowSwarm[i].localCost
      ) {
        // C# CrowSwarm.cs:89 — localPos = pos (прямая ссылка).
        crowSwarm[i].localPos = crowSwarm[i].pos;
        crowSwarm[i].localN = crowSwarm[i].N;
        crowSwarm[i].localSquare = crowSwarm[i].square;
        crowSwarm[i].localCost = crowSwarm[i].cost;
      }

      if (
        crowSwarm[i].N <= global.N &&
        crowSwarm[i].square < global.square &&
        crowSwarm[i].cost < global.cost
      ) {
        global = crowSwarm[i].grid.clone();
        if (onStep) onStep(iter, numIter, global);
      }
    }
    iter++;
    if (onStep) onStep(iter, numIter, global);
  }
  return global;
}
