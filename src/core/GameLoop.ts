import { GAME_CONFIG } from '../game/config';

export class GameLoop {
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;
  private debugSlowMo = false;

  // Dynamic smooth timeScale (for 2-stage spike slow-mo with 0.08s ramp in/out)
  private targetDynamicScale = 1.0;
  private currentDynamicScale = 1.0;

  // FPS telemetry
  private frameCount = 0;
  private fpsTimer = 0;
  public fps = 60;

  private readonly fixedDt = 1 / GAME_CONFIG.tickRate;
  private readonly onFixedUpdate: (simDt: number, realDt: number) => void;
  private readonly onRender: (alpha: number, realFrameDt: number, timeScale: number) => void;

  constructor(
    onFixedUpdate: (simDt: number, realDt: number) => void,
    onRender: (alpha: number, realFrameDt: number, timeScale: number) => void
  ) {
    this.onFixedUpdate = onFixedUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.accumulator = 0;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setSlowMo(enabled: boolean): void {
    this.debugSlowMo = enabled;
  }

  public isSlowMo(): boolean {
    return this.debugSlowMo;
  }

  public toggleSlowMo(): boolean {
    this.debugSlowMo = !this.debugSlowMo;
    return this.debugSlowMo;
  }

  public setDynamicTimeScale(target: number): void {
    this.targetDynamicScale = Math.max(0.05, Math.min(1.0, target));
  }

  public resetDynamicTimeScale(): void {
    this.targetDynamicScale = 1.0;
    this.currentDynamicScale = 1.0;
  }

  public getEffectiveTimeScale(): number {
    const dbg = this.debugSlowMo ? GAME_CONFIG.slowMoScale : 1.0;
    return this.currentDynamicScale * dbg;
  }

  private loop = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.1, Math.max(0, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    this.frameCount++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.frameCount / this.fpsTimer);
      this.frameCount = 0;
      this.fpsTimer = 0;
    }

    if (!this.paused) {
      // Smoothly ramp dynamic timeScale over spikeSlowMoTransition (~0.08s)
      const transitionSec = Math.max(0.01, GAME_CONFIG.touch.spike.spikeSlowMoTransition);
      const maxDelta = rawDt / transitionSec;
      const diff = this.targetDynamicScale - this.currentDynamicScale;
      if (Math.abs(diff) <= maxDelta) {
        this.currentDynamicScale = this.targetDynamicScale;
      } else {
        this.currentDynamicScale += Math.sign(diff) * maxDelta;
      }

      // Accumulate in real time (60 Hz input responsiveness even during 0.15x slow-mo!)
      // while scaling simulation physics dt by effectiveTimeScale.
      this.accumulator += rawDt;

      let steps = 0;
      while (this.accumulator >= this.fixedDt && steps < 5) {
        const effScale = this.getEffectiveTimeScale();
        this.onFixedUpdate(this.fixedDt * effScale, this.fixedDt);
        this.accumulator -= this.fixedDt;
        steps++;
      }
      if (steps >= 5) {
        this.accumulator = 0;
      }
    }

    const alpha = this.accumulator / this.fixedDt;
    this.onRender(alpha, rawDt, this.getEffectiveTimeScale());
  };
}
