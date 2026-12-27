/**
 * Тесты имитации отжига (SA) (src/core/sa.ts).
 *
 * Покрытие:
 *   - выполнение итераций на небольшой области (100x100)
 *   - координаты и радиусы кругов в допустимых пределах
 *   - отсутствие NaN / Infinity
 *   - целевая функция (Cost / фитнес) вычисляется и обновляется
 */

import { describe, it, expect } from 'vitest';
import { solveSa } from '../sa';
import { Grid } from '../covering';
import { TableSettings } from '../../types/table-settings';
import type { CoveringParams, SaParams } from '../../types/grid-types';

function makeParams(overrides: Partial<CoveringParams & SaParams> = {}): CoveringParams & SaParams {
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
    // SA params
    temperature: 100,
    alpha: 0.95,
    ...overrides,
  };
}

describe('solveSa', () => {
  it('выполняет итерации и возвращает Grid с валидными данными', () => {
    const params = makeParams();
    const result = solveSa(params);

    expect(result).toBeInstanceOf(Grid);
    expect(result.width).toBe(100);
    expect(result.height).toBe(100);
  });

  it('все круги в результирующей сетке в пределах области', () => {
    const params = makeParams();
    const result = solveSa(params);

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
    const result = solveSa(params);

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
    const result = solveSa(params);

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
    const result = solveSa(params);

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

  it('вызывает onStep колбэк с температурой', () => {
    const params = makeParams({ temperature: 10, alpha: 0.5 });
    const steps: { iter: number; temperature: number }[] = [];
    solveSa(params, (iter, temperature) => {
      steps.push({ iter, temperature });
    });

    expect(steps.length).toBeGreaterThan(0);
  });

  it('завершается за конечное число итераций (температура <= epsilon)', () => {
    const params = makeParams({ temperature: 5, alpha: 0.5 });
    const result = solveSa(params);

    expect(result).toBeInstanceOf(Grid);
    expect(Number.isFinite(result.cost)).toBe(true);
  });
});
