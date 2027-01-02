# План научных экспериментов и инженерных доработок PlaneCover

Данный документ описывает направления развития веб-порта после завершения строгого переноса 1-в-1 с оригинального C#/WPF-приложения (PlaneCoverOriginal/).

Главный архитектурный принцип: вся эталонная логика оригинала должна оставаться доступной (через режим совместимости или конфигурационные флаги), чтобы обеспечивать воспроизводимость базовых экспериментов и корректное сравнение «до / после».

---

## 1. Управляемая стохастика и воспроизводимость (Seed в UI и ядре)

### Текущее состояние (подтверждено по коду)

- `src/core/seeded-random.ts` — класс `SeededRandom` (LCG, константы A=1103515245, C=12345, M=2^31), методы `nextDouble(): number` и `nextInt(min, max): number`. Уже реализован, экспортируется из `src/core/seeded-random.ts`, но **не** из `src/core/index.ts`.
- `src/core/random.ts` — `randomInt(min, max)`, `randomDouble()`, `intDiv(a, b)` — все три используют глобальный `Math.random()`. Единая точка входа для стохастики.
- `src/core/covering.ts` — `Grid` имеет поле `rng: SeededRandom | undefined` (стр. 40), создаётся в конструкторе при `params.seed !== undefined` (стр. 62). Приватный метод `randomInt(min, max)` (стр. 277–282) использует `this.rng.nextInt()` если seed задан, иначе `randomInt()` из `./random` (`Math.random()`). Поддержка seed уже частично реализована только для `Grid`.
- `src/core/generator.ts` — `makeRandomPolygon()` (строки 69, 77, 91, 92) и `generateRandomObstacles()` (строки 207, 209, 211) вызывают `randomInt()` / `randomDouble()` из `./random` — глобальный `Math.random()`, seed не передаётся.
- `src/core/pso.ts` — `randomInt()` (строки 38, 39, 58, 59) и `randomDouble()` через алиас `const rand = randomDouble` (стр. 100, используется стр. 138–139, 212). Глобальный `Math.random()`.
- `src/core/csa.ts` — `randomInt()` (строки 49, 50, 146, 147) и `randomDouble()` через `const rand = randomDouble` (стр. 94, используется стр. 127–128). Глобальный `Math.random()`.
- `src/core/sa.ts` — `randomInt()` (строки 55–56) и `randomDouble()` через `const rand = randomDouble` (стр. 28, используется стр. 70). Глобальный `Math.random()`.
- `src/types/grid-types.ts` — `CoveringParams` уже имеет поле `seed?: number` (строки 46–49).
- `src/types/simulation-config.ts` — **не** имеет поля `seed` или режима генератора. Нужно добавить.
- `src/composables/usePlanOperations.ts` — `buildParams()` (строки 33–48) **не** передаёт `seed` в `CoveringParams`. Нужно пробрасывать.
- `src/core/index.ts` — экспортирует `randomInt, randomDouble, intDiv` из `./random`, но **не** экспортирует `SeededRandom` и не имеет `RandomProvider`.

### Планируемые изменения (технические уточнения)

#### 1. Единый контекст генератора случайных чисел (`src/core/random.ts`)

- Добавить интерфейс `RandomProvider` с методами `nextDouble(): number` и `nextInt(min: number, max: number): number`.
- Добавить класс `DefaultRandom implements RandomProvider` — обёртка над `Math.random()` (сигнатура analogous к `randomInt`/`randomDouble` из `random.ts`).
- Экспортировать `SeededRandom` из `src/core/index.ts` (добавить в существующий экспорт).
- `generator.ts`, `pso.ts`, `csa.ts`, `sa.ts` — заменить прямой импорт `randomInt`/`randomDouble` из `./random` на принятие `RandomProvider` в параметрах функций `solvePso`, `solveCsa`, `solveSa`, `makeRandomPolygon`, `generateRandomObstacles`. Внутри использовать `provider.nextDouble()` / `provider.nextInt()`.
- `covering.ts` — оставить существующую логику (`this.rng` или fallback на `randomInt`), но привести к интерфейсу `RandomProvider` (`SeededRandom` уже реализует нужные методы).
- **Подводный камень:** `Particle` и `CrowParticle` создают自己的 `Grid` внутри конструктора без передачи seed/provider — нужно пробрасывать `rng` или `seed` через `CoveringParams` в конструктор `Grid`, иначе каждая частица получит независимую стохастику.

#### 2. Элементы управления в интерфейсе (`src/components/ParametersSidebar.vue`, `src/types/simulation-config.ts`)

- В `SimulationConfig` добавить поля: `seed?: number` (число) и `useSeededRandom: boolean` (или флаг «Фиксировать Seed»).
- В `ParametersSidebar.vue` в блок «Общие параметры» добавить чекбокс «Фиксировать Seed» и числовое поле ввода «Seed» (с кнопкой быстрой генерации нового случайного зерна).
- `buildParams()` в `usePlanOperations.ts` — добавить `seed: state.config.value.seed` в возвращаемый `CoveringParams` когда `useSeededRandom === true`, иначе `undefined`.
- **Подводный камень:** `defaultSimulationConfig` не должен задавать seed по умолчанию (оставить `undefined`), чтобы поведение по умолчанию оставалось стохастичным, как в C# `new Random()` без seed.

#### 3. Научный эффект

- Возможность запускать разные алгоритмы (PSO, CSA, SA) и разные наборы коэффициентов на идентичных случайных планах и идентичных начальных популяциях частиц/ворон.

---

## 2. Режим совместимости алгоритмов (`legacyCSharp` vs `classicMetaheuristics`)

### Выявленные особенности оригинала при аудите (подтверждено по коду)

#### 1. Вырожденная когнитивная компонента в PSO и CSA

- `src/core/pso.ts` строка 57: `this.localPos = this.pos;` — прямая ссылка, не клон. Последующая мутация `pos` (строки 225–226: `pos.X += vx`, `pos.Y += vy`) меняет и `localPos`, поэтому разность `localPos - pos` всегда равна 0, когнитивная компонента вырождена.
- `src/core/pso.ts` строка 253: `swarm[i].localPos = swarm[i].pos;` — та же ссылочная семантика при обновлении личного best.
- `src/core/csa.ts` строка 54: `this.localPos = this.pos;` — прямая ссылка.
- `src/core/csa.ts` строка 163: `crowSwarm[i].localPos = crowSwarm[i].pos;` — та же семантика.
- Других мест с `localPos = pos` в кодовой базе нет (проверено: только `pso.ts` и `csa.ts`).
- Исправление для `classicMetaheuristics`: `this.localPos = this.pos.clone();` и `swarm[i].localPos = swarm[i].pos.clone();` (метод `Circle.clone()` существует в `src/types/circle.ts`, строка 152).

#### 2. Ступенчатый инерционный вес `wdyn` в режимах МРЧ 3 и МРЧ 5

- `src/core/pso.ts` строки 131–135:

```ts
wdyn =
  wmin +
  Math.trunc((numIter - iter) / numIter) * Math.trunc((numIter - iter) / numIter) * (wmax - wmin);
```

Из-за `Math.trunc` на целочисленном делении `(numIter - iter) / numIter` результат равен 1 на первой итерации (iter=0) и 0 на всех последующих — вес падает с `wmax` до `wmin` сразу после первой итерации вместо плавного квадратичного убывания.

- Исправление для `classicMetaheuristics`: заменить на вещественное деление без `Math.trunc`:

```ts
const t = (numIter - iter) / numIter;
wdyn = wmin + t * t * (wmax - wmin);
```

- `wdyn` объявляется как `let wdyn = wmax` (строка 109) и пересчитывается в начале каждой итерации (строки 131–135).

### Планируемые изменения

1. Добавить в `SimulationConfig` переключатель режима алгоритмов:
   - Поле `algorithmMode: 'legacyCSharp' | 'classicMetaheuristics'` (по умолчанию `'legacyCSharp'` — строгое поведение оригинала 1-в-1).
   - В `pso.ts` и `csa.ts` функции `solvePso` / `solveCsa` принять флаг режима (через `PsoParams` / `CsaParams` или отдельный параметр). При `classicMetaheuristics`: `localPos = pos.clone()` и вещественное квадратичное убывание `wdyn`.
   - `src/types/grid-types.ts` — `PsoParams` и `CsaParams` не имеют поля режима; добавить `algorithmMode` или передавать через общий контекст.
   - `src/types/simulation-config.ts` — добавить `algorithmMode` в интерфейс и `defaultSimulationConfig`.

2. Провести сравнительные серии экспериментов (по 20–50 прогонов на одних и тех же Seed) и зафиксировать разницу в скорости сходимости, итоговой стоимости Cost и количестве кругов N.

---

## 3. Устранение зависаний при жёстком пороге «Мин. непокрытых пикселей»

### Проблема (подтверждена по коду)

- `src/workers/solver.worker.ts` строки 138–145 (RUN_STD), 206–213 (RUN_PSO), 257–264 (RUN_CSA): цикл `while (grid.countUncoveredPixels() > params.uncoveredPixelsThreshold)` с `findAndCover()`. Если за проход `added === 0`, цикл прерывается — защита от бесконечного цикла внутри одного эксперимента уже есть.
- `src/core/covering.ts` `findAndCover()` возвращает количество добавленных кругов (строка 271), и при `added === 0` все точки уже удалены из списка (строка 269: `points.splice(index, 1)`).
- `src/types/simulation-config.ts` — **не** имеет поля `maxStagnantIterations`.
- `src/components/AppStatusBar.vue` — показывает только `status` и `progress`, нет поля для сообщения о досрочной остановке по стагнации.
- `src/components/SimulationActions.vue` — нет кнопки «Остановить» (только 5 кнопок запуска, все `:disabled="isRunning"`).
- `src/composables/useSolverWorker.ts` `stopSolver()` (строки 281–302): посылает `{ type: 'STOP' }` и тут же вызывает `currentWorker.terminate()`. Воркер умирает мгновенно, без возврата финального `COMPLETE` и без лучшего промежуточного результата.
- `src/workers/solver.worker.ts` строки 109–112: обработчик `STOP` вызывает `self.close()` — никакого `COMPLETE` с промежуточным результатом не отправляется.

### Планируемые изменения (технические уточнения)

#### 1. Счётчик стагнации (`stagnantIterations`)

- Добавить в `SimulationConfig` поле `maxStagnantIterations: number` (по умолчанию, например, 50).
- В `solver.worker.ts` отслеживать количество экспериментов подряд без улучшения лучшего `bestCost` / `bestN`. При превышении лимита — досрочно завершить внешний цикл `experimentsCount`, вернуть `bestGrid` и отправить `COMPLETE` с меткой о досрочной остановке.
- В `CompleteMessage.resultRow` добавить поле `stagnated: boolean` (или расширить `CompleteMessage` полем `earlyStopReason: string | null`).
- В `AppStatusBar.vue` или `useSimulationState.ts` добавить отображение статусного сообщения о досрочной остановке (например: «Досрочная остановка: достигнут предел стагнации»).
- **Подводный камень:** стагнация измеряется через `uncoveredPixelsThreshold` — если порог установлен очень низко, `countUncoveredPixels()` может никогда не опуститься ниже него, и цикл `findAndCover` будет прерываться по `added === 0` на каждом эксперименте. Счётчик стагнации должен считать такие эксперименты как «холостые».

#### 2. Кнопка принудительной остановки расчёта

- Добавить в `src/components/SimulationActions.vue` кнопку «Остановить» (`:disabled="!isRunning"`), вызывающую `stopSolver()` через `usePlanOperations` / `App.vue`.
- В `useSolverWorker.ts` `stopSolver()`: вместо мгновенного `terminate()` — сначала послать `{ type: 'STOP' }`, подождать acknowledge (или небольшой таймаут), и только затем `terminate()`. Но так как `worker.terminate()` убивает поток мгновенно, единственный способ сохранить лучший промежуточный результат — собирать его в основном потоке из `STEP_UPDATE` (последнее полученное сообщение) и при остановке записывать его в `resultsHistory` вручную, без ожидания `COMPLETE` от воркера.
- В `usePlanOperations.ts` `completeHandler` и обработчики `STEP_UPDATE` — при получении сигнала остановки сохранить последний известный `state.circles.value` и метрики как строку результата.
- **Подводный камень:** `releaseWorker()` (строки 216–223) вызывает `currentWorker.terminate()` только если `isRunning.value === true`, но `stopSolver()` (строки 290–297) всегда вызывает `terminate()` независимо от флага. После остановки `workerInstance = null`, следующий запуск создаст новый воркер.
- **Подводный камень:** `terminate()` не дожидается завершения текущей итерации в воркере — данные могут быть потеряны. Лучшая практика: копировать лучшее состояние из последнего `STEP_UPDATE` в основном потоке до вызова `terminate()`.

---

## 4. Кривая сходимости и статистика серий

### Сбор кривой сходимости в Web Worker (`src/workers/solver.worker.ts`) — текущее состояние (подтверждено по коду)

- Цикл по `experimentsCount` реализован для всех четырёх типов запросов: `RUN_STD` (строки 130–170), `RUN_PSO` (183–222), `RUN_CSA` (234–273), `RUN_SA` (286–320).
- `STEP_UPDATE` отправляется:
  - Для `RUN_STD`: один раз на эксперимент (строки 156–169), `iter: exp + 1`, `totalIter: experiments`.
  - Для `RUN_PSO`/`RUN_CSA`: внутри колбэка `onStep` на каждой итерации алгоритма (строки 184–201, 235–252), `iter` — номер итерации внутри одного эксперимента, `totalIter: numIter`.
  - Для `RUN_SA`: внутри колбэка `solveSa` (строки 287–307), `iter` — номер итерации отжига, `totalIter: 0` (SA не имеет фиксированного количества итераций), прогресс считается по температуре.
- `StepUpdate` тип (строки 37–45) содержит: `type, method, iter, totalIter, progress, circles, metrics`. В `metrics`: `circles, square, cost, uncovered`. **Нет полей** `elapsedMs`, `bestCost` отдельно, `iteration` отдельно от `iter`.
- `CompleteMessage` (строки 47–61) содержит итоговое время и одну строку результата. **Нет истории итераций**, нет кривой сходимости.
- `circles` в `StepUpdate` передаёт полный массив всех кругов на каждом шаге — для графика сходимости это избыточно, нужно только скалярные метрики.

### Планируемые изменения (технические уточнения)

1. Расширить `StepUpdate` полем `elapsedMs: number` (время с начала запуска, `performance.now() - startTime`) и, опционально, `bestCost: number` / `bestUncovered: number` для накопления кривой сходимости в основном потоке.
2. В `usePlanOperations.ts` накапливать массив `{ iteration, bestCost, bestCircles, uncoveredPixels, elapsedMs }` из каждого `STEP_UPDATE` для построения графика сходимости.
3. `CompleteMessage` расширить полем `convergenceCurve: ConvergencePoint[]` или передавать кривую отдельным сообщением (`CONVERGENCE_UPDATE`), чтобы не раздувать `COMPLETE`.
4. График сходимости: компонент на чистом SVG/Canvas или библиотеке uPlot во вкладке рядом с таблицей «Результаты». Наложение кривых нескольких прогонов — нужно хранить историю всех экспериментов серии, а не только последний.
5. Расширенный экспорт отчётов (`src/utils/fileHandlers.ts`):
   - Сейчас экспортируются только CSV (`exportResultsToCsv`, `exportSettingsToCsv`). JSON-экспорта нет.
   - Добавить `exportExperimentToJson(config, seed, convergenceCurve, finalCircles, polygons)` — полный паспорт эксперимента.
   - Добавить сводную статистику по серии (экспериментов > 1): Min, Max, Mean, StdDev по столбцам Circles, Square, Cost, Time. Сейчас `TableResults` (в `src/types/table-settings.ts`) имеет поля Method, Circles, Square, Cost, Time, BestX, BestY — нет индекса эксперимента, нет seed. Для статистики серии нужно добавить поле `experimentIndex: number` и optionally `seed: number`.
   - **Подводный камень:** `Time` в `TableResults` — строка формата `mm:ss` (из `formatTime` в воркере), для статистики нужно хранить также `timeMs: number`.

#### 4.6. Сквозной прогресс серии экспериментов (`experimentsCount > 1`)

- **Текущее состояние (подтверждено по коду):** для PSO (`solver.worker.ts` строки 225–242), CSA (300–317) и SA (376–396) прогресс-бар в `STEP_UPDATE` считается в пределах каждого отдельного прогона: `progress = Math.trunc((iter / numIter) * 100)` (PSO/CSA) или по температуре (SA). Это соответствует C#-оригиналу, но при `experimentsCount > 1` индикатор каждый эксперимент сбрасывается в 0% и доходит до 100%, что визуально искажает общий прогресс серии.
- **Планируемое изменение:** в будущей исследовательской версии перевести прогресс на сквозной расчёт серии:
  ```
  seriesProgress = Math.trunc(((exp + localProgress / 100) / experiments) * 100)
  ```
  где `exp` — 0-based индекс текущего эксперимента, `localProgress` — прогресс внутри текущего прогона `0..100`. При `experimentsCount === 1` поведение не меняется (сквозной прогресс совпадает с локальным).
- **Альтернатива:** оставить локальный прогресс-бар эксперимента без изменений и добавить второй индикатор прогресса всей серии (прогресс-бар поверх/рядом с текущим), чтобы не ломать точное соответствие C#-оригиналу в режиме совместимости `legacyCSharp`.

---

## 5. Интерактивность холста (`PlanCanvasView.vue` / `usePlanCanvas.ts`)

### Текущее состояние (подтверждено по коду)

- `src/composables/usePlanCanvas.ts`:
  - `dpr = ref(window.devicePixelRatio || 1)` (стр. 53), отслеживается через `watchEffect` (строки 273–279).
  - `canvas.width = baseWidth * dprVal`, `canvas.height = baseHeight * dprVal` (строки 71–72, 248–249) — внутреннее разрешение масштабировано под DPR.
  - `ctx.setTransform(dprVal, 0, 0, dprVal, 0, 0)` (строки 79, 253) — логические координаты совпадают с CSS-пикселями canvas, отрисовка ведётся в логических координатах (0..baseWidth, 0..baseHeight).
  - `watchEffect` пересоздаёт canvas при смене `devicePixelRatio` (окно, зум браузера).
- `PlanCanvasView.vue`:
  - Canvas имеет стиль `width: auto, height: auto, max-width: 100%, max-height: 100%` (стр. 6, стр. 99–106) — может быть CSS-масштабирован (сжат) если контейнер меньше логического размера.
  - `.canvas-wrapper` — `display: flex, align-items: center, justify-content: center, overflow: hidden, padding: 8px` — canvas центрирован, возможны отступы (padding) между границей wrapper и canvas.
  - **Нет обработчиков мыши** (`@mousemove`, `@click`, `@mousedown` и т.д.) — ни в шаблоне, ни в скрипте.
- `usePlanCanvas.ts` — **нет функции пересчёта координат мыши в логические координаты сетки**. Экспортируются только `initCanvas, drawFrame, redraw, scheduleRedraw, setPixels, setObstacles, clearObstacles, setCircles, addCircle, clearCircles, setShowGrid, resize, destroy, dpr`.

### Планируемые изменения (технические уточнения)

#### 1. Пересчёт координат мыши (`MouseEvent`) в логические координаты сетки `(X, Y)`

- Получить `rect = canvas.getBoundingClientRect()`.
- Координата относительно canvas: `offsetX = event.clientX - rect.left`, `offsetY = event.clientY - rect.top` (или `event.offsetX` / `event.offsetY` если событие на самом canvas).
- Коэффициент CSS-масштабирования: `scaleX = canvas.width / canvas.clientWidth`, `scaleY = canvas.height / canvas.clientHeight` (при `width: auto` и `max-width: 100%` они могут отличаться от 1).
- Логические координаты: `logicalX = offsetX * scaleX`, `logicalY = offsetY * scaleY`. Поскольку `setTransform(dprVal, ...)` установлен, логические координаты уже не требуют умножения на `devicePixelRatio` — DPR учитывается только во внутреннем буфере, а не в логической системе координат.
- Учесть `.canvas-wrapper` padding (8px) и центрирование: если canvas не заполняет wrapper полностью, `getBoundingClientRect()` автоматически даёт правильные границы самого canvas, padding не влияет.
- Добавить в `usePlanCanvas.ts` метод `screenToLogical(clientX, clientY): { x: number, y: number }` или экспортировать вспомогательную функцию.
- Для инспектора кругов под курсором: после получения `(x, y)` пройти по `circles` и найти круг, где `(x - c.X)^2 + (y - c.Y)^2 <= c.rad^2`. Показать радиус, стоимость, количество пересечений (`Circle.countIntersects` требует сетку — в composable доступны только плоские данные `{x, y, rad, cost}`, пересечения нужно считать отдельно или хранить в состоянии).
- Для статуса пикселя: индекс в `pixels` — `Math.trunc(y) * width + Math.trunc(x)`, значение `1` = разрешено, `0` = препятствие. Нужен доступ к `pixels` из composable (уже есть через `setPixels`).

#### 2. Масштабирование и панорамирование (Zoom & Pan)

- Сейчас в `usePlanCanvas.ts` нет состояния зума (`zoomScale`) и панорамирования (`panX`, `panY`).
- Для зума: модифицировать `ctx.setTransform` — добавить масштаб и смещение: `ctx.setTransform(zoomScale * dprVal, 0, 0, zoomScale * dprVal, panX, panY)`. Логические координаты кругов остаются неизменными, меняется только матрица преобразования контекста.
- Для пересчёта мыши при зуме/пане: обратное преобразование через `ctx.getTransform()` или инверсную матрицу: `logical = (client - offset - pan) / (zoomScale * dpr)` — но так как `setTransform` уже масштабирует на `dpr`, в логических координатах формула упрощается: `logicalX = (offsetX - panX) / zoomScale`, `logicalY = (offsetY - panY) / zoomScale`.
- Колесико мыши: `@wheel` на canvas с `preventDefault()`, изменение `zoomScale` с ограничением (например, 0.1 .. 5.0), центр зума под курсором.
- Перетаскивание: `@mousedown` / `@mousemove` / `@mouseup`, накопление `panX`, `panY`.
- Кнопка сброса масштаба 1:1: `zoomScale = 1, panX = 0, panY = 0`.
- **Подводный камень:** при зуме и пане координаты мыши нужно пересчитывать через инверсную матрицу преобразования, иначе инспектор и клики будут указывать не туда.

---

## Итог матрицы соответствия плана и кода

| Раздел плана                             | Подтверждено по коду                                                                                               | Требует добавления/уточнения                                                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Seed / RandomProvider                 | `SeededRandom` существует, `Grid.rng` поддерживает seed, `CoveringParams.seed?` есть                               | `RandomProvider` интерфейс, `DefaultRandom`, передача provider в generator/pso/csa/sa, `seed` в `SimulationConfig`, `buildParams()` пробрасывает seed                                                                     |
| 2. legacyCSharp vs classicMetaheuristics | `localPos = pos` в pso.ts (57, 253) и csa.ts (54, 163), `Math.trunc` в wdyn (131–135)                              | `algorithmMode` в `SimulationConfig`/`PsoParams`/`CsaParams`, `pos.clone()` для когнитивной компоненты, вещественное деление для wdyn                                                                                     |
| 3. Стагнация и кнопка «Остановить»       | `findAndCover` возвращает 0 при застоя, `stopSolver()` вызывает `terminate()`, `STOP` handler `self.close()`       | `maxStagnantIterations` в конфиге, счётчик стагнации в воркере, `earlyStopReason` в `CompleteMessage`, кнопка «Остановить» в `SimulationActions.vue`, сохранение промежуточного результата из `STEP_UPDATE` при остановке |
| 4. Кривая сходимости и статистика        | Цикл `experiments` во всех режимах, `STEP_UPDATE` с метриками, CSV-экспорт                                         | `elapsedMs` в `StepUpdate`, история кривой в основном потоке, JSON-экспорт, Min/Max/Mean/StdDev, `timeMs` рядом со строкой `Time`                                                                                         |
| 5. Интерактивность холста                | `devicePixelRatio` отслеживается, `setTransform(dpr)` установлен, CSS-масштабирование через `max-width/max-height` | Нет обработчиков мыши, нет `screenToLogical`, нет зума/пане, нет инспектора кругов и пикселей                                                                                                                             |
