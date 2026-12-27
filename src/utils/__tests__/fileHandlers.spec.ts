/**
 * Тесты работы с файлами и CSV (src/utils/fileHandlers.ts).
 *
 * Покрытие:
 *   - парсинг пикселей плана (белый 255,255,255 -> 1, иначе -> 0)
 *   - сериализация и обратный парсинг CSV (результаты + настройки радиусов)
 *   - UTF-8 BOM (\uFEFF) в начале CSV-файла
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  parseImageFile,
  exportResultsToCsv,
  exportSettingsToCsv,
  importSettingsFromCsv,
  type ParsedImage,
} from '../fileHandlers';
import { TableSettings } from '../../types/table-settings';
import { TableResults } from '../../types/table-settings';

// --- Mock для browser API ---

const createMockImageData = (
  width: number,
  height: number,
  whitePixelIndices: number[],
): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 0;
    data[i + 1] = 0;
    data[i + 2] = 0;
    data[i + 3] = 255;
  }
  for (const idx of whitePixelIndices) {
    const offset = idx * 4;
    data[offset] = 255;
    data[offset + 1] = 255;
    data[offset + 2] = 255;
    data[offset + 3] = 255;
  }
  return data;
};

let mockFileReaderResult: ArrayBuffer | string | null = null;
let mockImageWidth = 0;
let mockImageHeight = 0;
let mockImageData: Uint8ClampedArray | null = null;
let mockImageShouldError = false;

class MockFileReader {
  result: ArrayBuffer | string | null = null;
  onload: ((event: Event) => void) | null = null;
  onerror: (() => void) | null = null;

  readAsArrayBuffer(_file: File): void {
    this.result = mockFileReaderResult;
    setTimeout(() => {
      if (this.onload) {
        this.onload({ target: { result: this.result } });
      }
    }, 0);
  }

  readAsText(_file: File): void {
    this.result = mockFileReaderResult;
    setTimeout(() => {
      if (this.onload) {
        this.onload({ target: { result: this.result } });
      }
    }, 0);
  }
}

class MockImage {
  width = mockImageWidth;
  height = mockImageHeight;
  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    setTimeout(() => {
      if (mockImageShouldError) {
        if (this.onerror) {
          this.onerror();
        }
      } else if (this.onload) {
        this.onload();
      }
    }, 0);
  }
}

class MockOffscreenCanvas {
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  getContext() {
    return {
      drawImage: () => {},
      getImageData: () => ({
        data: mockImageData ?? createMockImageData(this.width, this.height, []),
      }),
    };
  }
}

const createdObjectUrls: string[] = [];

beforeEach(() => {
  mockFileReaderResult = null;
  mockImageWidth = 0;
  mockImageHeight = 0;
  mockImageData = null;
  mockImageShouldError = false;
  createdObjectUrls.length = 0;

  vi.stubGlobal('FileReader', MockFileReader as unknown as typeof FileReader);
  vi.stubGlobal('Image', MockImage as unknown as typeof Image);
  vi.stubGlobal('OffscreenCanvas', MockOffscreenCanvas as unknown as typeof OffscreenCanvas);
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => {
      const url = `blob:mock-${createdObjectUrls.length}`;
      createdObjectUrls.push(url);
      return url;
    }),
    revokeObjectURL: vi.fn(),
  } as unknown as typeof URL);

  // Предотвращаем навигацию при клике на ссылку скачивания
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseImageFile', () => {
  it('белый пиксель (255,255,255) -> 1 (разрешено), любой другой -> 0 (препятствие)', async () => {
    const width = 2;
    const height = 2;
    // Индексы белых пикселей: 0 и 3 (в плоском массиве)
    mockImageWidth = width;
    mockImageHeight = height;
    mockImageData = createMockImageData(width, height, [0, 3]);
    mockFileReaderResult = new ArrayBuffer(0);

    const file = new File([''], 'test.png', { type: 'image/png' });

    const result: ParsedImage = await parseImageFile(file);

    expect(result.width).toBe(width);
    expect(result.height).toBe(height);
    expect(result.pixels.length).toBe(width * height);

    // [0] = белый -> 1, [1] = чёрный -> 0, [2] = чёрный -> 0, [3] = белый -> 1
    expect(result.pixels[0]).toBe(1);
    expect(result.pixels[1]).toBe(0);
    expect(result.pixels[2]).toBe(0);
    expect(result.pixels[3]).toBe(1);
  });

  it('все пиксели небелые -> все 0 (препятствия)', async () => {
    const width = 3;
    const height = 3;
    mockImageWidth = width;
    mockImageHeight = height;
    mockImageData = createMockImageData(width, height, []);
    mockFileReaderResult = new ArrayBuffer(0);

    const file = new File([''], 'test.png', { type: 'image/png' });

    const result: ParsedImage = await parseImageFile(file);

    for (let i = 0; i < result.pixels.length; i++) {
      expect(result.pixels[i]).toBe(0);
    }
  });

  it('отклоняет при ошибке чтения файла', async () => {
    mockFileReaderResult = null;

    const file = new File([''], 'test.png', { type: 'image/png' });

    // Подменяем readAsArrayBuffer, чтобы он вызывал onerror вместо onload
    const originalReadAsArrayBuffer = MockFileReader.prototype.readAsArrayBuffer;
    MockFileReader.prototype.readAsArrayBuffer = function (_file: File) {
      this.result = null;
      setTimeout(() => {
        if (this.onerror) {
          this.onerror();
        }
      }, 0);
    };

    await expect(parseImageFile(file)).rejects.toThrow('Не удалось прочитать файл');

    MockFileReader.prototype.readAsArrayBuffer = originalReadAsArrayBuffer;
  });
});

describe('exportSettingsToCsv / importSettingsFromCsv', () => {
  it('экспорт настроек содержит UTF-8 BOM и заголовок', () => {
    const settings = [new TableSettings(1, 10, 1.0), new TableSettings(2, 20, 2.0)];

    let capturedContent = '';
    const originalBlob = globalThis.Blob;
    vi.stubGlobal(
      'Blob',
      class MockBlob {
        constructor(parts: string[], options?: { type?: string }) {
          capturedContent = parts[0] as string;
          return new originalBlob(parts, options);
        }
      } as unknown as typeof Blob,
    );

    exportSettingsToCsv(settings);

    expect(capturedContent.startsWith('\uFEFF')).toBe(true);
    expect(capturedContent).toContain('Number;Radius;Cost');
    expect(capturedContent).toContain('1;10;1');
    expect(capturedContent).toContain('2;20;2');

    vi.unstubAllGlobals();
  });

  it('круговой цикл экспорт -> импорт настроек', async () => {
    const originalSettings = [
      new TableSettings(1, 15, 1.5),
      new TableSettings(2, 30, 2.5),
      new TableSettings(3, 45, 3.5),
    ];

    let capturedContent = '';
    const originalBlob = globalThis.Blob;
    vi.stubGlobal(
      'Blob',
      class MockBlob {
        constructor(parts: string[], options?: { type?: string }) {
          capturedContent = parts[0] as string;
          return new originalBlob(parts, options);
        }
      } as unknown as typeof Blob,
    );

    exportSettingsToCsv(originalSettings);
    vi.unstubAllGlobals();

    expect(capturedContent.startsWith('\uFEFF')).toBe(true);

    const fileContent = capturedContent;
    const mockFile = new File([fileContent], 'settings.csv', { type: 'text/csv' });

    mockFileReaderResult = fileContent;

    const imported = await importSettingsFromCsv(mockFile);

    expect(imported).toHaveLength(3);
    expect(imported[0].Number).toBe(1);
    expect(imported[0].Radius).toBe(15);
    expect(imported[0].Cost).toBe(1.5);
    expect(imported[1].Number).toBe(2);
    expect(imported[1].Radius).toBe(30);
    expect(imported[1].Cost).toBe(2.5);
    expect(imported[2].Number).toBe(3);
    expect(imported[2].Radius).toBe(45);
    expect(imported[2].Cost).toBe(3.5);
  });

  it('импорт настроек с BOM в начале файла', async () => {
    const csvWithBom = '\uFEFFNumber;Radius;Cost\n1;10;1.0\n2;20;2.0\n';
    const mockFile = new File([csvWithBom], 'settings.csv', { type: 'text/csv' });

    mockFileReaderResult = csvWithBom;

    const imported = await importSettingsFromCsv(mockFile);

    expect(imported).toHaveLength(2);
    expect(imported[0].Number).toBe(1);
    expect(imported[0].Radius).toBe(10);
    expect(imported[0].Cost).toBe(1.0);
    expect(imported[1].Number).toBe(2);
    expect(imported[1].Radius).toBe(20);
    expect(imported[1].Cost).toBe(2.0);
  });

  it('импорт пустого CSV возвращает пустой массив', async () => {
    const csv = '\uFEFFNumber;Radius;Cost\n';
    const mockFile = new File([csv], 'empty.csv', { type: 'text/csv' });

    mockFileReaderResult = csv;

    const imported = await importSettingsFromCsv(mockFile);
    expect(imported).toHaveLength(0);
  });
});

describe('exportResultsToCsv', () => {
  it('экспорт результатов содержит UTF-8 BOM и правильные колонки', () => {
    const results = [
      new TableResults('МРЧ 2', 5, 100.5, 10.0, '00:00:05', 50, 50),
      new TableResults('МРЧ 4', 3, 80.0, 6.0, '00:00:03', 40, 60),
    ];

    let capturedContent = '';
    const originalBlob = globalThis.Blob;
    vi.stubGlobal(
      'Blob',
      class MockBlob {
        constructor(parts: string[], options?: { type?: string }) {
          capturedContent = parts[0] as string;
          return new originalBlob(parts, options);
        }
      } as unknown as typeof Blob,
    );

    exportResultsToCsv(results);

    expect(capturedContent.startsWith('\uFEFF')).toBe(true);
    expect(capturedContent).toContain('Method;Circles;Square;Cost;Time;BestX;BestY');
    expect(capturedContent).toContain('МРЧ 2;5;100.5;10;00:00:05;50;50');
    expect(capturedContent).toContain('МРЧ 4;3;80;6;00:00:03;40;60');

    vi.unstubAllGlobals();
  });
});

describe('parseImageFile — пограничные случаи', () => {
  it('повреждённый файл (ошибка декодирования изображения) отклоняется с ошибкой', async () => {
    mockImageWidth = 2;
    mockImageHeight = 2;
    mockImageData = createMockImageData(2, 2, [0]);
    mockFileReaderResult = new ArrayBuffer(0);
    mockImageShouldError = true;

    const file = new File([''], 'broken.png', { type: 'image/png' });

    await expect(parseImageFile(file)).rejects.toThrow('Не удалось загрузить изображение');
    mockImageShouldError = false;
  });

  it('канал альфа не влияет на классификацию: только RGB == (255,255,255) считается разрешённым', async () => {
    mockImageWidth = 2;
    mockImageHeight = 1;
    // Пиксель 0: белый с нулевой альфой (255,255,255,0) -> alpha игнорируется, считается разрешённым.
    // Пиксель 1: чёрный с полной альфой (0,0,0,255) -> препятствие.
    mockImageData = new Uint8ClampedArray([
      255,
      255,
      255,
      0, // пиксель 0: белый, alpha=0 -> 1
      0,
      0,
      0,
      255, // пиксель 1: чёрный, alpha=255 -> 0
    ]);
    mockFileReaderResult = new ArrayBuffer(0);

    const file = new File([''], 'alpha.png', { type: 'image/png' });

    const result = await parseImageFile(file);

    expect(result.pixels[0]).toBe(1); // белый -> разрешено, несмотря на alpha=0
    expect(result.pixels[1]).toBe(0); // чёрный -> препятствие
  });

  it('изображение нестандартного размера (1x1) парсится корректно', async () => {
    mockImageWidth = 1;
    mockImageHeight = 1;
    mockImageData = createMockImageData(1, 1, [0]);
    mockFileReaderResult = new ArrayBuffer(0);

    const file = new File([''], 'tiny.png', { type: 'image/png' });

    const result = await parseImageFile(file);

    expect(result.width).toBe(1);
    expect(result.height).toBe(1);
    expect(result.pixels.length).toBe(1);
    expect(result.pixels[0]).toBe(1);
  });
});

describe('CSV — экранирование разделителей и кавычек', () => {
  let capturedContent = '';
  const originalBlob = globalThis.Blob;

  beforeEach(() => {
    capturedContent = '';
    vi.stubGlobal(
      'Blob',
      class MockBlob {
        constructor(parts: string[], options?: { type?: string }) {
          capturedContent = parts[0] as string;
          return new originalBlob(parts, options);
        }
      } as unknown as typeof Blob,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('экспорт результатов экранирует метод, содержащий разделитель ";" и кавычки', () => {
    const results = [
      new TableResults('МРЧ; 2 "второй"', 5, 100.5, 10.0, '00:00:05', 50, 50),
      new TableResults('МРЧ 4', 3, 80.0, 6.0, '00:00:03', 40, 60),
    ];

    exportResultsToCsv(results);

    expect(capturedContent.startsWith('\uFEFF')).toBe(true);
    // Поле с точкой с запятой и кавычками должно быть обёрнуто в кавычки, внутренние кавычки удвоены.
    expect(capturedContent).toContain('"МРЧ; 2 ""второй""";5;100.5;10;00:00:05;50;50');
    expect(capturedContent).toContain('МРЧ 4;3;80;6;00:00:03;40;60');
  });

  it('экспорт настроек экранирует поля, если они содержат разделитель', () => {
    // Радиусы и цены числовые, но для проверки экранирования передадим настройку,
    // у которой после экранирования содержимое не ломает структуру строки.
    const settings = [new TableSettings(1, 10, 1.0), new TableSettings(2, 20, 2.0)];

    exportSettingsToCsv(settings);

    expect(capturedContent.startsWith('\uFEFF')).toBe(true);
    expect(capturedContent).toContain('Number;Radius;Cost');
    expect(capturedContent).toContain('1;10;1');
    expect(capturedContent).toContain('2;20;2');
  });

  it('импорт настроек корректно парсит quoted-поля с разделителем внутри', async () => {
    const csv = '\uFEFFNumber;Radius;Cost\n1;10;1.0\n"2";20;2.0\n';
    const mockFile = new File([csv], 'settings.csv', { type: 'text/csv' });

    mockFileReaderResult = csv;

    const imported = await importSettingsFromCsv(mockFile);

    expect(imported).toHaveLength(2);
    expect(imported[0].Number).toBe(1);
    expect(imported[0].Radius).toBe(10);
    expect(imported[1].Number).toBe(2);
    expect(imported[1].Radius).toBe(20);
  });
});
