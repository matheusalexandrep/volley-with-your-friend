import * as THREE from 'three';
import { DEFAULT_APPEARANCE } from '../core/Storage';
import { GAME_CONFIG } from '../game/config';
import {
  CHARACTER_LAYERS,
  type CharacterAppearance,
  type CharacterLayer,
  type GraphicsQuality,
  type MatchState,
  type PlayerState,
  type SimEvent,
  type TeamId,
  type Vec3,
} from '../game/types';
import type { LiveAimState } from '../input/HumanInput';
import { BallVisual } from './BallMesh';
import { BeachMap, type MapDefinition, type MapInstance } from './BeachMap';
import { createBeachEnvironment } from './BeachTextures';
import { DebugOverlay3D } from './DebugOverlay3D';
import { MatchCrowdDirector, type MatchEventBus } from './MatchEventBus';
import type { NpcFrameInput } from './NpcSystem';
import type { PlayerAnimContext } from './PlayerAnimator';
import { PlayerMesh } from './PlayerMesh';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin?: THREE.Vector3;
  baseScale: number;
}

interface RingEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

const MAX_PARTICLES = 96;

export class SceneRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly debugOverlay: DebugOverlay3D;

  private readonly container: HTMLElement;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture | null = null;
  private mapInstance: MapInstance;
  private readonly crowdDirector = new MatchCrowdDirector();
  private lastMatchState: MatchState | null = null;
  private readonly cameraForwardTmp = new THREE.Vector3(0, 0, -1);
  private readonly npcFrameReusable: NpcFrameInput = {
    timeSec: 0,
    ballPos: { x: 0, y: 1.8, z: 0 },
    ballInPlay: false,
    playerPositions: [],
    cameraPos: { x: 0, y: 6.4, z: 15 },
    cameraForward: { x: 0, y: -0.25, z: -0.96 },
  };
  private readonly ballVisual: BallVisual;
  private readonly playerMeshes = new Map<string, PlayerMesh>();
  private readonly playerTeams = new Map<string, TeamId>();
  private readonly sprintDustCooldown = new Map<string, number>();
  private lastTeamSides: Record<TeamId, 1 | -1> = { A: 1, B: -1 };
  private previewMesh: PlayerMesh | null = null;
  private localAppearance: CharacterAppearance = { ...DEFAULT_APPEARANCE };
  private localPlayerIdLast = 'A-0';
  private readonly particles: Particle[] = [];
  private readonly rings: RingEffect[] = [];
  private readonly particleGeo = new THREE.DodecahedronGeometry(0.105, 0);
  private readonly sandPuffGeo = new THREE.SphereGeometry(0.085, 8, 6);
  private readonly confettiGeo = new THREE.PlaneGeometry(0.14, 0.085);
  private readonly impactRingGeo = new THREE.RingGeometry(0.24, 0.36, 24);
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayNdc = new THREE.Vector2();
  private readonly rayHit = new THREE.Vector3();

  private camPos = new THREE.Vector3(0, 6, 15);
  private camLookAt = new THREE.Vector3(0, 1.8, 0);
  private currentFov: number = GAME_CONFIG.camera.fov;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private cameraLandingDip = 0;
  private crowdExcitement = 0;
  private elapsedMenuSec = 0;
  private quality: GraphicsQuality = 'low';
  private qualityInitialized = false;

  constructor(
    container: HTMLElement,
    mapDef: MapDefinition = BeachMap,
    initialQuality: GraphicsQuality = 'low'
  ) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: initialQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Atmospheric coastal haze seamlessly matched to sky horizon & ocean fade (#c4eefb)
    this.scene.fog = new THREE.FogExp2(0xc4eefb, 0.0042);

    this.camera = new THREE.PerspectiveCamera(
      GAME_CONFIG.camera.fov,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.45,
      300
    );

    // Warm sunny beach hemisphere bounce (crisp sky cyan above, golden sunlit sand below)
    this.hemiLight = new THREE.HemisphereLight(0xb5eeff, 0xf2cb8e, 1.0);
    this.scene.add(this.hemiLight);

    // Primary golden beach sunlight angled from front-right-above (lights faces in customizer + both court sides!)
    this.sunLight = new THREE.DirectionalLight(0xfff5d8, 1.42);
    this.sunLight.position.set(22, 30, 16);
    this.sunLight.castShadow = false;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 84;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    // Lightweight zero-shadow coastal sky rim/fill from the ocean side so characters pop cleanly from BOTH Team A & B!
    const coastalFill = new THREE.DirectionalLight(0xb3eeff, 0.48);
    coastalFill.position.set(-20, 16, -28);
    this.scene.add(coastalFill);

    this.mapInstance = mapDef.build(this.scene);
    this.mapInstance.attachEventBus?.(this.crowdDirector.bus);

    this.ballVisual = new BallVisual();
    this.scene.add(this.ballVisual.group);

    this.debugOverlay = new DebugOverlay3D();
    this.scene.add(this.debugOverlay.group);

    this.applyQuality(initialQuality);
    window.addEventListener('resize', this.onResize);
  }

  public applyQuality(quality: GraphicsQuality): void {
    if (this.qualityInitialized && this.quality === quality) return;
    this.qualityInitialized = true;
    this.quality = quality;
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('quality-low', quality === 'low');
    }
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      // Crisp 1x pixel ratio (now blazing fast thanks to InstancedMesh draw-call cuts!), no shadow pass, no PMREM
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.scene.environment = null;
      this.hemiLight.intensity = 1.02;
      this.sunLight.intensity = 1.42;
    } else if (quality === 'medium') {
      if (!this.envTexture) {
        this.envTexture = createBeachEnvironment(this.renderer);
      }
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.45;
      this.hemiLight.intensity = 0.84;
      this.sunLight.intensity = 1.45;
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    } else {
      if (!this.envTexture) {
        this.envTexture = createBeachEnvironment(this.renderer);
      }
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.52;
      this.hemiLight.intensity = 0.8;
      this.sunLight.intensity = 1.48;
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.mapInstance.setQuality?.(quality);
    this.ballVisual.setQuality(quality);
    for (const pm of this.playerMeshes.values()) {
      pm.setQuality(quality);
    }
  }

  public getCrowdEventBus(): MatchEventBus {
    return this.crowdDirector.bus;
  }

  public resetEntities(): void {
    for (const pm of this.playerMeshes.values()) {
      this.scene.remove(pm.root);
      pm.dispose();
    }
    this.playerMeshes.clear();
    this.playerTeams.clear();
    this.sprintDustCooldown.clear();
    this.lastMatchState = null;
    this.crowdDirector.reset();
  }

  public spawnBurst(
    pos: Vec3,
    colorHex: number,
    count: number,
    speed = 4.5,
    kind: 'spark' | 'sand' = 'spark'
  ): void {
    const cap = this.quality === 'low' ? 32 : MAX_PARTICLES;
    const actualCount = this.quality === 'low' ? Math.max(2, Math.floor(count * 0.35)) : count;
    const geo = kind === 'sand' ? this.sandPuffGeo : this.particleGeo;
    for (let i = 0; i < actualCount; i++) {
      if (this.particles.length >= cap) break;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: kind === 'sand' ? 0.62 : 0.92,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * (kind === 'sand' ? 0.24 : 0.08),
        pos.y,
        pos.z + (Math.random() - 0.5) * (kind === 'sand' ? 0.24 : 0.08)
      );
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const upVel = kind === 'sand' ? 0.9 + Math.random() * 1.9 : 1.8 + Math.random() * 3.4;
      const vel = new THREE.Vector3(Math.cos(a) * spd, upVel, Math.sin(a) * spd);
      const life = kind === 'sand' ? 0.34 + Math.random() * 0.14 : 0.42;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life,
        maxLife: life,
        gravity: kind === 'sand' ? 6.5 : 11,
        baseScale: kind === 'sand' ? 0.75 + Math.random() * 0.5 : 1.0,
      });
    }
  }

  /** Subtle expanding ring on sand impacts or powerful mid-air spikes */
  private spawnImpactRing(
    pos: Vec3,
    colorHex: number,
    flatOnGround: boolean,
    endScale = 2.4,
    duration = 0.32,
    opacity = 0.68
  ): void {
    if (this.quality === 'low' && this.rings.length > 4) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.impactRingGeo, mat);
    mesh.position.set(pos.x, flatOnGround ? 0.025 : pos.y, pos.z);
    if (flatOnGround) {
      mesh.rotation.x = -Math.PI / 2;
    } else {
      mesh.lookAt(this.camera.position);
    }
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);
    this.rings.push({
      mesh,
      life: duration,
      maxLife: duration,
      startScale: 0.35,
      endScale,
      baseOpacity: opacity,
    });
  }

  /** Tasteful celebratory confetti burst over the scoring team's court */
  private spawnPointConfetti(team: TeamId): void {
    const side = this.lastTeamSides[team] ?? 1;
    const palette = [0xffd43b, 0xff6b6b, 0x20c997, 0x339af0, 0xf06595, 0xffffff];
    const count = this.quality === 'low' ? 10 : 22;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 6.5,
        2.6 + Math.random() * 1.4,
        side * (2.2 + Math.random() * 3.8)
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2.8,
        1.6 + Math.random() * 2.4,
        (Math.random() - 0.5) * 2.8
      );
      const spin = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );
      const life = 1.15 + Math.random() * 0.45;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life,
        maxLife: life,
        gravity: 3.1,
        spin,
        baseScale: 1.0,
      });
    }
  }

  public handleEvents(events: SimEvent[]): void {
    this.crowdDirector.processSimEvents(events, this.lastMatchState);
    for (const ev of events) {
      if (ev.type === 'touch' && ev.touch) {
        const col =
          ev.touch.goldBonus
            ? 0xffe066
            : ev.touch.grade === 'perfect'
              ? 0xffe066
              : ev.touch.grade === 'good'
                ? 0x63e6be
                : 0xff8787;
        const isSpike = ev.touch.touchType === 'spike' || ev.touch.touchType === 'serve_jump';
        const count = ev.touch.goldBonus ? 18 : isSpike || ev.touch.touchType === 'block' ? 12 : 6;
        this.spawnBurst(
          ev.touch.position,
          col,
          count,
          ev.touch.goldBonus ? 7.0 : ev.touch.grade === 'perfect' ? 5.4 : 3.6
        );
        // Subtle mid-air shockwave ring on powerful spikes, serves, and blocks!
        if (
          (isSpike || ev.touch.touchType === 'block') &&
          ev.touch.grade !== 'bad'
        ) {
          this.spawnImpactRing(
            ev.touch.position,
            ev.touch.goldBonus ? 0xffe066 : isSpike ? 0xff922b : 0x63e6be,
            false,
            ev.touch.goldBonus ? 3.2 : 2.3,
            0.28,
            0.72
          );
        }
        // Camera shake proportional to spike, jump-serve, and roof-block impacts!
        if (isSpike && ev.touch.grade !== 'bad') {
          const pwr = ev.touch.power ?? ev.intensity ?? 0.5;
          const baseServe = ev.touch.touchType === 'serve_jump' ? GAME_CONFIG.camera.serveShakeIntensity : 0.14;
          this.shakeIntensity = Math.max(
            this.shakeIntensity,
            (baseServe + pwr * 0.4) * (ev.touch.goldBonus ? 1.35 : 1.0)
          );
          this.shakeTimer = 0.26;
        } else if (ev.touch.touchType === 'block' && ev.touch.grade !== 'bad') {
          this.shakeIntensity = Math.max(this.shakeIntensity, GAME_CONFIG.camera.blockShakeIntensity);
          this.shakeTimer = Math.max(this.shakeTimer, 0.18);
        } else if (ev.touch.touchType === 'serve_underhand' && ev.touch.grade === 'perfect') {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
          this.shakeTimer = Math.max(this.shakeTimer, 0.14);
        }
      } else if (ev.type === 'dive' && ev.position) {
        this.spawnBurst({ x: ev.position.x, y: 0.14, z: ev.position.z }, 0xf3d5a5, 11, 3.6, 'sand');
        this.spawnImpactRing({ x: ev.position.x, y: 0.02, z: ev.position.z }, 0xf3d5a5, true, 2.2, 0.34, 0.5);
      } else if (ev.type === 'ground_bounce' && ev.position) {
        this.spawnBurst({ x: ev.position.x, y: 0.1, z: ev.position.z }, 0xf0c98d, 9, 2.9, 'sand');
        this.spawnImpactRing({ x: ev.position.x, y: 0.02, z: ev.position.z }, 0xfff3d6, true, 2.4, 0.36, 0.6);
      } else if (ev.type === 'net_hit') {
        this.mapInstance.triggerNetRipple?.(ev.position?.x ?? 0, ev.intensity ?? 1.0);
      } else if (ev.type === 'point') {
        this.crowdExcitement = 1.0;
        if (ev.point?.winner) {
          const winTeam = ev.point.winner;
          this.spawnPointConfetti(winTeam);
          for (const [id, pm] of this.playerMeshes) {
            if (this.playerTeams.get(id) === winTeam) {
              pm.triggerCelebration(1.45);
            }
          }
        }
      }
    }
  }

  public setLocalAppearance(appearance: CharacterAppearance): void {
    this.localAppearance = { ...appearance };
    if (this.previewMesh) {
      this.previewMesh.applyAppearance(this.localAppearance);
    }
    const activeLocal = this.playerMeshes.get(this.localPlayerIdLast);
    if (activeLocal) {
      activeLocal.applyAppearance(this.localAppearance);
    }
  }

  public setPreviewLayerVisibility(visibility: Partial<Record<CharacterLayer, boolean>>): void {
    this.ensurePreviewMesh().setLayerVisibility(visibility);
  }

  public resetPreviewLayers(): void {
    if (!this.previewMesh) return;
    const allVisible = {} as Record<CharacterLayer, boolean>;
    for (const layer of CHARACTER_LAYERS) allVisible[layer] = true;
    this.previewMesh.setLayerVisibility(allVisible);
  }

  private ensurePreviewMesh(): PlayerMesh {
    if (!this.previewMesh) {
      const dummyPlayer: PlayerState = {
        id: 'preview-local',
        name: 'Preview',
        team: 'A',
        slotIndex: 0,
        controller: 'local',
        position: { x: 0, y: 0, z: 4.8 },
        velocity: { x: 0, y: 0, z: 0 },
        facingYaw: 0,
        isGrounded: true,
        diveTimer: 0,
        diveRecoveryTimer: 0,
        diveCooldownTimer: 0,
        diveDirX: 0,
        diveDirZ: -1,
        touchCooldown: 0,
        primaryBufferTimer: 0,
        secondaryBufferTimer: 0,
        setCharging: false,
        setCharge: 0,
        setChargeDir: 1,
        releasedSetPower: 0.45,
        setAimTarget: { x: 0, y: 0.04, z: 1.35 },
        lastAction: 'none',
        actionAnimTimer: 0,
        isBlocking: false,
        isFrontRow: true,
        carryContactTimer: 0,
        aiRole: 'Local',
        aiState: 'idle',
        aiTargetX: 0,
        aiTargetZ: 4.8,
      };
      this.previewMesh = new PlayerMesh(dummyPlayer, true, this.localAppearance, false);
      this.previewMesh.root.position.set(0, 0, 4.8);
      this.scene.add(this.previewMesh.root);
    }
    return this.previewMesh;
  }

  public renderMenuBackdrop(dt: number, showLocalCharacter = false): void {
    this.elapsedMenuSec += dt;
    this.camera.getWorldDirection(this.cameraForwardTmp);
    this.npcFrameReusable.timeSec = this.elapsedMenuSec;
    this.npcFrameReusable.ballPos = { x: 0, y: 1.8, z: 0 };
    this.npcFrameReusable.ballInPlay = false;
    this.npcFrameReusable.playerPositions.length = 0;
    this.npcFrameReusable.cameraPos = {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z,
    };
    this.npcFrameReusable.cameraForward = {
      x: this.cameraForwardTmp.x,
      y: this.cameraForwardTmp.y,
      z: this.cameraForwardTmp.z,
    };
    this.mapInstance.update(this.elapsedMenuSec, 0.12, this.npcFrameReusable, dt);
    this.ballVisual.group.visible = false;
    for (const pm of this.playerMeshes.values()) pm.root.visible = false;

    if (showLocalCharacter) {
      const preview = this.ensurePreviewMesh();
      preview.root.visible = true;
      preview.root.position.set(-1.35, 0, 4.8);
      preview.syncShowcase(dt, 0.35 + Math.sin(this.elapsedMenuSec * 0.55) * 0.2);

      // Frame character cleanly on the left side while Main Menu card sits neatly to the right
      const targetPos = new THREE.Vector3(-0.25, 1.55, 8.9);
      const targetLook = new THREE.Vector3(-0.35, 1.05, 4.8);
      const smooth = 1 - Math.exp(-5 * Math.max(0.001, dt));
      this.camPos.lerp(targetPos, smooth);
      this.camLookAt.lerp(targetLook, smooth);
      if (Math.abs(this.currentFov - 44) > 0.1) {
        this.currentFov += (44 - this.currentFov) * smooth;
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLookAt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.previewMesh) this.previewMesh.root.visible = false;

    const angle = this.elapsedMenuSec * 0.14;
    const radius = 17.5;
    const smooth = 1 - Math.exp(-5 * Math.max(0.001, dt));
    const orbitPos = new THREE.Vector3(
      Math.sin(angle) * radius,
      6.4 + Math.sin(this.elapsedMenuSec * 0.4) * 0.6,
      Math.cos(angle) * radius
    );
    const orbitLook = new THREE.Vector3(0, 1.8, 0);
    this.camPos.lerp(orbitPos, smooth);
    this.camLookAt.lerp(orbitLook, smooth);
    if (Math.abs(this.currentFov - GAME_CONFIG.camera.fov) > 0.1) {
      this.currentFov += (GAME_CONFIG.camera.fov - this.currentFov) * smooth;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Close-up beach showcase camera for the real-time Character Customizer screen.
   * Frames the character on the left half of the viewport so the tabbed editor sits on the right.
   */
  public renderCustomizerPreview(
    dt: number,
    yaw: number,
    focus: 'full' | 'head'
  ): void {
    this.elapsedMenuSec += dt;
    this.camera.getWorldDirection(this.cameraForwardTmp);
    this.npcFrameReusable.timeSec = this.elapsedMenuSec;
    this.npcFrameReusable.ballPos = { x: 0, y: 1.6, z: 4.8 };
    this.npcFrameReusable.ballInPlay = false;
    this.npcFrameReusable.playerPositions.length = 0;
    this.npcFrameReusable.cameraPos = {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z,
    };
    this.npcFrameReusable.cameraForward = {
      x: this.cameraForwardTmp.x,
      y: this.cameraForwardTmp.y,
      z: this.cameraForwardTmp.z,
    };
    this.mapInstance.update(this.elapsedMenuSec, 0.08, this.npcFrameReusable, dt);
    this.ballVisual.group.visible = false;
    for (const pm of this.playerMeshes.values()) pm.root.visible = false;

    const preview = this.ensurePreviewMesh();
    preview.root.visible = true;
    preview.root.position.set(0, 0, 4.8);
    preview.syncShowcase(dt, yaw);

    const isHead = focus === 'head';
    // Shift camera/lookAt slightly right (+X) so the character sits centered in the left showcase space
    const desiredPos = isHead
      ? new THREE.Vector3(0.52, 1.66, 6.5)
      : new THREE.Vector3(0.95, 1.32, 8.15);
    const desiredLook = isHead
      ? new THREE.Vector3(0.42, 1.61, 4.8)
      : new THREE.Vector3(0.75, 0.94, 4.8);
    const desiredFov = isHead ? 36 : 40;

    const smooth = 1 - Math.exp(-8 * Math.max(0.001, dt));
    this.camPos.lerp(desiredPos, smooth);
    this.camLookAt.lerp(desiredLook, smooth);
    if (Math.abs(this.currentFov - desiredFov) > 0.05) {
      this.currentFov += (desiredFov - this.currentFov) * smooth;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Projects screen pointer coordinates (NDC [-1..1]) directly onto the 3D court sand:
   * - `aimX`/`aimDepth`: target on opponent's court (serves, spikes, tips)
   * - `setTargetX`/`setTargetZ`: target on own court (mouse-targeted setting!)
   */
  public projectPointerToCourtAim(
    ndcX: number,
    ndcY: number,
    localSide: 1 | -1,
    sensitivity: number,
    isServePrep = false
  ): {
    aimX: number;
    aimDepth: number;
    setTargetX: number;
    setTargetZ: number;
    cursorWorldX: number;
    cursorWorldZ: number;
  } {
    const court = GAME_CONFIG.court;
    const setCfg = GAME_CONFIG.touch.set;
    const srvCfg = GAME_CONFIG.serve;
    const oppSide: 1 | -1 = localSide === 1 ? -1 : 1;

    this.camera.updateMatrixWorld();
    this.rayNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.rayNdc, this.camera);

    const ray = this.raycaster.ray;
    let worldX = 0;
    let depthZMag = court.halfLength * 0.65;
    let ownZMag: number = isServePrep ? srvCfg.tossMinZFromNet : setCfg.minNetZ;
    let rawCursorZ = oppSide * 5.0;

    const hitGround = ray.intersectPlane(this.groundPlane, this.rayHit);
    const outMarginX = 1.35;
    const outMarginZ = 1.4;
    const maxDepthZ = court.halfLength + outMarginZ;
    const maxServeZ = court.serveLineZ + court.serveZoneDepth;

    if (hitGround && ray.direction.y < -0.02) {
      // Intersected the sand plane
      worldX = this.rayHit.x;
      rawCursorZ = this.rayHit.z;
      const oppZ = this.rayHit.z * oppSide;
      const ownZ = this.rayHit.z * localSide;
      if (oppZ >= 0) {
        depthZMag = Math.max(1.8, Math.min(maxDepthZ, oppZ));
        // Cursor is over opponent side -> clamp own-side target to front limit
        ownZMag = isServePrep ? srvCfg.tossMinZFromNet : setCfg.minNetZ;
      } else {
        // Cursor is over our own side of the net
        depthZMag = 1.8;
        ownZMag = isServePrep
          ? Math.max(srvCfg.tossMinZFromNet, Math.min(maxServeZ, ownZ))
          : Math.max(setCfg.minNetZ, Math.min(setCfg.maxOwnZ, ownZ));
      }
    } else {
      // Cursor pointed above horizon -> intersect vertical plane behind opponent baseline for accurate lateral aim
      const backPlane = new THREE.Plane(new THREE.Vector3(0, 0, -oppSide), maxDepthZ);
      if (ray.intersectPlane(backPlane, this.rayHit)) {
        worldX = this.rayHit.x;
      } else {
        worldX = ndcX * localSide * (court.halfWidth + outMarginX) * 1.4;
      }
      depthZMag = maxDepthZ;
      rawCursorZ = oppSide * maxDepthZ;
      ownZMag = isServePrep ? srvCfg.tossMinZFromNet : setCfg.minNetZ;
    }

    // Opponent court aim: extends slightly outside sidelines & baseline so player can genuinely aim/miss OUT!
    const maxAimX = court.halfWidth + outMarginX;
    const rawAimX = (worldX / maxAimX) * localSide * sensitivity;
    const aimX = Math.max(-1, Math.min(1, rawAimX));

    const depthNorm = Math.max(0, Math.min(1, (depthZMag - 1.8) / (maxDepthZ - 1.8)));
    const centeredDepth = (depthNorm * 2 - 1) * (0.75 + sensitivity * 0.25);
    const aimDepth = Math.max(-1, Math.min(1, centeredDepth));

    // Own court target: during serve_ready maps 1:1 over server's toss zone; during rally maps over own court
    const maxSetX = isServePrep
      ? court.halfWidth + court.serveZoneExtraX
      : court.halfWidth - 0.4;
    const setTargetX = isServePrep
      ? Math.max(-1, Math.min(1, (worldX / maxSetX) * localSide))
      : Math.max(-1, Math.min(1, (worldX / maxSetX) * localSide * sensitivity));
    const cursorOnOwnSide = hitGround && ray.direction.y < -0.02 && rawCursorZ * localSide > 0;
    const rawSetTargetZ = isServePrep
      ? Math.max(
          0,
          Math.min(1, (ownZMag - srvCfg.tossMinZFromNet) / (maxServeZ - srvCfg.tossMinZFromNet))
        )
      : Math.max(
          0,
          Math.min(1, (ownZMag - setCfg.minNetZ) / (setCfg.maxOwnZ - setCfg.minNetZ))
        );
    // Keep a clean >0 sentinel whenever pointer is on own side during rally (0 strictly means opponent court)
    const setTargetZ = isServePrep
      ? rawSetTargetZ
      : cursorOnOwnSide
        ? Math.max(0.01, rawSetTargetZ)
        : 0;

    const maxCursorX = isServePrep ? Math.max(maxAimX, maxSetX) : maxAimX;
    const maxCursorZ = isServePrep ? maxServeZ : maxDepthZ;
    const cursorWorldX = Math.max(-maxCursorX, Math.min(maxCursorX, worldX));
    const cursorWorldZ = Math.max(-maxCursorZ, Math.min(maxCursorZ, rawCursorZ));

    return { aimX, aimDepth, setTargetX, setTargetZ, cursorWorldX, cursorWorldZ };
  }

  public snapCameraToPlayer(state: MatchState, localPlayerId: string): void {
    const camCfg = GAME_CONFIG.camera;
    const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    const side = state.teamSides[local.team];
    const desiredZ = local.position.z + side * camCfg.followDistance;
    const clampedZ = side === 1 ? Math.max(desiredZ, camCfg.minBackZ) : Math.min(desiredZ, -camCfg.minBackZ);
    this.camPos.set(local.position.x * 0.42, camCfg.followHeight, clampedZ);
    this.camLookAt.set(local.position.x * 0.2, 1.35, side * 1.2);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
  }

  public renderMatch(
    state: MatchState,
    realDt: number,
    localPlayerId = 'A-0',
    authGhostPos?: Vec3 | null,
    timeScale = 1.0,
    liveAim?: LiveAimState
  ): void {
    const simDt = realDt * timeScale;
    this.localPlayerIdLast = localPlayerId;
    this.lastMatchState = state;
    if (this.previewMesh) this.previewMesh.root.visible = false;
    this.ballVisual.group.visible = true;
    this.crowdExcitement = Math.max(0, this.crowdExcitement - simDt * 0.55);
    this.crowdDirector.updateFromState(state, simDt);

    this.camera.getWorldDirection(this.cameraForwardTmp);
    this.npcFrameReusable.timeSec = state.elapsedSec;
    this.npcFrameReusable.ballPos = state.ball.position;
    this.npcFrameReusable.ballInPlay = state.ball.inPlay;
    this.npcFrameReusable.playerPositions.length = 0;
    for (const pl of state.players) {
      this.npcFrameReusable.playerPositions.push(pl.position);
    }
    this.npcFrameReusable.cameraPos = {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z,
    };
    this.npcFrameReusable.cameraForward = {
      x: this.cameraForwardTmp.x,
      y: this.cameraForwardTmp.y,
      z: this.cameraForwardTmp.z,
    };
    this.mapInstance.update(state.elapsedSec, this.crowdExcitement, this.npcFrameReusable, realDt);

    // Sync player meshes (ONLY local player uses custom appearance; bots & other players keep defaults!)
    this.lastTeamSides = state.teamSides;
    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      this.playerTeams.set(p.id, p.team);
      let pm = this.playerMeshes.get(p.id);
      if (!pm) {
        const isLoc = p.id === localPlayerId;
        pm = new PlayerMesh(p, isLoc, isLoc ? this.localAppearance : null, true);
        pm.setQuality(this.quality);
        this.playerMeshes.set(p.id, pm);
        this.scene.add(pm.root);
      }
      pm.root.visible = true;
      const animCtx: PlayerAnimContext = {
        phase: state.phase,
        courtSide: state.teamSides[p.team],
        ballPos: state.ball.position,
        ballVel: state.ball.velocity,
        ballInPlay: state.ball.inPlay,
        isActiveServer: p.id === state.activeServerId,
        serveCharging: state.serveCharging,
        serveCharge: state.serveCharge,
        serveTossCharging: state.serveTossCharging,
        serveTossHeight: state.serveTossHeight,
        serveAimTarget: state.serveAimTarget,
        isChargingSpike: Boolean(state.spikeCharge && state.spikeCharge.playerId === p.id),
        spikeChargePower: state.spikeCharge?.playerId === p.id ? state.spikeCharge.power : 0,
        spikeChargeGrade: state.spikeCharge?.playerId === p.id ? state.spikeCharge.grade : null,
      };
      const cues = pm.sync(p, simDt, animCtx);

      // Subtle local camera landing micro-dip (feels weighty & grounded without jarring vision)
      if (p.id === localPlayerId && cues.justLanded && cues.landingImpactSpeed > 3.2) {
        const impactRatio = Math.min(1, (cues.landingImpactSpeed - 2.5) / 7.0);
        this.cameraLandingDip = Math.max(
          this.cameraLandingDip,
          GAME_CONFIG.camera.landingDip * impactRatio
        );
      }

      // Athletic beach sand puffs on takeoffs, cushioned landings, hard starts, brakes, dive slides & sprints
      const cd = Math.max(0, (this.sprintDustCooldown.get(p.id) ?? 0) - simDt);
      const isLow = this.quality === 'low';
      if (cues.justJumped) {
        this.spawnBurst({ x: p.position.x, y: 0.08, z: p.position.z }, 0xf5d6a0, isLow ? 3 : 6, 2.3, 'sand');
      } else if (cues.justLanded) {
        this.spawnBurst({ x: p.position.x, y: 0.07, z: p.position.z }, 0xf2cd91, isLow ? 3 : 7, 2.6, 'sand');
      } else if (cues.justBrakedHard) {
        this.spawnBurst({ x: p.position.x, y: 0.06, z: p.position.z }, 0xf3d29b, isLow ? 2 : 5, 2.1, 'sand');
      } else if (cues.justStartedSprint) {
        this.spawnBurst({ x: p.position.x, y: 0.06, z: p.position.z }, 0xf5d9a8, isLow ? 2 : 4, 1.8, 'sand');
      } else if (cues.isSlidingDive && cd <= 0) {
        this.spawnBurst({ x: p.position.x, y: 0.07, z: p.position.z }, 0xf3d5a5, isLow ? 2 : 4, 2.0, 'sand');
        this.sprintDustCooldown.set(p.id, 0.09);
      } else if (!isLow && p.isGrounded) {
        const spd = Math.hypot(p.velocity.x, p.velocity.z);
        if (spd > 4.2 && cd <= 0) {
          this.spawnBurst({ x: p.position.x, y: 0.06, z: p.position.z }, 0xf5d9a8, 2, 1.35, 'sand');
          this.sprintDustCooldown.set(p.id, 0.2);
        } else {
          this.sprintDustCooldown.set(p.id, cd);
        }
      } else {
        this.sprintDustCooldown.set(p.id, cd);
      }
    }
    for (const [id, pm] of this.playerMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(pm.root);
        pm.dispose();
        this.playerMeshes.delete(id);
        this.playerTeams.delete(id);
        this.sprintDustCooldown.delete(id);
      }
    }

    // Sync ball & debug overlay
    this.ballVisual.sync(state, simDt, localPlayerId, liveAim);
    this.debugOverlay.sync(state, authGhostPos);

    // Update particles (also slowed during spike slow-mo!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= simDt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        pt.vel.y -= pt.gravity * simDt;
        pt.mesh.position.addScaledVector(pt.vel, simDt);
        if (pt.spin) {
          pt.mesh.rotation.x += pt.spin.x * simDt;
          pt.mesh.rotation.y += pt.spin.y * simDt;
          pt.mesh.rotation.z += pt.spin.z * simDt;
        }
        const ratio = pt.life / pt.maxLife;
        pt.mesh.scale.setScalar(ratio * pt.baseScale);
        (pt.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      }
    }

    // Update expanding impact rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= simDt;
      if (rg.life <= 0) {
        this.scene.remove(rg.mesh);
        (rg.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      } else {
        const progress = 1 - rg.life / rg.maxLife;
        const sc = rg.startScale + (rg.endScale - rg.startScale) * (1 - (1 - progress) * (1 - progress));
        rg.mesh.scale.setScalar(sc);
        (rg.mesh.material as THREE.MeshBasicMaterial).opacity = rg.baseOpacity * (1 - progress);
      }
    }

    // Update third-person camera (uses realDt so slow-mo zoom & impact shake feel crisp!)
    this.updateThirdPersonCamera(state, realDt, localPlayerId);

    this.renderer.render(this.scene, this.camera);
  }

  private updateThirdPersonCamera(state: MatchState, dt: number, localPlayerId: string): void {
    const camCfg = GAME_CONFIG.camera;
    const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    const side = state.teamSides[local.team]; // +1 => behind +Z looking to -Z; -1 => behind -Z looking to +Z
    const ball = state.ball;
    const pred = ball.prediction;

    // Detect incoming ball heading to our court (enemy serve or spike) so landing spot is ALWAYS framed
    const incomingToUs = ball.inPlay && pred.willLand && pred.landingSide === side;
    const focusX = incomingToUs ? pred.landingPos.x * 0.55 + ball.position.x * 0.45 : ball.position.x;

    // Pull back & slightly elevate when enemy serves or spikes deep so our entire backcourt + corners stay visible
    const incomingDepthBoost = incomingToUs
      ? Math.max(0, Math.min(2.6, (Math.abs(pred.landingPos.z) - 3.5) * 0.42))
      : 0;
    const enemyServing =
      (state.phase === 'serve_ready' || state.phase === 'serve_toss') &&
      state.servingTeam !== local.team;
    const servePullback = enemyServing ? 1.5 : 0;

    // Keep camera centered enough to always show both sidelines & corners
    const rawDesiredX = local.position.x * 0.42 + focusX * camCfg.ballBiasX;
    let desiredX = Math.max(-4.2, Math.min(4.2, rawDesiredX));

    const baseBackZ = Math.max(camCfg.minBackZ, Math.abs(local.position.z) + camCfg.followDistance * 0.72);
    const totalBackZ = baseBackZ + incomingDepthBoost + servePullback;
    let desiredZ = side * Math.min(22.0, totalBackZ);

    const heightBoost =
      Math.min(2.2, Math.max(0, (ball.position.y - 3.0) * 0.28)) +
      (incomingToUs ? 0.85 : 0) +
      (enemyServing ? 0.6 : 0) +
      Math.min(1, local.position.y / 1.4) * camCfg.jumpLift;
    let desiredY = camCfg.followHeight + heightBoost;

    // Look point balances our own court landing zone + net + opponent court
    let lookX = Math.max(-3.0, Math.min(3.0, local.position.x * 0.22 + focusX * 0.36));
    let lookY = Math.max(0.95, Math.min(2.6, 1.15 + ball.position.y * camCfg.ballBiasY));
    let lookZ: number;
    if (incomingToUs) {
      // Frame our court landing spot and the net together
      lookZ = pred.landingPos.z * 0.48 + side * 0.6;
    } else if (enemyServing) {
      // Show both our receiving court and the enemy server across the net
      lookZ = side * 0.8;
    } else {
      lookZ = ball.position.z * 0.24 + side * 0.4;
    }

    const sc = state.spikeCharge;
    const isLocalSlowMoSpike = Boolean(sc && sc.useSlowMo && sc.playerId === localPlayerId);
    const isDefendingSlowMoSpike = Boolean(sc && sc.useSlowMo && sc.playerId !== localPlayerId);

    // Subtle dramatic zoom for attacker, or clear landing-spot framing for defender during 0.5x!
    let targetFov = camCfg.fov;
    if (isLocalSlowMoSpike && sc) {
      targetFov = camCfg.fov - 7;
      desiredX = Math.max(-4.0, Math.min(4.0, local.position.x * 0.65 + sc.predictedLanding.x * 0.15));
      desiredZ = side * Math.max(9.6, Math.abs(local.position.z) + 6.8);
      desiredY = camCfg.followHeight - 0.65;
      lookX = local.position.x * 0.3 + sc.predictedLanding.x * 0.45;
      lookY = 1.45;
      lookZ = sc.predictedLanding.z * 0.45;
    } else if (isDefendingSlowMoSpike && sc) {
      // Frame the incoming spike landing spot on our court clearly so defender can react/block!
      desiredX = Math.max(-4.2, Math.min(4.2, local.position.x * 0.4 + sc.predictedLanding.x * 0.3));
      desiredZ = side * Math.min(18.5, Math.max(camCfg.minBackZ + 1.4, Math.abs(sc.predictedLanding.z) + 7.5));
      desiredY = camCfg.followHeight + 0.9;
      lookX = local.position.x * 0.22 + sc.predictedLanding.x * 0.42;
      lookY = 1.25;
      lookZ = sc.predictedLanding.z * 0.52 + side * 0.4;
    }

    const fovSmooth = 1 - Math.exp(-14 * Math.max(0.001, dt));
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * fovSmooth;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const smooth = 1 - Math.exp(-(isLocalSlowMoSpike ? 10 : camCfg.smoothSpeed) * Math.max(0.001, dt));
    this.camPos.x += (desiredX - this.camPos.x) * smooth;
    this.camPos.y += (desiredY - this.camPos.y) * smooth;
    this.camPos.z += (desiredZ - this.camPos.z) * smooth;

    this.camLookAt.x += (lookX - this.camLookAt.x) * smooth;
    this.camLookAt.y += (lookY - this.camLookAt.y) * smooth;
    this.camLookAt.z += (lookZ - this.camLookAt.z) * smooth;

    // Decay subtle landing micro-dip smoothly
    if (this.cameraLandingDip > 0.0005) {
      this.cameraLandingDip *= Math.exp(-camCfg.landingDipDecay * Math.max(0.001, dt));
    } else {
      this.cameraLandingDip = 0;
    }

    // Apply impact camera shake + subtle landing dip (decays cleanly over ~0.26s)
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / 0.26;
      const amp = this.shakeIntensity * decay;
      const ox = (Math.sin(performance.now() * 0.085) * 0.7 + (Math.random() - 0.5) * 0.6) * amp;
      const oy = (Math.cos(performance.now() * 0.11) * 0.7 + (Math.random() - 0.5) * 0.6) * amp;
      this.camera.position.set(
        this.camPos.x + ox,
        this.camPos.y + oy - this.cameraLandingDip,
        this.camPos.z
      );
    } else {
      this.camera.position.set(
        this.camPos.x,
        this.camPos.y - this.cameraLandingDip,
        this.camPos.z
      );
    }
    this.camera.lookAt(this.camLookAt);
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public destroy(): void {
    window.removeEventListener('resize', this.onResize);
    this.resetEntities();
    if (this.previewMesh) {
      this.scene.remove(this.previewMesh.root);
      this.previewMesh.dispose();
      this.previewMesh = null;
    }
    this.ballVisual.dispose();
    this.mapInstance.dispose();
    this.envTexture?.dispose();
    this.particleGeo.dispose();
    this.sandPuffGeo.dispose();
    this.confettiGeo.dispose();
    this.impactRingGeo.dispose();
    this.renderer.dispose();
  }
}
