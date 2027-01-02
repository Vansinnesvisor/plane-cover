<template>
  <div class="canvas-wrapper">
    <canvas
      ref="canvasRef"
      class="plan-canvas"
      :style="{ width: 'auto', height: 'auto', aspectRatio: props.width + ' / ' + props.height }"
    ></canvas>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { usePlanCanvas } from '../composables/usePlanCanvas';

const props = defineProps<{
  width: number;
  height: number;
  pixels: Uint8Array | null;
  obstaclePolygons: Array<Array<{ x: number; y: number }>> | null;
  circles: Array<{ x: number; y: number; rad: number; cost: number }>;
  showGrid: boolean;
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);

const { initCanvas, resize, setPixels, setObstacles, setCircles, setShowGrid } = usePlanCanvas(
  canvasRef,
  {
    width: props.width,
    height: props.height,
    showGrid: props.showGrid,
  },
);

// Инициализация canvas при монтировании
onMounted(() => {
  initCanvas();
});

// Единый watcher на размеры и пиксели: сначала обновляем размеры холста (resize),
// и только потом присваиваем пиксели (setPixels), чтобы drawFrame сравнивал
// pixels.length с актуальными w * h. Это важно при загрузке растрового файла,
// когда config.width/height и pixels обновляются последовательно.
watch(
  [() => props.width, () => props.height, () => props.pixels],
  ([width, height, pixels]) => {
    resize(width, height);
    setPixels(pixels);
  },
  { deep: false },
);

// Реактивное обновление векторных полигонов препятствий
watch(
  () => props.obstaclePolygons,
  (newPolygons) => {
    setObstacles(newPolygons, newPolygons !== null && newPolygons.length > 0);
  },
  { deep: false },
);

// Реактивное обновление кругов
watch(
  () => props.circles,
  (newCircles) => {
    setCircles(newCircles);
  },
  { deep: false },
);

// Реактивное обновление сетки
watch(
  () => props.showGrid,
  (val) => {
    setShowGrid(val);
  },
);
</script>
