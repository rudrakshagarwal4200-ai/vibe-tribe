export const graphicsModes = {
  auto: 'Adaptive · up to 4K',
  native: 'Native · up to 4K',
  high: 'Cinematic · native with soft shadows',
  low: 'Performance · up to 1080p',
} as const;
export type GraphicsMode = keyof typeof graphicsModes;
export const graphicsMode = (value: unknown): GraphicsMode =>
  typeof value === 'string' && Object.hasOwn(graphicsModes, value) ? value as GraphicsMode : 'auto';

/** CSS pixels and HUD layout are independent of the WebGL drawing buffer. */
export function renderCeiling(mode: GraphicsMode, w: number, h: number, dpr: number, gpuLimit = 16384): number {
  const width = Math.max(1, w), height = Math.max(1, h);
  const long = Math.max(width, height), short = Math.min(width, height);
  const ultra = mode !== 'low';
  return Math.min(Math.max(0.5, dpr || 1), (ultra ? 3840 : 1920) / long,
    (ultra ? 2160 : 1080) / short, gpuLimit / long);
}

// Resolution changes reallocate the drawing buffer. Use time windows, hysteresis and a
// cooldown instead of chasing individual expensive frames or a backgrounded browser.
export class RenderBudget {
  private elapsed = 0;
  private frames = 0;
  private slow = 0;
  private fast = 0;
  private wait = 1;
  private scale = 1;
  private ceiling = 1;
  private floor = 0.5;
  private config = '';
  private mode: GraphicsMode = 'auto';

  get ratio(): number { return this.ceiling * this.scale; }
  get detailedScene(): boolean { return this.mode === 'high' || this.mode === 'auto' && this.scale >= 0.78; }
  configure(mode: GraphicsMode, width: number, height: number, dpr: number, gpuLimit?: number): void {
    const key = [mode, width, height, dpr, gpuLimit].join(':');
    if (key === this.config) return;
    this.config = key;
    this.mode = mode;
    this.ceiling = renderCeiling(mode, width, height, dpr, gpuLimit);
    // Stop lowering resolution near 960 wide, including on high-density mobile screens.
    this.floor = Math.min(1, 960 / Math.max(1, Math.max(width, height) * this.ceiling));
    this.scale = mode === 'auto' ? Math.max(this.floor,
      Math.min(1, Math.sqrt((2560 * 1440) / (Math.max(1, width * height) * this.ceiling ** 2)))) : 1;
    this.resetSamples();
  }
  resetSamples(): void {
    this.elapsed = this.frames = this.slow = this.fast = 0;
    this.wait = 1;
  }
  sample(seconds: number): boolean {
    if (this.mode !== 'auto' || seconds <= 0) return false;
    if (!Number.isFinite(seconds)) { this.resetSamples(); return false; }
    // A single missed frame should not trigger a resize. A GPU repeatedly
    // taking over a second to draw still needs to be able to reach the floor.
    seconds = Math.min(seconds, 0.25);
    if (this.wait > 0) { this.wait -= seconds; return false; }
    this.elapsed += seconds;
    this.frames++;
    if (this.elapsed < 0.8) return false;
    const mean = this.elapsed / this.frames;
    this.slow = mean > 1 / 48 ? this.slow + 1 : 0;
    // 60 Hz displays report ~16.7 ms even with spare GPU time. Probe upwards slowly.
    this.fast = mean < 1 / 56 ? this.fast + 1 : 0;
    this.elapsed = this.frames = 0;
    const candidate = this.slow >= 2 ? Math.max(this.floor, this.scale * (mean > 0.039 ? 0.78 : 0.89)) :
      this.fast >= 6 ? Math.min(1, this.scale + 0.075) : this.scale;
    // Decimal upward steps can end just below 1; canvas sizes are rounded down to whole pixels.
    const next = candidate > 1 - 1e-9 ? 1 : candidate;
    if (Math.abs(next - this.scale) < 0.001) return false;
    this.scale = next;
    this.slow = this.fast = 0;
    this.wait = 1.6;
    return true;
  }
}
