/**
 * Генерация случайных планов препятствий (перенесено из PlaneCover/Generator.cs 1-в-1).
 *
 * В C# создаются WPF Polygon, которые рендерятся на Canvas, а затем пиксели считываются.
 * В TypeScript мы напрямую генерируем плоский Uint8Array(width * height):
 *   1 = разрешено к покрытию (белый), 0 = препятствие (чёрный).
 *
 * Формулы радиусов, угловых весов и позиции точек сохранены 1-в-1.
 */

import { randomInt, randomDouble } from './random';

const PI = Math.PI;

/**
 * Точка полигона.
 */
export interface Point {
  x: number;
  y: number;
}

/**
 * Результат генерации плана препятствий: пиксельная маска для воркеру
 * и векторные полигоны для гладкой отрисовки на canvas.
 */
export interface ObstaclePlan {
  /** Пиксельная маска (1 = разрешено, 0 = препятствие) для точных расчётов в воркере. */
  pixels: Uint8Array;
  /** Векторные полигоны препятствий для гладкой отрисовки. */
  polygons: Point[][];
}

/**
 * Проверка принадлежности точки полигону (алгоритм ray casting).
 */
function pointInPolygon(px: number, py: number, polygon: Point[]): boolean {
  let inside = false;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    if ((yi < py && yj >= py) || (yj < py && yi >= py)) {
      if (xi + ((py - yi) / (yj - yi)) * (xj - xi) < px) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/**
 * Создаёт случайный многоугольник внутри ограничивающего прямоугольника
 * (перенесено из Generator.makeRandomPolygon 1-в-1).
 */
export function makeRandomPolygon(
  vertices: number,
  width: number,
  height: number,
  canvasW: number,
  canvasH: number,
): Point[] {
  const radii: number[] = [];
  const minRadius = 0.8;
  const maxRadius = 1.0;
  for (let i = 0; i < vertices; i++) {
    radii.push(randomDouble() * (maxRadius - minRadius) + minRadius);
  }

  const angleWeights: number[] = [];
  const minWeight = 1.0;
  const maxWeight = 10.0;
  let totalWeight = 0;
  for (let i = 0; i < vertices; i++) {
    angleWeights.push(randomDouble() * (maxWeight - minWeight) + minWeight);
    totalWeight += angleWeights[i];
  }

  const angles: number[] = [];
  const toRadians = (2 * PI) / totalWeight;
  for (let i = 0; i < vertices; i++) {
    angles.push(angleWeights[i] * toRadians);
  }

  const points: Point[] = [];
  const rx = width;
  const ry = height;
  // C#: rand.Next(width, (int)(canvas_w - width))
  const cx = randomInt(width, Math.trunc(canvasW - width));
  const cy = randomInt(height, Math.trunc(canvasH - height));
  let theta = 0;
  for (let i = 0; i < vertices; i++) {
    points.push({
      x: cx + rx * radii[i] * Math.cos(theta),
      y: cy + ry * radii[i] * Math.sin(theta),
    });
    theta += angles[i];
  }
  return points;
}

/**
 * Генерирует план препятствий по точному шаблону «Мартемьяново» (409x603, 2 полигона).
 * Перенесено из PlaneCoverOriginal/MainWindow.xaml.cs 1-в-1.
 */
export function generateMartemianovoPlan(): ObstaclePlan {
  const width = 409;
  const height = 603;
  const pixels = new Uint8Array(width * height);
  // По умолчанию всё разрешено (белый)
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 1;
  }

  // Точные координаты вершин из PlaneCoverOriginal/MainWindow.xaml.cs (строки 47–84)
  const polygons: Point[][] = [
    [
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
    ],
    [
      { x: 283, y: 603 },
      { x: 409, y: 483 },
      { x: 409, y: 603 },
    ],
  ];

  for (const polygon of polygons) {
    // Растеризация полигона: закрашиваем все пиксели внутри как препятствия (0)
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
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

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        if (pointInPolygon(x, y, polygon)) {
          pixels[y * width + x] = 0;
        }
      }
    }
  }

  return { pixels, polygons };
}

/**
 * Генерирует случайный план препятствий в виде пиксельной маски и векторных полигонов.
 *
 * @param countObstacles количество препятствий
 * @param width ширина области
 * @param height высота области
 * @returns { pixels, polygons } — пиксельная маска для воркеру и векторные полигоны для отрисовки.
 */
export function generateRandomObstacles(
  countObstacles: number,
  width: number,
  height: number,
): ObstaclePlan {
  const pixels = new Uint8Array(width * height);
  // По умолчанию всё разрешено (белый)
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 1;
  }

  const polygons: Point[][] = [];

  for (let i = 0; i < countObstacles; i++) {
    // C#: rand.Next(3, 16) — вершины
    const vertices = randomInt(3, 16);
    // C#: rand.Next(60, cWidth / (countObstacles + 1)) — ширина
    const obsWidth = randomInt(60, Math.trunc(width / (countObstacles + 1)));
    // C#: rand.Next(60, cHeight / (countObstacles + 1)) — высота
    const obsHeight = randomInt(60, Math.trunc(height / (countObstacles + 1)));

    const polygon = makeRandomPolygon(vertices, obsWidth, obsHeight, width, height);
    polygons.push(polygon);

    // Растеризация полигона: закрашиваем все пиксели внутри как препятствия (0)
    // Находим bounding box для оптимизации
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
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

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        if (pointInPolygon(x, y, polygon)) {
          pixels[y * width + x] = 0;
        }
      }
    }
  }

  return { pixels, polygons };
}
