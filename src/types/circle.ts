/**
 * Реплицирует C# Math.Round(double) с MidpointRounding.ToEven (банковское округление).
 * .5 округляется к ближайшему чётному числу. Учитывает погрешность Number.EPSILON
 * для двоичных дробей (например, 2.5 может храниться как 2.4999999999999996).
 */
export function mathRoundToEven(value: number): number {
  const truncated = Math.trunc(value);
  const fraction = value - truncated;
  const absFraction = Math.abs(fraction);
  if (Math.abs(absFraction - 0.5) < Number.EPSILON) {
    // Банковское округление: к ближайшему чётному
    if (truncated % 2 === 0) {
      return truncated === 0 ? 0 : truncated; // нормализуем -0 в 0
    }
    return truncated + Math.sign(fraction);
  }
  return Math.round(value);
}

/**
 * Класс круга (перенесено из PlaneCover/Circle.cs 1-в-1).
 * Представляет окружность с центром (X, Y), радиусом rad и стоимостью cost.
 */
export class Circle {
  public X: number;
  public Y: number;
  public rad: number;
  public cost: number;
  // Цвет круга (хранится как CSS-строка для удобства отрисовки)
  public color: string;

  constructor(x0: number, y0: number, rad: number, cost: number) {
    this.X = mathRoundToEven(x0);
    this.Y = mathRoundToEven(y0);
    this.rad = mathRoundToEven(rad);
    this.cost = mathRoundToEven(cost);
    this.color = 'rgba(0, 150, 0, 0.5)'; // Color.FromArgb(128, 0, 150, 0)
  }

  // Вышел ли центр круга из области
  public outsideArea(x0: number, y0: number, width: number, height: number): boolean {
    if (this.X < x0 || this.X > width || this.Y < y0 || this.Y > height) {
      return true;
    }
    return false;
  }

  // Входит ли центр круга в тёмный пиксель (препятствие)
  // pixels — плоский Uint8Array(width * height), 1 = разрешено, 0 = препятствие
  // Безопасная проверка границ: при X === width или Y === height (и при любом
  // выходе за пределы) не читаем за пределы pixels.length, а возвращаем
  // безопасное граничное значение (не препятствие).
  public insideObstaclePixels(pixels: Uint8Array, width: number, height: number): boolean {
    const x = Math.trunc(this.X);
    const y = Math.trunc(this.Y);
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return false;
    }
    const idx = y * width + x;
    return pixels[idx] !== 1;
  }

  // Входит ли центр круга в белый пиксель (разрешённую зону)
  // pixels — плоский Uint8Array(width * height), 1 = разрешено, 0 = препятствие
  // Безопасная проверка границ: при X === width или Y === height (и при любом
  // выходе за пределы) не читаем за пределы pixels.length, а возвращаем
  // безопасное граничное значение (не белая зона).
  public insideWhitePixels(pixels: Uint8Array, width: number, height: number): boolean {
    const x = Math.trunc(this.X);
    const y = Math.trunc(this.Y);
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return false;
    }
    const idx = y * width + x;
    return pixels[idx] === 1;
  }

  // Находится ли центр вставляемого круга в других кругах
  public insideCenterInCircles(grid: (Circle | null)[][]): boolean {
    let dist: number;
    let rad: number;
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        const other = grid[i][j];
        if (other !== null && other !== this) {
          dist = (other.X - this.X) * (other.X - this.X) + (other.Y - this.Y) * (other.Y - this.Y);
          rad = other.rad * other.rad;
          if (dist <= rad) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Количество вхождений центра круга в другие с погрешностью border
  public countCenterIntersects(grid: (Circle | null)[][], border: number): number {
    let count = 0;
    let dist: number;
    let rad: number;
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        const other = grid[i][j];
        if (other !== null && other !== this) {
          dist = (other.X - this.X) * (other.X - this.X) + (other.Y - this.Y) * (other.Y - this.Y);
          rad = (other.rad + border) * (other.rad + border);
          if (dist <= rad) {
            count++;
          }
        }
      }
    }
    return count;
  }

  // Количество пересечений круга с другими кругами
  public countIntersects(grid: (Circle | null)[][]): number {
    let count = 0;
    let dist: number;
    let rad: number;
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        const other = grid[i][j];
        if (other !== null && other !== this) {
          dist = (other.X - this.X) * (other.X - this.X) + (other.Y - this.Y) * (other.Y - this.Y);
          rad = (other.rad + this.rad) * (other.rad + this.rad);
          if (dist < rad) {
            count++;
          }
        }
      }
    }
    return count;
  }

  // Находится ли сам вставляемый круг в других кругах
  // coef = 1 - круги полностью не входят друг в друга
  public insideCircleInCircles(grid: (Circle | null)[], coef: number): boolean {
    let dist: number;
    let rad: number;
    for (let i = 0; i < grid.length; i++) {
      const other = grid[i];
      if (other !== null && other !== this) {
        dist = (other.X - this.X) * (other.X - this.X) + (other.Y - this.Y) * (other.Y - this.Y);
        rad = ((other.rad + this.rad) / coef) * ((other.rad + this.rad) / coef);
        if (dist <= rad) {
          return true;
        }
      }
    }
    return false;
  }

  // Количество точек пересечения окружностей
  public intersectPointsWithCircle(circle: Circle): number {
    const distanceSum =
      (circle.X - this.X) * (circle.X - this.X) + (circle.Y - this.Y) * (circle.Y - this.Y);
    const radiusSum = (circle.rad + this.rad) * (circle.rad + this.rad);
    if (distanceSum < radiusSum) {
      return 2;
    }
    if (distanceSum === radiusSum) {
      return 1;
    }
    return 0;
  }

  public clone(): Circle {
    const clone = new Circle(0, 0, 0, 0);
    clone.X = this.X;
    clone.Y = this.Y;
    clone.rad = this.rad;
    clone.cost = this.cost;
    clone.color = this.color;
    return clone;
  }
}
