/**
 * Функции генерации случайных чисел (перенесено из System.Random C# 1-в-1).
 *
 * В C#:
 *   Random.Next(min, max) возвращает целое в диапазоне [min, max - 1].
 *   Любое целочисленное деление int / int округляется вниз к нулю (Math.trunc).
 */

// Целое число в диапазоне [min, max - 1] (как C# Random.Next(min, max))
export function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min));
}

// Вещественное число в диапазоне [0, 1) (как C# Random.NextDouble())
export function randomDouble(): number {
  return Math.random();
}

// Целочисленное деление как в C# (int / int) — округление вниз к нулю
export function intDiv(a: number, b: number): number {
  return Math.trunc(a / b);
}
