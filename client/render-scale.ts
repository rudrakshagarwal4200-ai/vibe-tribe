// Only the WebGL scene changes resolution. The map, signs in the HUD and forms use
// their normal CSS/device resolution. Keep frame pacing out of the game simulation.
const LOW_SCALES = [1, 0.85, 0.72, 0.62] as const;

export class DistrictRenderScale {
  private level = 0;
  private elapsed = 0;
  private samples = 0;
  private slow = 0;
  private fast = 0;
  private headroom = 0;
  private probeMs = 0;
  private hold = 0;
  private quality: 'low' | 'high' = 'low';

  setQuality(quality: 'low' | 'high') {
    if (quality !== this.quality) {
      this.quality = quality;
      this.level = 0;
      this.hold = 0;
      this.pause();
    }
  }

  pixelRatio(dpr: number) {
    return this.quality === 'high' ? Math.min(dpr, 1.6) : Math.min(dpr, 1) * LOW_SCALES[this.level];
  }

  pause() {
    this.elapsed = this.samples = this.slow = this.fast = this.headroom = this.probeMs = 0;
  }

  /** Return true only when a new drawing buffer size is needed. */
  sample(ms: number): boolean {
    if (this.quality !== 'low' || !Number.isFinite(ms) || ms <= 0 || ms > 350) {
      this.pause();
      return false;
    }
    this.elapsed += ms;
    this.hold = Math.max(0, this.hold - ms);
    this.samples++;
    if (ms > 23) this.slow++;
    if (ms <= 17.6) this.fast++;
    if (this.elapsed < 1500 || this.samples < 8) return false;
    const previous = this.level;
    const mean = this.elapsed / this.samples;
    if (this.probeMs) {
      // A CPU bottleneck or low display cadence won't improve at a lower resolution.
      // Restore the sharper image if the smaller buffer didn't buy any frame time.
      if (mean > this.probeMs * 0.92) {
        this.level--;
        this.hold = 20000;
      }
      this.probeMs = 0;
      this.headroom = 0;
    } else if (this.slow > this.samples * 0.55) {
      if (this.hold === 0 && this.level < LOW_SCALES.length - 1) {
        this.level++;
        this.probeMs = mean;
      }
      this.headroom = 0;
    } else {
      this.headroom = this.fast >= this.samples * 0.90 ? this.headroom + this.elapsed : 0;
      if (this.headroom >= 12000) {
        this.level = Math.max(0, this.level - 1);
        this.headroom = 0;
      }
    }
    this.elapsed = this.samples = this.slow = this.fast = 0;
    return previous !== this.level;
  }
}
