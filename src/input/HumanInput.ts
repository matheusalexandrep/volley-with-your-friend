import type { PlayerInput } from '../game/types';
import { clamp } from '../sim/math';

export interface LiveAimState {
  aimX: number;
  aimDepth: number;
  cursorWorldX: number;
  cursorWorldZ: number;
}

export type AimProjector = (
  ndcX: number,
  ndcY: number,
  sensitivity: number
) => {
  aimX: number;
  aimDepth: number;
  setTargetX: number;
  setTargetZ: number;
  cursorWorldX: number;
  cursorWorldZ: number;
};

/**
 * Translates browser keyboard + mouse events into the pure `PlayerInput` structure.
 * Uses edge latches so brief taps between 60 Hz simulation ticks are never missed.
 */
export class HumanInput {
  private keys = new Set<string>();
  private mousePrimaryDown = false;
  private mouseSecondaryDown = false;
  private primaryLatch = false;
  private secondaryLatch = false;
  private jumpLatch = false;
  private diveLatch = false;

  private ndcX = 0; // -1..+1 relative to canvas viewport
  private ndcY = 0; // -1..+1 (up = +1, down = -1)
  private lastAim: LiveAimState = { aimX: 0, aimDepth: 0.35, cursorWorldX: 0, cursorWorldZ: -5 };
  private sensitivity = 1.0;
  private enabled = false;
  private aimProjector: AimProjector | null = null;

  private readonly targetEl: HTMLElement;

  constructor(targetEl: HTMLElement) {
    this.targetEl = targetEl;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.targetEl.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.targetEl.addEventListener('contextmenu', this.onContextMenu);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.resetStates();
    }
  }

  public setSensitivity(sensitivity: number): void {
    this.sensitivity = clamp(sensitivity, 0.3, 2.0);
  }

  public setAimProjector(projector: AimProjector | null): void {
    this.aimProjector = projector;
  }

  /** Returns live mouse aim & exact world sand position (0ms latency for HUD/reticle preview) */
  public getLiveAim(): LiveAimState {
    if (!this.enabled) return this.lastAim;
    if (this.aimProjector) {
      const p = this.aimProjector(this.ndcX, this.ndcY, this.sensitivity);
      this.lastAim = {
        aimX: p.aimX,
        aimDepth: p.aimDepth,
        cursorWorldX: p.cursorWorldX,
        cursorWorldZ: p.cursorWorldZ,
      };
      return this.lastAim;
    }
    const aimX = clamp(this.ndcX * 2.4 * this.sensitivity, -1, 1);
    const aimDepth = clamp(this.ndcY * 2.2 * this.sensitivity, -1, 1);
    this.lastAim = {
      aimX,
      aimDepth,
      cursorWorldX: aimX * 4.5,
      cursorWorldZ: -aimDepth * 6.0,
    };
    return this.lastAim;
  }

  public resetStates(): void {
    this.keys.clear();
    this.mousePrimaryDown = false;
    this.mouseSecondaryDown = false;
    this.primaryLatch = false;
    this.secondaryLatch = false;
    this.jumpLatch = false;
    this.diveLatch = false;
  }

  public sample(): PlayerInput {
    if (!this.enabled) {
      return {
        moveX: 0,
        moveZ: 0,
        jump: false,
        dive: false,
        primaryAction: false,
        primaryHeld: false,
        secondaryAction: false,
        secondaryHeld: false,
        aimX: 0,
        aimDepth: 0.35,
        setTargetX: 0,
        setTargetZ: 0.12,
      };
    }

    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const primaryHeld = this.mousePrimaryDown || this.keys.has('KeyJ');
    const secondaryHeld = this.mouseSecondaryDown || this.keys.has('KeyK');
    const jumpHeld = this.keys.has('Space');

    const projected = this.aimProjector
      ? this.aimProjector(this.ndcX, this.ndcY, this.sensitivity)
      : {
          aimX: clamp(this.ndcX * 2.4 * this.sensitivity, -1, 1),
          aimDepth: clamp(this.ndcY * 2.2 * this.sensitivity, -1, 1),
          setTargetX: clamp(this.ndcX * 2.0 * this.sensitivity, -1, 1),
          setTargetZ: clamp((1 - this.ndcY) * 0.5, 0, 1),
          cursorWorldX: clamp(this.ndcX * 2.4 * this.sensitivity, -1, 1) * 4.5,
          cursorWorldZ: -clamp(this.ndcY * 2.2 * this.sensitivity, -1, 1) * 6.0,
        };

    this.lastAim = {
      aimX: projected.aimX,
      aimDepth: projected.aimDepth,
      cursorWorldX: projected.cursorWorldX,
      cursorWorldZ: projected.cursorWorldZ,
    };

    const input: PlayerInput = {
      moveX,
      moveZ,
      jump: jumpHeld || this.jumpLatch,
      dive: this.diveLatch,
      primaryAction: this.primaryLatch,
      primaryHeld,
      secondaryAction: this.secondaryLatch,
      secondaryHeld,
      aimX: projected.aimX,
      aimDepth: projected.aimDepth,
      setTargetX: projected.setTargetX,
      setTargetZ: projected.setTargetZ,
    };

    // Consume one-shot latches
    this.primaryLatch = false;
    this.secondaryLatch = false;
    this.jumpLatch = false;
    this.diveLatch = false;

    return input;
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.targetEl.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.targetEl.removeEventListener('contextmenu', this.onContextMenu);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    // Ignore typing if an input field is focused
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const alreadyDown = this.keys.has(e.code);
    this.keys.add(e.code);

    if (!alreadyDown) {
      if (e.code === 'KeyJ') this.primaryLatch = true;
      if (e.code === 'KeyK') this.secondaryLatch = true;
      if (e.code === 'Space') this.jumpLatch = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.diveLatch = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.resetStates();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 0) {
      this.mousePrimaryDown = true;
      this.primaryLatch = true;
    } else if (e.button === 2) {
      this.mouseSecondaryDown = true;
      this.secondaryLatch = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mousePrimaryDown = false;
    } else if (e.button === 2) {
      this.mouseSecondaryDown = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled) return;
    const rect = this.targetEl.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    // Exact WebGL NDC coordinates: center = (0, 0), top = +1, right = +1
    this.ndcX = clamp(((e.clientX - rect.left) / w) * 2 - 1, -1, 1);
    this.ndcY = clamp(1 - ((e.clientY - rect.top) / h) * 2, -1, 1);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.enabled) {
      e.preventDefault();
    }
  };
}
