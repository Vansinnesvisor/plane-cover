/**
 * Работа с файлами (перенесено логики из PlaneCover/MainWindow.xaml.cs, Settings.xaml.cs, Results.xaml.cs).
 *
 * - Парсинг загружаемых растровых планов (.png, .bmp): белые пиксели (255,255,255) = разрешено,
 *   остальные = препятствие. Результат — плоский Uint8Array(width * height).
 * - Экспорт таблицы результатов и настроек радиусов в .csv с UTF-8 BOM (\uFEFF).
 * - Импорт настроек радиусов из .csv.
 */

import { TableSettings } from '../types/table-settings';
import { TableResults } from '../types/table-settings';

/**
 * Результат парсинга изображения: массив пикселей и размеры.
 */
export interface ParsedImage {
  pixels: Uint8Array;
  width: number;
  height: number;
}

/**
 * Парсит загружаемый файл изображения (.png, .bmp) в плоский Uint8Array.
 * Белый пиксель (R===255 && G===255 && B===255) -> 1 (разрешено), иначе -> 0 (препятствие).
 * Работает только в основном потоке браузера (доступ к DOM/Image).
 */
export function parseImageFile(file: File): Promise<ParsedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result as ArrayBuffer;
      const blob = new Blob([arrayBuffer], { type: file.type });
      const url = URL.createObjectURL(blob);

      const img = new Image();
      img.onload = () => {
        try {
          // Используем OffscreenCanvas для чтения пикселей без отображения
          const canvas = new OffscreenCanvas(img.width, img.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Не удалось получить контекст OffscreenCanvas'));
            return;
          }
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const data = imageData.data;
          const pixels = new Uint8Array(img.width * img.height);
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            // Строго белый цвет = разрешено к покрытию
            pixels[i / 4] = r === 255 && g === 255 && b === 255 ? 1 : 0;
          }
          URL.revokeObjectURL(url);
          resolve({ pixels, width: img.width, height: img.height });
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Не удалось загрузить изображение: ${file.name}`));
      };
      img.src = url;
    };
    reader.onerror = () => {
      reject(new Error(`Не удалось прочитать файл: ${file.name}`));
    };
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Вспомогательная функция для скачивания CSV-файла.
 */
function downloadCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Экранирует одно поле CSV согласно RFC 4180 (разделитель «;»).
 * Поле оборачивается в двойные кавычки, если содержит разделитель,
 * двойную кавычку, перенос строки или возврат каретки.
 * Внутренние двойные кавычки удваиваются.
 */
function escapeCsvField(value: unknown): string {
  const s = String(value ?? '');
  if (/[;"\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

/**
 * Разбирает одну строку CSV с учётом quoted-полей (двойные кавычки,
 * удвоенные кавычки внутри, разделитель «;»). Возвращает массив полей.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          cur += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        cur += ch;
        i += 1;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i += 1;
      } else if (ch === ';') {
        fields.push(cur);
        cur = '';
        i += 1;
      } else {
        cur += ch;
        i += 1;
      }
    }
  }
  fields.push(cur);
  return fields;
}

/**
 * Экспорт таблицы результатов в .csv с UTF-8 BOM.
 * Колонки: Method;Circles;Square;Cost;Time;BestX;BestY
 */
export function exportResultsToCsv(results: TableResults[]): void {
  const headers = ['Method', 'Circles', 'Square', 'Cost', 'Time', 'BestX', 'BestY'];
  const rows = results.map((r) => [
    r.Method,
    r.Circles,
    r.Square,
    r.Cost,
    r.Time,
    r.BestX,
    r.BestY,
  ]);
  const csv =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvField).join(';')).join('\n');
  downloadCsv(csv, 'Results.csv');
}

/**
 * Экспорт таблицы настроек радиусов в .csv с UTF-8 BOM.
 * Колонки: Number;Radius;Cost
 */
export function exportSettingsToCsv(settings: TableSettings[]): void {
  const headers = ['Number', 'Radius', 'Cost'];
  const rows = settings.map((s) => [s.Number, s.Radius, s.Cost]);
  const csv =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsvField).join(';')).join('\n');
  downloadCsv(csv, 'Settings.csv');
}

/**
 * Импорт настроек радиусов из .csv.
 * Ожидает заголовок: Number;Radius;Cost (разделитель точка с запятой).
 * Поддерживает UTF-8 BOM в начале файла.
 */
export function importSettingsFromCsv(file: File): Promise<TableSettings[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = ((e.target as FileReader).result as string).replace(/^\uFEFF/, '');
        const lines = text
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        if (lines.length < 2) {
          resolve([]);
          return;
        }
        const settings: TableSettings[] = [];
        // Пропускаем первую строку (заголовок)
        for (let i = 1; i < lines.length; i++) {
          const parts = parseCsvLine(lines[i]);
          if (parts.length >= 3) {
            const number = parseInt(parts[0].trim(), 10);
            const radius = parseInt(parts[1].trim(), 10);
            const cost = parseFloat(parts[2].trim());
            if (!isNaN(number) && !isNaN(radius) && !isNaN(cost)) {
              settings.push(new TableSettings(number, radius, cost));
            }
          }
        }
        resolve(settings);
      } catch (err) {
        reject(
          new Error(`Ошибка парсинга CSV: ${err instanceof Error ? err.message : String(err)}`),
        );
      }
    };
    reader.onerror = () => {
      reject(new Error(`Не удалось прочитать файл: ${file.name}`));
    };
    reader.readAsText(file);
  });
}
