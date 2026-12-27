/**
 * Настройка радиуса (перенесено из PlaneCover/TableSettings.cs 1-в-1).
 */
export class TableSettings {
  public Number: number;
  public Radius: number;
  public Cost: number;

  constructor(Number: number, Radius: number, Cost: number) {
    this.Number = Number;
    this.Radius = Radius;
    this.Cost = Cost;
  }
}

/**
 * Результат эксперимента (перенесено из PlaneCover/TableResults.cs 1-в-1).
 */
export class TableResults {
  public Method: string;
  public Circles: number;
  public Square: number;
  public Cost: number;
  public Time: string;
  public BestX: number;
  public BestY: number;
  public Uncovered: number;

  constructor(
    Method: string,
    Circles: number,
    Square: number,
    Cost: number,
    Time: string,
    BestX: number,
    BestY: number,
    Uncovered: number,
  ) {
    this.Method = Method;
    this.Circles = Circles;
    this.Square = Square;
    this.Cost = Cost;
    this.Time = Time;
    this.BestX = BestX;
    this.BestY = BestY;
    this.Uncovered = Uncovered;
  }
}
