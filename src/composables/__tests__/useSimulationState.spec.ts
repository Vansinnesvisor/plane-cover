/**
 * Тесты состояния симуляции (src/composables/useSimulationState.ts).
 *
 * Покрытие:
 *   - таблица настроек радиусов: добавление, очистка, обновление списка;
 *   - вычисляемая карточка статистики (stats) из последнего результата;
 *   - большие данные (pixels, circles, obstaclePolygons) хранятся в shallowRef,
 *     замена значения не вызывает глубокого реактивного проксирования.
 */

import { describe, it, expect } from 'vitest';
import { useSimulationState } from '../useSimulationState';
import { TableSettings } from '../../types/table-settings';
import { TableResults } from '../../types/table-settings';
import { defaultSimulationConfig } from '../../types/simulation-config';

describe('Значения конфигурации по умолчанию', () => {
  it('совпадает с дефолтом поля максимального радиуса из MainWindow.xaml', () => {
    expect(defaultSimulationConfig.maxCircleRadius).toBe(60);
  });
});

describe('useSimulationState — таблица настроек радиусов', () => {
  it('создаёт независимую копию стандартного пресета для каждого состояния', () => {
    const first = useSimulationState();
    const second = useSimulationState();

    expect(first.config.value.settingsList).not.toBe(second.config.value.settingsList);
    expect(first.config.value.settingsList).toStrictEqual(second.config.value.settingsList);
  });

  it('add() добавляет строку с последовательным номером, радиусом 30 и стоимостью 1000', () => {
    const state = useSimulationState();

    const before = state.radiusSettings.list.length;
    state.radiusSettings.add();

    const after = state.radiusSettings.list;
    expect(after.length).toBe(before + 1);
    const last = after[after.length - 1];
    expect(last.Number).toBe(before + 1);
    expect(last.Radius).toBe(30);
    expect(last.Cost).toBe(1000);
  });

  it('clear() очищает список настроек', () => {
    const state = useSimulationState();
    state.radiusSettings.add();
    state.radiusSettings.add();
    expect(state.radiusSettings.list.length).toBeGreaterThan(0);

    state.radiusSettings.clear();
    expect(state.radiusSettings.list).toEqual([]);
  });

  it('update() заменяет список настроек', () => {
    const state = useSimulationState();
    const next = [new TableSettings(10, 50, 500), new TableSettings(11, 60, 600)];

    state.radiusSettings.update(next);
    expect(state.radiusSettings.list).toHaveLength(2);
    expect(state.radiusSettings.list[0].Radius).toBe(50);
    expect(state.radiusSettings.list[1].Radius).toBe(60);
  });
});

describe('useSimulationState — вычисляемая статистика (stats)', () => {
  it('возвращает заведомости (—) при пустой истории результатов', () => {
    const state = useSimulationState();

    expect(state.stats.value.method).toBe('—');
    expect(state.stats.value.circles).toBe('—');
    expect(state.stats.value.square).toBe('—');
    expect(state.stats.value.time).toBe('—');
    expect(state.stats.value.experiment).toBe('—');
    expect(state.stats.value.uncovered).toBe('—');
  });

  it('формирует карточку из последнего результата истории', () => {
    const state = useSimulationState();

    state.resultsHistory.value = [
      new TableResults('МРЧ 2', 7, 123.456, 70.0, '00:02', 111, 222, 500),
    ];

    expect(state.stats.value.method).toBe('МРЧ 2');
    expect(state.stats.value.circles).toBe('7');
    expect(state.stats.value.square).toBe('123.46');
    expect(state.stats.value.time).toBe('00:02');
    expect(state.stats.value.bestX).toBe('111');
    expect(state.stats.value.bestY).toBe('222');
    expect(state.stats.value.uncovered).toBe('500');
    expect(state.stats.value.area).toBe(
      `${state.config.value.canvasWidth}x${state.config.value.canvasHeight}`,
    );
  });

  it('при нескольких результатах stats берёт последний', () => {
    const state = useSimulationState();

    state.resultsHistory.value = [
      new TableResults('СТД', 3, 10.0, 30.0, '00:01', 1, 2, 100),
      new TableResults('МРЧ 4', 9, 99.99, 90.0, '00:09', 5, 6, 250),
    ];

    expect(state.stats.value.method).toBe('МРЧ 4');
    expect(state.stats.value.circles).toBe('9');
    expect(state.stats.value.uncovered).toBe('250');
  });
});

describe('useSimulationState — большие данные хранятся в shallowRef', () => {
  it('pixels — замена ссылки не глубоко реактивна (размер массива не отслеживается глубоко)', () => {
    const state = useSimulationState();

    const pixels = new Uint8Array([1, 0, 1, 1]);
    state.pixels.value = pixels;
    expect(state.pixels.value).toBe(pixels);

    const other = new Uint8Array([0, 0, 0]);
    state.pixels.value = other;
    expect(state.pixels.value).toBe(other);
    expect(state.pixels.value!.length).toBe(3);
  });

  it('circles — замена всего массива обновляет значение, shallowRef не делает элементы реактивными', () => {
    const state = useSimulationState();

    const circles = [{ x: 0, y: 0, rad: 5, cost: 1 }];
    state.circles.value = circles;
    expect(state.circles.value).toHaveLength(1);

    // Мутация элемента внутри массива не отслеживается shallowRef — значение остаётся тем же объектом
    circles[0].rad = 999;
    expect(state.circles.value[0].rad).toBe(999);
  });

  it('obstaclePolygons принимает null и массив полигонов', () => {
    const state = useSimulationState();

    state.obstaclePolygons.value = null;
    expect(state.obstaclePolygons.value).toBeNull();

    state.obstaclePolygons.value = [
      [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    ];
    expect(state.obstaclePolygons.value).toHaveLength(1);
  });
});
