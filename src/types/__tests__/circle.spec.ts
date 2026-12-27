/**
 * Тесты класса Circle (src/types/circle.ts).
 *
 * Покрытие:
 *   - безопасная проверка границ в insideWhitePixels / insideObstaclePixels
 *     при X === width или Y === height (и при любом выходе за пределы);
 *   - внутри области значения пикселей читаются корректно.
 */

import { describe, it, expect } from 'vitest';
import { Circle } from '../circle';

function makeWhitePixels(width: number, height: number): Uint8Array {
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 1;
  }
  return pixels;
}

describe('Circle — границы массива pixels', () => {
  const width = 10;
  const height = 10;
  const pixels = makeWhitePixels(width, height);

  it('insideWhitePixels при X === width возвращает безопасное значение (false), не читая за пределы', () => {
    // Центр в колонке width — за пределами допустимого индекса.
    const circle = new Circle(width, 5, 5, 1);
    expect(circle.insideWhitePixels(pixels, width, height)).toBe(false);
  });

  it('insideWhitePixels при Y === height возвращает безопасное значение (false), не читая за пределы', () => {
    const circle = new Circle(5, height, 5, 1);
    expect(circle.insideWhitePixels(pixels, width, height)).toBe(false);
  });

  it('insideWhitePixels при отрицательных координатах возвращает false', () => {
    const circle = new Circle(-1, 5, 5, 1);
    expect(circle.insideWhitePixels(pixels, width, height)).toBe(false);
    const circleY = new Circle(5, -1, 5, 1);
    expect(circleY.insideWhitePixels(pixels, width, height)).toBe(false);
  });

  it('insideWhitePixels внутри области читает пиксель корректно (белый = true)', () => {
    const circle = new Circle(5, 5, 5, 1);
    expect(circle.insideWhitePixels(pixels, width, height)).toBe(true);
  });

  it('insideObstaclePixels при X === width возвращает безопасное значение (false)', () => {
    const circle = new Circle(width, 5, 5, 1);
    expect(circle.insideObstaclePixels(pixels, width, height)).toBe(false);
  });

  it('insideObstaclePixels при Y === height возвращает безопасное значение (false)', () => {
    const circle = new Circle(5, height, 5, 1);
    expect(circle.insideObstaclePixels(pixels, width, height)).toBe(false);
  });

  it('insideObstaclePixels при отрицательных координатах возвращает false', () => {
    const circle = new Circle(-1, 5, 5, 1);
    expect(circle.insideObstaclePixels(pixels, width, height)).toBe(false);
    const circleY = new Circle(5, -1, 5, 1);
    expect(circleY.insideObstaclePixels(pixels, width, height)).toBe(false);
  });

  it('insideObstaclePixels внутри области читает пиксель корректно (белый = не препятствие = false)', () => {
    const circle = new Circle(5, 5, 5, 1);
    expect(circle.insideObstaclePixels(pixels, width, height)).toBe(false);
  });

  it('insideObstaclePixels при пикселе-препятствии (0) возвращает true внутри области', () => {
    pixels[5 * width + 5] = 0;
    const circle = new Circle(5, 5, 5, 1);
    expect(circle.insideObstaclePixels(pixels, width, height)).toBe(true);
  });
});
