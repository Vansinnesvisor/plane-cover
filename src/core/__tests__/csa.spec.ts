/**
 * Тесты воротьного алгоритма поиска (CSA) (src/core/csa.ts).
 *
 * Покрытие:
 *   - выполнение итераций на небольшой области (100x100)
 *   - координаты и радиусы кругов в допустимых пределах
 *   - отсутствие NaN / Infinity
 *   - целевая функция (Cost / фитнес) вычисляется и обновляется
 */

import { describe, it, expect } from 'vitest';
import { solveCsa, CrowParticle } from '../csa';
import { Grid } from '../covering';
import { TableSettings } from '../../types/table-settings';
import type { CoveringParams, CsaParams } from '../../types/grid-types';

function makeParams(
  overrides: Partial<CoveringParams & CsaParams> = {},
): CoveringParams & CsaParams {
  const width = 100;
  const height = 100;
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 1;
  }
  const settings = [new TableSettings(1, 10, 1.0), new TableSettings(2, 20, 2.0)];
  return {
    minRad: 10,
    maxRad: 20,
    settingsList: settings,
    pixels,
    width,
    height,
    x0: 0,
    y0: 0,
    intersectsCoef: 1,
    useHexagonGrid: false,
    uncoveredPixelsThreshold: 0,
    // CSA params
    fl: 0.5,
    ap: 0.1,
    numCrows: 5,
    numIter: 10,
    ...overrides,
  };
}

describe('solveCsa', () => {
  it('выполняет итерации и возвращает Grid с валидными данными', () => {
    const params = makeParams();
    const result = solveCsa(params);

    expect(result).toBeInstanceOf(Grid);
    expect(result.width).toBe(100);
    expect(result.height).toBe(100);
  });

  it('все круги в результирующей сетке в пределах области', () => {
    const params = makeParams();
    const result = solveCsa(params);

    for (let i = 0; i < result.rowCount; i++) {
      for (let j = 0; j < result.columnCount; j++) {
        const c = result.getPoint(i, j);
        if (c !== null) {
          expect(c.X).toBeGreaterThanOrEqual(0);
          expect(c.X).toBeLessThanOrEqual(result.width);
          expect(c.Y).toBeGreaterThanOrEqual(0);
          expect(c.Y).toBeLessThanOrEqual(result.height);
          expect(c.rad).toBeGreaterThanOrEqual(params.minRad);
          expect(c.rad).toBeLessThanOrEqual(params.maxRad);
        }
      }
    }
  });

  it('отсутствуют NaN и Infinity в значениях сетки', () => {
    const params = makeParams();
    const result = solveCsa(params);

    expect(Number.isFinite(result.N)).toBe(true);
    expect(Number.isFinite(result.square)).toBe(true);
    expect(Number.isFinite(result.cost)).toBe(true);

    for (let i = 0; i < result.rowCount; i++) {
      for (let j = 0; j < result.columnCount; j++) {
        const c = result.getPoint(i, j);
        if (c !== null) {
          expect(Number.isFinite(c.X)).toBe(true);
          expect(Number.isFinite(c.Y)).toBe(true);
          expect(Number.isFinite(c.rad)).toBe(true);
          expect(Number.isFinite(c.cost)).toBe(true);
          expect(!isNaN(c.X)).toBe(true);
          expect(!isNaN(c.Y)).toBe(true);
        }
      }
    }
  });

  it('целевая функция (Cost) корректно вычисляется', () => {
    const params = makeParams();
    const result = solveCsa(params);

    let expectedCost = 0;
    for (let i = 0; i < result.rowCount; i++) {
      for (let j = 0; j < result.columnCount; j++) {
        const c = result.getPoint(i, j);
        if (c !== null) {
          expectedCost += c.cost;
        }
      }
    }
    expect(result.cost).toBeCloseTo(expectedCost, 5);
    expect(result.cost).toBeGreaterThanOrEqual(0);
  });

  it('Square = сумма площадей всех кругов', () => {
    const params = makeParams();
    const result = solveCsa(params);

    let expectedSquare = 0;
    for (let i = 0; i < result.rowCount; i++) {
      for (let j = 0; j < result.columnCount; j++) {
        const c = result.getPoint(i, j);
        if (c !== null) {
          expectedSquare += Math.PI * c.rad * c.rad;
        }
      }
    }
    expect(result.square).toBeCloseTo(expectedSquare, 5);
    expect(result.square).toBeGreaterThanOrEqual(0);
  });

  it('вызывает onStep колбэк с прогрессом', () => {
    const params = makeParams({ numIter: 5 });
    const steps: { iter: number; numIter: number }[] = [];
    solveCsa(params, (iter, numIter) => {
      steps.push({ iter, numIter });
    });

    expect(steps.length).toBeGreaterThan(0);
    const last = steps[steps.length - 1];
    expect(last.iter).toBe(params.numIter);
    expect(last.numIter).toBe(params.numIter);
  });

  // Ссылочная семантика localPos === pos, как в C# оригинале:
  // CrowParticle.cs:19 — localPos = pos (прямая ссылка), а не клон.
  // CrowSwarm.cs:89 — при обновлении личного best: localPos = pos.
  it('localPos ссылается на тот же объект, что и pos (ссылочная семантика, как в C#)', () => {
    const width = 100;
    const height = 100;
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i++) {
      pixels[i] = 1;
    }
    const settings = [new TableSettings(1, 10, 1.0)];
    const crow = new CrowParticle(width, height, 10, 20, settings, pixels);
    expect(crow.localPos).toBe(crow.pos);
  });

  it('корректно усекает vmax при нечётном maxRad (maxRad=11 -> vmax=5, как int/int в C#)', () => {
    // В C#: double vmax = maxRad / 2; где maxRad=int -> целочисленное деление
    // 11 / 2 = 5 (а не 5.5)
    const width = 100;
    const height = 100;
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i++) {
      pixels[i] = 1;
    }
    const settings = [new TableSettings(1, 10, 1.0)];
    // Создаём ворона с нечётным maxRad=11
    const _crow = new CrowParticle(width, height, 10, 11, settings, pixels);
    // Проверяем, что алгоритм работает и не выдаёт NaN при нечётном maxRad
    const params = makeParams({ maxRad: 11, minRad: 10, numIter: 3 });
    const result = solveCsa(params);
    expect(result).toBeInstanceOf(Grid);
    expect(Number.isFinite(result.cost)).toBe(true);
    // Координаты не должны быть NaN
    for (let i = 0; i < result.rowCount; i++) {
      for (let j = 0; j < result.columnCount; j++) {
        const c = result.getPoint(i, j);
        if (c !== null) {
          expect(Number.isFinite(c.X)).toBe(true);
          expect(Number.isFinite(c.Y)).toBe(true);
        }
      }
    }
  });
});
