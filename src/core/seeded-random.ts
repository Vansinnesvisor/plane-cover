/**
 * Генератор случайных чисел с фиксированным seed (сеет детерминизм RUN_STD).
 *
 * Реализован простой LCG (Линейный конгруэнтный генератор), формула:
 *   seed_{n+1} = (a * seed_n + c) mod m
 *
 * В оригинале C# используется `new Random()` без фиксированного seed
 * (зависит от Environment.TickCount), поэтому повторные нажатия «Покрытие области»
 * могут давать разные результаты. В веб-порте `Math.random()` глобальный и тоже
 * не детерминирован. SeededRandom гарантирует, что при одинаковом seed и одинаковых
 * входных данных последовательность случайных чисел будет идентичной — именно то,
 * что требуется для детерминированного RUN_STD на одном и том же плане.
 */
export class SeededRandom {
  private seed: number;

   // Константы LCG (как в glibc / многих простых реализациях)
  private static readonly A = 1103515245;
  private static readonly C = 12345;
  private static readonly M = 2147483648; // 2^31

  constructor(seed: number) {
    // Нормализуем seed в диапазон [0, M)
    this.seed = (seed >>> 0) % SeededRandom.M;
  }

  // Вещественное число в диапазоне [0, 1) (как C# Random.NextDouble())
  public nextDouble(): number {
    this.seed = (SeededRandom.A * this.seed + SeededRandom.C) % SeededRandom.M;
    return this.seed / SeededRandom.M;
  }

  // Целое число в диапазоне [min, max - 1] (как C# Random.Next(min, max))
  public nextInt(min: number, max: number): number {
    if (min >= max) {
      return min;
    }
    return min + Math.floor(this.nextDouble() * (max - min));
  }
}
