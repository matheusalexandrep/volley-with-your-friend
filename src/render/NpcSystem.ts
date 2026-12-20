import { GAME_CONFIG } from '../game/config';
import type { GraphicsQuality, TeamId, Vec3 } from '../game/types';
import type { CrowdMatchEvent, MatchEventBus } from './MatchEventBus';

// ---------------------------------------------------------------------------
// Shared Pose & Data Contracts (Pure TS — zero Three.js dependency, 100% testable!)
// ---------------------------------------------------------------------------

export type NpcPropKind = 'none' | 'phone' | 'drink';

export type WalkerState =
  | 'walk'
  | 'watch_court'
  | 'phone'
  | 'chat'
  | 'drink'
  | 'sit_bench'
  | 'point_game';

export type SpectatorIdleVariant =
  | 'relaxed'
  | 'crossed_arms'
  | 'chin_rest'
  | 'chat_neighbor'
  | 'adjust_cap'
  | 'drink'
  | 'phone'
  | 'shift_weight';

export type SpectatorReactionKind =
  | 'none'
  | 'serve_expectation'
  | 'rally_tension'
  | 'wow_play'
  | 'cheer_jump'
  | 'cheer_clap'
  | 'cheer_arms_wave'
  | 'cheer_hug_neighbor'
  | 'cheer_fist_pump'
  | 'disappointed_facepalm'
  | 'disappointed_headshake'
  | 'disappointed_complain'
  | 'standing_ovation'
  | 'mexican_wave'
  | 'rhythmic_clap';

export type NpcLodTier = 0 | 1 | 2;

export interface NpcPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Torso pivot local Euler angles */
  torsoX: number;
  torsoY: number;
  torsoZ: number;
  /** Head pivot local Euler angles */
  headX: number;
  headY: number;
  /** Left arm (local -X / anatomical right) & Right arm (local +X / anatomical left) */
  leftArmX: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmZ: number;
  /** Articulated hips & knees for walking, crouching & sitting on benches/chairs */
  leftLegX: number;
  leftKneeX: number;
  rightLegX: number;
  rightKneeX: number;
  /** Active handheld prop (pooled mesh toggle — zero allocations!) */
  activeProp: NpcPropKind;
  /** Current computed LOD tier */
  lod: NpcLodTier;
}

export interface NpcFrameInput {
  timeSec: number;
  ballPos: Vec3;
  ballInPlay: boolean;
  playerPositions: Vec3[];
  cameraPos: Vec3;
  cameraForward: Vec3;
}

export interface WaypointNode {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
  poi?: 'watch_court' | 'kiosk' | 'bench' | 'stroll';
  lookYaw?: number;
  benchSeatOffset?: { x: number; y: number; z: number; yaw: number };
}

export interface StaticObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface SpectatorPlacement {
  id: number;
  x: number;
  y: number;
  z: number;
  baseYaw: number;
  favoriteTeam: TeamId;
  seated: boolean;
  /** Optional neighbor index for chatting & celebratory hugs */
  neighborIndex: number;
  /** Order along the sideline for smooth sweeping Mexican Waves ("Ola") */
  waveOrder: number;
  seed: number;
  /** Side of court: -1 west (promenade sand/benches), +1 east (ocean sand/chairs) */
  side: -1 | 1;
}

// ---------------------------------------------------------------------------
// Deterministic Hash & Math Helpers
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function shortestAngleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function createEmptyPose(x: number, y: number, z: number, yaw: number): NpcPose {
  return {
    x,
    y,
    z,
    yaw,
    torsoX: 0,
    torsoY: 0,
    torsoZ: 0,
    headX: 0,
    headY: 0,
    leftArmX: -0.08,
    leftArmZ: -0.1,
    rightArmX: -0.08,
    rightArmZ: 0.1,
    leftLegX: 0,
    leftKneeX: 0.06,
    rightLegX: 0,
    rightKneeX: 0.06,
    activeProp: 'none',
    lod: 0,
  };
}

function blendPose(cur: NpcPose, tgt: NpcPose, alpha: number): void {
  cur.torsoX += (tgt.torsoX - cur.torsoX) * alpha;
  cur.torsoY += (tgt.torsoY - cur.torsoY) * alpha;
  cur.torsoZ += (tgt.torsoZ - cur.torsoZ) * alpha;
  cur.headX += (tgt.headX - cur.headX) * alpha;
  cur.headY += (tgt.headY - cur.headY) * alpha;
  cur.leftArmX += (tgt.leftArmX - cur.leftArmX) * alpha;
  cur.leftArmZ += (tgt.leftArmZ - cur.leftArmZ) * alpha;
  cur.rightArmX += (tgt.rightArmX - cur.rightArmX) * alpha;
  cur.rightArmZ += (tgt.rightArmZ - cur.rightArmZ) * alpha;
  cur.leftLegX += (tgt.leftLegX - cur.leftLegX) * alpha;
  cur.leftKneeX += (tgt.leftKneeX - cur.leftKneeX) * alpha;
  cur.rightLegX += (tgt.rightLegX - cur.rightLegX) * alpha;
  cur.rightKneeX += (tgt.rightKneeX - cur.rightKneeX) * alpha;
}

/** Computes 3-tier LOD from camera distance & view-frustum dot product */
export function computeNpcLod(
  x: number,
  z: number,
  cameraPos: Vec3,
  cameraForward: Vec3
): NpcLodTier {
  const dx = x - cameraPos.x;
  const dz = z - cameraPos.z;
  const distSq = dx * dx + dz * dz;
  const cfg = GAME_CONFIG.npc;

  if (distSq > cfg.lodMidDist * cfg.lodMidDist) return 2;

  const dist = Math.sqrt(distSq);
  if (dist > 6.0) {
    const dot = (dx * cameraForward.x + dz * cameraForward.z) / dist;
    // Behind the camera -> drop immediately to ultra-cheap LOD 2
    if (dot < -0.22) return 2;
  }

  return dist <= cfg.lodNearDist ? 0 : 1;
}

// ---------------------------------------------------------------------------
// Default Parallel Beach Promenade & Outer-Sand Waypoint Graph + Obstacles
// World coords: Calçadão runs along Z at x ∈ [-16.6, -12.0], y = 0.20;
// Quiosques sit at (-10.1, ±24); Court spans x ∈ [-4.5,+4.5], z ∈ [-9,+9].
// ---------------------------------------------------------------------------

export function buildBeachWaypointGraph(): {
  nodes: WaypointNode[];
  obstacles: StaticObstacle[];
} {
  const nodes: WaypointNode[] = [
    // Inner beach-side Calçadão lane (x = -13.1, y = 0.20)
    { id: 0, x: -13.1, y: 0.2, z: -46, neighbors: [1, 10], poi: 'stroll' },
    { id: 1, x: -13.1, y: 0.2, z: -33, neighbors: [0, 2, 11], poi: 'stroll' },
    { id: 2, x: -12.9, y: 0.2, z: -23.5, neighbors: [1, 3, 12, 20], poi: 'kiosk', lookYaw: Math.PI / 2 },
    { id: 3, x: -12.8, y: 0.2, z: -15.5, neighbors: [2, 4, 13, 21], poi: 'bench', lookYaw: Math.PI / 2, benchSeatOffset: { x: -12.25, y: 0.2, z: -15.5, yaw: Math.PI / 2 } },
    { id: 4, x: -12.6, y: 0.2, z: -7.2, neighbors: [3, 5, 14], poi: 'watch_court', lookYaw: Math.PI * 0.42 },
    { id: 5, x: -12.6, y: 0.2, z: 0.0, neighbors: [4, 6, 15], poi: 'watch_court', lookYaw: Math.PI / 2 },
    { id: 6, x: -12.6, y: 0.2, z: 7.2, neighbors: [5, 7, 16], poi: 'watch_court', lookYaw: Math.PI * 0.58 },
    { id: 7, x: -12.8, y: 0.2, z: 15.5, neighbors: [6, 8, 17, 22], poi: 'bench', lookYaw: Math.PI / 2, benchSeatOffset: { x: -12.25, y: 0.2, z: 15.5, yaw: Math.PI / 2 } },
    { id: 8, x: -12.9, y: 0.2, z: 24.5, neighbors: [7, 9, 18, 23], poi: 'kiosk', lookYaw: Math.PI / 2 },
    { id: 9, x: -13.1, y: 0.2, z: 36, neighbors: [8, 19], poi: 'stroll' },

    // Outer street-side Calçadão lane (x = -15.4, y = 0.20)
    { id: 10, x: -15.4, y: 0.2, z: -46, neighbors: [0, 11], poi: 'stroll' },
    { id: 11, x: -15.4, y: 0.2, z: -33, neighbors: [10, 12, 1], poi: 'stroll' },
    { id: 12, x: -15.4, y: 0.2, z: -23.5, neighbors: [11, 13, 2], poi: 'stroll' },
    { id: 13, x: -15.4, y: 0.2, z: -15.5, neighbors: [12, 14, 3], poi: 'stroll' },
    { id: 14, x: -15.4, y: 0.2, z: -7.2, neighbors: [13, 15, 4], poi: 'stroll' },
    { id: 15, x: -15.4, y: 0.2, z: 0.0, neighbors: [14, 16, 5], poi: 'stroll' },
    { id: 16, x: -15.4, y: 0.2, z: 7.2, neighbors: [15, 17, 6], poi: 'stroll' },
    { id: 17, x: -15.4, y: 0.2, z: 15.5, neighbors: [16, 18, 7], poi: 'stroll' },
    { id: 18, x: -15.4, y: 0.2, z: 24.5, neighbors: [17, 19, 8], poi: 'stroll' },
    { id: 19, x: -15.4, y: 0.2, z: 36, neighbors: [18, 9], poi: 'stroll' },

    // Sand-level beach entry & kiosk snack terrace paths (y = 0.0, safely away from active court!)
    { id: 20, x: -7.6, y: 0.0, z: -23.5, neighbors: [2, 21], poi: 'kiosk', lookYaw: -Math.PI / 2 },
    { id: 21, x: -9.8, y: 0.0, z: -16.8, neighbors: [3, 20], poi: 'watch_court', lookYaw: Math.PI * 0.35 },
    { id: 22, x: -9.8, y: 0.0, z: 16.8, neighbors: [7, 23], poi: 'watch_court', lookYaw: Math.PI * 0.65 },
    { id: 23, x: -7.6, y: 0.0, z: 24.5, neighbors: [8, 22], poi: 'kiosk', lookYaw: -Math.PI / 2 },
  ];

  // Static obstacles walkers smoothly steer around (kiosks, palm trunks, streetlights)
  const obstacles: StaticObstacle[] = [
    { x: -10.1, z: -23.5, radius: 2.3 }, // North Kiosk
    { x: -10.1, z: 24.5, radius: 2.3 },  // South Kiosk
    { x: -10.6, z: -16.5, radius: 0.75 },
    { x: -10.6, z: 16.5, radius: 0.75 },
    { x: -10.6, z: -32.0, radius: 0.75 },
    { x: -10.6, z: 32.0, radius: 0.75 },
  ];

  return { nodes, obstacles };
}

// ---------------------------------------------------------------------------
// 1. Ambient Walker Agent (Natural Walking, Waypoints, Steering, Idles & Glances)
// ---------------------------------------------------------------------------

export class AmbientWalkerAgent {
  public readonly id: number;
  public readonly seed: number;
  public readonly pose: NpcPose;
  public state: WalkerState = 'walk';
  public occupiedBenchNodeId: number | null = null;
  public active = true;

  // Individual personality traits (no two walkers feel like clones!)
  public readonly baseSpeed: number;
  private readonly strideCadence: number;
  private readonly postureLean: number;
  private readonly armSwingGain: number;
  private readonly animSpeedScale: number;

  private currentNodeId: number;
  private targetNodeId: number;
  private prevNodeId: number;
  private vx = 0;
  private vz = 0;
  private stridePhase: number;
  private stateTimer = 0;
  private idleSubPhase: number;
  private rngCursor: number;
  private lodSkipCounter = 0;
  private accumDt = 0;
  private pointTargetPos: Vec3 | null = null;

  private readonly targetPose: NpcPose;

  constructor(id: number, seed: number, nodes: WaypointNode[]) {
    this.id = id;
    this.seed = seed;
    this.rngCursor = seed * 3.7 + id * 17.3;

    const cfg = GAME_CONFIG.npc;
    this.baseSpeed = lerp(cfg.walkerMinSpeed, cfg.walkerMaxSpeed, hash01(seed + 1));
    this.strideCadence = lerp(2.15, 2.75, hash01(seed + 2));
    this.postureLean = lerp(0.02, 0.11, hash01(seed + 3));
    this.armSwingGain = lerp(0.32, 0.56, hash01(seed + 4));
    this.animSpeedScale = lerp(0.86, 1.16, hash01(seed + 5));
    this.stridePhase = hash01(seed + 6) * Math.PI * 2;
    this.idleSubPhase = hash01(seed + 7) * Math.PI * 2;

    // Distribute initial walkers across promenade & kiosk waypoints
    const startIdx = id % Math.min(20, nodes.length);
    const startNode = nodes[startIdx];
    this.currentNodeId = startNode.id;
    this.prevNodeId = startNode.id;
    this.targetNodeId = this.pickNextNeighbor(startNode, -1);

    const nextNode = nodes[this.targetNodeId];
    const jitterZ = (hash01(seed + 9) - 0.5) * 4.0;
    const initYaw = Math.atan2(nextNode.x - startNode.x, nextNode.z - startNode.z);

    this.pose = createEmptyPose(startNode.x, startNode.y, startNode.z + jitterZ, initYaw);
    this.targetPose = createEmptyPose(this.pose.x, this.pose.y, this.pose.z, initYaw);
  }

  private rand(): number {
    this.rngCursor += 1.37;
    return hash01(this.rngCursor);
  }

  private pickNextNeighbor(node: WaypointNode, avoidId: number): number {
    const candidates = node.neighbors.filter((n) => n !== avoidId);
    const pool = candidates.length > 0 ? candidates : node.neighbors;
    const idx = Math.floor(this.rand() * pool.length) % pool.length;
    return pool[idx];
  }

  /** React subtly when a spectacular play or big point happens while walker is near the court! */
  public onMatchEvent(ev: CrowdMatchEvent): void {
    if (!this.active) return;
    if (Math.abs(this.pose.z) > 16.5) return;
    if (this.state === 'sit_bench') return;

    if (ev.type === 'spectacular_play' && this.rand() < 0.55) {
      this.state = 'point_game';
      this.stateTimer = 2.0 + this.rand() * 1.4;
      this.pointTargetPos = ev.position;
    } else if (ev.type === 'point' && ev.isBigPlay && this.state === 'walk' && this.rand() < 0.35) {
      this.state = 'watch_court';
      this.stateTimer = 2.4 + this.rand() * 2.2;
    }
  }

  public step(
    dt: number,
    frame: NpcFrameInput,
    nodes: WaypointNode[],
    obstacles: StaticObstacle[],
    allWalkers: AmbientWalkerAgent[],
    claimedBenches: Set<number>
  ): void {
    if (!this.active) return;

    // 3-tier camera distance/frustum LOD
    const lod = computeNpcLod(this.pose.x, this.pose.z, frame.cameraPos, frame.cameraForward);
    this.pose.lod = lod;
    this.accumDt += dt;
    this.lodSkipCounter++;

    const cfg = GAME_CONFIG.npc;
    if (lod === 1 && this.lodSkipCounter % cfg.lodMidSkipFrames !== 0) return;
    if (lod === 2 && this.lodSkipCounter % cfg.lodFarSkipFrames !== 0) return;

    const effDt = Math.min(0.18, this.accumDt);
    this.accumDt = 0;
    this.idleSubPhase += effDt * 2.2 * this.animSpeedScale;

    // --- State Machine: Walking vs Contextual Pauses ---
    if (this.state !== 'walk') {
      this.stateTimer -= effDt;
      // Smooth braking deceleration to zero when paused
      const damp = Math.exp(-9.0 * effDt);
      this.vx *= damp;
      this.vz *= damp;
      this.pose.x += this.vx * effDt;
      this.pose.z += this.vz * effDt;

      if (this.stateTimer <= 0) {
        if (this.occupiedBenchNodeId !== null) {
          claimedBenches.delete(this.occupiedBenchNodeId);
          this.occupiedBenchNodeId = null;
        }
        this.state = 'walk';
        this.pointTargetPos = null;
        const curNode = nodes[this.currentNodeId];
        this.targetNodeId = this.pickNextNeighbor(curNode, this.prevNodeId);
      }
    } else {
      const target = nodes[this.targetNodeId];
      const toX = target.x - this.pose.x;
      const toZ = target.z - this.pose.z;
      const dist = Math.hypot(toX, toZ);

      if (dist < 0.72) {
        // Reached waypoint! Decide whether to pause for a natural ambient behavior or keep strolling
        this.prevNodeId = this.currentNodeId;
        this.currentNodeId = target.id;
        this.chooseBehaviorAtWaypoint(target, claimedBenches);
      } else {
        // Desired velocity toward waypoint (decelerates gently as arriving at a POI)
        const slowDown = dist < 1.8 && target.poi && target.poi !== 'stroll' ? clamp(dist / 1.8, 0.35, 1) : 1;
        let steerX = (toX / dist) * this.baseSpeed * slowDown;
        let steerZ = (toZ / dist) * this.baseSpeed * slowDown;

        // Obstacle avoidance (kiosks, palm trunks, etc.)
        for (const obs of obstacles) {
          const ox = this.pose.x - obs.x;
          const oz = this.pose.z - obs.z;
          const od = Math.hypot(ox, oz);
          const safeR = obs.radius + 0.65;
          if (od < safeR && od > 0.001) {
            const push = ((safeR - od) / safeR) * 3.4;
            steerX += (ox / od) * push;
            steerZ += (oz / od) * push;
          }
        }

        // Player avoidance (never get in the way of volleyball players chasing out-of-bounds balls!)
        for (const pl of frame.playerPositions) {
          const px = this.pose.x - pl.x;
          const pz = this.pose.z - pl.z;
          const pd = Math.hypot(px, pz);
          if (pd < cfg.playerAvoidRadius && pd > 0.001) {
            const push = ((cfg.playerAvoidRadius - pd) / cfg.playerAvoidRadius) * 4.2;
            steerX += (px / pd) * push;
            steerZ += (pz / pd) * push;
          }
        }

        // Other-walker social separation (avoid walking through each other!)
        for (const other of allWalkers) {
          if (other === this || !other.active) continue;
          const wx = this.pose.x - other.pose.x;
          const wz = this.pose.z - other.pose.z;
          const wd = Math.hypot(wx, wz);
          if (wd < cfg.walkerAvoidRadius && wd > 0.001) {
            const push = ((cfg.walkerAvoidRadius - wd) / cfg.walkerAvoidRadius) * 2.4;
            steerX += (wx / wd) * push;
            steerZ += (wz / wd) * push;
          }
        }

        // Cap steering speed & smooth velocity for natural inertia/turns (zero snapping!)
        const steerSpd = Math.hypot(steerX, steerZ);
        const maxSpd = this.baseSpeed * 1.15;
        if (steerSpd > maxSpd) {
          steerX = (steerX / steerSpd) * maxSpd;
          steerZ = (steerZ / steerSpd) * maxSpd;
        }

        const velAlpha = 1 - Math.exp(-6.5 * effDt);
        this.vx += (steerX - this.vx) * velAlpha;
        this.vz += (steerZ - this.vz) * velAlpha;

        this.pose.x += this.vx * effDt;
        this.pose.z += this.vz * effDt;

        // Keep strictly clear of the coastal road (x < -16.4) & active playable court!
        this.pose.x = clamp(this.pose.x, -16.3, -6.8);
        if (Math.abs(this.pose.z) < 12.2 && this.pose.x > -11.9) {
          this.pose.x = -11.9;
        }

        // Smooth elevation transition between Calçadão (y = 0.20) and outer sand (y = 0.0)
        const targetY = this.pose.x <= -11.4 ? 0.2 : 0.0;
        this.pose.y += (targetY - this.pose.y) * Math.min(1, effDt * 8);
      }
    }

    // Fast path for LOD 2 (offscreen / far): keep yaw loosely updated, skip fine limb pose math!
    const actualSpeed = Math.hypot(this.vx, this.vz);
    if (actualSpeed > 0.14) {
      const moveYaw = Math.atan2(this.vx, this.vz);
      const yawAlpha = 1 - Math.exp(-cfg.walkerTurnSpeed * effDt);
      this.pose.yaw += shortestAngleDiff(this.pose.yaw, moveYaw) * yawAlpha;
    }
    if (lod === 2) {
      this.pose.activeProp = 'none';
      return;
    }

    // --- Procedural Articulated Pose (LOD 0 & LOD 1) ---
    const tgt = this.targetPose;
    tgt.torsoX = this.postureLean;
    tgt.torsoY = 0;
    tgt.torsoZ = 0;
    tgt.headX = 0;
    tgt.headY = 0;
    tgt.leftArmX = -0.08;
    tgt.leftArmZ = -0.1;
    tgt.rightArmX = -0.08;
    tgt.rightArmZ = 0.1;
    tgt.leftLegX = 0;
    tgt.leftKneeX = 0.06;
    tgt.rightLegX = 0;
    tgt.rightKneeX = 0.06;
    let prop: NpcPropKind = 'none';

    const curNode = nodes[this.currentNodeId];
    const phase = this.idleSubPhase;

    if (this.state === 'walk') {
      // Foot stride strictly synced to instantaneous ground speed (ZERO skating!)
      this.stridePhase += effDt * actualSpeed * this.strideCadence;
      const spdRatio = clamp(actualSpeed / Math.max(0.5, this.baseSpeed), 0, 1.2);
      const stride = Math.sin(this.stridePhase) * 0.44 * spdRatio;
      const bob = Math.abs(Math.cos(this.stridePhase)) * 0.022 * spdRatio;
      const baseGroundY = this.pose.x <= -11.4 ? 0.2 : 0.0;
      this.pose.y += (baseGroundY + bob - this.pose.y) * Math.min(1, effDt * 12);

      tgt.torsoX = this.postureLean + 0.04 * spdRatio;
      tgt.torsoY = stride * 0.12;
      tgt.torsoZ = -Math.cos(this.stridePhase) * 0.025 * spdRatio;

      tgt.leftLegX = stride;
      tgt.rightLegX = -stride;
      tgt.leftKneeX = Math.max(0.06, -stride * 0.85 + 0.14 * spdRatio);
      tgt.rightKneeX = Math.max(0.06, stride * 0.85 + 0.14 * spdRatio);

      tgt.leftArmX = -stride * this.armSwingGain;
      tgt.rightArmX = stride * this.armSwingGain;

      // Occasional stroll while checking phone or sipping drink
      if (this.seed % 7 === 0 && Math.sin(phase * 0.22) > 0.4) {
        prop = 'phone';
        tgt.leftArmX = -1.05;
        tgt.leftArmZ = 0.22;
        tgt.headX = 0.24;
      }

      // Natural glance toward live ball or nearest player when walking past the court!
      if (Math.abs(this.pose.z) <= cfg.walkerGlanceDist && prop === 'none') {
        const glanceTarget = frame.ballInPlay
          ? frame.ballPos
          : (frame.playerPositions[0] ?? frame.ballPos);
        const gx = glanceTarget.x - this.pose.x;
        const gy = glanceTarget.y - (this.pose.y + 1.55);
        const gz = glanceTarget.z - this.pose.z;
        const gDist = Math.hypot(gx, gz);
        if (gDist > 1.0 && gDist < 24.0) {
          const worldYaw = Math.atan2(gx, gz);
          const relYaw = shortestAngleDiff(this.pose.yaw, worldYaw);
          if (Math.abs(relYaw) < 1.45) {
            tgt.headY = clamp(relYaw, -0.68, 0.68);
            tgt.headX = clamp(-Math.atan2(gy, gDist), -0.38, 0.18);
          }
        }
      }
    } else if (this.state === 'sit_bench') {
      // Smoothly ease onto bench seat facing the beach/court with bent knees!
      const seat = curNode.benchSeatOffset;
      if (seat) {
        this.pose.x += (seat.x - this.pose.x) * Math.min(1, effDt * 5);
        this.pose.z += (seat.z - this.pose.z) * Math.min(1, effDt * 5);
        this.pose.y += (seat.y - 0.26 - this.pose.y) * Math.min(1, effDt * 6);
        this.pose.yaw += shortestAngleDiff(this.pose.yaw, seat.yaw) * Math.min(1, effDt * 6);
      }
      tgt.torsoX = 0.08 + Math.sin(phase * 0.6) * 0.03;
      tgt.leftLegX = -1.38;
      tgt.rightLegX = -1.32;
      tgt.leftKneeX = 1.38;
      tgt.rightKneeX = 1.34;
      if (this.seed % 3 === 0) {
        prop = 'phone';
        tgt.leftArmX = -1.12;
        tgt.leftArmZ = 0.22;
        tgt.rightArmX = -0.82;
        tgt.rightArmZ = -0.18;
        tgt.headX = 0.26;
      } else {
        tgt.leftArmX = -0.45;
        tgt.leftArmZ = -0.18;
        tgt.rightArmX = -0.45;
        tgt.rightArmZ = 0.18;
        this.applyCourtGaze(tgt, frame.ballPos);
      }
    } else if (this.state === 'watch_court') {
      const lookYaw = Math.atan2(-this.pose.x, -this.pose.z * 0.35);
      this.pose.yaw += shortestAngleDiff(this.pose.yaw, lookYaw) * Math.min(1, effDt * 5);
      tgt.torsoX = 0.1 + Math.sin(phase * 0.7) * 0.025;
      tgt.leftArmX = -0.42;
      tgt.leftArmZ = 0.28;
      tgt.rightArmX = -0.42;
      tgt.rightArmZ = -0.28;
      this.applyCourtGaze(tgt, frame.ballPos);
    } else if (this.state === 'phone') {
      prop = 'phone';
      tgt.torsoX = 0.14;
      tgt.headX = 0.32 + Math.sin(phase * 0.9) * 0.04;
      tgt.leftArmX = -1.18;
      tgt.leftArmZ = 0.24;
      tgt.rightArmX = -0.82 + Math.sin(phase * 2.1) * 0.05;
      tgt.rightArmZ = -0.22;
    } else if (this.state === 'drink') {
      prop = 'drink';
      const sip = Math.max(0, Math.sin(phase * 0.9));
      tgt.torsoX = 0.05 - sip * 0.07;
      tgt.headX = -sip * 0.22;
      tgt.leftArmX = lerp(-0.85, -1.72, sip);
      tgt.leftArmZ = lerp(0.14, 0.26, sip);
      tgt.rightArmX = -0.18;
      tgt.rightArmZ = 0.16;
      this.applyCourtGaze(tgt, frame.ballPos, 0.55);
    } else if (this.state === 'chat') {
      const talk = Math.sin(phase * 2.4);
      const lookYaw = curNode.lookYaw ?? Math.PI / 2;
      this.pose.yaw += shortestAngleDiff(this.pose.yaw, lookYaw) * Math.min(1, effDt * 4.5);
      tgt.torsoX = 0.06;
      tgt.torsoY = Math.sin(phase * 1.1) * 0.12;
      tgt.headY = Math.sin(phase * 1.6) * 0.18;
      tgt.headX = Math.sin(phase * 2.2) * 0.08;
      tgt.leftArmX = -0.68 + talk * 0.28;
      tgt.leftArmZ = -0.24;
      tgt.rightArmX = -0.52 - talk * 0.22;
      tgt.rightArmZ = 0.22;
    } else if (this.state === 'point_game') {
      const pt = this.pointTargetPos ?? frame.ballPos;
      const lookYaw = Math.atan2(pt.x - this.pose.x, pt.z - this.pose.z);
      this.pose.yaw += shortestAngleDiff(this.pose.yaw, lookYaw) * Math.min(1, effDt * 7.5);
      tgt.torsoX = 0.12;
      // Raises dominant arm pointing excitedly toward the play!
      tgt.leftArmX = -1.78 + Math.sin(phase * 3.0) * 0.08;
      tgt.leftArmZ = -0.06;
      tgt.rightArmX = -0.58;
      tgt.rightArmZ = 0.22;
      this.applyCourtGaze(tgt, pt);
    }

    const blendAlpha = 1 - Math.exp(-10.5 * effDt);
    blendPose(this.pose, tgt, blendAlpha);
    this.pose.activeProp = prop;
  }

  private applyCourtGaze(tgt: NpcPose, targetPos: Vec3, weight = 1.0): void {
    const dx = targetPos.x - this.pose.x;
    const dy = targetPos.y - (this.pose.y + 1.55);
    const dz = targetPos.z - this.pose.z;
    const hDist = Math.max(1.0, Math.hypot(dx, dz));
    const worldYaw = Math.atan2(dx, dz);
    const relYaw = shortestAngleDiff(this.pose.yaw, worldYaw);
    tgt.headY = clamp(relYaw, -0.64, 0.64) * weight;
    tgt.headX = clamp(-Math.atan2(dy, hDist), -0.45, 0.2) * weight;
  }

  private chooseBehaviorAtWaypoint(
    node: WaypointNode,
    claimedBenches: Set<number>
  ): void {
    const cfg = GAME_CONFIG.npc;
    const ch = cfg.walkerIdleChance;
    const roll = this.rand();
    const dur = lerp(cfg.walkerIdleMinSec, cfg.walkerIdleMaxSec, this.rand());

    if (
      node.poi === 'bench' &&
      node.benchSeatOffset &&
      !claimedBenches.has(node.id) &&
      roll < ch.sitBench * 2.2
    ) {
      claimedBenches.add(node.id);
      this.occupiedBenchNodeId = node.id;
      this.state = 'sit_bench';
      this.stateTimer = dur * 1.35;
      return;
    }

    if (node.poi === 'watch_court' && roll < ch.watchCourt + 0.14) {
      this.state = 'watch_court';
      this.stateTimer = dur;
      return;
    }

    if (node.poi === 'kiosk') {
      if (roll < ch.drink * 2.4) {
        this.state = 'drink';
        this.stateTimer = dur;
        return;
      }
      if (roll < ch.drink * 2.4 + ch.chat * 2.0) {
        this.state = 'chat';
        this.stateTimer = dur;
        return;
      }
    }

    if (roll < ch.phone * 0.9) {
      this.state = 'phone';
      this.stateTimer = dur * 0.85;
      return;
    }

    // Otherwise keep smoothly walking to a connected waypoint
    this.state = 'walk';
    this.targetNodeId = this.pickNextNeighbor(node, this.prevNodeId);
  }
}

// ---------------------------------------------------------------------------
// 2. Crowd Spectator Agent (Varied Idles, Lagged Ball Gaze, Event Reactions, Wave & Claps)
// ---------------------------------------------------------------------------

interface PendingReaction {
  delay: number;
  kind: SpectatorReactionKind;
  duration: number;
  intensity: number;
}

const IDLE_VARIANTS: readonly SpectatorIdleVariant[] = [
  'relaxed',
  'crossed_arms',
  'chin_rest',
  'chat_neighbor',
  'adjust_cap',
  'drink',
  'phone',
  'shift_weight',
];

export class SpectatorAgent {
  public readonly info: SpectatorPlacement;
  public readonly pose: NpcPose;
  public active = true;
  public idleVariant: SpectatorIdleVariant;
  public reaction: SpectatorReactionKind = 'none';

  private readonly gazeLagRate: number;
  private readonly animSpeed: number;
  private readonly phaseOffset: number;
  private readonly neighborYawOffset: number;

  private pendingReaction: PendingReaction | null = null;
  private reactionTimer = 0;
  private reactionDuration = 1.0;
  private reactionIntensity = 0.5;
  private idleSwitchTimer: number;
  private idleClock: number;
  private rngCursor: number;

  // Individual delayed ball-tracking state (every fan reacts with slight natural lag!)
  private trackedBallX = 0;
  private trackedBallY = 1.8;
  private trackedBallZ = 0;
  private standUpBlend = 0; // 0 = seated, 1 = standing up excitedly!
  private lodSkipCounter = 0;
  private accumDt = 0;

  private readonly targetPose: NpcPose;

  constructor(info: SpectatorPlacement) {
    this.info = info;
    this.rngCursor = info.seed * 7.13 + info.id * 29.7;

    const cfg = GAME_CONFIG.npc;
    this.gazeLagRate = lerp(cfg.gazeLagMin, cfg.gazeLagMax, hash01(info.seed + 1));
    this.animSpeed = lerp(0.84, 1.18, hash01(info.seed + 2));
    this.phaseOffset = hash01(info.seed + 3) * Math.PI * 2;
    this.idleClock = this.phaseOffset;
    this.idleVariant = IDLE_VARIANTS[info.seed % IDLE_VARIANTS.length];
    this.idleSwitchTimer = lerp(cfg.idleSwitchMinSec, cfg.idleSwitchMaxSec, hash01(info.seed + 4));
    this.neighborYawOffset = info.id % 2 === 0 ? 0.42 : -0.42;
    this.standUpBlend = info.seated ? 0 : 1;

    this.pose = createEmptyPose(info.x, info.y, info.z, info.baseYaw);
    this.targetPose = createEmptyPose(info.x, info.y, info.z, info.baseYaw);
  }

  private rand(): number {
    this.rngCursor += 1.91;
    return hash01(this.rngCursor);
  }

  private queueReaction(
    kind: SpectatorReactionKind,
    duration: number,
    intensity: number,
    customDelay?: number
  ): void {
    const cfg = GAME_CONFIG.npc;
    const delay =
      customDelay !== undefined
        ? customDelay
        : lerp(cfg.reactionDelayMinSec, cfg.reactionDelayMaxSec, this.rand());
    this.pendingReaction = { delay, kind, duration, intensity };
  }

  /** Subscribed to MatchEventBus: chooses team-aligned, staggered, non-clone reaction! */
  public onMatchEvent(ev: CrowdMatchEvent): void {
    if (!this.active) return;

    const cfg = GAME_CONFIG.npc;

    if (ev.type === 'serve_prep') {
      // Quiet leaning-forward expectation before the serve!
      if (this.reaction !== 'standing_ovation' && this.reaction !== 'mexican_wave') {
        this.queueReaction('serve_expectation', 2.8, ev.intensity, 0.05 + this.rand() * 0.24);
      }
      return;
    }

    if (ev.type === 'serve_hit') {
      // Release serve stillness smoothly as soon as the ball is struck
      if (this.reaction === 'serve_expectation') {
        this.reaction = 'none';
        this.reactionTimer = 0;
      }
      return;
    }

    if (ev.type === 'rally_long') {
      // Escalating tension on long rallies — tier 2 makes seated fans jump up onto their feet!
      const dur = ev.tier === 2 ? 3.0 : 2.2;
      this.queueReaction('rally_tension', dur, ev.tier === 2 ? Math.max(0.78, ev.intensity) : ev.intensity);
      return;
    }

    if (ev.type === 'spectacular_play') {
      // "WOW!" reaction on blocks, diving saves, and blazing spikes
      if (this.rand() < 0.78 || ev.team === this.info.favoriteTeam) {
        this.queueReaction('wow_play', 1.35 + this.rand() * 0.45, ev.intensity);
      }
      return;
    }

    if (ev.type === 'point') {
      const myTeamWon = ev.winner === this.info.favoriteTeam;
      const baseDur = 1.55 + ev.intensity * 0.85 + this.rand() * 0.35;

      if (myTeamWon) {
        // Pick varied celebratory reaction per individual fan!
        const r = this.rand();
        let kind: SpectatorReactionKind;
        if (this.info.neighborIndex >= 0 && r < 0.2) {
          kind = 'cheer_hug_neighbor';
        } else if (r < 0.44) {
          kind = 'cheer_jump';
        } else if (r < 0.68) {
          kind = 'cheer_clap';
        } else if (r < 0.86) {
          kind = 'cheer_arms_wave';
        } else {
          kind = 'cheer_fist_pump';
        }
        this.queueReaction(kind, baseDur, ev.intensity);
      } else {
        // Opponent scored or our team committed an error -> frustrated/disappointed reaction!
        const r = this.rand();
        let kind: SpectatorReactionKind;
        if (ev.isError && r < 0.5) {
          kind = 'disappointed_facepalm';
        } else if (r < 0.45) {
          kind = 'disappointed_facepalm';
        } else if (r < 0.78) {
          kind = 'disappointed_headshake';
        } else {
          kind = 'disappointed_complain';
        }
        this.queueReaction(kind, baseDur * 0.92, ev.intensity);
      }
      return;
    }

    if (ev.type === 'set_end' || ev.type === 'match_end') {
      // Standing ovation across the beach for set/match finish!
      const dur = ev.type === 'match_end' ? 5.5 : 3.4;
      this.queueReaction('standing_ovation', dur, ev.intensity);
      return;
    }

    if (ev.type === 'wave') {
      // Sequential sweeping Mexican Wave ("Ola") ordered by sideline position!
      const order = ev.direction === 1 ? this.info.waveOrder : Math.max(0, 11 - this.info.waveOrder);
      const delay = 0.12 + order * cfg.waveStepDelaySec;
      this.queueReaction('mexican_wave', 1.15, ev.intensity, delay);
      return;
    }

    if (ev.type === 'rhythmic_clap') {
      // Synchronized group clapping (tiny human offset so it sounds/looks alive!)
      const jitter = this.rand() * 0.12;
      this.queueReaction('rhythmic_clap', ev.durationSec, ev.intensity, jitter);
    }
  }

  public step(dt: number, frame: NpcFrameInput): void {
    if (!this.active) return;

    const lod = computeNpcLod(this.info.x, this.info.z, frame.cameraPos, frame.cameraForward);
    this.pose.lod = lod;
    this.accumDt += dt;
    this.lodSkipCounter++;

    const cfg = GAME_CONFIG.npc;
    if (lod === 1 && this.lodSkipCounter % cfg.lodMidSkipFrames !== 0) return;
    if (lod === 2 && this.lodSkipCounter % cfg.lodFarSkipFrames !== 0) return;

    const effDt = Math.min(0.18, this.accumDt);
    this.accumDt = 0;
    this.idleClock += effDt * 2.4 * this.animSpeed;

    // Fire staggered pending reaction when its individual delay elapses
    if (this.pendingReaction) {
      this.pendingReaction.delay -= effDt;
      if (this.pendingReaction.delay <= 0) {
        this.reaction = this.pendingReaction.kind;
        this.reactionTimer = this.pendingReaction.duration;
        this.reactionDuration = Math.max(0.2, this.pendingReaction.duration);
        this.reactionIntensity = this.pendingReaction.intensity;
        this.pendingReaction = null;
      }
    }

    // Count down active reaction so NPC NEVER gets stuck (always returns cleanly to base idle!)
    if (this.reactionTimer > 0) {
      this.reactionTimer = Math.max(0, this.reactionTimer - effDt);
      if (this.reactionTimer === 0) {
        this.reaction = 'none';
      }
    }

    // Cycle varied idle behaviors organically when no reaction is active
    this.idleSwitchTimer -= effDt;
    if (this.idleSwitchTimer <= 0) {
      this.idleSwitchTimer = lerp(cfg.idleSwitchMinSec, cfg.idleSwitchMaxSec, this.rand());
      const nextIdx = Math.floor(this.rand() * IDLE_VARIANTS.length) % IDLE_VARIANTS.length;
      this.idleVariant = IDLE_VARIANTS[nextIdx];
    }

    if (lod === 2) {
      this.pose.activeProp = 'none';
      return;
    }

    // Individualized delayed ball tracking (smooth low-pass filter unique to each spectator!)
    const gazeAlpha = 1 - Math.exp(-this.gazeLagRate * effDt);
    this.trackedBallX += (frame.ballPos.x - this.trackedBallX) * gazeAlpha;
    this.trackedBallY += (frame.ballPos.y - this.trackedBallY) * gazeAlpha;
    this.trackedBallZ += (frame.ballPos.z - this.trackedBallZ) * gazeAlpha;

    // Decide whether a seated spectator should rise onto their feet!
    const wantsStand =
      !this.info.seated ||
      this.reaction === 'standing_ovation' ||
      this.reaction === 'mexican_wave' ||
      this.reaction === 'wow_play' ||
      this.reaction === 'cheer_jump' ||
      this.reaction === 'cheer_arms_wave' ||
      this.reaction === 'cheer_hug_neighbor' ||
      (this.reaction === 'rally_tension' && this.reactionIntensity >= 0.62);

    const standTarget = wantsStand ? 1 : 0;
    this.standUpBlend += (standTarget - this.standUpBlend) * (1 - Math.exp(-7.5 * effDt));

    const tgt = this.targetPose;
    const isSeatedNow = this.info.seated && this.standUpBlend < 0.5;
    let bodyYOffset = this.info.seated ? lerp(-0.24, 0.0, this.standUpBlend) : 0;
    let lookWeight = 0.88;
    let prop: NpcPropKind = 'none';
    let targetYaw = this.info.baseYaw;

    // Base lower-body posture smoothly blends seated <-> standing!
    const sitMix = this.info.seated ? 1 - this.standUpBlend : 0;
    tgt.leftLegX = lerp(-0.04, -1.36, sitMix);
    tgt.rightLegX = lerp(-0.04, -1.32, sitMix);
    tgt.leftKneeX = lerp(0.1, 1.38, sitMix);
    tgt.rightKneeX = lerp(0.1, 1.34, sitMix);
    tgt.torsoX = 0.04;
    tgt.torsoY = 0;
    tgt.torsoZ = 0;
    tgt.headX = 0;
    tgt.headY = 0;
    tgt.leftArmX = -0.14;
    tgt.leftArmZ = -0.14;
    tgt.rightArmX = -0.14;
    tgt.rightArmZ = 0.14;

    const t = this.idleClock;
    const prog =
      this.reaction !== 'none'
        ? clamp(1 - this.reactionTimer / this.reactionDuration, 0, 1)
        : 0;
    const inten = this.reactionIntensity;

    // --- Priority A: Active Match Event Reactions ---
    if (this.reaction === 'serve_expectation') {
      // Quiet focused anticipation: leaned forward, still hands on knees/ready!
      tgt.torsoX = 0.2 + inten * 0.08;
      tgt.leftArmX = isSeatedNow ? -0.62 : -0.34;
      tgt.leftArmZ = 0.12;
      tgt.rightArmX = isSeatedNow ? -0.62 : -0.34;
      tgt.rightArmZ = -0.12;
      lookWeight = 1.0;
    } else if (this.reaction === 'rally_tension') {
      // Growing tension: nervous rhythmic bounce + hands near head/chest!
      const bounce = Math.abs(Math.sin(t * (2.2 + inten * 1.4)));
      bodyYOffset += bounce * 0.04 * inten * this.standUpBlend;
      tgt.torsoX = 0.16 + inten * 0.1;
      if (inten >= 0.7) {
        // High-tension tier 2: hands raised toward head in suspense!
        tgt.leftArmX = -2.25 + Math.sin(t * 2.5) * 0.1;
        tgt.leftArmZ = 0.18;
        tgt.rightArmX = -2.25 - Math.sin(t * 2.5) * 0.1;
        tgt.rightArmZ = -0.18;
      } else {
        tgt.leftArmX = -0.95;
        tgt.leftArmZ = 0.24;
        tgt.rightArmX = -0.95;
        tgt.rightArmZ = -0.24;
      }
      lookWeight = 0.95;
    } else if (this.reaction === 'wow_play') {
      // Surprised gasp: pop up, lean in, point or throw arms wide in awe!
      const pop = Math.sin(clamp(prog / 0.45, 0, 1) * Math.PI);
      bodyYOffset += pop * 0.09 * this.standUpBlend;
      tgt.torsoX = -0.06 + pop * 0.12;
      if (this.info.seed % 2 === 0) {
        // Pointing excitedly at the spectacular play!
        tgt.leftArmX = -1.85;
        tgt.leftArmZ = -0.08;
        tgt.rightArmX = -1.35;
        tgt.rightArmZ = 0.35;
      } else {
        // Hands up to head/open in disbelief!
        tgt.leftArmX = -2.45;
        tgt.leftArmZ = -0.32;
        tgt.rightArmX = -2.45;
        tgt.rightArmZ = 0.32;
      }
      lookWeight = 0.9;
    } else if (this.reaction === 'cheer_jump') {
      const hop = Math.abs(Math.sin(t * (3.2 + inten * 1.5)));
      bodyYOffset += hop * (0.12 + inten * 0.14);
      tgt.torsoX = -0.08;
      tgt.torsoZ = Math.sin(t * 3.2) * 0.08;
      tgt.leftArmX = -2.85 + Math.sin(t * 3.2) * 0.24;
      tgt.leftArmZ = -0.3;
      tgt.rightArmX = -2.85 - Math.sin(t * 3.2) * 0.24;
      tgt.rightArmZ = 0.3;
      tgt.leftKneeX = 0.14 + hop * 0.34;
      tgt.rightKneeX = 0.14 + hop * 0.34;
      lookWeight = 0.35;
    } else if (this.reaction === 'cheer_clap') {
      const clap = Math.sin(t * 5.2);
      bodyYOffset += Math.abs(clap) * 0.03 * inten;
      tgt.torsoX = 0.06;
      tgt.leftArmX = -1.25;
      tgt.leftArmZ = 0.34 + clap * 0.18;
      tgt.rightArmX = -1.25;
      tgt.rightArmZ = -0.34 - clap * 0.18;
      lookWeight = 0.65;
    } else if (this.reaction === 'cheer_arms_wave') {
      const sway = Math.sin(t * 2.8);
      tgt.torsoX = -0.05;
      tgt.torsoZ = sway * 0.11;
      tgt.leftArmX = -2.78;
      tgt.leftArmZ = -0.32 + sway * 0.25;
      tgt.rightArmX = -2.78;
      tgt.rightArmZ = 0.32 + sway * 0.25;
      lookWeight = 0.45;
    } else if (this.reaction === 'cheer_hug_neighbor') {
      // Turn warmly toward adjacent fan with celebratory arm wrap & little bounce!
      targetYaw = this.info.baseYaw + this.neighborYawOffset * 1.35;
      bodyYOffset += Math.abs(Math.sin(t * 3.0)) * 0.06;
      tgt.torsoX = 0.1;
      tgt.torsoZ = this.neighborYawOffset * 0.22;
      tgt.leftArmX = -1.35;
      tgt.leftArmZ = -0.38;
      tgt.rightArmX = -1.35;
      tgt.rightArmZ = 0.38;
      lookWeight = 0.15;
    } else if (this.reaction === 'cheer_fist_pump') {
      const pump = Math.sin(t * 4.2);
      bodyYOffset += Math.max(0, pump) * 0.06 * inten;
      tgt.torsoX = -0.06;
      tgt.torsoY = -0.14;
      tgt.leftArmX = -2.15 + pump * 0.45;
      tgt.leftArmZ = -0.22;
      tgt.rightArmX = -0.55;
      tgt.rightArmZ = 0.18;
      lookWeight = 0.5;
    } else if (this.reaction === 'disappointed_facepalm') {
      // Hands up to face/forehead, shoulders slumped forward!
      tgt.torsoX = 0.24;
      tgt.headX = 0.24;
      tgt.leftArmX = -2.18;
      tgt.leftArmZ = 0.28;
      tgt.rightArmX = -2.18;
      tgt.rightArmZ = -0.28;
      lookWeight = 0.15;
    } else if (this.reaction === 'disappointed_headshake') {
      // Shaking head side-to-side with hands on hips/low!
      tgt.torsoX = 0.14;
      tgt.headX = 0.12;
      tgt.headY = Math.sin(t * 4.5) * 0.42;
      tgt.leftArmX = -0.26;
      tgt.leftArmZ = -0.42;
      tgt.rightArmX = -0.26;
      tgt.rightArmZ = 0.42;
      lookWeight = 0.1;
    } else if (this.reaction === 'disappointed_complain') {
      // Expressive "come on!" open-arms protest gesture!
      const gesture = Math.sin(t * 3.2);
      tgt.torsoX = 0.1;
      tgt.torsoZ = gesture * 0.06;
      tgt.leftArmX = -1.25 + gesture * 0.2;
      tgt.leftArmZ = -0.55;
      tgt.rightArmX = -1.25 - gesture * 0.2;
      tgt.rightArmZ = 0.55;
      lookWeight = 0.55;
    } else if (this.reaction === 'standing_ovation') {
      // Prolonged enthusiastic standing applause + cheering for set/match finish!
      const clap = Math.sin(t * 4.8);
      bodyYOffset += Math.abs(Math.sin(t * 2.4)) * 0.07;
      tgt.torsoX = -0.05;
      if (this.info.seed % 3 === 0) {
        tgt.leftArmX = -2.82 + clap * 0.2;
        tgt.leftArmZ = -0.28;
        tgt.rightArmX = -2.82 - clap * 0.2;
        tgt.rightArmZ = 0.28;
      } else {
        tgt.leftArmX = -1.55;
        tgt.leftArmZ = 0.34 + clap * 0.2;
        tgt.rightArmX = -1.55;
        tgt.rightArmZ = -0.34 - clap * 0.2;
      }
      lookWeight = 0.4;
    } else if (this.reaction === 'mexican_wave') {
      // Smooth bell-curve "OLA!" rise & arms sweep straight overhead!
      const waveBell = Math.sin(prog * Math.PI);
      bodyYOffset += waveBell * 0.18;
      tgt.torsoX = -0.14 * waveBell;
      tgt.leftArmX = lerp(-0.35, -3.05, waveBell);
      tgt.leftArmZ = -0.24 * waveBell;
      tgt.rightArmX = lerp(-0.35, -3.05, waveBell);
      tgt.rightArmZ = 0.24 * waveBell;
      lookWeight = 0.35;
    } else if (this.reaction === 'rhythmic_clap') {
      // Synchronized rhythmic group clapping aligned to global match clock!
      const beat = Math.sin(frame.timeSec * GAME_CONFIG.npc.clapCadenceHz * Math.PI * 2);
      bodyYOffset += Math.max(0, beat) * 0.03 * this.standUpBlend;
      tgt.torsoX = 0.05;
      tgt.leftArmX = -1.48;
      tgt.leftArmZ = 0.32 + beat * 0.22;
      tgt.rightArmX = -1.48;
      tgt.rightArmZ = -0.32 - beat * 0.22;
      lookWeight = 0.72;
    }
    // --- Priority B: Varied Relaxed Beach Spectator Idles ---
    else {
      const breath = Math.sin(t * 0.9) * 0.014;
      bodyYOffset += breath;

      switch (this.idleVariant) {
        case 'crossed_arms':
          tgt.torsoX = 0.04;
          tgt.leftArmX = -0.78;
          tgt.leftArmZ = 0.42;
          tgt.rightArmX = -0.78;
          tgt.rightArmZ = -0.42;
          break;
        case 'chin_rest':
          tgt.torsoX = 0.14;
          tgt.leftArmX = -1.72;
          tgt.leftArmZ = 0.26;
          tgt.rightArmX = -0.56;
          tgt.rightArmZ = -0.14;
          break;
        case 'chat_neighbor':
          if (this.info.neighborIndex >= 0) {
            targetYaw = this.info.baseYaw + this.neighborYawOffset;
            tgt.torsoY = this.neighborYawOffset * 0.3;
            tgt.headY = this.neighborYawOffset * 0.35 + Math.sin(t * 1.5) * 0.1;
            tgt.leftArmX = -0.58 + Math.sin(t * 2.2) * 0.16;
            tgt.leftArmZ = -0.22;
            lookWeight = 0.2;
          }
          break;
        case 'adjust_cap': {
          const lift = Math.max(0, Math.sin(t * 0.85));
          tgt.leftArmX = lerp(-0.22, -2.18, lift);
          tgt.leftArmZ = lerp(-0.14, 0.12, lift);
          break;
        }
        case 'drink': {
          prop = 'drink';
          const sip = Math.max(0, Math.sin(t * 0.75));
          tgt.leftArmX = lerp(-0.76, -1.68, sip);
          tgt.leftArmZ = lerp(0.14, 0.24, sip);
          tgt.headX = -sip * 0.18;
          break;
        }
        case 'phone':
          prop = 'phone';
          tgt.torsoX = 0.12;
          tgt.headX = 0.3;
          tgt.leftArmX = -1.12;
          tgt.leftArmZ = 0.24;
          tgt.rightArmX = -0.82;
          tgt.rightArmZ = -0.2;
          lookWeight = 0.22;
          break;
        case 'shift_weight': {
          const shift = Math.sin(t * 0.55);
          tgt.torsoZ = shift * 0.065;
          tgt.leftArmX = -0.22;
          tgt.leftArmZ = -0.28;
          tgt.rightArmX = -0.22;
          tgt.rightArmZ = 0.28;
          break;
        }
        default:
          // Relaxed watching stance
          tgt.torsoX = 0.07 + breath * 0.5;
          tgt.leftArmX = -0.2 + Math.sin(t * 0.7) * 0.04;
          tgt.leftArmZ = -0.14;
          tgt.rightArmX = -0.2 - Math.sin(t * 0.7) * 0.04;
          tgt.rightArmZ = 0.14;
          break;
      }
    }

    // Apply individualized smooth head & subtle torso ball-tracking!
    if (lookWeight > 0.05) {
      const dx = this.trackedBallX - this.info.x;
      const dy = this.trackedBallY - (this.info.y + bodyYOffset + 1.52);
      const dz = this.trackedBallZ - this.info.z;
      const hDist = Math.max(0.8, Math.hypot(dx, dz));
      const worldYaw = Math.atan2(dx, dz);
      const relYaw = shortestAngleDiff(this.pose.yaw, worldYaw);
      const clampedYaw = clamp(relYaw, -0.68, 0.68);
      const clampedPitch = clamp(-Math.atan2(dy, hDist), -0.52, 0.24);

      tgt.headY += clampedYaw * lookWeight;
      tgt.headX = clamp(tgt.headX + clampedPitch * lookWeight * 0.85, -0.58, 0.38);
      tgt.torsoY += clampedYaw * lookWeight * 0.24;
    }

    const blendSpeed = this.reaction !== 'none' ? 12.5 : 7.5;
    const alpha = 1 - Math.exp(-blendSpeed * effDt);
    this.pose.y += (this.info.y + bodyYOffset - this.pose.y) * Math.min(1, alpha * 1.2);
    this.pose.yaw += shortestAngleDiff(this.pose.yaw, targetYaw) * alpha;
    blendPose(this.pose, tgt, alpha);
    this.pose.activeProp = prop;
  }
}

// ---------------------------------------------------------------------------
// 3. Unified NpcCrowdSystem Coordinator (Owns Walkers, Spectators & Bus Subscription)
// ---------------------------------------------------------------------------

export class NpcCrowdSystem {
  public readonly walkers: AmbientWalkerAgent[] = [];
  public readonly spectators: SpectatorAgent[] = [];
  public readonly nodes: WaypointNode[];
  public readonly obstacles: StaticObstacle[];

  private readonly claimedBenches = new Set<number>();
  private unsubscribeBus: (() => void) | null = null;

  constructor(
    spectatorPlacements: SpectatorPlacement[],
    walkerCount: number,
    eventBus?: MatchEventBus
  ) {
    const graph = buildBeachWaypointGraph();
    this.nodes = graph.nodes;
    this.obstacles = graph.obstacles;

    for (let i = 0; i < walkerCount; i++) {
      this.walkers.push(new AmbientWalkerAgent(i, 101 + i * 13, this.nodes));
    }

    for (const sp of spectatorPlacements) {
      this.spectators.push(new SpectatorAgent(sp));
    }

    if (eventBus) {
      this.attachToBus(eventBus);
    }
  }

  public attachToBus(eventBus: MatchEventBus): void {
    this.unsubscribeBus?.();
    this.unsubscribeBus = eventBus.subscribe((ev) => {
      for (const sp of this.spectators) sp.onMatchEvent(ev);
      for (const wk of this.walkers) wk.onMatchEvent(ev);
    });
  }

  public applyQuality(quality: GraphicsQuality): void {
    const cfg = GAME_CONFIG.npc;
    const maxWalkers = cfg.walkerCount[quality];
    const maxSpectators = cfg.spectatorCount[quality];

    for (let i = 0; i < this.walkers.length; i++) {
      const shouldBeActive = i < maxWalkers;
      if (!shouldBeActive && this.walkers[i].occupiedBenchNodeId !== null) {
        this.claimedBenches.delete(this.walkers[i].occupiedBenchNodeId!);
        this.walkers[i].occupiedBenchNodeId = null;
      }
      this.walkers[i].active = shouldBeActive;
    }

    for (let i = 0; i < this.spectators.length; i++) {
      this.spectators[i].active = i < maxSpectators;
    }
  }

  public update(dt: number, frame: NpcFrameInput): void {
    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    for (const wk of this.walkers) {
      wk.step(safeDt, frame, this.nodes, this.obstacles, this.walkers, this.claimedBenches);
    }
    for (const sp of this.spectators) {
      sp.step(safeDt, frame);
    }
  }

  public dispose(): void {
    this.unsubscribeBus?.();
    this.unsubscribeBus = null;
  }
}
