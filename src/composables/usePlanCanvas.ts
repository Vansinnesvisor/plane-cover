/**
 * Композируемая функция для отрисовки плана покрытия на HTML-элементе <canvas>.
 *
 * Рисует:
 *   - Белую фоновую область с чёрными препятствиями (векторные полигоны или пиксельная маска).
 *   - Полупрозрачные зелёные круги покрытия с контурами.
 *
 * Оптимизации:
 *   - Учёт devicePixelRatio для чётких линий на HiDPI экранах (setTransform + imageSmoothingEnabled).
 *   - requestAnimationFrame для плавной перерисовки (без блокировок).
 *   - shallowRef/обычные переменные для данных — нет глубокого reactive-проксирования.
 *
 * Использование:
 *   const { initCanvas, drawPlan, resize, destroy, setObstacles } = usePlanCanvas(canvasRef, width, height);
 */

import { ref, watchEffect, onUnmounted, type Ref } from 'vue';
import type { Point } from '../core/generator';

const BG_COLOR = '#FFFFFF'; // белая область (разрешено)
const OBSTACLE_COLOR = '#000000'; // чёрные препятствия
const CIRCLE_FILL = 'rgba(0, 150, 0, 0.5)'; // полупрозрачный зелёный (как Color.FromArgb(128, 0, 150, 0))
const CIRCLE_STROKE = '#008000'; // контур круга (зелёный)
const GRID_COLOR = '#CCCCCC'; // опциональная сетка

export interface CircleData {
  x: number;
  y: number;
  rad: number;
  cost: number;
}

// Векторный полигон препятствия — массив точек (как возвращает generator.makeRandomPolygon).
export type ObstaclePolygon = Point[];

// Параметры инициализации канваса.
interface UsePlanCanvasOptions {
  // Ширина области в пикселях (логические координаты).
  width: number;
  // Высота области в пикселях (логические координаты).
  height: number;
  // Отображать ли гексагональную сетку под кругами.
  showGrid?: boolean;
}

// Создаёт composable-функцию для отрисовки на canvas.
export function usePlanCanvas(
  canvasRef: Ref<HTMLCanvasElement | null>,
  options: UsePlanCanvasOptions,
) {
  // Ширина/высота области в логических координатах. Обновляются в resize(),
  // чтобы drawFrame всегда использовал актуальные размеры при проверке
  // pixels.length === w * h (иначе растровая маска не отрисуется после
  // загрузки изображения нестандартного размера).
  let baseWidth = options.width;
  let baseHeight = options.height;
  const showGridOpt = options.showGrid ?? false;

  const dpr = ref(window.devicePixelRatio || 1);
  let ctx: CanvasRenderingContext2D | null = null;
  let rafId: number | null = null;

  // Данные для отрисовки (хранятся в обычных переменных, не в reactive proxy)
  let pixels: Uint8Array | null = null;
  let circles: CircleData[] = [];
  let obstacles: ObstaclePolygon[] | null = null;
  let useVectorObstacles = false;
  let showGrid = showGridOpt;
  let needsRedraw = true;

  const initCanvas = (): void => {
    const canvas = canvasRef.value;
    if (!canvas) return;

    const dprVal = dpr.value;
    // Устанавливаем внутреннее разрешение с учётом devicePixelRatio
    canvas.width = baseWidth * dprVal;
    canvas.height = baseHeight * dprVal;
    // CSS-размер — адаптивный: width/height auto + aspect-ratio сохраняет пропорции
    canvas.style.aspectRatio = `${baseWidth} / ${baseHeight}`;

    ctx = canvas.getContext('2d');
    if (ctx) {
      // Масштабируем контекст так, чтобы логические координаты совпадали с CSS-размерами
      ctx.setTransform(dprVal, 0, 0, dprVal, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    drawFrame();
  };

  const drawFrame = (): void => {
    if (!ctx) return;

    const w = baseWidth;
    const h = baseHeight;

    // Очистка — белый фон
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, w, h);

    // Препятствия — либо векторные полигоны (гладко, для программно сгенерированных планов),
    // либо попиксельная маска (для загруженных изображений .png/.bmp)
    if (useVectorObstacles && obstacles) {
      ctx.fillStyle = OBSTACLE_COLOR;
      ctx.strokeStyle = OBSTACLE_COLOR;
      ctx.lineWidth = 1;
      for (const poly of obstacles) {
        if (poly.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i].x, poly[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (pixels) {
      // Пиксельная маска растрового плана: 1 = разрешено (прозрачно), всё остальное (pixels[i] !== 1) = препятствие (чёрное).
      // Единое условие соотносится с insideWhitePixels в types/circle.ts: белая область — строго pixels[idx] === 1.
      // Размер ImageData должен строго совпадать с длиной буфера, иначе индекс y * w + x
      // выйдет за границы и изображение исказится.
      if (pixels.length === w * h) {
        const imageData = ctx.createImageData(w, h);
        const data = imageData.data;
        for (let i = 0; i < pixels.length; i++) {
          const isObstacle = pixels[i] !== 1;
          data[i * 4] = 0; // R
          data[i * 4 + 1] = 0; // G
          data[i * 4 + 2] = 0; // B
          data[i * 4 + 3] = isObstacle ? 255 : 0; // A — непрозрачный чёрный для препятствий
        }
        // putImageData игнорирует ctx.setTransform, поэтому рисуем через
        // промежуточный канвас, а затем drawImage — так масштабирование
        // devicePixelRatio применяется корректно.
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = w;
        tempCanvas.height = h;
        const tempCtx = tempCanvas.getContext('2d');
        if (tempCtx) {
          tempCtx.putImageData(imageData, 0, 0);
          // Отключаем сглаживание, чтобы растровая маска оставалась чёткой без размытия краёв.
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tempCanvas, 0, 0, w, h);
        }
      }
    }

    // Сетка (опционально)
    if (showGrid && ctx) {
      ctx.strokeStyle = GRID_COLOR;
      ctx.lineWidth = 0.5;
      const step = 50;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }

    // Круги покрытия — полупрозрачные зелёные с контуром
    for (const c of circles) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.rad, 0, 2 * Math.PI);
      ctx.fillStyle = CIRCLE_FILL;
      ctx.fill();
      ctx.strokeStyle = CIRCLE_STROKE;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    needsRedraw = false;
  };

  // Планирует перерисовку через requestAnimationFrame.
  const scheduleRedraw = (): void => {
    if (rafId !== null) return;
    needsRedraw = true;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (needsRedraw) drawFrame();
    });
  };

  // Немедленная перерисовку (вне цикла raf).
  const redraw = (): void => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    drawFrame();
  };

  /**
   * Устанавливает массив пикселей области и запрашивает перерисовку.
   * Примечание: не трогает useVectorObstacles — режим отрисовки управляется
   * исключительно через setObstacles(), чтобы пиксельная маска не сбрасывала
   * векторные полигоны при обновлении pixels.
   */
  const setPixels = (newPixels: Uint8Array | null): void => {
    pixels = newPixels;
    scheduleRedraw();
  };

  /**
   * Устанавливает векторные полигоны препятствий для гладкой отрисовки.
   * @param polygons — полигоны (null очищает)
   * @param useVector — true — рисовать векторами, false — использовать пиксельную маску
   */
  const setObstacles = (polygons: ObstaclePolygon[] | null, useVector: boolean): void => {
    obstacles = polygons;
    // При null-полигонах (загрузка растрового файла) явно переключаемся на
    // растровую маску, иначе drawFrame может оставить старый флаг и не нарисовать пиксели.
    useVectorObstacles = useVector && polygons !== null && polygons.length > 0;
    scheduleRedraw();
  };

  // Очищает векторные полигоны и переключает на пиксельную маску (fallback).
  const clearObstacles = (): void => {
    obstacles = null;
    useVectorObstacles = false;
    scheduleRedraw();
  };

  // Устанавливает массив кругов покрытия и запрашивает перерисовку.
  const setCircles = (newCircles: CircleData[]): void => {
    circles = newCircles;
    scheduleRedraw();
  };

  // Добавляет один круг к текущему набору (для пошаговой отрисовки из воркера).
  const addCircle = (c: CircleData): void => {
    circles.push(c);
    scheduleRedraw();
  };

  // Очищает все круги и перерисовывает.
  const clearCircles = (): void => {
    circles = [];
    redraw();
  };

  // Включает/выключает отображение сетки.
  const setShowGrid = (val: boolean): void => {
    showGrid = val;
    scheduleRedraw();
  };

  // Изменяет размеры области (пересоздаёт внутреннее разрешение canvas).
  const resize = (newWidth: number, newHeight: number): void => {
    const canvas = canvasRef.value;
    if (!canvas) return;

    const dprVal = dpr.value;
    baseWidth = newWidth;
    baseHeight = newHeight;
    canvas.width = newWidth * dprVal;
    canvas.height = newHeight * dprVal;
    canvas.style.aspectRatio = `${newWidth} / ${newHeight}`;
    // CSS-размер ограничен только на уменьшение через max-width/max-height в компоненте
    if (ctx) {
      ctx.setTransform(dprVal, 0, 0, dprVal, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }
    redraw();
  };

  // Очищает ресурсы (raf, воркер не трогаем).
  const destroy = (): void => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ctx = null;
    pixels = null;
    circles = [];
    obstacles = null;
    useVectorObstacles = false;
  };

  // Автоматическая перерисовка при изменении devicePixelRatio (окно, зум)
  watchEffect(() => {
    const newDpr = window.devicePixelRatio || 1;
    if (newDpr !== dpr.value) {
      dpr.value = newDpr;
      initCanvas();
    }
  });

  onUnmounted(() => {
    destroy();
  });

  return {
    initCanvas,
    drawFrame,
    redraw,
    scheduleRedraw,
    setPixels,
    setObstacles,
    clearObstacles,
    setCircles,
    addCircle,
    clearCircles,
    setShowGrid,
    resize,
    destroy,
    dpr,
  };
}
