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

    <div class="content" :class="{ 'content--no-column4': !column4Visible }">
      <!-- Колонка 1: Параметры (250px) — Общие, ПСО, ВАП, ИО -->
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
            <label>Мин. непокрытых пикселей:</label>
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

      <!-- Колонка 4: Таблицы Результаты + Настройки (скрывается, если обе галочки выключены) -->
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
import { computed } from 'vue';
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

// Колонка 4 (таблицы результатов и настроек) видна, если включена хотя бы одна галочка в меню Вид.
// Когда обе скрыты, колонка 3 с канвасом должна растянуться на освободившееся место.
const column4Visible = computed(
  () => state.showResultsTable.value || state.showSettingsTable.value,
);
</script>
