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

// Реактивное обновление пикселей
watch(
  () => props.pixels,
  (newPixels) => {
    setPixels(newPixels);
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

// Перерисовка при изменении размеров
watch(
  () => props.width + ',' + props.height,
  () => {
    resize(props.width, props.height);
  },
);
</script>

<style scoped>
.canvas-wrapper {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 8px;
  box-sizing: border-box;
  background: #595656;
}

.plan-canvas {
  background: transparent;
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
}
</style>
