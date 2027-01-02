/**
 * Ядро покрытия области кругами (перенесено из PlaneCover/Grid.cs 1-в-1).
 *
 * Адаптации под TypeScript:
 * - Пиксели хранятся в плоском Uint8Array(width * height) вместо PixelColor[][]:
 *   1 = разрешено к покрытию (белый), 0 = препятствие.
 * - Целочисленное деление C# (int / int) заменено на Math.trunc(a / b).
 * - Random.Next(min, max) заменено на randomInt(min, max) с диапазоном [min, max - 1].
 */

import { Circle } from '../types/circle';
import { TableSettings } from '../types/table-settings';
import type { CoveringParams } from '../types/grid-types';
import { SeededRandom } from './seeded-random';
import { randomInt } from './random';

const PI = Math.PI;

/**
 * Класс сетки покрытия. Хранит круги в двумерном массиве (ячейки по maxRad),
 * а карту области/препятствий — в плоском Uint8Array.
 */
export class Grid {
  public x0: number;
  public y0: number;
  public xf: number;
  public yf: number;
  public rowCount: number;
  public columnCount: number;
  public minRad: number;
  public maxRad: number;
  public settingsList: TableSettings[];
  public pixels: Uint8Array;
  public width: number;
  public height: number;
  public grid: (Circle | null)[][];
  public N: number;
  public square: number;
  public cost: number;
  public rng: SeededRandom | undefined;

  constructor(params: CoveringParams) {
    this.rowCount = Math.ceil(params.height / params.maxRad);
    this.columnCount = Math.ceil(params.width / params.maxRad);
    this.grid = Array.from({ length: this.rowCount }, () => Array(this.columnCount).fill(null));
    this.x0 = params.x0;
    this.y0 = params.y0;
    this.xf = params.width;
    this.yf = params.height;
    this.minRad = params.minRad;
    this.maxRad = params.maxRad;
    this.settingsList = params.settingsList;
    this.pixels = params.pixels;
    this.width = params.width;
    this.height = params.height;
    this.N = 0;
    this.square = 0;
    this.cost = 0;
    // Если seed задан (RUN_STD) — детерминированный SeededRandom.
    // Если seed не задан (BUILD_GRID, прочие алгоритмы) — Math.random(),
    // как в C# `new Random()` без seed: каждая генерация сетки даёт свой результат.
    this.rng = params.seed !== undefined ? new SeededRandom(params.seed) : undefined;
  }

  // Копирование состояния (как C# Clone())
  public clone(): Grid {
    const clone = new Grid({
      minRad: this.minRad,
      maxRad: this.maxRad,
      settingsList: this.settingsList,
      pixels: this.pixels,
      width: this.width,
      height: this.height,
      x0: this.x0,
      y0: this.y0,
      intersectsCoef: 0,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
    });
    clone.x0 = this.x0;
    clone.y0 = this.y0;
    clone.xf = this.xf;
    clone.yf = this.yf;
    clone.rowCount = this.rowCount;
    clone.columnCount = this.columnCount;
    clone.grid = Array.from({ length: this.rowCount }, () => Array(this.columnCount).fill(null));
    for (let i = 0; i < this.rowCount; i++) {
      for (let j = 0; j < this.columnCount; j++) {
        if (this.grid[i][j] !== null) {
          clone.grid[i][j] = this.grid[i][j]!.clone();
        }
      }
    }
    clone.minRad = this.minRad;
    clone.maxRad = this.maxRad;
    clone.settingsList = this.settingsList;
    clone.pixels = this.pixels;
    clone.N = this.N;
    clone.square = this.square;
    clone.cost = this.cost;
    return clone;
  }

  public getPoint(i: number, j: number): Circle | null {
    return this.grid[i][j];
  }

  public setStart(x0: number, y0: number): void {
    this.x0 = x0;
    this.y0 = y0;
  }

  // Построение гексагональной сетки
  public buildHexagonGrid(): void {
    let row = 0;
    for (let i = 0; i < this.rowCount; i++) {
      this.grid[i][0] =
        i % 2 === 0
          ? new Circle(
              this.x0,
              this.y0 + row,
              this.maxRad,
              this.settingsList[this.settingsList.length - 1].Cost,
            )
          : new Circle(
              this.x0 + this.maxRad * 0.866,
              this.y0 + row,
              this.maxRad,
              this.settingsList[this.settingsList.length - 1].Cost,
            );
      for (let j = 1; j < this.columnCount; j++) {
        this.grid[i][j] = new Circle(
          this.grid[i][j - 1]!.X + 1.73205081 * this.maxRad,
          this.y0 + row,
          this.maxRad,
          this.settingsList[this.settingsList.length - 1].Cost,
        );
      }
      row += 1.5 * this.maxRad;
    }

    // Удаление кругов из запрещённых зон
    for (let i = 0; i < this.rowCount; i++) {
      for (let j = 0; j < this.columnCount; j++) {
        const c = this.grid[i][j];
        if (
          c !== null &&
          (c.outsideArea(0, 0, this.xf, this.yf) ||
            !c.insideWhitePixels(this.pixels, this.width, this.height))
        ) {
          this.grid[i][j] = null;
        }
      }
    }
  }

  // Построение случайной сетки
  public buildRandomGrid(intersectsCoef: number): void {
    let row = 0;
    let column = 0;

    for (let i = 0; i < this.rowCount; i++) {
      for (let j = 0; j < this.columnCount; j++) {
        const added = new Circle(
          this.randomInt(Math.trunc(column), Math.trunc(column + this.maxRad)),
          this.randomInt(Math.trunc(row), Math.trunc(row + this.maxRad)),
          this.maxRad,
          this.settingsList[this.settingsList.length - 1].Cost,
        );
        if (
          !added.outsideArea(0, 0, this.xf, this.yf) &&
          !!added.insideWhitePixels(this.pixels, this.width, this.height) &&
          !added.insideCircleInCircles(this.grid.flat() as Circle[], intersectsCoef)
        ) {
          this.grid[i][j] = new Circle(added.X, added.Y, added.rad, added.cost);
        }
        column += this.maxRad;
      }
      row += this.maxRad;
      column = 0;
    }
  }

  // Главный процесс покрытия
  public runCovering(useHexagonGrid: boolean, intersectsCoef: number): void {
    // C#: int maxiter = (int)(2 * (xf * yf) / (maxRad - (maxRad - minRad)));
    // maxRad - (maxRad - minRad) = minRad, целочисленное деление -> Math.trunc
    const maxiter = Math.trunc((2 * (this.xf * this.yf)) / this.minRad);
    if (useHexagonGrid) {
      this.buildHexagonGrid();
      this.defaultCover(maxiter, intersectsCoef);
    } else {
      this.buildRandomGrid(intersectsCoef);
      this.randomCover(maxiter, intersectsCoef);
    }
  }

  // Покрытие с гексагональной сеткой (СТД)
  public defaultCover(maxiter: number, intersectsCoef: number): void {
    let iter = 1;
    while (iter <= maxiter) {
      for (let i = this.settingsList.length - 1; i >= 0; i--) {
        const added = new Circle(
          this.randomInt(0, Math.trunc(this.xf)),
          this.randomInt(0, Math.trunc(this.yf)),
          this.settingsList[i].Radius,
          this.settingsList[i].Cost,
        );
        if (
          added.insideWhitePixels(this.pixels, this.width, this.height) &&
          !added.insideCenterInCircles(this.grid) &&
          !added.insideCircleInCircles(this.grid.flat() as Circle[], intersectsCoef)
        ) {
          this.addPoint(added);
          break;
        }
      }
      iter++;
    }
  }

  // Покрытие со случайной сеткой
  public randomCover(maxiter: number, intersectsCoef: number): void {
    let iter = 1;
    let rdyn = 0;
    while (iter <= maxiter) {
      // C#: rdyn = rand.Next(0, settingsList.Count - 1);
      rdyn = this.randomInt(0, Math.trunc(this.settingsList.length - 1));
      const added = new Circle(
        this.randomInt(0, Math.trunc(this.xf)),
        this.randomInt(0, Math.trunc(this.yf)),
        this.settingsList[rdyn].Radius,
        this.settingsList[rdyn].Cost,
      );
      if (
        added.insideWhitePixels(this.pixels, this.width, this.height) &&
        !added.insideCenterInCircles(this.grid) &&
        !added.insideCircleInCircles(this.grid.flat() as Circle[], intersectsCoef)
      ) {
        this.addPoint(added);
      }
      iter++;
    }
  }

  // Находит оставшиеся непокрытые зоны и покрывает их
  // Возвращает количество успешно добавленных кругов (для обнаружения застоя
  // во внешнем цикле воркера: если за проход не добавлено ни одного круга,
   // remaining точки непокрываемы и цикл должен прерваться).
  public findAndCover(points: { x: number; y: number }[], intersectsCoef: number): number {
    let index = 0;
    let added = 0;
    while (points.length > 0) {
      index = this.randomInt(0, points.length);
      const circle = new Circle(
        points[index].x,
        points[index].y,
        this.settingsList[0].Radius,
        this.settingsList[0].Cost,
      );
      if (
        !circle.insideCenterInCircles(this.grid) &&
        !circle.insideCircleInCircles(this.grid.flat() as Circle[], intersectsCoef)
      ) {
        circle.color = 'rgba(200, 200, 0, 0.5)';
        if (this.addPoint(circle)) {
          added++;
        }
      }
      points.splice(index, 1);
    }
    return added;
  }

  // Генератор случайных целых [min, max - 1].
  // Использует SeededRandom если seed задан (детерминизм для RUN_STD),
  // иначе Math.random() (стохастичность для BUILD_GRID, как в C# new Random() без seed).
  private randomInt(min: number, max: number): number {
    if (this.rng) {
      return this.rng.nextInt(min, max);
    }
    return randomInt(min, max);
  }

  // Запись новой точки в решётке (первая пустая ячейка)
  // Возвращает true, если круг реально добавлен в сетку (есть свободная ячейка).
  public addPoint(added: Circle): boolean {
    for (let i = 0; i < this.rowCount; i++) {
      for (let j = 0; j < this.columnCount; j++) {
        if (this.grid[i][j] === null) {
          this.grid[i][j] = added;
          return true;
        }
      }
    }
    return false;
  }

  // Количество кругов, суммарная площадь и стоимость
  public circleCount(): number {
    this.N = 0;
    this.square = 0;
    this.cost = 0;
    for (let i = 0; i < this.rowCount; i++) {
      for (let j = 0; j < this.columnCount; j++) {
        const c = this.grid[i][j];
        if (c !== null) {
          this.N++;
          this.square += PI * c.rad * c.rad;
          this.cost += c.cost;
        }
      }
    }
    return this.N;
  }

  /**
   * Подсчёт непокрытых пикселей (белых/разрешённых, не покрытых ни одним кругом).
   * Проверяет каждый пиксель области: если он разрешён (pixels[idx] === 1)
   * и не лежит внутри ни одного круга — считается непокрытым.
   */
  public countUncoveredPixels(): number {
    let uncovered = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        if (this.pixels[idx] !== 1) {
          continue; // препятствие, не учитываем
        }
        let covered = false;
        for (let i = 0; i < this.rowCount; i++) {
          for (let j = 0; j < this.columnCount; j++) {
            const c = this.grid[i][j];
            if (c !== null) {
              const dx = x - c.X;
              const dy = y - c.Y;
              if (dx * dx + dy * dy <= c.rad * c.rad) {
                covered = true;
                break;
              }
            }
          }
          if (covered) break;
        }
        if (!covered) {
          uncovered++;
        }
      }
    }
    return uncovered;
  }

  /**
   * Получение списка координат непокрытых пикселей.
   */
  public getUncoveredPixels(): { x: number; y: number }[] {
    const points: { x: number; y: number }[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        if (this.pixels[idx] !== 1) {
          continue;
        }
        let covered = false;
        for (let i = 0; i < this.rowCount; i++) {
          for (let j = 0; j < this.columnCount; j++) {
            const c = this.grid[i][j];
            if (c !== null) {
              const dx = x - c.X;
              const dy = y - c.Y;
              if (dx * dx + dy * dy <= c.rad * c.rad) {
                covered = true;
                break;
              }
            }
          }
          if (covered) break;
        }
        if (!covered) {
          points.push({ x, y });
        }
      }
    }
    return points;
  }
}
