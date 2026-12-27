<template>
  <div class="app">
    <AppTopBar
      :show-grid="state.showGrid.value"
      :show-results="state.showResultsTable.value"
      :show-settings="state.showSettingsTable.value"
      @generate-plan="ops.generateRandomPlan"
      @generate-martemianovo="ops.generateMartemianovo"
      @open-file="ops.handleOpenFile"
      @save-plan="ops.savePlan"
      @exit="ops.exitApp"
      @clear-area="ops.clearArea"
      @build-grid="ops.buildGrid"
      @run-std="ops.runStdAlgorithm"
      @toggle-grid="state.showGrid.value = $event"
      @toggle-results="state.showResultsTable.value = $event"
      @toggle-settings="state.showSettingsTable.value = $event"
    />

    <div class="content">
      <!-- Колонка 1: Параметры (245px) — Общие, ПСО, ВАП, ИО -->
      <ParametersSidebar
        :config="state.config.value"
        :is-running="state.isRunning.value"
        @update:config="ops.updateConfigFromSidebar"
      />

      <!-- Колонка 2: Коэффициенты + Результаты + Действия (245px) -->
      <div class="panel col2">
        <!-- Коэффициенты -->
        <div class="block coefs">
          <div class="block-title">Коэффициенты:</div>
          <div class="field-row">
            <label>Коэф. пересечения:</label>
            <input
              type="text"
              class="input-small"
              :value="state.config.value.intersectsCoef.toString()"
              :disabled="state.isRunning.value"
              @input="ops.updateCoeffConfig('intersectsCoef', $event)"
            />
          </div>
          <div class="field-row">
            <label>Мин. непокрытых пикселей</label>
            <input
              type="text"
              class="input-small"
              :value="state.config.value.uncoveredPixelsThreshold.toString()"
              :disabled="state.isRunning.value"
              @input="ops.updateCoeffConfig('uncoveredPixelsThreshold', $event)"
            />
          </div>
        </div>

        <!-- Карточка текущих показателей -->
        <SimulationStatsCard :stats="state.stats.value" />

        <!-- Действия (5 кнопок, без Очистить) -->
        <SimulationActions
          :is-running="state.isRunning.value"
          @generate-plan="ops.generateRandomPlan"
          @run-std="ops.runStdAlgorithm"
          @run-pso="ops.runPsoAlgorithm"
          @run-csa="ops.runCsaAlgorithm"
          @run-sa="ops.runSaAlgorithm"
        />
      </div>

      <!-- Колонка 3: Холст + Статус-бар внизу (1fr) -->
      <div class="panel center">
        <PlanCanvasView
          :width="state.config.value.canvasWidth"
          :height="state.config.value.canvasHeight"
          :pixels="state.pixels.value"
          :obstacle-polygons="state.obstaclePolygons.value"
          :circles="state.circles.value"
          :show-grid="state.showGrid.value"
        />
        <AppStatusBar
          :status="state.statusText.value"
          :progress="state.progress.value"
          :width="state.config.value.canvasWidth"
          :height="state.config.value.canvasHeight"
        />
      </div>

      <!-- Колонка 4: Таблицы Результаты + Настройки (340px, скрывается если обе галочки выключены) -->
      <div v-if="state.showResultsTable.value || state.showSettingsTable.value" class="panel right">
        <ResultsHistoryTable
          v-if="state.showResultsTable.value"
          :results="state.resultsHistory.value"
          @clear-results="ops.clearResultsFromTable"
          @save-results="ops.saveResultsCsv"
        />
        <RadiusSettingsTable
          v-if="state.showSettingsTable.value"
          :settings="state.radiusSettings.list"
          @add-row="ops.addSettingsRow"
          @clear-settings="ops.clearSettingsFromTable"
          @save-settings="ops.saveSettingsCsv"
          @update-settings="ops.updateSettingsList"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSimulationState } from './composables/useSimulationState';
import { usePlanOperations } from './composables/usePlanOperations';

import AppTopBar from './components/AppTopBar.vue';
import ParametersSidebar from './components/ParametersSidebar.vue';
import SimulationStatsCard from './components/SimulationStatsCard.vue';
import SimulationActions from './components/SimulationActions.vue';
import PlanCanvasView from './components/PlanCanvasView.vue';
import ResultsHistoryTable from './components/ResultsHistoryTable.vue';
import RadiusSettingsTable from './components/RadiusSettingsTable.vue';
import AppStatusBar from './components/AppStatusBar.vue';

const state = useSimulationState();
const ops = usePlanOperations(state);
</script>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  width: 100vw;
  max-width: 100%;
  height: 100vh;
  min-height: 100vh;
  background: #397a9c;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  color: #000;
  overflow: hidden;
  box-sizing: border-box;
}

.content {
  display: grid;
  grid-template-columns: 245px 245px minmax(0, 1fr) 340px;
  height: calc(100vh - 28px);
  overflow: hidden;
  background: #595656;
  gap: 5px;
  padding: 5px;
}

.panel.col2 {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #bacaff;
}

.panel.center {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #595656;
}

.panel.right {
  width: 340px;
  min-width: 0;
  flex-shrink: 0;
  overflow: hidden;
  background: #d0e1ff;
  display: grid;
  grid-template-rows: 1fr 1fr;
  gap: 6px;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
}

.plan-canvas {
  background: transparent;
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
}

.block.coefs {
  background: #b8ccf0;
  padding: 4px;
  margin-bottom: 6px;
}

.block-title {
  font-weight: 700;
  font-size: 13px;
  margin-bottom: 4px;
  color: #111827;
}

.field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 12px;
}

.field-row label {
  flex: 1;
  margin-right: 8px;
  white-space: nowrap;
  color: #374151;
}

.field-row .input-small {
  width: 45px;
  padding: 2px 6px;
  font-size: 12px;
}
</style>
