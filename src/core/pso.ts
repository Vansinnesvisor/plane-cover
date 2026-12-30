/**
 * Метод роя частиц (PSO) — перенесено из PlaneCover/ParticleSwarm.cs 1-в-1.
 *
 * Адаптации под TypeScript:
 * - Вместо window.Dispatcher.Invoke используется callback onStep(iter, numIter, globalGrid).
 * - Целочисленное деление -> Math.trunc.
 * - Random.Next(min, max) -> randomInt(min, max) [min, max - 1].
 */

import { Grid } from './covering';
import { TableSettings } from '../types/table-settings';
import type { CoveringParams, PsoParams } from '../types/grid-types';
import { Circle } from '../types/circle';
import { randomInt, randomDouble } from './random';

// Частица роя
export class Particle {
  public grid: Grid;
  public pos: Circle;
  public localPos: Circle;
  public N: number;
  public localN: number;
  public square: number;
  public localSquare: number;
  public cost: number;
  public localCost: number;
  public vx: number;
  public vy: number;

  constructor(
    cWidth: number,
    cHeight: number,
    minRad: number,
    maxRad: number,
    settingsList: TableSettings[],
    pixels: Uint8Array,
  ) {
    const x0 = randomInt(0, Math.trunc(maxRad / 2) + 1);
    const y0 = randomInt(0, Math.trunc(maxRad / 2) + 1);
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
    this.pos = new Circle(x0, y0, maxRad, settingsList[settingsList.length - 1].Cost);
    // C# Particle.cs:21 — localPos = pos (прямая ссылка, а не клон).
    // Последующая мутация pos (pos.X += vx и т.д.) меняет и localPos,
    // поэтому когнитивная компонента PSO в оригинале вырождена.
    this.localPos = this.pos;
    this.vx = randomInt(0, Math.trunc(maxRad / 2) + 1);
    this.vy = randomInt(0, Math.trunc(maxRad / 2) + 1);
    this.N = 0;
    this.localN = 0;
    this.square = 0;
    this.localSquare = 0;
    this.cost = 0;
    this.localCost = 0;
  }
}

/**
 * Запуск метода роя частиц.
 * onStep вызывается на каждой итерации с текущим прогрессом и глобальной сеткой.
 */
export function solvePso(
  params: PsoParams & CoveringParams,
  onStep?: (iter: number, numIter: number, global: Grid | null) => void,
): Grid {
  const { w, c1, c2, numParticles, numIter, solveMethod } = params;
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
  // Инициализация global с "худшими" значениями для сравнения
  global.N = Number.MAX_VALUE;
  global.square = Number.MAX_VALUE;
  global.cost = Number.MAX_VALUE;

  const swarm: Particle[] = [];
  const rand = randomDouble;
  let iter = 0;
  const vmax = Math.trunc(maxRad / 2);
  const cmax = c1 + c2;
  const xi = 2 / Math.abs(2 - cmax - Math.sqrt(cmax * cmax - 4 * cmax));
  let fsumx = 0;
  let fsumy = 0;
  const wmin = 0.4;
  const wmax = 0.9;
  let wdyn = wmax;

  // Инициализация роя
  for (let i = 0; i < numParticles; i++) {
    swarm[i] = new Particle(width, height, minRad, maxRad, settingsList, pixels);
    swarm[i].grid.setStart(Math.trunc(swarm[i].pos.X), Math.trunc(swarm[i].pos.Y));
    swarm[i].grid.runCovering(useHexagonGrid, intersectsCoef);
    swarm[i].N = swarm[i].grid.circleCount();
    swarm[i].localN = swarm[i].N;
    swarm[i].square = swarm[i].grid.square;
    swarm[i].localSquare = swarm[i].square;
    swarm[i].cost = swarm[i].grid.cost;
    swarm[i].localCost = swarm[i].cost;

    if (swarm[i].N <= global.N && swarm[i].square < global.square && swarm[i].cost < global.cost) {
      global = swarm[i].grid.clone();
      if (onStep) onStep(iter, numIter, global);
    }
  }

  // Главный цикл
  while (iter < numIter) {
    wdyn =
      wmin +
      Math.trunc((numIter - iter) / numIter) *
        Math.trunc((numIter - iter) / numIter) *
        (wmax - wmin);

    for (let i = 0; i < swarm.length; i++) {
      const r1 = rand();
      const r2 = rand();

      // Скорости частиц
      switch (solveMethod) {
        // Базовый
        case 'МРЧ 1':
          swarm[i].vx =
            swarm[i].vx +
            c1 * r1 * (swarm[i].localPos.X - swarm[i].pos.X) +
            c2 * r2 * (global.x0 - swarm[i].pos.X);
          swarm[i].vy =
            swarm[i].vy +
            c1 * r1 * (swarm[i].localPos.Y - swarm[i].pos.Y) +
            c2 * r2 * (global.y0 - swarm[i].pos.Y);
          break;

        // Инерционный (статический)
        case 'МРЧ 2':
          swarm[i].vx =
            w * swarm[i].vx +
            c1 * r1 * (swarm[i].localPos.X - swarm[i].pos.X) +
            c2 * r2 * (global.x0 - swarm[i].pos.X);
          swarm[i].vy =
            w * swarm[i].vy +
            c1 * r1 * (swarm[i].localPos.Y - swarm[i].pos.Y) +
            c2 * r2 * (global.y0 - swarm[i].pos.Y);
          break;

        // Инерционный (динамический)
        case 'МРЧ 3':
          swarm[i].vx =
            wdyn * swarm[i].vx +
            c1 * r1 * (swarm[i].localPos.X - swarm[i].pos.X) +
            c2 * r2 * (global.x0 - swarm[i].pos.X);
          swarm[i].vy =
            wdyn * swarm[i].vy +
            c1 * r1 * (swarm[i].localPos.Y - swarm[i].pos.Y) +
            c2 * r2 * (global.y0 - swarm[i].pos.Y);
          break;

        // Канонический
        case 'МРЧ 4':
          swarm[i].vx =
            xi *
            (swarm[i].vx +
              c1 * r1 * (swarm[i].localPos.X - swarm[i].pos.X) +
              c2 * r2 * (global.x0 - swarm[i].pos.X));
          swarm[i].vy =
            xi *
            (swarm[i].vy +
              c1 * r1 * (swarm[i].localPos.Y - swarm[i].pos.Y) +
              c2 * r2 * (global.y0 - swarm[i].pos.Y));
          break;

        // Инерционный + Канонический
        case 'МРЧ 5':
          swarm[i].vx =
            xi *
            (wdyn * swarm[i].vx +
              c1 * r1 * (swarm[i].localPos.X - swarm[i].pos.X) +
              c2 * r2 * (global.x0 - swarm[i].pos.X));
          swarm[i].vy =
            xi *
            (wdyn * swarm[i].vy +
              c1 * r1 * (swarm[i].localPos.Y - swarm[i].pos.Y) +
              c2 * r2 * (global.y0 - swarm[i].pos.Y));
          break;

        // Полноинформированный
        case 'МРЧ 6':
          fsumx = 0;
          fsumy = 0;
          for (let j = 0; j < swarm.length; j++) {
            const r3 = rand();
            fsumx += cmax * r3 * (swarm[j].localPos.X - swarm[j].pos.X);
            fsumy += cmax * r3 * (swarm[j].localPos.Y - swarm[j].pos.Y);
          }
          swarm[i].vx = xi * (swarm[i].vx + fsumx);
          swarm[i].vy = xi * (swarm[i].vy + fsumy);
          break;

        default:
          break;
      }

      // Обновление положения частицы
      swarm[i].pos.X += swarm[i].vx;
      swarm[i].pos.Y += swarm[i].vy;

      // Проверка выхода за границы
      if (swarm[i].pos.X > vmax) {
        swarm[i].pos.X = vmax;
      } else if (swarm[i].pos.X < 0) {
        swarm[i].pos.X = 0;
      }
      if (swarm[i].pos.Y > vmax) {
        swarm[i].pos.Y = vmax;
      } else if (swarm[i].pos.Y < 0) {
        swarm[i].pos.Y = 0;
      }

      // Fitness
      swarm[i].grid.setStart(Math.trunc(swarm[i].pos.X), Math.trunc(swarm[i].pos.Y));
      swarm[i].grid.runCovering(useHexagonGrid, intersectsCoef);
      swarm[i].N = swarm[i].grid.circleCount();
      swarm[i].square = swarm[i].grid.square;
      swarm[i].cost = swarm[i].grid.cost;

      if (
        swarm[i].N <= swarm[i].localN &&
        swarm[i].square < swarm[i].localSquare &&
        swarm[i].cost < swarm[i].localCost
      ) {
        // C# ParticleSwarm.cs:143 — localPos = pos (прямая ссылка).
        swarm[i].localPos = swarm[i].pos;
        swarm[i].localN = swarm[i].N;
        swarm[i].localSquare = swarm[i].square;
        swarm[i].localCost = swarm[i].cost;
      }

      if (
        swarm[i].N <= global.N &&
        swarm[i].square < global.square &&
        swarm[i].cost < global.cost
      ) {
        global = swarm[i].grid.clone();
        if (onStep) onStep(iter, numIter, global);
      }
    }
    iter++;
    if (onStep) onStep(iter, numIter, global);
  }
  return global;
}
