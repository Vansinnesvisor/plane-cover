/**
 * Тесты ядра покрытия (src/core/covering.ts).
 *
 * Покрытие:
 *   - подсчёт площади кругов (circleCount / square)
 *   - непокрытые разрешённые пиксели (countUncoveredPixels)
 *   - эталонные маски: пустая область и область с препятствием
 *   - режим гексагональной сетки vs обычная сетка
 *   - соблюдение границ радиусов из таблицы настроек
 */

import { describe, it, expect } from 'vitest';
import { Grid } from '../covering';
import { generateRandomObstacles, generateMartemianovoPlan } from '../generator';
import { Circle } from '../../types/circle';
import { TableSettings } from '../../types/table-settings';
import type { CoveringParams } from '../../types/grid-types';

const PI = Math.PI;

function makeSettings(): TableSettings[] {
  return [
    new TableSettings(1, 10, 1.0),
    new TableSettings(2, 20, 2.0),
    new TableSettings(3, 30, 3.0),
  ];
}

function makeEmptyPixels(width: number, height: number): Uint8Array {
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 1;
  }
  return pixels;
}

function makeParams(overrides: Partial<CoveringParams> = {}): CoveringParams {
  const width = 100;
  const height = 100;
  return {
    minRad: 10,
    maxRad: 30,
    settingsList: makeSettings(),
    pixels: makeEmptyPixels(width, height),
    width,
    height,
    x0: 0,
    y0: 0,
    intersectsCoef: 1,
    useHexagonGrid: false,
    uncoveredPixelsThreshold: 0,
    ...overrides,
  };
}

describe('Grid.circleCount / square / cost', () => {
  it('подсчитывает количество кругов и суммарную площадь', () => {
    const params = makeParams();
    const grid = new Grid(params);

    // Добавляем два круга вручную
    const c1 = new Circle(20, 20, 10, 1.0);
    const c2 = new Circle(50, 50, 20, 2.0);
    grid.addPoint(c1);
    grid.addPoint(c2);

    const count = grid.circleCount();
    expect(count).toBe(2);

    const expectedSquare = PI * 10 * 10 + PI * 20 * 20;
    expect(grid.square).toBeCloseTo(expectedSquare, 5);
    expect(grid.cost).toBe(1.0 + 2.0);
  });

  it('площадь круга с радиусом из настроек таблицы', () => {
    const params = makeParams();
    const grid = new Grid(params);

    // Радиус 20 из настроек (TableSettings #2)
    const c = new Circle(50, 50, 20, 2.0);
    grid.addPoint(c);
    grid.circleCount();

    expect(grid.square).toBeCloseTo(PI * 20 * 20, 5);
  });
});

describe('Grid.countUncoveredPixels', () => {
  it('пустая область без препятствий: все пиксели разрешённые', () => {
    const width = 20;
    const height = 20;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Без кругов все пиксели непокрыты
    expect(grid.countUncoveredPixels()).toBe(width * height);
  });

  it('круг покрывает пиксели внутри себя', () => {
    const width = 20;
    const height = 20;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Круг радиуса 5 в центре (10,10) покрывает пиксели внутри
    const c = new Circle(10, 10, 5, 1.0);
    grid.addPoint(c);

    const uncovered = grid.countUncoveredPixels();
    expect(uncovered).toBeLessThan(width * height);
    expect(uncovered).toBeGreaterThanOrEqual(0);
  });

  it('пиксели-препятствия (0) не считаются непокрытыми', () => {
    const width = 10;
    const height = 10;
    const pixels = makeEmptyPixels(width, height);
    // Помечаем Centralnyi пиксель как препятствие
    pixels[5 * 10 + 5] = 0;

    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Без кругов: все 100 пикселей разрешённые, кроме 1 препятствия
    expect(grid.countUncoveredPixels()).toBe(99);
  });

  it('непокрытые пиксели не включают пиксели внутри кругов даже при препятствиях', () => {
    const width = 20;
    const height = 20;
    const pixels = makeEmptyPixels(width, height);
    // Препятствие в углу
    pixels[0] = 0;

    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Круг покрываетцентр
    const c = new Circle(10, 10, 5, 1.0);
    grid.addPoint(c);

    const uncovered = grid.countUncoveredPixels();
    // 400 всего, 1 препятствие, минус покрытые кругом пиксели
    expect(uncovered).toBeLessThan(399);
    expect(uncovered).toBeGreaterThanOrEqual(0);
  });
});

describe('Grid.buildHexagonGrid vs buildRandomGrid', () => {
  it('гексагональная сетка создаёт круги в пределах области', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels, useHexagonGrid: true });
    const grid = new Grid(params);

    grid.buildHexagonGrid();

    for (let i = 0; i < grid.rowCount; i++) {
      for (let j = 0; j < grid.columnCount; j++) {
        const c = grid.getPoint(i, j);
        if (c !== null) {
          expect(c.X).toBeGreaterThanOrEqual(0);
          expect(c.X).toBeLessThanOrEqual(width);
          expect(c.Y).toBeGreaterThanOrEqual(0);
          expect(c.Y).toBeLessThanOrEqual(height);
          expect(c.rad).toBe(grid.maxRad);
        }
      }
    }
  });

  it('обычная (случайная) сетка создаёт круги в пределах области', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels, useHexagonGrid: false });
    const grid = new Grid(params);

    grid.buildRandomGrid(1);

    for (let i = 0; i < grid.rowCount; i++) {
      for (let j = 0; j < grid.columnCount; j++) {
        const c = grid.getPoint(i, j);
        if (c !== null) {
          expect(c.X).toBeGreaterThanOrEqual(0);
          expect(c.X).toBeLessThanOrEqual(width);
          expect(c.Y).toBeGreaterThanOrEqual(0);
          expect(c.Y).toBeLessThanOrEqual(height);
        }
      }
    }
  });
});

describe('границы радиусов из таблицы настроек', () => {
  it('все радиусы кругов берутся из settingsList', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const settings = makeSettings();
    const params = makeParams({ width, height, pixels, settingsList: settings });
    const grid = new Grid(params);

    grid.buildHexagonGrid();

    const maxCostSetting = settings[settings.length - 1];
    // В гексагональной сетке все круги имеют радиус maxRad и стоимость последнего настройки
    for (let i = 0; i < grid.rowCount; i++) {
      for (let j = 0; j < grid.columnCount; j++) {
        const c = grid.getPoint(i, j);
        if (c !== null) {
          expect(c.rad).toBe(grid.maxRad);
          expect(c.cost).toBe(maxCostSetting.Cost);
        }
      }
    }
  });

  it('minRad <= rad <= maxRad для любого круга', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    grid.runCovering(false, 1);

    for (let i = 0; i < grid.rowCount; i++) {
      for (let j = 0; j < grid.columnCount; j++) {
        const c = grid.getPoint(i, j);
        if (c !== null) {
          expect(c.rad).toBeGreaterThanOrEqual(grid.minRad);
          expect(c.rad).toBeLessThanOrEqual(grid.maxRad);
        }
      }
    }
  });
});

describe('Защита от зацикливания (регрессия: бесконечный цикл в RUN_STD)', () => {
  it('findAndCover возвращает 0, когда все точки заблокированы existing-кругами/препятствиями', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Размещаем один большой круг, который блокирует всю область
    const big = new Circle(50, 50, 90, 1.0);
    grid.addPoint(big);

    // Все оставшиеся точки слишком близко к existing кругу — findAndCover не сможет добавить ни одного
    const points = [
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 80, y: 80 },
      { x: 90, y: 90 },
    ];
    const added = grid.findAndCover(points, params.intersectsCoef);

    expect(added).toBe(0);
    expect(points).toHaveLength(0); // все точки удалены из списка, даже если круг не добавлен
  });

  it('findAndCover с константным коэффициентом 2 (как в WPF FindAndCover на этапе допокрытия)', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    const params = makeParams({ width, height, pixels });
    const grid = new Grid(params);

    // Вызываем findAndCover с коэффициентом 2 (а не params.intersectsCoef) —
    // именно так делает оригинальный C# код на этапе финального допокрытия.
    const points = [
      { x: 10, y: 10 },
      { x: 30, y: 30 },
      { x: 70, y: 70 },
    ];
    const added = grid.findAndCover(points, 2);

    expect(added).toBeGreaterThanOrEqual(0);
    // Все точки из списка удалены, независимо от того, был ли круг добавлен.
    expect(points).toHaveLength(0);
  });

  it('runCovering завершается на полностью заблокированной маске (все пиксели = 0)', () => {
    const width = 100;
    const height = 100;
    const pixels = new Uint8Array(width * height); // все 0 — препятствия
    const params = makeParams({ width, height, pixels, uncoveredPixelsThreshold: 0 });
    const grid = new Grid(params);

    // Измеряем время, чтобы убедиться, что нет бесконечного цикла
    const start = performance.now();
    grid.runCovering(true, params.intersectsCoef);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(500); // должно завершиться быстро, без зацикливания
    expect(grid.N).toBe(0); // круги не добавились — все пиксели препятствия
  });

  it('runCovering завершается на маске с узкими зазорами, где физически не разместить круг', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);
    // Закрываем почти всю область, оставляя только узкие полоски шириной < minRad
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x < 10 || x > 90 || y < 10 || y > 90) {
          pixels[y * width + x] = 0; // границы — препятствия
        }
      }
    }
    // Центр тоже закрыт, оставляем только очень узкие зазоры
    for (let y = 30; y < 70; y++) {
      for (let x = 30; x < 70; x++) {
        pixels[y * width + x] = 0;
      }
    }
    // Оставляем только полоску шириной 1 пиксель — круг радиуса 10 не поместится
    for (let y = 45; y < 55; y++) {
      pixels[y * width + 50] = 1;
    }

    const params = makeParams({ width, height, pixels, uncoveredPixelsThreshold: 0 });
    const grid = new Grid(params);

    const start = performance.now();
    grid.runCovering(false, params.intersectsCoef);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(500); // без бесконечного цикла
    // Круги могут быть добавлены только из buildRandomGrid, но findAndCover не зациклится
    expect(grid.N).toBeGreaterThanOrEqual(0);
  });

  it('RUN_STD завершается на 50 разных случайных планах без зависания (регрессия бесконечного цикла)', () => {
    const width = 100;
    const height = 100;

    for (let trial = 0; trial < 50; trial++) {
      const { pixels } = generateRandomObstacles(trial + 1, width, height);
      const params = makeParams({ width, height, pixels, uncoveredPixelsThreshold: 0 });
      const grid = new Grid(params);

      const start = performance.now();
      grid.runCovering(false, params.intersectsCoef);
      const elapsed = performance.now() - start;

      expect(elapsed).toBeLessThan(1000, `Trial ${trial} завис или выполнялся слишком долго`);
      expect(grid.N).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Детерминизм RUN_STD (регрессия: одинаковый план → идентичные круги)', () => {
  // Извлекает все круги из сетки в плоский массив для сравнения.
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

  it('два последовательных запуска СТД на одном плане Мартемьяново дают идентичные круги', () => {
    const { pixels } = generateMartemianovoPlan();
    const width = 409;
    const height = 603;

    const baseParams: CoveringParams = {
      minRad: 10,
      maxRad: 30,
      settingsList: makeSettings(),
      pixels: new Uint8Array(pixels), // копия, чтобы оба Grid работали с одними данными
      width,
      height,
      x0: 0,
      y0: 0,
      intersectsCoef: 1,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
      seed: 0,
    };

    // Первый запуск
    const grid1 = new Grid(baseParams);
    grid1.runCovering(false, baseParams.intersectsCoef);
    grid1.circleCount();

    // Второй запуск с теми же параметрами
    const grid2 = new Grid(baseParams);
    grid2.runCovering(false, baseParams.intersectsCoef);
    grid2.circleCount();

    // Количество кругов, площадь и стоимость должны совпадать
    expect(grid1.N).toBe(grid2.N);
    expect(grid1.square).toBeCloseTo(grid2.square, 5);
    expect(grid1.cost).toBe(grid2.cost);

    // Массивы кругов (X, Y, rad, cost) должны быть абсолютно идентичны
    const circles1 = extractCircles(grid1);
    const circles2 = extractCircles(grid2);
    expect(circles1).toEqual(circles2);
  });

  it('два запуска на пустом плане с одинаковым seed дают идентичные круги', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);

    const baseParams: CoveringParams = {
      minRad: 10,
      maxRad: 30,
      settingsList: makeSettings(),
      pixels: new Uint8Array(pixels),
      width,
      height,
      x0: 0,
      y0: 0,
      intersectsCoef: 1,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
      seed: 42,
    };

    const grid1 = new Grid(baseParams);
    grid1.runCovering(false, baseParams.intersectsCoef);
    grid1.circleCount();

    const grid2 = new Grid(baseParams);
    grid2.runCovering(false, baseParams.intersectsCoef);
    grid2.circleCount();

    expect(grid1.N).toBe(grid2.N);
    expect(grid1.square).toBeCloseTo(grid2.square, 5);
    expect(grid1.cost).toBe(grid2.cost);

    const circles1 = extractCircles(grid1);
    const circles2 = extractCircles(grid2);
    expect(circles1).toEqual(circles2);
  });

  it('разные seed дают разные результаты (seed влияет на генерацию)', () => {
    const width = 100;
    const height = 100;
    const pixels = makeEmptyPixels(width, height);

    const paramsA: CoveringParams = {
      ...makeParams({ width, height, pixels }),
      seed: 1,
    };
    const paramsB: CoveringParams = {
      ...makeParams({ width, height, pixels }),
      seed: 2,
    };

    const gridA = new Grid(paramsA);
    gridA.runCovering(false, paramsA.intersectsCoef);
    gridA.circleCount();

    const gridB = new Grid(paramsB);
    gridB.runCovering(false, paramsB.intersectsCoef);
    gridB.circleCount();

    const circlesA = extractCircles(gridA);
    const circlesB = extractCircles(gridB);

    // При разных seed результаты должны отличаться (очень высокая вероятность)
    expect(circlesA).not.toEqual(circlesB);
  });
});

describe('Детерминизм построения сетки (BUILD_GRID)', () => {
  const width = 100;
  const height = 100;
  const pixels = makeEmptyPixels(width, height);

  function extractGridCircles(grid: Grid): { x: number; y: number; rad: number; cost: number }[] {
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

  it('гексагональная сетка: два построения на одном плане дают идентичные круги', () => {
    const baseParams: CoveringParams = {
      minRad: 10,
      maxRad: 30,
      settingsList: makeSettings(),
      pixels: new Uint8Array(pixels),
      width,
      height,
      x0: 0,
      y0: 0,
      intersectsCoef: 1,
      useHexagonGrid: true,
      uncoveredPixelsThreshold: 0,
      seed: 0,
    };

    const grid1 = new Grid(baseParams);
    grid1.buildHexagonGrid();
    grid1.circleCount();

    const grid2 = new Grid(baseParams);
    grid2.buildHexagonGrid();
    grid2.circleCount();

    expect(grid1.N).toBe(grid2.N);
    expect(grid1.square).toBeCloseTo(grid2.square, 5);
    expect(grid1.cost).toBe(grid2.cost);

    const circles1 = extractGridCircles(grid1);
    const circles2 = extractGridCircles(grid2);
    expect(circles1).toEqual(circles2);

    // Все круги гексагональной сетки имеют радиус maxRad и стоимость последнего настройки
    const maxCostSetting = baseParams.settingsList[baseParams.settingsList.length - 1];
    for (const c of circles1) {
      expect(c.rad).toBe(baseParams.maxRad);
      expect(c.cost).toBe(maxCostSetting.Cost);
    }
  });

  it('обычная сетка: стохастический генератор — круги в границах, валидные радиусы, разные координаты при разных seed', () => {
    const paramsA: CoveringParams = {
      minRad: 10,
      maxRad: 30,
      settingsList: makeSettings(),
      pixels: new Uint8Array(pixels),
      width,
      height,
      x0: 0,
      y0: 0,
      intersectsCoef: 1,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
      seed: 1,
    };
    const paramsB: CoveringParams = {
      ...paramsA,
      seed: 2,
    };

    const gridA = new Grid(paramsA);
    gridA.buildRandomGrid(paramsA.intersectsCoef);
    gridA.circleCount();

    const gridB = new Grid(paramsB);
    gridB.buildRandomGrid(paramsB.intersectsCoef);
    gridB.circleCount();

    // Разные seed → разные координаты (стохастичность)
    const circlesA = extractGridCircles(gridA);
    const circlesB = extractGridCircles(gridB);
    expect(circlesA).not.toEqual(circlesB);

    // Все круги в границах области
    for (const c of circlesA.concat(circlesB)) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThanOrEqual(width);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThanOrEqual(height);
      // Радиус берется из settingsList (minRad .. maxRad)
      expect(c.rad).toBeGreaterThanOrEqual(paramsA.minRad);
      expect(c.rad).toBeLessThanOrEqual(paramsA.maxRad);
    }
  });

  it('обычная сетка без seed: два построения на одном плане дают разные круги (стохастичность, как в C# new Random() без seed)', () => {
    const paramsA: CoveringParams = {
      minRad: 10,
      maxRad: 30,
      settingsList: makeSettings(),
      pixels: new Uint8Array(pixels),
      width,
      height,
      x0: 0,
      y0: 0,
      intersectsCoef: 1,
      useHexagonGrid: false,
      uncoveredPixelsThreshold: 0,
      // seed не задан — должно использоваться Math.random()
    };
    const paramsB: CoveringParams = {
      ...paramsA,
    };

    const gridA = new Grid(paramsA);
    gridA.buildRandomGrid(paramsA.intersectsCoef);
    gridA.circleCount();

    const gridB = new Grid(paramsB);
    gridB.buildRandomGrid(paramsB.intersectsCoef);
    gridB.circleCount();

    // Без seed результаты должны отличаться (стохастичность)
    const circlesA = extractGridCircles(gridA);
    const circlesB = extractGridCircles(gridB);
    expect(circlesA).not.toEqual(circlesB);

    // Все круги в границах области
    for (const c of circlesA.concat(circlesB)) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThanOrEqual(width);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThanOrEqual(height);
      expect(c.rad).toBeGreaterThanOrEqual(paramsA.minRad);
      expect(c.rad).toBeLessThanOrEqual(paramsA.maxRad);
    }
  });
});
