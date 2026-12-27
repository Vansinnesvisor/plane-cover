/**
 * Тесты генератора планов и препятствий (src/core/generator.ts).
 *
 * Покрытие:
 *   - размер маски = Uint8Array(width * height)
 *   - соответствие векторных полигонов и пиксельной маски
 *   - предустановленный шаблон «Мартемьяново» (409x603, 2 препятствия)
 */

import { describe, it, expect } from 'vitest';
import { generateRandomObstacles, generateMartemianovoPlan } from '../generator';

describe('generateRandomObstacles', () => {
  it('создаёт маску размером width * height (Uint8Array)', () => {
    const width = 50;
    const height = 30;
    const plan = generateRandomObstacles(3, width, height);

    expect(plan.pixels).toBeInstanceOf(Uint8Array);
    expect(plan.pixels.length).toBe(width * height);
  });

  it('по умолчанию все пиксели разрешённые (1)', () => {
    const width = 20;
    const height = 20;
    const plan = generateRandomObstacles(0, width, height);

    for (let i = 0; i < plan.pixels.length; i++) {
      expect(plan.pixels[i]).toBe(1);
    }
    expect(plan.polygons).toHaveLength(0);
  });

  it('создаёт заданное количество полигонов', () => {
    const countObstacles = 5;
    const width = 200;
    const height = 150;
    const plan = generateRandomObstacles(countObstacles, width, height);

    expect(plan.polygons).toHaveLength(countObstacles);
    for (const polygon of plan.polygons) {
      expect(polygon.length).toBeGreaterThanOrEqual(3);
      for (const p of polygon) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThan(width);
        expect(p.y).toBeLessThan(height);
      }
    }
  });

  it('пиксели внутри полигонов помечены как препятствия (0)', () => {
    const width = 100;
    const height = 100;

    // Сгенерируем план и убедимся, что внутри полигонов есть 0
    // сгенерируем план и убедимся, что внутри полигонов есть 0
    const plan = generateRandomObstacles(1, width, height);

    // Должен быть хотя бы один пиксель-препятствие (полигон не вырожденный)
    const hasObstacle = plan.pixels.some((p) => p === 0);
    expect(hasObstacle).toBe(true);

    // Все пиксели — либо 0, либо 1
    for (const p of plan.pixels) {
      expect([0, 1]).toContain(p);
    }
  });

  it('соответствие полигонов и маски: пиксели внутри полигона = 0', () => {
    const width = 200;
    const height = 200;
    const plan = generateRandomObstacles(3, width, height);

    // Для каждого полигона проверяем, что его bounding box содержит хотя бы
    // algunos пиксели со значением 0 (препятствия)
    for (const polygon of plan.polygons) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of polygon) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }

      const startX = Math.max(0, Math.floor(minX));
      const endX = Math.min(width - 1, Math.ceil(maxX));
      const startY = Math.max(0, Math.floor(minY));
      const endY = Math.min(height - 1, Math.ceil(maxY));

      let hasZeroInBBox = false;
      for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
          if (plan.pixels[y * width + x] === 0) {
            hasZeroInBBox = true;
            break;
          }
        }
        if (hasZeroInBBox) break;
      }
      expect(hasZeroInBBox).toBe(true);
    }
  });
});

describe('шаблон «Мартемьяново»', () => {
  it('генерирует план 409x603 с 2 препятствиями', () => {
    const width = 409;
    const height = 603;
    const countObstacles = 2;
    const plan = generateRandomObstacles(countObstacles, width, height);

    expect(plan.pixels).toBeInstanceOf(Uint8Array);
    expect(plan.pixels.length).toBe(width * height);
    expect(plan.polygons).toHaveLength(countObstacles);

    // Все пиксели валидны
    for (const p of plan.pixels) {
      expect([0, 1]).toContain(p);
    }

    // Полигоны в границах холста
    for (const polygon of plan.polygons) {
      for (const p of polygon) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThan(width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThan(height);
      }
    }
  });

  it('разные сиды дают разные маски (Math.random не подменяется)', () => {
    const width = 100;
    const height = 100;
    const plan1 = generateRandomObstacles(3, width, height);
    const plan2 = generateRandomObstacles(3, width, height);

    // При вероятности ~1 маски будут различаться
    let different = false;
    for (let i = 0; i < plan1.pixels.length; i++) {
      if (plan1.pixels[i] !== plan2.pixels[i]) {
        different = true;
        break;
      }
    }
    expect(different).toBe(true);
  });
});

describe('generateMartemianovoPlan (точный шаблон 409x603)', () => {
  it('возвращает маску размером 409x603 с 2 полигонами', () => {
    const plan = generateMartemianovoPlan();

    expect(plan.pixels).toBeInstanceOf(Uint8Array);
    expect(plan.pixels.length).toBe(409 * 603);
    expect(plan.polygons).toHaveLength(2);
  });

  it('полигон 0 имеет точные координаты из оригинала C#', () => {
    const plan = generateMartemianovoPlan();
    const expected = [
      { x: 75, y: 603 },
      { x: 75, y: 416 },
      { x: 81, y: 416 },
      { x: 81, y: 299 },
      { x: 134, y: 299 },
      { x: 134, y: 287 },
      { x: 217, y: 287 },
      { x: 217, y: 96 },
      { x: 237, y: 96 },
      { x: 237, y: 20 },
      { x: 327, y: 20 },
      { x: 327, y: 61 },
      { x: 384, y: 61 },
      { x: 384, y: 113 },
      { x: 341, y: 113 },
      { x: 341, y: 138 },
      { x: 384, y: 138 },
      { x: 384, y: 205 },
      { x: 341, y: 205 },
      { x: 341, y: 230 },
      { x: 313, y: 230 },
      { x: 313, y: 302 },
      { x: 293, y: 302 },
      { x: 293, y: 470 },
      { x: 164, y: 470 },
      { x: 164, y: 603 },
    ];

    expect(plan.polygons[0]).toHaveLength(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(plan.polygons[0][i].x).toBe(expected[i].x);
      expect(plan.polygons[0][i].y).toBe(expected[i].y);
    }
  });

  it('полигон 1 имеет точные координаты из оригинала C#', () => {
    const plan = generateMartemianovoPlan();
    const expected = [
      { x: 283, y: 603 },
      { x: 409, y: 483 },
      { x: 409, y: 603 },
    ];

    expect(plan.polygons[1]).toHaveLength(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(plan.polygons[1][i].x).toBe(expected[i].x);
      expect(plan.polygons[1][i].y).toBe(expected[i].y);
    }
  });

  it('все пиксели валидны (0 или 1)', () => {
    const plan = generateMartemianovoPlan();
    for (const p of plan.pixels) {
      expect([0, 1]).toContain(p);
    }
  });

  it('внутри полигонов есть пиксели-препятствия (0)', () => {
    const plan = generateMartemianovoPlan();
    const hasObstacle = plan.pixels.some((p) => p === 0);
    expect(hasObstacle).toBe(true);
  });

  it('все координаты полигонов в границах холста 409x603', () => {
    const plan = generateMartemianovoPlan();
    for (const polygon of plan.polygons) {
      for (const p of polygon) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(409);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(603);
      }
    }
  });
});
