const delays = [500, 1_250, 2_500, 5_000, 10_000, 18_000, 20_000];

/** Keep one pending retry for an established session; a visible tab with a restored link can wake it. */
export class SessionRetry {
  private step = 0;
  private timer?: number;
  private pending?: () => void;

  constructor(private later: (run: () => void, ms: number) => number, private cancel: (id: number) => void) {}

  schedule(connect: () => void): void {
    this.clear();
    const delay = delays[this.step];
    this.step = Math.min(this.step + 1, delays.length - 1);
    const run = () => {
      if (this.pending !== run) return;
      this.clear();
      connect();
    };
    this.pending = run;
    this.timer = this.later(run, delay);
  }

  wake(): void { this.pending?.(); }

  reset(): void {
    this.clear();
    this.step = 0;
  }

  private clear(): void {
    if (this.timer !== undefined) this.cancel(this.timer);
    this.timer = undefined;
    this.pending = undefined;
  }
}
