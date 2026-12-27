/**
 * Имитация отжига (Simulated Annealing) — перенесено из PlaneCover/SimulatedAnnealing.cs 1-в-1.
 *
 * Адаптации под TypeScript:
 * - Вместо window.Dispatcher.Invoke используется callback onStep(iter, maxIter, globalGrid).
 * - Целочисленное деление -> Math.trunc.
 * - Random.Next(min, max) -> randomInt(min, max) [min, max - 1].
 */

import { Grid } from './covering';
import type { CoveringParams, SaParams } from '../types/grid-types';
import { randomInt, randomDouble } from './random';

/**
 * Запуск имитации отжига.
 * onStep вызывается на каждой итерации с текущим прогрессом и глобальной сеткой.
 * temperatureStart и alpha задаются через params.
 */
export function solveSa(
  params: SaParams & CoveringParams,
  onStep?: (iter: number, temperature: number, global: Grid | null) => void,
): Grid {
  const { temperature: startTemperature, alpha } = params;
  const { minRad, maxRad, settingsList, pixels, width, height, intersectsCoef, useHexagonGrid } =
    params;

  let temperature = startTemperature;
  const rand = randomDouble;

  let global = new Grid({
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
  global.runCovering(useHexagonGrid, intersectsCoef);
  let N = global.circleCount();

  let iter = -1;
  const epsilon = 0.001;
  let delta = 0;
  const current = global.clone();

  while (temperature > epsilon) {
    iter++;
    if (useHexagonGrid) {
      current.setStart(
        randomInt(0, Math.trunc(maxRad / 2) + 1),
        randomInt(0, Math.trunc(maxRad / 2) + 1),
      );
    }
    current.runCovering(useHexagonGrid, intersectsCoef);
    delta = current.circleCount() - N;

    // Если новое решение лучше — принимаем и делаем глобально лучшим
    if (delta < 0) {
      global = current.clone();
      N = delta + N;
      if (onStep) onStep(iter, temperature, global);
    }
    // Если новое значение хуже — принимаем с вероятностью proba < Math.exp(-delta / temperature)
    else {
      const p = rand();
      if (p < Math.exp(-delta / temperature)) {
        global = current.clone();
        N = delta + N;
      }
    }
    // Охлаждение на каждой итерации
    temperature *= alpha;

    if (onStep) onStep(iter, temperature, global);
  }
  return global;
}
