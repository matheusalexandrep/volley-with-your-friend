import * as THREE from 'three';
import { GAME_CONFIG } from '../game/config';
import {
  createEmptyInput,
  type BallState,
  type CourtSide,
  type GraphicsQuality,
  type MatchState,
} from '../game/types';
import type { LiveAimState } from '../input/HumanInput';
import { getSoftShadowTexture } from './BeachTextures';
import {
  computeServeTossPreview,
  computeSpikeLaunch,
  getSpikeHandPosition,
} from '../sim/TouchSystem';

/**
 * Progressive color gradient for serve toss height:
 * - Low (0.00..0.35): light pale cream -> soft yellow
 * - Intermediate (0.35..0.70): warm gold -> vibrant orange
 * - High (0.70..0.95): deep orange -> strong vermilion
 * - Max ONLY (>= 0.95): intense red (exclusive to maximum height level!)
 */
export function computeServeTossHeightColor(heightLevel: number): {
  hex: number;
  emissiveHex: number;
  emissiveIntensity: number;
  isMax: boolean;
} {
  const srv = GAME_CONFIG.serve;
  const span = Math.max(0.01, srv.tossMaxHeightLevel - srv.tossMinHeightLevel);
  const u = Math.max(0, Math.min(1, (heightLevel - srv.tossMinHeightLevel) / span));

  const cLow = new THREE.Color(0xfff9db);
  const cMid = new THREE.Color(0xffb830);
  const cHigh = new THREE.Color(0xf76707);
  const cMax = new THREE.Color(0xe00b14);
  const out = new THREE.Color();

  if (u >= 0.95) {
    // Intense red reserved exclusively for maximum height
    return {
      hex: cMax.getHex(),
      emissiveHex: 0xff1118,
      emissiveIntensity: 0.48,
      isMax: true,
    };
  }

  if (u < 0.38) {
    out.lerpColors(cLow, cMid, u / 0.38);
    return {
      hex: out.getHex(),
      emissiveHex: out.getHex(),
      emissiveIntensity: 0.05 + (u / 0.38) * 0.08,
      isMax: false,
    };
  }

  const t = (u - 0.38) / (0.95 - 0.38);
  out.lerpColors(cMid, cHigh, t);
  return {
    hex: out.getHex(),
    emissiveHex: out.getHex(),
    emissiveIntensity: 0.13 + t * 0.18,
    isMax: false,
  };
}

function createVolleyballTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base white panel bump (raised leather surface)
  bCtx.fillStyle = '#dcdcdc';
  bCtx.fillRect(0, 0, W, H);

  // Curved S-wave pro beach volleyball panels (yellow / royal blue / pearl white)
  const bands = [
    { x0: 0, x1: 171, c1: '#ffe066', c2: '#f5b800' },
    { x0: 171, x1: 342, c1: '#228be6', c2: '#1864ab' },
    { x0: 342, x1: 512, c1: '#ffffff', c2: '#e9eef4' },
  ];

  // Fill background with curved wave shifts along Y for iconic modern beach volleyball flow
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const waveX = (baseX: number, y: number) =>
    baseX + Math.sin((y / H) * Math.PI * 2) * 28;

  for (let b = 0; b < bands.length; b++) {
    const band = bands[b];
    const grad = ctx.createLinearGradient(band.x0, 0, band.x1, H);
    grad.addColorStop(0, band.c1);
    grad.addColorStop(0.55, band.c1);
    grad.addColorStop(1, band.c2);

    // Draw wrapped across seam (-W, 0, +W) so left/right edges tile seamlessly
    for (const shift of [-W, 0, W]) {
      ctx.beginPath();
      for (let y = 0; y <= H; y += 8) {
        const x = waveX(band.x0, y) + shift;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let y = H; y >= 0; y -= 8) {
        ctx.lineTo(waveX(band.x1, y) + shift, y);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  // Subtle curved equatorial & diagonal cross-panel accents + recessed stitched seams
  const drawSeam = (fn: (c: CanvasRenderingContext2D) => void) => {
    // Color seam with slight soft highlight edge
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 34, 58, 0.58)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    fn(ctx);
    ctx.stroke();
    ctx.restore();

    // Recessed groove in bump map for real 3D panel volume under sunlight
    bCtx.save();
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 8;
    bCtx.lineCap = 'round';
    fn(bCtx);
    bCtx.stroke();
    bCtx.restore();
  };

  for (const baseX of [0, 171, 342, 512]) {
    drawSeam((c) => {
      c.beginPath();
      for (let y = 0; y <= H; y += 8) {
        const x = waveX(baseX, y);
        if (y === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    });
  }

  // Secondary cross-seams dividing each color band into realistic stitched panels
  for (const frac of [0.32, 0.68]) {
    drawSeam((c) => {
      c.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = H * frac + Math.sin((x / W) * Math.PI * 6) * 14;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    });
  }

  // Fine dimple/leather micro-texture in bump map
  bCtx.fillStyle = 'rgba(195, 195, 195, 0.25)';
  for (let i = 0; i < 650; i++) {
    const px = ((Math.sin(i * 19.1) * 43758.5) % 1 + 1) % 1;
    const py = ((Math.sin(i * 73.7) * 43758.5) % 1 + 1) % 1;
    bCtx.fillRect(px * W, py * H, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

export class BallVisual {
  public readonly group = new THREE.Group();
  private readonly ballMesh: THREE.Mesh;
  private readonly ballShadow: THREE.Mesh;
  private readonly landingGroup = new THREE.Group();
  private readonly landingOuterRing: THREE.Mesh;
  private readonly landingInnerDisc: THREE.Mesh;
  private readonly landingBeacon: THREE.Mesh;
  private readonly aimReticle: THREE.Group;
  private readonly aimMainRing: THREE.Mesh;
  private readonly aimInnerFill: THREE.Mesh;
  private readonly setReticle: THREE.Group;
  private readonly setPowerDisc: THREE.Mesh;
  private readonly spikePreviewGroup: THREE.Group;
  private readonly spikePreviewRing: THREE.Mesh;
  private readonly spikePreviewDisc: THREE.Mesh;
  private readonly trailInst: THREE.InstancedMesh;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly trailDummy = new THREE.Object3D();
  private readonly trailCount = 10;
  private readonly trailHistory: THREE.Vector3[] = [];
  private readonly serveTossLine: THREE.Line;
  private readonly serveTossLinePositions: Float32Array;
  private readonly serveTossMaxPoints = 120;
  private readonly ballTexture: THREE.CanvasTexture;
  private readonly ballBumpTexture: THREE.CanvasTexture;

  constructor() {
    const r = GAME_CONFIG.ball.radius;
    const ballTex = createVolleyballTextures();
    this.ballTexture = ballTex.map;
    this.ballBumpTexture = ballTex.bumpMap;
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 28, 20),
      new THREE.MeshStandardMaterial({
        map: this.ballTexture,
        bumpMap: this.ballBumpTexture,
        bumpScale: 0.016,
        roughness: 0.48,
        metalness: 0.02,
      })
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;
    this.group.add(this.ballMesh);

    // Soft radial ground contact shadow beneath the ball (z-fight-free via polygonOffset + renderOrder)
    this.ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 4.1, r * 4.1),
      new THREE.MeshBasicMaterial({
        map: getSoftShadowTexture(),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.018;
    this.ballShadow.renderOrder = 2;
    this.group.add(this.ballShadow);

    // Predicted landing marker (high-contrast ring + shrinking inner fill + subtle vertical beacon)
    this.landingOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.74, 32),
      new THREE.MeshBasicMaterial({
        color: 0x12b886,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      })
    );
    this.landingOuterRing.rotation.x = -Math.PI / 2;
    this.landingOuterRing.position.y = 0.03;
    this.landingOuterRing.renderOrder = 3;

    this.landingInnerDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0x12b886,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    this.landingInnerDisc.rotation.x = -Math.PI / 2;
    this.landingInnerDisc.position.y = 0.026;
    this.landingInnerDisc.renderOrder = 2;

    // Subtle vertical light beacon above landing point when ball is incoming to our court
    this.landingBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.24, 1.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x12b886,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.landingBeacon.position.y = 0.76;

    this.landingGroup.add(this.landingOuterRing, this.landingInnerDisc, this.landingBeacon);
    this.group.add(this.landingGroup);

    // Unified High-Contrast Mouse Ground Marker (same crisp tone on BOTH own side & enemy side!)
    this.aimReticle = new THREE.Group();
    // Dark navy outer backing ring for crisp 10:1 contrast against bright sand
    const aimBacking = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.64, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0b2545,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    aimBacking.rotation.x = -Math.PI / 2;
    aimBacking.position.y = 0.032;

    this.aimMainRing = new THREE.Mesh(
      new THREE.RingGeometry(0.41, 0.58, 32),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimMainRing.rotation.x = -Math.PI / 2;
    this.aimMainRing.position.y = 0.036;

    this.aimInnerFill = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 24),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimInnerFill.rotation.x = -Math.PI / 2;
    this.aimInnerFill.position.y = 0.034;

    const aimDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    aimDot.rotation.x = -Math.PI / 2;
    aimDot.position.y = 0.039;

    // 4 crisp crosshair ticks so the pointer pops cleanly at any camera angle
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.24), tickMat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = a;
      tick.position.set(Math.sin(a) * 0.68, 0.037, Math.cos(a) * 0.68);
      this.aimReticle.add(tick);
    }

    this.aimReticle.add(aimBacking, this.aimMainRing, this.aimInnerFill, aimDot);
    this.aimReticle.visible = false;
    this.group.add(this.aimReticle);

    // Own-court Set Target Reticle (same high-contrast cyan tone + dark backing + power-scaled inner fill)
    this.setReticle = new THREE.Group();
    const setBacking = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.66, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0b2545,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    setBacking.rotation.x = -Math.PI / 2;
    setBacking.position.y = 0.033;

    const setRing = new THREE.Mesh(
      new THREE.RingGeometry(0.43, 0.6, 32),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    setRing.rotation.x = -Math.PI / 2;
    setRing.position.y = 0.037;

    this.setPowerDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.setPowerDisc.rotation.x = -Math.PI / 2;
    this.setPowerDisc.position.y = 0.035;

    const setCenter = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    setCenter.rotation.x = -Math.PI / 2;
    setCenter.position.y = 0.04;

    this.setReticle.add(setBacking, setRing, this.setPowerDisc, setCenter);
    this.setReticle.visible = false;
    this.group.add(this.setReticle);

    // Live Spike Landing Preview Marker on opponent court during Stage 2 power bar (with dark contrast backing)
    this.spikePreviewGroup = new THREE.Group();
    const spikeBacking = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0b2545,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    spikeBacking.rotation.x = -Math.PI / 2;
    spikeBacking.position.y = 0.035;

    this.spikePreviewRing = new THREE.Mesh(
      new THREE.RingGeometry(0.49, 0.72, 32),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.spikePreviewRing.rotation.x = -Math.PI / 2;
    this.spikePreviewRing.position.y = 0.04;

    this.spikePreviewDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.47, 24),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.spikePreviewDisc.rotation.x = -Math.PI / 2;
    this.spikePreviewDisc.position.y = 0.037;

    const spikeCross = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    spikeCross.rotation.x = -Math.PI / 2;
    spikeCross.position.y = 0.042;

    this.spikePreviewGroup.add(spikeBacking, this.spikePreviewRing, this.spikePreviewDisc, spikeCross);
    this.spikePreviewGroup.visible = false;
    this.group.add(this.spikePreviewGroup);

    // Ensure every ground reticle/marker uses polygonOffset & renderOrder so ZERO z-fighting occurs against sand/lines
    for (const grp of [this.aimReticle, this.setReticle, this.spikePreviewGroup]) {
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.renderOrder = 4;
          const m = obj.material as THREE.Material;
          m.polygonOffset = true;
          m.polygonOffsetFactor = -6;
          m.polygonOffsetUnits = -6;
        }
      });
    }

    // Tapered Cartoon 3D motion trail for spikes & fast serves (1 InstancedMesh draw call, zero per-frame alloc!)
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.trailInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(r * 0.85, 8, 6),
      this.trailMat,
      this.trailCount
    );
    this.trailInst.frustumCulled = false;
    this.trailInst.visible = false;
    this.group.add(this.trailInst);
    for (let i = 0; i < this.trailCount; i++) {
      this.trailHistory.push(new THREE.Vector3());
    }

    // Dashed preview trajectory for vertical serve toss (height + location preview before launching)
    this.serveTossLinePositions = new Float32Array(this.serveTossMaxPoints * 3);
    const tossGeo = new THREE.BufferGeometry();
    tossGeo.setAttribute('position', new THREE.BufferAttribute(this.serveTossLinePositions, 3));
    this.serveTossLine = new THREE.Line(
      tossGeo,
      new THREE.LineDashedMaterial({
        color: 0xffe066,
        dashSize: 0.28,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    this.serveTossLine.frustumCulled = false;
    this.serveTossLine.visible = false;
    this.group.add(this.serveTossLine);
  }

  public sync(
    state: MatchState,
    dt: number,
    localPlayerId: string,
    liveAim?: LiveAimState
  ): void {
    const ball: BallState = state.ball;
    this.ballMesh.position.set(ball.position.x, ball.position.y, ball.position.z);

    // Spin ball visually (matches slowed ball flight during post-spike slow-mo)
    const ballSpinDt =
      state.postSpikeSlowMoTimer > 0
        ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
        : dt;
    this.ballMesh.rotation.x += ball.spin.x * ballSpinDt;
    this.ballMesh.rotation.y += ball.spin.y * ballSpinDt;
    this.ballMesh.rotation.z += ball.spin.z * ballSpinDt;

    // Soft radial ground contact shadow directly under ball (scales & softens with altitude)
    this.ballShadow.position.set(ball.position.x, 0.016, ball.position.z);
    const hFactor = Math.max(0.38, 1.08 - ball.position.y * 0.085);
    this.ballShadow.scale.set(hFactor, hFactor, 1);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.16,
      0.78 - ball.position.y * 0.09
    );

    // Predicted landing marker
    const pred = ball.prediction;
    const localPlayer = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    const localSide: CourtSide = state.teamSides[localPlayer.team];

    if (ball.inPlay && pred.willLand && state.phase !== 'point_scored') {
      this.landingGroup.visible = true;
      this.landingGroup.position.set(pred.landingPos.x, 0, pred.landingPos.z);

      // Color depends ONLY on whose side it lands on (never changes color for out-of-bounds!)
      const colorHex = pred.landingSide === localSide ? 0x12b886 : 0xff5a5f;

      const outerMat = this.landingOuterRing.material as THREE.MeshBasicMaterial;
      const innerMat = this.landingInnerDisc.material as THREE.MeshBasicMaterial;
      const beaconMat = this.landingBeacon.material as THREE.MeshBasicMaterial;
      outerMat.color.setHex(colorHex);
      innerMat.color.setHex(colorHex);
      beaconMat.color.setHex(colorHex);
      // Show subtle vertical beacon when ball is headed to our side (same whether IN or OUT!)
      this.landingBeacon.visible = pred.landingSide === localSide;
      beaconMat.opacity = 0.16 + Math.max(0, Math.min(0.28, (1.4 - pred.timeToLand) * 0.22));

      // Inner disc grows as ball gets closer to landing!
      const urgency = Math.max(0.15, Math.min(1, 1 - pred.timeToLand / 1.8));
      this.landingInnerDisc.scale.set(urgency, urgency, 1);
      const outerPulse = 1 + Math.sin(state.elapsedSec * 9) * 0.05;
      this.landingOuterRing.scale.set(outerPulse, outerPulse, 1);
    } else {
      this.landingGroup.visible = false;
    }

    // Unified High-Contrast Mouse Ground Marker (same electric-cyan tone on BOTH own court & enemy court!)
    const sc = state.spikeCharge;
    const incoming = state.incomingSpikeTarget;
    const localServing =
      (state.phase === 'serve_ready' || state.phase === 'serve_toss') &&
      state.activeServerId === localPlayerId;
    const isLocalChargingSpike = Boolean(sc && sc.playerId === localPlayerId);

    const setCursorColor = (hex: number) => {
      (this.aimMainRing.material as THREE.MeshBasicMaterial).color.setHex(hex);
      (this.aimInnerFill.material as THREE.MeshBasicMaterial).color.setHex(hex);
    };

    // Gradual ball color transition according to serve toss height (max = intense red only!)
    const ballMat = this.ballMesh.material as THREE.MeshStandardMaterial;
    const isTossColorActive =
      (state.phase === 'serve_ready' && state.serveTossCharging) ||
      (state.phase === 'serve_toss' && state.serveTossHeight > 0);
    if (isTossColorActive) {
      const vis = computeServeTossHeightColor(state.serveTossHeight);
      ballMat.color.setHex(vis.hex);
      ballMat.emissive.setHex(vis.emissiveHex);
      ballMat.emissiveIntensity = vis.emissiveIntensity;
    } else {
      ballMat.color.setHex(0xffffff);
      ballMat.emissive.setHex(0x000000);
      ballMat.emissiveIntensity = 0;
    }

    // Dashed Serve Toss Trajectory Preview (updates live with height & location before launching!)
    const hoverOwnServeZone = Boolean(
      localServing &&
        state.phase === 'serve_ready' &&
        !state.serveCharging &&
        liveAim &&
        liveAim.cursorWorldZ * localSide >= GAME_CONFIG.serve.tossMinZFromNet - 1.2
    );
    const showServeTossPreview =
      localServing &&
      state.phase === 'serve_ready' &&
      (state.serveTossCharging || hoverOwnServeZone);

    if (showServeTossPreview) {
      const previewHeight = state.serveTossCharging ? state.serveTossHeight : 0.42;
      const { points: pts } = computeServeTossPreview(
        ball.position,
        state.serveTossTarget,
        previewHeight
      );
      const count = Math.min(pts.length, this.serveTossMaxPoints);
      for (let i = 0; i < count; i++) {
        this.serveTossLinePositions[i * 3] = pts[i].x;
        this.serveTossLinePositions[i * 3 + 1] = pts[i].y;
        this.serveTossLinePositions[i * 3 + 2] = pts[i].z;
      }
      this.serveTossLine.geometry.setDrawRange(0, count);
      this.serveTossLine.geometry.attributes.position.needsUpdate = true;
      this.serveTossLine.computeLineDistances();
      const lineMat = this.serveTossLine.material as THREE.LineDashedMaterial;
      const vis = computeServeTossHeightColor(previewHeight);
      lineMat.color.setHex(state.serveTossCharging ? vis.hex : 0x00d9ff);
      lineMat.opacity = state.serveTossCharging ? 0.95 : 0.58;
      this.serveTossLine.visible = count >= 2;
    } else {
      this.serveTossLine.visible = false;
    }

    if (localServing && !showServeTossPreview) {
      this.aimReticle.visible = true;
      this.aimReticle.position.set(state.serveAimTarget.x, 0, state.serveAimTarget.z);
      const s = 1.0 + Math.sin(state.elapsedSec * 6) * 0.06;
      this.aimReticle.scale.set(s, 1, s);
      setCursorColor(0x00d9ff);
    } else if (
      state.phase === 'rally' &&
      !localPlayer.setCharging &&
      !isLocalChargingSpike &&
      liveAim
    ) {
      // Always show crisp mouse marker directly under cursor with consistent color (never reveals OUT)
      this.aimReticle.visible = true;
      this.aimReticle.position.set(liveAim.cursorWorldX, 0, liveAim.cursorWorldZ);
      setCursorColor(0x00d9ff);
      const s = 0.96 + Math.sin(performance.now() * 0.01) * 0.04;
      this.aimReticle.scale.set(s, 1, s);
    } else {
      this.aimReticle.visible = false;
    }

    // Own-court Set Target Reticle OR Serve Toss Location Reticle
    if (showServeTossPreview) {
      this.setReticle.visible = true;
      this.setReticle.position.set(state.serveTossTarget.x, 0, state.serveTossTarget.z);
      const hLvl = state.serveTossCharging ? state.serveTossHeight : 0.42;
      const powerScale = Math.max(0.25, Math.min(1.05, hLvl));
      this.setPowerDisc.scale.set(powerScale, powerScale, 1);
      const vis = computeServeTossHeightColor(hLvl);
      const discMat = this.setPowerDisc.material as THREE.MeshBasicMaterial;
      discMat.color.setHex(state.serveTossCharging ? vis.hex : 0x00d9ff);
    } else if (state.phase === 'rally' && localPlayer.setCharging) {
      this.setReticle.visible = true;
      this.setReticle.position.set(localPlayer.setAimTarget.x, 0, localPlayer.setAimTarget.z);
      const powerScale = Math.max(0.2, Math.min(1.05, localPlayer.setCharge));
      this.setPowerDisc.scale.set(powerScale, powerScale, 1);
      const discMat = this.setPowerDisc.material as THREE.MeshBasicMaterial;
      discMat.color.setHex(
        localPlayer.setCharge < 0.75 ? 0x00d9ff : 0xffd43b
      );
    } else {
      this.setReticle.visible = false;
    }

    // Live Spike Preview Marker on the sand:
    // 1) During Stage 2 slow-mo (0.5x): visible IMMEDIATELY to BOTH attacker (0ms local aim) & defenders!
    // 2) Incoming airborne bot spike telegraph: shows on the sand BEFORE the bot hits the ball!
    const spikeCfg = GAME_CONFIG.touch.spike;

    if (sc) {
      const isAttacker = sc.playerId === localPlayerId;
      let targetLanding = sc.predictedLanding;

      // For the local attacker, compute landing spot at 0ms directly from live mouse aim (instant online & offline!)
      if (isAttacker && liveAim) {
        const liveInp = { ...createEmptyInput(), aimX: liveAim.aimX, aimDepth: liveAim.aimDepth };
        const handPos = getSpikeHandPosition(localPlayer, localSide);
        const livePreview = computeSpikeLaunch(
          handPos,
          localSide,
          liveInp,
          sc.grade,
          sc.power,
          state.tick
        );
        targetLanding = livePreview.predictedLanding;
      }

      this.spikePreviewGroup.visible = true;
      this.spikePreviewGroup.position.set(targetLanding.x, 0, targetLanding.z);

      const inGold =
        sc.hasGoldZone &&
        sc.power >= spikeCfg.spikeGoldZoneStart &&
        sc.power <= spikeCfg.spikeGoldZoneEnd;

      // Keep marker color consistent regardless of IN/OUT (never spoil out-of-bounds!)
      let previewHex = 0x00d9ff;
      if (isAttacker && inGold) {
        previewHex = 0xffe066; // Gold Zone!
      } else if (!isAttacker) {
        previewHex = 0xff4d4f; // High-contrast danger ring on defender's sand
      } else if (sc.power > 0.72) {
        previewHex = 0xff922b; // High power orange
      }

      const ringMat = this.spikePreviewRing.material as THREE.MeshBasicMaterial;
      const discMat = this.spikePreviewDisc.material as THREE.MeshBasicMaterial;
      ringMat.color.setHex(previewHex);
      discMat.color.setHex(previewHex);
      ringMat.opacity = 0.98;
      discMat.opacity = 0.46;

      const pulse = 0.96 + Math.sin(performance.now() * 0.018) * 0.1 + sc.power * 0.22;
      this.spikePreviewGroup.scale.set(pulse, 1, pulse);

      // Show vertical beacon at predicted spike landing spot (same whether IN or OUT!)
      this.landingGroup.visible = true;
      this.landingGroup.position.set(targetLanding.x, 0, targetLanding.z);
      this.landingOuterRing.visible = false;
      this.landingInnerDisc.visible = false;
      this.landingBeacon.visible = true;
      const bMat = this.landingBeacon.material as THREE.MeshBasicMaterial;
      bMat.color.setHex(previewHex);
      bMat.opacity = 0.36;
    } else if (incoming && incoming.team !== localPlayer.team) {
      // Opponent bot is airborne choosing a spike spot -> immediately show ground pointer BEFORE ball leaves!
      this.spikePreviewGroup.visible = true;
      this.spikePreviewGroup.position.set(incoming.landingPos.x, 0, incoming.landingPos.z);
      const warnHex = 0xff4d4f;
      const ringMat = this.spikePreviewRing.material as THREE.MeshBasicMaterial;
      const discMat = this.spikePreviewDisc.material as THREE.MeshBasicMaterial;
      ringMat.color.setHex(warnHex);
      discMat.color.setHex(warnHex);
      ringMat.opacity = 0.96;
      discMat.opacity = 0.4;
      const pulse = 0.95 + Math.sin(performance.now() * 0.02) * 0.12;
      this.spikePreviewGroup.scale.set(pulse, 1, pulse);
      this.landingOuterRing.visible = true;
      this.landingInnerDisc.visible = true;
    } else {
      this.spikePreviewGroup.visible = false;
      this.landingOuterRing.visible = true;
      this.landingInnerDisc.visible = true;
    }

    // Pooled tapered cartoon comet trail on fast spikes, serves, and crisp sets (zero GC allocations!)
    const speed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
    const isPowerHit = ball.lastTouchType === 'spike' || ball.lastTouchType === 'serve_jump';
    const isSetHit = ball.lastTouchType === 'set';
    const trailThreshold = isPowerHit ? 9.5 : isSetHit ? 10.2 : 11.8;

    if (ball.inPlay && speed > trailThreshold) {
      if (!this.trailInst.visible) {
        for (let i = 0; i < this.trailCount; i++) {
          this.trailHistory[i].set(ball.position.x, ball.position.y, ball.position.z);
        }
      } else {
        for (let i = this.trailCount - 1; i > 0; i--) {
          this.trailHistory[i].copy(this.trailHistory[i - 1]);
        }
        this.trailHistory[0].set(ball.position.x, ball.position.y, ball.position.z);
      }

      const speedBoost = Math.min(1.22, 0.82 + Math.max(0, speed - trailThreshold) / 28);
      for (let i = 0; i < this.trailCount; i++) {
        const pt = this.trailHistory[i];
        const t = 1 - i / this.trailCount;
        const sc = Math.max(0.1, t * t * 0.9 * speedBoost);
        this.trailDummy.position.copy(pt);
        this.trailDummy.scale.setScalar(sc);
        this.trailDummy.updateMatrix();
        this.trailInst.setMatrixAt(i, this.trailDummy.matrix);
      }
      this.trailInst.instanceMatrix.needsUpdate = true;
      this.trailInst.visible = true;
      if (isPowerHit) {
        const isBlazing = speed > 24.5;
        this.trailMat.color.setHex(isBlazing ? 0xff6b2b : 0xff922b);
        this.trailMat.opacity = isBlazing ? 0.76 : 0.64;
      } else if (isSetHit) {
        this.trailMat.color.setHex(0x99e9f2);
        this.trailMat.opacity = 0.36;
      } else {
        this.trailMat.color.setHex(0xffe066);
        this.trailMat.opacity = 0.48;
      }
    } else {
      this.trailInst.visible = false;
    }
  }

  public setQuality(quality: GraphicsQuality): void {
    const mat = this.ballMesh.material as THREE.MeshStandardMaterial;
    const wantBump = quality === 'low' ? null : this.ballBumpTexture;
    if (mat.bumpMap !== wantBump) {
      mat.bumpMap = wantBump;
      mat.bumpScale = quality === 'low' ? 0 : 0.016;
      mat.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.ballTexture.dispose();
    this.ballBumpTexture.dispose();
    this.trailInst.geometry.dispose();
    this.trailMat.dispose();
  }
}
