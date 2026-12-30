/**
 * Единая конфигурация симуляции покрытия (перенесено из параметров MainWindow.xaml 1-в-1).
 * Все значения соответствуют значению по умолчанию в C# / WPF.
 */
import { TableSettings } from './table-settings';

export interface SimulationConfig {
  // Общие параметры
  canvasWidth: number;
  canvasHeight: number;
  obstaclesCount: number;
  minCircleRadius: number;
  maxCircleRadius: number;
  initPointX: number;
  initPointY: number;
  experimentsCount: number;
  numIterations: number;
  useHexagonGrid: boolean;

  // Коэффициенты
  intersectsCoef: number;
  uncoveredPixelsThreshold: number;

  // Метод роя частиц (МРЧ / PSO)
  psoSelectIndex: number;
  inertiaWeight: number;
  cognitiveWeight: number;
  socialWeight: number;
  swarmSize: number;

  // Вороний алгоритм поиска (ВАП / CSA)
  crowFlyLength: number;
  crowAwareness: number;
  crowSize: number;

  // Имитация отжига (ИО / SA)
  annealingTemperature: number;
  annealingAlpha: number;

  // Таблица настроек радиусов
  settingsList: TableSettings[];
}

export const defaultSimulationConfig: SimulationConfig = {
  canvasWidth: 600,
  canvasHeight: 600,
  obstaclesCount: 1,
  minCircleRadius: 10,
  maxCircleRadius: 70,
  initPointX: 0,
  initPointY: 0,
  experimentsCount: 1,
  numIterations: 20,
  useHexagonGrid: true,
  intersectsCoef: 1.7,
  uncoveredPixelsThreshold: 1000,
  psoSelectIndex: 0,
  inertiaWeight: 0.729,
  cognitiveWeight: 2.05,
  socialWeight: 2.05,
  swarmSize: 30,
  crowFlyLength: 1.2,
  crowAwareness: 0.3,
  crowSize: 10,
  annealingTemperature: 400,
  annealingAlpha: 0.95,
  settingsList: [
    new TableSettings(1, 10, 1000),
    new TableSettings(2, 20, 2000),
    new TableSettings(3, 30, 3000),
    new TableSettings(4, 40, 4000),
    new TableSettings(5, 50, 5000),
    new TableSettings(6, 60, 6000),
    new TableSettings(7, 70, 7000),
  ],
};
