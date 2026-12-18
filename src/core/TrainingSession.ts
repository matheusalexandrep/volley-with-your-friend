import type {
  MatchState,
  PlayerInput,
  SimEvent,
  TeamId,
  TrainingActivity,
  TrainingConfig,
  TrainingStatusInfo,
} from '../game/types';
import { TrainingSim } from '../sim/TrainingSim';
import type { GameSession, NetDebugStats } from './GameSession';

/**
 * Independent Training Mode session wrapping TrainingSim behind the common GameSession contract.
 */
export class TrainingSession implements GameSession {
  public readonly mode = 'training' as const;
  public readonly localPlayerId = 'A-0';
  private readonly sim: TrainingSim;

  constructor(playerName: string, initialActivity: TrainingActivity = 'serve') {
    this.sim = new TrainingSim(playerName, initialActivity);
  }

  public getLocalTeam(): TeamId {
    return 'A';
  }

  public setSpikeSlowMoEnabled(enabled: boolean): void {
    this.sim.spikeSlowMoEnabled = enabled;
  }

  public getConfig(): TrainingConfig {
    return this.sim.getConfig();
  }

  public getStatus(): TrainingStatusInfo {
    return this.sim.getStatus();
  }

  public setActivity(activity: TrainingActivity): SimEvent[] {
    return this.sim.setActivity(activity);
  }

  public updateConfig(partial: Partial<TrainingConfig>, restartNow = false): SimEvent[] {
    return this.sim.updateConfig(partial, restartNow);
  }

  public restartServe(): SimEvent[] {
    return this.sim.restartServe();
  }

  public restartDrill(): SimEvent[] {
    return this.sim.restartDrill();
  }

  public enterFreeMove(): SimEvent[] {
    return this.sim.enterFreeMove();
  }

  public resetTraining(): SimEvent[] {
    return this.sim.resetTraining();
  }

  public toggleHoldBall(): SimEvent[] {
    return this.sim.toggleHoldBall();
  }

  public launchConfiguredToss(): SimEvent[] {
    return this.sim.launchConfiguredToss();
  }

  public step(simDt: number, humanInput: PlayerInput, realDt = simDt): SimEvent[] {
    return this.sim.step(humanInput, simDt, realDt);
  }

  public getRenderState(): MatchState {
    return this.sim.state;
  }

  public getNetDebugStats(): NetDebugStats | null {
    return null;
  }

  public restartRally(): SimEvent[] {
    return this.sim.restartDrill();
  }

  public dispose(): void {
    // Nothing to release
  }
}
