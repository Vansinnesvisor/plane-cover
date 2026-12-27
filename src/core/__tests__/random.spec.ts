/**
 * Тесты генератора случайных чисел (src/core/random.ts).
 * Перенесено из System.Random C# 1-в-1:
 *   randomInt(min, max) — целое в диапазоне [min, max - 1].
 *   randomDouble() — вещественное в диапазоне [0, 1).
 *   intDiv(a, b) — целочисленное деление (округление вниз к нулю).
 */

import { describe, it, expect, vi } from 'vitest';
import { randomInt, randomDouble, intDiv } from '../random';
import { mathRoundToEven } from '../../types/circle';

describe('randomInt (как C# Random.Next(min, max))', () => {
  it('возвращает значения в полуоткрытом интервале [min, max - 1]', () => {
    const min = 10;
    const max = 20;
    const samples = 1000;

    for (let i = 0; i < samples; i++) {
      const value = randomInt(min, max);
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThan(max);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it('возвращает min, когда Math.random возвращает 0', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(randomInt(5, 10)).toBe(5);
    spy.mockRestore();
  });

  it('возвращает max - 1, когда Math.random близко к 1', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.9999999999999999);
    expect(randomInt(5, 10)).toBe(9);
    spy.mockRestore();
  });

  it('работает с отрицательными min', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(randomInt(-5, 5)).toBe(0);
    spy.mockRestore();
  });
});

describe('randomDouble (как C# Random.NextDouble())', () => {
  it('возвращает значения в диапазоне [0, 1)', () => {
    const samples = 1000;

    for (let i = 0; i < samples; i++) {
      const value = randomDouble();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('intDiv (целочисленное деление C#)', () => {
  it('округляет положительное деление вниз', () => {
    expect(intDiv(7, 3)).toBe(2);
    expect(intDiv(10, 2)).toBe(5);
    expect(intDiv(0, 5)).toBe(0);
  });

  it('округляет отрицательное деление вниз к нулю (trunc)', () => {
    expect(intDiv(-7, 3)).toBe(-2); // -2.333 -> -2 (trunc, не floor)
    expect(intDiv(-10, 3)).toBe(-3); // -3.333 -> -3
    expect(intDiv(7, -3)).toBe(-2); // -2.333 -> -2
  });
});

describe('mathRoundToEven (как C# Math.Round(double), MidpointRounding.ToEven)', () => {
  it('.5 округляется к ближайшему чётному (положительные)', () => {
    expect(mathRoundToEven(0.5)).toBe(0); // 0 чётное
    expect(mathRoundToEven(1.5)).toBe(2); // 2 чётное
    expect(mathRoundToEven(2.5)).toBe(2); // 2 чётное
    expect(mathRoundToEven(3.5)).toBe(4); // 4 чётное
    expect(mathRoundToEven(4.5)).toBe(4); // 4 чётное
    expect(mathRoundToEven(5.5)).toBe(6); // 6 чётное
  });

  it('.5 округляется к ближайшему чётному (отрицательные)', () => {
    expect(mathRoundToEven(-0.5)).toBe(0); // 0 чётное
    expect(mathRoundToEven(-1.5)).toBe(-2); // -2 чётное
    expect(mathRoundToEven(-2.5)).toBe(-2); // -2 чётное
    expect(mathRoundToEven(-3.5)).toBe(-4); // -4 чётное
  });

  it('не-.5 округляется как обычно (Math.round)', () => {
    expect(mathRoundToEven(0.4)).toBe(0);
    expect(mathRoundToEven(0.6)).toBe(1);
    expect(mathRoundToEven(1.4)).toBe(1);
    expect(mathRoundToEven(1.6)).toBe(2);
    expect(mathRoundToEven(-1.4)).toBe(-1);
    expect(mathRoundToEven(-1.6)).toBe(-2);
  });

  it('уже целые числа возвращаются без изменений', () => {
    expect(mathRoundToEven(0)).toBe(0);
    expect(mathRoundToEven(1)).toBe(1);
    expect(mathRoundToEven(-3)).toBe(-3);
  });
});
