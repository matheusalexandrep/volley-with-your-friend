import * as THREE from 'three';
import { DEFAULT_APPEARANCE } from '../core/Storage';
import { getSoftShadowTexture } from './BeachTextures';
import {
  CHARACTER_LAYERS,
  type BottomStyle,
  type CharacterAppearance,
  type CharacterLayer,
  type EyebrowStyle,
  type HairStyle,
  type HeadAccessory,
  type PlayerState,
  type SockStyle,
  type TopStyle,
} from '../game/types';

// ---------------------------------------------------------------------------
// Shared geometry helpers
// ---------------------------------------------------------------------------

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

/** Skull ellipsoid (in headPivot space). Hair, caps and bands are built ON this surface. */
const HEAD_C = new THREE.Vector3(0, 0.13, 0);
const HEAD_R = new THREE.Vector3(0.158 * 0.92, 0.158 * 1.1, 0.158 * 0.98);

/** Torso cross-sections are flattened front-to-back (shirt is slightly roomier than skin/shorts) */
const TORSO_DEPTH = 0.72;
const SHIRT_DEPTH = 0.78;

type HairlineFn = (az: number) => number;

/**
 * Hairline polar angle (from the top of the head) as a function of azimuth.
 * az = 0 faces forward (+Z), az = ±π/2 are the sides (ears), az = π is the back (nape).
 */
function makeHairline(frontDeg: number, sideDeg: number, backDeg: number): HairlineFn {
  const f = frontDeg * DEG;
  const s = sideDeg * DEG;
  const b = backDeg * DEG;
  return (az: number) => {
    const c = Math.cos(az);
    return c >= 0 ? s + (f - s) * c : s + (b - s) * -c;
  };
}

function headSurfacePoint(
  az: number,
  phi: number,
  offset: number,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  const sp = Math.sin(phi);
  return out.set(
    HEAD_C.x + sp * Math.sin(az) * (HEAD_R.x + offset),
    HEAD_C.y + Math.cos(phi) * (HEAD_R.y + offset),
    HEAD_C.z + sp * Math.cos(az) * (HEAD_R.z + offset)
  );
}

function headSurfaceNormal(az: number, phi: number): THREE.Vector3 {
  const sp = Math.sin(phi);
  return new THREE.Vector3(
    (sp * Math.sin(az)) / HEAD_R.x,
    Math.cos(phi) / HEAD_R.y,
    (sp * Math.cos(az)) / HEAD_R.z
  ).normalize();
}

/**
 * Builds a thick shell that hugs the skull down to a custom hairline.
 * Includes an inner "lip" strip so the edge has visible thickness and never floats.
 */
function buildHeadShellGeometry(
  hairline: HairlineFn,
  thickness: number,
  rimInset = 0.0015,
  segAz = 56,
  segPhi = 18
): THREE.BufferGeometry {
  const rows = segPhi + 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  for (let i = 0; i <= segAz; i++) {
    const az = Math.PI + (i / segAz) * Math.PI * 2; // seam at the back
    const hl = hairline(az);
    for (let j = 0; j <= segPhi; j++) {
      headSurfacePoint(az, (j / segPhi) * hl, thickness, v);
      positions.push(v.x, v.y, v.z);
    }
    headSurfacePoint(az, hl, rimInset, v);
    positions.push(v.x, v.y, v.z);
  }

  for (let i = 0; i < segAz; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      const c = i * rows + j + 1;
      const d = (i + 1) * rows + j + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Smooth the back seam & the crown pole so shading stays seamless
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const tmp = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    const a = j;
    const b = segAz * rows + j;
    tmp
      .set(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b))
      .normalize();
    nrm.setXYZ(a, tmp.x, tmp.y, tmp.z);
    nrm.setXYZ(b, tmp.x, tmp.y, tmp.z);
  }
  for (let i = 0; i <= segAz; i++) {
    nrm.setXYZ(i * rows, 0, 1, 0);
  }
  nrm.needsUpdate = true;
  return geo;
}

/** Closed tube that wraps around the head following a tilted band line (headbands / visors). */
function buildHeadBandGeometry(
  bandLine: HairlineFn,
  hairline: HairlineFn,
  hairThickness: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const samples = 48;
  for (let i = 0; i < samples; i++) {
    const az = (i / samples) * Math.PI * 2;
    const phi = bandLine(az);
    // Over hair -> lift by hair thickness; over bare skin -> sit snug on the forehead
    const k = THREE.MathUtils.clamp((hairline(az) - phi) / 0.12 + 0.5, 0, 1);
    const offset = 0.003 + tubeRadius * 0.7 + k * hairThickness;
    pts.push(headSurfacePoint(az, phi, offset));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  return new THREE.TubeGeometry(curve, 96, tubeRadius, 10, true);
}

/** Crescent-shaped brim that follows the curvature of the head (caps & visors). */
function buildBrimGeometry(
  innerRx: number,
  innerRz: number,
  outerRx: number,
  outerRz: number,
  thickness: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const t0 = 0.08 * Math.PI;
  const t1 = 0.92 * Math.PI;
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    const x = outerRx * Math.cos(t);
    const y = outerRz * Math.sin(t);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = t0 + ((t1 - t0) * i) / steps;
    shape.lineTo(innerRx * Math.cos(t), innerRz * Math.sin(t));
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 6,
  });
}

/** Smooth rounded shoe/sandal sole footprint lying flat in XZ (heel at -Z, toe at +Z). */
function buildFootprintGeometry(width: number, thickness: number): THREE.ExtrudeGeometry {
  const rToe = width * 0.5;
  const rHeel = width * 0.44;
  const toeZ = 0.096;
  const heelZ = -0.022;
  const shape = new THREE.Shape();
  shape.absarc(0, toeZ, rToe, 0, Math.PI, false);
  shape.absarc(0, heelZ, rHeel, Math.PI, Math.PI * 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 3,
    curveSegments: 18,
  });
  // Shape +Y -> +Z (toe forward), extrude depth +Z -> -Y (downward from top surface)
  geo.rotateX(Math.PI / 2);
  return geo;
}

// --- Torso / clothing profiles (radius, y) in upperBody space (y = 0 at the waist) ---

const SKIN_TORSO_PROFILE: Array<[number, number]> = [
  [0.148, -0.07],
  [0.152, 0.03],
  [0.161, 0.12],
  [0.178, 0.21],
  [0.194, 0.29],
  [0.202, 0.36],
  [0.197, 0.42],
  [0.165, 0.468],
  [0.112, 0.503],
  [0.07, 0.53],
];

/** Loose athletic shirt: flared hem hangs cleanly OVER the shorts waistband with zero clipping */
const SHIRT_PROFILE: Array<[number, number]> = [
  [0.212, -0.055],
  [0.204, 0.0],
  [0.198, 0.07],
  [0.206, 0.18],
  [0.22, 0.28],
  [0.226, 0.36],
  [0.22, 0.42],
  [0.188, 0.47],
  [0.133, 0.507],
  [0.099, 0.526],
];

/** Tank top ends at the upper chest so bare shoulders show; held up by straps */
const TANK_PROFILE: Array<[number, number]> = [
  [0.212, -0.055],
  [0.204, 0.0],
  [0.198, 0.07],
  [0.206, 0.18],
  [0.22, 0.28],
  [0.224, 0.355],
  [0.216, 0.4],
];

function latheFromProfile(profile: Array<[number, number]>, segments = 40): THREE.LatheGeometry {
  // phiStart = π puts the UV seam at the BACK, so u = 0.5 is the chest center
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
    Math.PI,
    Math.PI * 2
  );
}

function profileRadiusAt(profile: Array<[number, number]>, y: number): number {
  if (y <= profile[0][1]) return profile[0][0];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / Math.max(1e-6, y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return profile[profile.length - 1][0];
}

function torsoSurfacePoint(
  profile: Array<[number, number]>,
  angle: number,
  y: number,
  offset: number,
  depthScale = SHIRT_DEPTH
): THREE.Vector3 {
  const r = profileRadiusAt(profile, y) + offset;
  return new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r * depthScale);
}

/** Torus laid flat (XZ plane) and squashed to match the flattened torso */
function flatRing(
  radius: number,
  tube: number,
  depthScale: number,
  mat: THREE.Material,
  y: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 56), mat);
  m.rotation.x = Math.PI / 2;
  m.scale.set(1, depthScale, 1);
  m.position.y = y;
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------

function createNameTagSprite(name: string, isHuman: boolean, team: 'A' | 'B'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const bg = isHuman
    ? 'rgba(12, 166, 120, 0.92)'
    : team === 'A'
      ? 'rgba(24, 100, 171, 0.84)'
      : 'rgba(217, 72, 15, 0.84)';

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 20);
  ctx.fill();

  ctx.strokeStyle = isHuman ? '#ffe066' : 'rgba(255,255,255,0.68)';
  ctx.lineWidth = isHuman ? 3.5 : 2;
  ctx.stroke();

  ctx.font = 'bold 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const label = name.length > 13 ? name.slice(0, 12) + '…' : name;
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.42, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Shirt texture wrapped around the lathe torso (u = 0.5 is the chest, seam at the back).
 * 512x256 keeps numbers proportional around the circumference.
 */
function createShirtTexture(
  topStyle: TopStyle,
  topHex: string,
  accentHex: string,
  jerseyNum: number,
  skinHex: string
): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, W, H);

  if (topStyle === 'volleyball_jersey') {
    // Chest band + thin pinstripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 74, W, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 102, W, 6);
    // Darker side panels (u = 0.25 / 0.75)
    ctx.fillStyle = 'rgba(10, 22, 40, 0.2)';
    ctx.fillRect(116, 0, 24, H);
    ctx.fillRect(372, 0, 24, H);
    // V-neck opening reveals the skin of the chest
    ctx.fillStyle = skinHex;
    ctx.beginPath();
    ctx.moveTo(256 - 95, 0);
    ctx.lineTo(256 - 78, 19);
    ctx.lineTo(256 - 40, 37);
    ctx.lineTo(256, 55);
    ctx.lineTo(256 + 40, 37);
    ctx.lineTo(256 + 78, 19);
    ctx.lineTo(256 + 95, 0);
    ctx.closePath();
    ctx.fill();
  } else if (topStyle === 'tank_top') {
    ctx.fillStyle = accentHex;
    ctx.fillRect(122, 0, 12, H);
    ctx.fillRect(378, 0, 12, H);
  } else if (topStyle === 'short_sleeve') {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 84, W, 12);
    ctx.fillRect(0, 102, W, 6);
  } else {
    // sport_shirt: front chevron + button placket
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(96, 56);
    ctx.lineTo(256, 104);
    ctx.lineTo(416, 56);
    ctx.lineTo(416, 84);
    ctx.lineTo(256, 132);
    ctx.lineTo(96, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(248, 0, 16, 52);
    ctx.fillStyle = 'rgba(10,22,40,0.45)';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.arc(256, 14 + k * 20, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle athletic mesh fabric micro-weave & lighting contour (cartoon sports finish)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let y = 4; y < H; y += 8) {
    for (let x = (y % 16 === 0 ? 0 : 4); x < W; x += 8) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.09)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Numbers: front (chest) & back (split across the seam at x = 0 / x = W)
  const numStr = String(Math.max(1, Math.min(99, Math.round(jerseyNum))));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(10, 22, 40, 0.5)';
  ctx.fillStyle = '#ffffff';

  ctx.font = '900 64px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.strokeText(numStr, 256, 166);
  ctx.fillText(numStr, 256, 166);

  ctx.font = '900 92px "Plus Jakarta Sans", system-ui, sans-serif';
  for (const x of [0, W]) {
    ctx.strokeText(numStr, x, 150);
    ctx.fillText(numStr, x, 150);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildDefaultBotAppearance(player: PlayerState): CharacterAppearance {
  const isTeamA = player.team === 'A';
  const seed = player.slotIndex + (isTeamA ? 0 : 4);
  const skinTones = ['#f7cfa8', '#f2c29b', '#e0a97e', '#c68652', '#9e6238', '#fad7b8'];
  const hairColors = ['#1c1917', '#54351f', '#d8a846', '#231a14', '#b54524', '#3b281c'];
  const eyeColors = ['#3d2514', '#14171f', '#1c7ed6', '#2f9e44'];
  const hairStyles: HairStyle[] = ['short', 'medium', 'spiky', 'wavy', 'curly', 'long'];
  const browStyles: EyebrowStyle[] = ['natural', 'thick', 'determined', 'arched'];
  const topStyles: TopStyle[] = ['volleyball_jersey', 'tank_top', 'short_sleeve', 'sport_shirt'];
  const bottomStyles: BottomStyle[] = ['volleyball_shorts', 'sport_shorts', 'striped_shorts'];
  const headAccs: HeadAccessory[] = ['none', 'headband', 'none', 'visor', 'none', 'cap'];
  const sockOpts: SockStyle[] = ['short', 'long', 'short', 'none'];

  return {
    ...DEFAULT_APPEARANCE,
    skinColor: skinTones[seed % skinTones.length],
    hairStyle: hairStyles[(seed * 3 + 1) % hairStyles.length],
    hairColor: hairColors[(seed * 2 + 1) % hairColors.length],
    eyeColor: eyeColors[seed % eyeColors.length],
    eyebrowStyle: browStyles[seed % browStyles.length],
    topStyle: topStyles[player.slotIndex % topStyles.length],
    topColor: isTeamA ? '#1c7ed6' : '#f76707',
    topAccentColor: isTeamA ? '#74c0fc' : '#ffd43b',
    jerseyNumber: player.slotIndex + 1,
    bottomStyle: bottomStyles[seed % bottomStyles.length],
    bottomColor: isTeamA ? '#162b4d' : '#26293d',
    shoeStyle: seed % 5 === 4 ? 'flip_flop' : 'sneaker',
    shoeColor: isTeamA ? '#f8f9fa' : '#fff3bf',
    headAccessory: headAccs[seed % headAccs.length],
    accessoryColor: isTeamA ? '#74c0fc' : '#ffd43b',
    wristbands: player.slotIndex % 2 === 0 ? 'both' : 'right',
    socks: seed % 5 === 4 ? 'none' : sockOpts[seed % sockOpts.length],
  };
}

/** Per-style hairline (degrees from the crown) and shell thickness */
const HAIR_SPECS: Record<HairStyle, { front: number; side: number; back: number; t: number }> = {
  buzz: { front: 54, side: 80, back: 110, t: 0.006 },
  short: { front: 50, side: 80, back: 112, t: 0.016 },
  medium: { front: 56, side: 88, back: 118, t: 0.022 },
  long: { front: 54, side: 92, back: 122, t: 0.022 },
  spiky: { front: 52, side: 80, back: 112, t: 0.014 },
  wavy: { front: 54, side: 86, back: 118, t: 0.02 },
  curly: { front: 50, side: 84, back: 116, t: 0.024 },
};

interface ArticulatedArm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  sleeveGroup: THREE.Group;
  wristbandGroup: THREE.Group;
}

interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  shortsGroup: THREE.Group;
  sockGroup: THREE.Group;
  footGroup: THREE.Group;
}

function clearGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
  }
}

function tagLayer<T extends THREE.Object3D>(obj: T, layer: CharacterLayer, name: string): T {
  obj.userData.layer = layer;
  obj.name = `${layer}:${name}`;
  return obj;
}

/**
 * Stylized athletic volleyball player built from identifiable layers:
 *  - body (skin), face, hair (head-conforming shell), top, bottom, shoes, accessories.
 * Clothes are separate loose garments with hems/trims; hair hugs the skull with no floating parts.
 * The articulated skeleton & all animations are unchanged.
 */
export class PlayerMesh {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly upperBody = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArm: ArticulatedArm;
  private readonly rightArm: ArticulatedArm;
  private readonly leftLeg: ArticulatedLeg;
  private readonly rightLeg: ArticulatedLeg;
  private readonly shadowDisc: THREE.Mesh;
  private readonly localRing: THREE.Mesh | null = null;

  // Layer anchor groups (rebuilt on appearance change)
  private readonly hairGroup = new THREE.Group();
  private readonly eyebrowGroup = new THREE.Group();
  private readonly headAccGroup = new THREE.Group();
  private readonly topGroup = new THREE.Group();
  private readonly shortsBodyGroup = new THREE.Group();

  // Shared live-updatable materials
  private readonly shirtMat: THREE.MeshStandardMaterial;
  private readonly topSolidMat: THREE.MeshStandardMaterial;
  private readonly topAccentMat: THREE.MeshStandardMaterial;
  private readonly shortsMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly accessoryMat: THREE.MeshStandardMaterial;
  private readonly shoeMat: THREE.MeshStandardMaterial;
  private readonly shoeSoleMat: THREE.MeshStandardMaterial;
  private readonly sockMat: THREE.MeshStandardMaterial;
  private readonly whiteMat: THREE.MeshStandardMaterial;
  private readonly pupilMat: THREE.MeshStandardMaterial;
  private readonly mouthMat: THREE.MeshStandardMaterial;

  private shirtTex: THREE.CanvasTexture;
  private nameTag: THREE.Sprite;
  private displayedName: string;
  private readonly isLocal: boolean;
  private walkPhase = 0;
  private idlePhase: number;
  private celebrateTimer = 0;
  private smoothBodyY = 0;
  private smoothBodyPitch = 0;
  private prevGrounded = true;

  private currentHairline: HairlineFn = makeHairline(50, 80, 112);
  private currentHairT = 0.016;
  private readonly layerVisibility: Record<CharacterLayer, boolean> = {
    body: true,
    face: true,
    hair: true,
    top: true,
    bottom: true,
    shoes: true,
    accessories: true,
  };

  constructor(
    player: PlayerState,
    isLocal: boolean,
    customAppearance?: CharacterAppearance | null,
    showOverlayExtras = true
  ) {
    this.isLocal = isLocal;
    this.displayedName = player.name;
    this.idlePhase = player.slotIndex * 1.7 + (player.team === 'A' ? 0 : 2.3);

    const initialApp =
      isLocal && customAppearance ? customAppearance : buildDefaultBotAppearance(player);

    this.shirtTex = createShirtTexture(
      initialApp.topStyle,
      initialApp.topColor,
      initialApp.topAccentColor,
      initialApp.jerseyNumber,
      initialApp.skinColor
    );

    this.shirtMat = new THREE.MeshStandardMaterial({
      map: this.shirtTex,
      roughness: 0.66,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.topSolidMat = new THREE.MeshStandardMaterial({
      color: initialApp.topColor,
      roughness: 0.66,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.topAccentMat = new THREE.MeshStandardMaterial({
      color: initialApp.topAccentColor,
      roughness: 0.55,
    });
    this.shortsMat = new THREE.MeshStandardMaterial({
      color: initialApp.bottomColor,
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: initialApp.skinColor,
      roughness: 0.6,
      metalness: 0.02,
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: initialApp.hairColor,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: initialApp.eyeColor, roughness: 0.3 });
    this.accessoryMat = new THREE.MeshStandardMaterial({
      color: initialApp.accessoryColor,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    this.shoeMat = new THREE.MeshStandardMaterial({ color: initialApp.shoeColor, roughness: 0.52 });
    this.shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.75 });
    this.sockMat = new THREE.MeshStandardMaterial({
      color: 0xf8f9fa,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    this.pupilMat = new THREE.MeshStandardMaterial({ color: 0x0e1015, roughness: 0.2 });
    this.mouthMat = new THREE.MeshStandardMaterial({ color: 0x9b5a4a, roughness: 0.7 });

    // Soft radial ground contact shadow
    this.shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.18),
      new THREE.MeshBasicMaterial({
        map: getSoftShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.018;
    this.root.add(this.shadowDisc);

    // Subtle natural height individuality for bots (local player keeps standard 1.0 proportion)
    if (!isLocal) {
      const botScale = 0.96 + ((player.slotIndex * 3 + (player.team === 'B' ? 1 : 0)) % 4) * 0.025;
      this.bodyPivot.scale.setScalar(botScale);
    }

    if (isLocal && showOverlayExtras) {
      this.localRing = new THREE.Mesh(
        new THREE.RingGeometry(0.54, 0.7, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffe066,
          transparent: true,
          opacity: 0.86,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.localRing.rotation.x = -Math.PI / 2;
      this.localRing.position.y = 0.022;
      this.root.add(this.localRing);
    }

    this.root.add(this.bodyPivot);

    // --- BOTTOM layer: shorts body (rebuilt per style) ---
    tagLayer(this.shortsBodyGroup, 'bottom', 'shorts-body');
    this.bodyPivot.add(this.shortsBodyGroup);

    // --- Upper body (pivots at the waist) ---
    this.upperBody.position.set(0, 0.92, 0);
    this.bodyPivot.add(this.upperBody);

    // BODY layer: sculpted skin torso (visible under tank tops / when clothes are hidden)
    const skinTorso = tagLayer(
      new THREE.Mesh(latheFromProfile(SKIN_TORSO_PROFILE, 36), this.skinMat),
      'body',
      'torso'
    );
    skinTorso.scale.z = TORSO_DEPTH;
    skinTorso.castShadow = true;
    this.upperBody.add(skinTorso);

    // TOP layer: loose shirt garment (rebuilt per style)
    tagLayer(this.topGroup, 'top', 'shirt');
    this.upperBody.add(this.topGroup);

    // BODY layer: neck
    const neck = tagLayer(
      new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.074, 0.15, 18), this.skinMat),
      'body',
      'neck'
    );
    neck.scale.z = 0.86;
    neck.position.y = 0.55;
    neck.castShadow = true;
    this.upperBody.add(neck);

    // --- Head ---
    this.headPivot.position.set(0, 0.62, 0.01);
    this.upperBody.add(this.headPivot);

    const skull = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.158, 28, 20), this.skinMat),
      'body',
      'skull'
    );
    skull.scale.set(0.92, 1.1, 0.98);
    skull.position.copy(HEAD_C);
    skull.castShadow = true;
    this.headPivot.add(skull);

    // Smooth sculpted Cartoon 3D nose
    const nose = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), this.skinMat),
      'body',
      'nose'
    );
    nose.scale.set(0.85, 0.9, 1.25);
    nose.position.set(0, 0.114, 0.156);
    this.headPivot.add(nose);

    const cheekMat = new THREE.MeshBasicMaterial({
      color: 0xf08c8c,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    for (const side of [-1, 1]) {
      const ear = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), this.skinMat),
        'body',
        side < 0 ? 'ear-left' : 'ear-right'
      );
      ear.scale.set(0.55, 1.1, 0.8);
      ear.position.set(side * 0.146, 0.122, -0.005);
      this.headPivot.add(ear);

      // FACE layer: expressive Cartoon 3D eyes with bright catchlight highlights
      const eyeWhite = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), this.whiteMat),
        'face',
        'eye-white'
      );
      eyeWhite.scale.set(1.02, 0.9, 0.52);
      eyeWhite.position.set(side * 0.052, 0.146, 0.138);
      this.headPivot.add(eyeWhite);

      const iris = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), this.eyeMat),
        'face',
        'iris'
      );
      iris.position.set(side * 0.052, 0.145, 0.146);
      this.headPivot.add(iris);

      const pupil = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), this.pupilMat),
        'face',
        'pupil'
      );
      pupil.position.set(side * 0.052, 0.145, 0.154);
      this.headPivot.add(pupil);

      const catchlight = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.0048, 8, 8), this.whiteMat),
        'face',
        'eye-highlight'
      );
      catchlight.position.set(side * 0.052 + 0.006, 0.151, 0.16);
      this.headPivot.add(catchlight);

      // Subtle warm cartoon cheek blush
      const cheek = tagLayer(new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), cheekMat), 'face', 'cheek');
      cheek.scale.set(1.25, 0.72, 1);
      cheek.position.set(side * 0.088, 0.104, 0.135);
      cheek.rotation.y = side * 0.45;
      this.headPivot.add(cheek);
    }

    // Expressive curved cartoon smile
    const mouth = tagLayer(
      new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0068, 8, 16, Math.PI * 0.72), this.mouthMat),
      'face',
      'mouth'
    );
    mouth.rotation.z = Math.PI + Math.PI * 0.14;
    mouth.position.set(0, 0.088, 0.146);
    this.headPivot.add(mouth);

    tagLayer(this.eyebrowGroup, 'face', 'eyebrows');
    tagLayer(this.hairGroup, 'hair', 'hair');
    tagLayer(this.headAccGroup, 'accessories', 'head-accessory');
    this.headPivot.add(this.eyebrowGroup, this.hairGroup, this.headAccGroup);

    // --- Limbs ---
    this.leftArm = this.createArticulatedArm(-0.26, 0.44);
    this.rightArm = this.createArticulatedArm(0.26, 0.44);
    this.upperBody.add(this.leftArm.shoulder, this.rightArm.shoulder);

    this.leftLeg = this.createArticulatedLeg(-0.115, 0.8);
    this.rightLeg = this.createArticulatedLeg(0.115, 0.8);
    this.bodyPivot.add(this.leftLeg.hip, this.rightLeg.hip);

    // Floating name tag (hidden in close-up customizer preview)
    this.nameTag = createNameTagSprite(player.name, isLocal, player.team);
    this.nameTag.position.set(0, 2.38, 0);
    this.nameTag.visible = showOverlayExtras;
    this.root.add(this.nameTag);

    this.applyAppearance(initialApp);
  }

  private createArticulatedArm(x: number, y: number): ArticulatedArm {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, y, 0);

    const deltoid = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.068, 22, 16), this.skinMat),
      'body',
      'deltoid'
    );
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperArm = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.17, 8, 16), this.skinMat),
      'body',
      'upper-arm'
    );
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const sleeveGroup = tagLayer(new THREE.Group(), 'top', 'sleeve');
    shoulder.add(sleeveGroup);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const elbowJoint = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.047, 14, 10), this.skinMat),
      'body',
      'elbow'
    );
    elbow.add(elbowJoint);

    const forearm = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 8, 16), this.skinMat),
      'body',
      'forearm'
    );
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbow.add(forearm);

    const wristbandGroup = tagLayer(new THREE.Group(), 'accessories', 'wristband');
    elbow.add(wristbandGroup);

    const palm = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.05, 6, 12), this.skinMat),
      'body',
      'hand'
    );
    palm.scale.set(0.85, 1.0, 1.18);
    palm.position.set(0, -0.285, 0.008);
    palm.castShadow = true;
    elbow.add(palm);

    const thumb = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 4, 8), this.skinMat),
      'body',
      'thumb'
    );
    thumb.position.set(0, -0.27, 0.042);
    thumb.rotation.x = 0.55;
    elbow.add(thumb);

    return { shoulder, elbow, sleeveGroup, wristbandGroup };
  }

  private createArticulatedLeg(x: number, y: number): ArticulatedLeg {
    const hip = new THREE.Group();
    hip.position.set(x, y, 0);

    const thigh = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 8, 16), this.skinMat),
      'body',
      'thigh'
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const shortsGroup = tagLayer(new THREE.Group(), 'bottom', 'shorts-leg');
    hip.add(shortsGroup);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const kneeCap = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), this.skinMat),
      'body',
      'knee'
    );
    kneeCap.position.z = 0.006;
    knee.add(kneeCap);

    const calf = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.24, 8, 16), this.skinMat),
      'body',
      'calf'
    );
    calf.position.y = -0.17;
    calf.castShadow = true;
    knee.add(calf);

    const sockGroup = tagLayer(new THREE.Group(), 'shoes', 'socks');
    knee.add(sockGroup);

    const footGroup = new THREE.Group();
    footGroup.name = 'feet';
    knee.add(footGroup);

    return { hip, knee, shortsGroup, sockGroup, footGroup };
  }

  /** Shows/hides whole layers (e.g. hide clothes to inspect the body underneath). */
  public setLayerVisibility(visibility: Partial<Record<CharacterLayer, boolean>>): void {
    for (const layer of CHARACTER_LAYERS) {
      if (typeof visibility[layer] === 'boolean') {
        this.layerVisibility[layer] = visibility[layer] as boolean;
      }
    }
    this.applyLayerVisibility();
  }

  private applyLayerVisibility(): void {
    this.root.traverse((obj) => {
      const layer = obj.userData.layer as CharacterLayer | undefined;
      if (layer) obj.visible = this.layerVisibility[layer];
    });
  }

  /**
   * Updates colors, hair, clothes, shoes and accessories in real time
   * without rebuilding the skeleton or disturbing animations.
   */
  public applyAppearance(app: CharacterAppearance): void {
    this.skinMat.color.set(app.skinColor);
    this.hairMat.color.set(app.hairColor);
    this.eyeMat.color.set(app.eyeColor);
    this.topSolidMat.color.set(app.topColor);
    this.topAccentMat.color.set(app.topAccentColor);
    this.shortsMat.color.set(app.bottomColor);
    this.accessoryMat.color.set(app.accessoryColor);
    this.shoeMat.color.set(app.shoeColor);

    const nextTex = createShirtTexture(
      app.topStyle,
      app.topColor,
      app.topAccentColor,
      app.jerseyNumber,
      app.skinColor
    );
    this.shirtMat.map = nextTex;
    this.shirtMat.needsUpdate = true;
    this.shirtTex.dispose();
    this.shirtTex = nextTex;

    this.rebuildEyebrows(app);
    this.rebuildHair(app);
    this.rebuildHeadAccessory(app);
    this.rebuildTop(app);
    this.rebuildBottoms(app);
    this.rebuildWristbands(app);
    this.rebuildSocks(app);
    this.rebuildShoes(app);
    this.applyLayerVisibility();
  }

  // -------------------------------------------------------------------------
  // FACE layer
  // -------------------------------------------------------------------------

  private rebuildEyebrows(app: CharacterAppearance): void {
    clearGroup(this.eyebrowGroup);
    for (const side of [-1, 1]) {
      let h = 0.011;
      let w = 0.048;
      let rotZ = side * -0.06;
      let y = 0.178;

      if (app.eyebrowStyle === 'thick') {
        h = 0.019;
        w = 0.054;
        rotZ = side * -0.04;
      } else if (app.eyebrowStyle === 'arched') {
        h = 0.01;
        w = 0.05;
        rotZ = side * 0.18;
        y = 0.184;
      } else if (app.eyebrowStyle === 'determined') {
        h = 0.015;
        w = 0.052;
        rotZ = side * -0.24;
        y = 0.175;
      }

      const brow = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.014), this.hairMat);
      brow.position.set(side * 0.052, y, 0.143);
      brow.rotation.z = rotZ;
      this.eyebrowGroup.add(brow);
    }
  }

  // -------------------------------------------------------------------------
  // HAIR layer: a single shell that hugs the skull + attached volume pieces
  // -------------------------------------------------------------------------

  /** Adds a hair volume piece anchored ON the head surface (its local +Y follows the surface normal). */
  private addHairPiece(
    geo: THREE.BufferGeometry,
    az: number,
    phi: number,
    offset: number,
    scale: [number, number, number],
    tiltBack = 0,
    spin = 0
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.hairMat);
    headSurfacePoint(az, phi, offset, m.position);
    const n = headSurfaceNormal(az, phi);
    if (tiltBack) n.add(new THREE.Vector3(0, 0, -tiltBack)).normalize();
    m.quaternion.setFromUnitVectors(UP, n);
    if (spin) m.rotateY(spin);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = true;
    this.hairGroup.add(m);
    return m;
  }

  private rebuildHair(app: CharacterAppearance): void {
    clearGroup(this.hairGroup);
    const spec = HAIR_SPECS[app.hairStyle];
    const hairline = makeHairline(spec.front, spec.side, spec.back);
    const t = spec.t;
    this.currentHairline = hairline;
    this.currentHairT = t;
    const underCap = app.headAccessory === 'cap';

    const shell = new THREE.Mesh(buildHeadShellGeometry(hairline, t), this.hairMat);
    shell.castShadow = true;
    shell.name = 'hair:shell';
    this.hairGroup.add(shell);

    switch (app.hairStyle) {
      case 'buzz':
        return;

      case 'short': {
        if (!underCap) {
          // Short textured quiff, sunk into the shell so it never floats
          this.addHairPiece(new THREE.SphereGeometry(0.07, 18, 12), 0.05, 0.42, t - 0.032, [1.35, 0.55, 1.05], 0.25);
        }
        return;
      }

      case 'medium': {
        if (!underCap) {
          // Side-swept fringe resting on the shell
          this.addHairPiece(new THREE.SphereGeometry(0.08, 18, 12), 0.38, 0.62, t - 0.036, [1.45, 0.5, 1.0], 0, 0.5);
        }
        // Fuller nape & sides
        this.addHairPiece(new THREE.SphereGeometry(0.095, 18, 12), Math.PI, 1.85, t - 0.048, [1.55, 0.55, 1.05]);
        for (const s of [-1, 1]) {
          this.addHairPiece(new THREE.SphereGeometry(0.06, 14, 10), s * 1.85, 1.38, t - 0.03, [0.9, 0.5, 1.45]);
        }
        return;
      }

      case 'long': {
        // Back curtain: two concentric open half-cylinders = visible thickness
        for (const [k, inset] of [
          [1.0, 0],
          [0.93, 0.012],
        ] as const) {
          const curtain = new THREE.Mesh(
            new THREE.CylinderGeometry(1, 0.9, 0.34, 28, 1, true, Math.PI - 1.3, 2.6),
            this.hairMat
          );
          curtain.scale.set((HEAD_R.x + t - inset) * k, 1, (HEAD_R.z + t - inset) * k);
          curtain.position.set(0, HEAD_C.y - 0.17, HEAD_C.z - 0.004);
          curtain.castShadow = true;
          this.hairGroup.add(curtain);
        }
        // Rounded ends of the curtain following the exact elliptical back arc
        const tipPts: THREE.Vector3[] = [];
        const rx = (HEAD_R.x + t) * 0.9 - 0.006;
        const rz = (HEAD_R.z + t) * 0.9 - 0.006;
        for (let i = 0; i <= 24; i++) {
          const th = Math.PI - 1.3 + (2.6 * i) / 24;
          tipPts.push(
            new THREE.Vector3(
              Math.sin(th) * rx,
              HEAD_C.y - 0.34,
              HEAD_C.z - 0.004 + Math.cos(th) * rz
            )
          );
        }
        const tip = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tipPts), 28, 0.01, 8, false),
          this.hairMat
        );
        tip.castShadow = true;
        this.hairGroup.add(tip);

        // Side locks falling flush along the temples
        for (const s of [-1, 1]) {
          const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.15, 6, 10), this.hairMat);
          lock.position.set(s * (HEAD_R.x + t - 0.014), HEAD_C.y - 0.085, -0.035);
          lock.rotation.z = s * 0.05;
          lock.castShadow = true;
          this.hairGroup.add(lock);
        }
        if (!underCap) {
          this.addHairPiece(new THREE.SphereGeometry(0.08, 18, 12), -0.35, 0.6, t - 0.038, [1.45, 0.48, 1.0], 0, -0.5);
        }
        return;
      }

      case 'spiky': {
        if (underCap) return;
        const cone = new THREE.ConeGeometry(0.036, 0.11, 8);
        cone.translate(0, 0.055, 0); // base at the origin -> sits on the shell
        const spikes: Array<[number, number, number]> = [
          [0, 0.05, 1.0],
          [0, 0.4, 1.0],
          [0.5, 0.45, 0.95],
          [-0.5, 0.45, 0.95],
          [0.22, 0.72, 0.85],
          [-0.22, 0.72, 0.85],
          [1.1, 0.62, 0.9],
          [-1.1, 0.62, 0.9],
          [1.8, 0.7, 0.85],
          [-1.8, 0.7, 0.85],
          [2.5, 0.6, 0.9],
          [-2.5, 0.6, 0.9],
          [Math.PI, 0.55, 0.95],
        ];
        for (const [az, phi, s] of spikes) {
          this.addHairPiece(cone.clone(), az, phi, t - 0.006, [s, s, s], 0.55);
        }
        cone.dispose();
        return;
      }

      case 'wavy': {
        const lump = new THREE.SphereGeometry(0.042, 14, 10);
        const ringCount = 16;
        for (let i = 0; i < ringCount; i++) {
          const az = (i / ringCount) * Math.PI * 2;
          const hl = hairline(az);
          // Lower wave row hugging the hairline
          this.addHairPiece(lump.clone(), az, hl - 0.13, t * 0.45, [1.3, 0.55, 1.05], 0, az);
          // Upper wave row (hidden under caps)
          if (!underCap) {
            this.addHairPiece(lump.clone(), az + 0.2, hl - 0.42, t * 0.4, [1.2, 0.5, 1.0], 0, az);
          }
        }
        lump.dispose();
        if (!underCap) {
          this.addHairPiece(new THREE.SphereGeometry(0.075, 18, 12), 0.15, 0.3, t - 0.035, [1.35, 0.5, 1.15], 0.2);
        }
        return;
      }

      case 'curly': {
        const curl = new THREE.SphereGeometry(0.046, 14, 10);
        const rings: Array<[number, number]> = [
          [0.12, 3],
          [0.42, 8],
          [0.72, 11],
          [1.02, 13],
          [1.32, 13],
          [1.62, 11],
          [1.9, 8],
        ];
        rings.forEach(([phi, count], ri) => {
          if (underCap && phi < 1.15) return;
          for (let i = 0; i < count; i++) {
            const az = (i / count) * Math.PI * 2 + ri * 0.35;
            if (phi > hairline(az) - 0.07) continue; // never spill past the hairline
            const s = 0.9 + ((i * 7 + ri * 3) % 5) * 0.05;
            this.addHairPiece(curl.clone(), az, phi, t * 0.35, [s, s * 0.85, s]);
          }
        });
        curl.dispose();
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // ACCESSORIES layer: headband / cap / visor follow the head surface
  // -------------------------------------------------------------------------

  private rebuildHeadAccessory(app: CharacterAppearance): void {
    clearGroup(this.headAccGroup);
    if (app.headAccessory === 'none') return;

    const hairline = this.currentHairline;
    const hairT = this.currentHairT;

    if (app.headAccessory === 'headband') {
      const bandLine = makeHairline(62, 76, 96);
      const band = new THREE.Mesh(
        buildHeadBandGeometry(bandLine, hairline, hairT, 0.017),
        this.accessoryMat
      );
      band.castShadow = true;
      this.headAccGroup.add(band);

      // Knot + trailing ribbons at the back
      const backPhi = bandLine(Math.PI);
      const knotPos = headSurfacePoint(Math.PI, backPhi, hairT + 0.022);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.accessoryMat);
      knot.position.copy(knotPos);
      this.headAccGroup.add(knot);
      for (const s of [-1, 1]) {
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.008), this.accessoryMat);
        ribbon.position.set(knotPos.x + s * 0.016, knotPos.y - 0.055, knotPos.z - 0.012);
        ribbon.rotation.set(0.32, 0, s * 0.2);
        this.headAccGroup.add(ribbon);
      }
      return;
    }

    if (app.headAccessory === 'cap') {
      const capOffset = hairT + 0.014;
      const capLine = makeHairline(60, 80, 100);
      const dome = new THREE.Mesh(
        buildHeadShellGeometry(capLine, capOffset, 0.002, 56, 16),
        this.accessoryMat
      );
      dome.castShadow = true;
      this.headAccGroup.add(dome);

      const button = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), this.topAccentMat);
      headSurfacePoint(0, 0, capOffset + 0.004, button.position);
      this.headAccGroup.add(button);

      this.addBrim(capLine(0), capOffset, 0.13, 0.012);
      return;
    }

    // visor: open crown band + brim (hair stays visible on top)
    const visorLine = makeHairline(62, 78, 96);
    const visorBand = new THREE.Mesh(
      buildHeadBandGeometry(visorLine, hairline, hairT, 0.016),
      this.accessoryMat
    );
    visorBand.castShadow = true;
    this.headAccGroup.add(visorBand);
    this.addBrim(visorLine(0), hairT * 0.3 + 0.012, 0.12, 0.011);
  }

  /** Crescent brim attached at the front edge of a cap / visor (polar angle `phi`). */
  private addBrim(phi: number, offset: number, reach: number, thickness: number): void {
    const sp = Math.sin(phi);
    const rx = sp * (HEAD_R.x + offset);
    const rz = sp * (HEAD_R.z + offset);
    const y = HEAD_C.y + Math.cos(phi) * (HEAD_R.y + offset);
    const brim = new THREE.Mesh(
      buildBrimGeometry(rx * 0.9, rz * 0.9, rx + 0.014, rz + reach, thickness),
      this.accessoryMat
    );
    brim.rotation.x = Math.PI / 2 + 0.1; // shape +Y -> forward, slight downward droop
    brim.position.set(HEAD_C.x, y + thickness * 0.5, HEAD_C.z);
    brim.castShadow = true;
    this.headAccGroup.add(brim);
  }

  // -------------------------------------------------------------------------
  // TOP layer: loose shirt with hem, collar/neckline and real sleeves
  // -------------------------------------------------------------------------

  private rebuildTop(app: CharacterAppearance): void {
    clearGroup(this.topGroup);
    clearGroup(this.leftArm.sleeveGroup);
    clearGroup(this.rightArm.sleeveGroup);

    const isTank = app.topStyle === 'tank_top';
    const profile = isTank ? TANK_PROFILE : SHIRT_PROFILE;

    const shirt = new THREE.Mesh(latheFromProfile(profile, 44), this.shirtMat);
    shirt.scale.z = SHIRT_DEPTH;
    shirt.castShadow = true;
    shirt.receiveShadow = true;
    shirt.name = 'top:shirt-body';
    this.topGroup.add(shirt);

    // Bottom hem (rolled edge) hanging cleanly over the shorts
    const hem = flatRing(profile[0][0] - 0.002, 0.011, SHIRT_DEPTH, this.topAccentMat, profile[0][1]);
    hem.name = 'top:hem';
    this.topGroup.add(hem);

    const last = profile[profile.length - 1];

    if (isTank) {
      // Top trim + shoulder straps over the trapezius
      this.topGroup.add(flatRing(last[0] - 0.002, 0.01, SHIRT_DEPTH, this.topAccentMat, last[1]));
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.112, 0.392, 0.148),
          new THREE.Vector3(s * 0.128, 0.468, 0.102),
          new THREE.Vector3(s * 0.138, 0.508, 0.0),
          new THREE.Vector3(s * 0.128, 0.468, -0.098),
          new THREE.Vector3(s * 0.112, 0.392, -0.144),
        ]);
        const strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.019, 8, false), this.topSolidMat);
        strap.scale.z = 1;
        strap.castShadow = true;
        strap.name = 'top:strap';
        this.topGroup.add(strap);
      }
      return;
    }

    if (app.topStyle === 'volleyball_jersey') {
      // V-neck trim following the shirt surface
      const vPath: Array<[number, number]> = [
        [0, 0.462],
        [28, 0.49],
        [55, 0.512],
        [95, 0.524],
        [140, 0.525],
        [180, 0.525],
        [-140, 0.525],
        [-95, 0.524],
        [-55, 0.512],
        [-28, 0.49],
      ];
      const pts = vPath.map(([deg, y]) => torsoSurfacePoint(SHIRT_PROFILE, deg * DEG, y, 0.006));
      const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
      const trim = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.011, 8, true), this.topAccentMat);
      trim.name = 'top:v-neck';
      this.topGroup.add(trim);
    } else if (app.topStyle === 'short_sleeve') {
      // Ribbed crew collar
      const collar = flatRing(last[0] - 0.002, 0.015, SHIRT_DEPTH, this.topAccentMat, last[1]);
      collar.name = 'top:collar';
      this.topGroup.add(collar);
    } else {
      // sport_shirt: standing polo collar with trim
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.112, 0.1, 0.048, 32, 1, true),
        this.topSolidMat
      );
      collar.scale.z = SHIRT_DEPTH;
      collar.position.y = last[1] + 0.022;
      collar.name = 'top:polo-collar';
      this.topGroup.add(collar);
      const collarTrim = flatRing(0.112, 0.008, SHIRT_DEPTH, this.topAccentMat, last[1] + 0.046);
      this.topGroup.add(collarTrim);
    }

    // Real sleeves: shoulder cap + open loose tube + hem (rotate with the arm)
    const sleeveLen =
      app.topStyle === 'volleyball_jersey' ? 0.075 : app.topStyle === 'short_sleeve' ? 0.15 : 0.14;
    for (const arm of [this.leftArm, this.rightArm]) {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.079, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        this.topSolidMat
      );
      cap.castShadow = true;
      arm.sleeveGroup.add(cap);

      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.079, 0.072, sleeveLen, 22, 1, true),
        this.topSolidMat
      );
      tube.position.y = -sleeveLen / 2;
      tube.castShadow = true;
      arm.sleeveGroup.add(tube);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.009, 8, 28), this.topAccentMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -sleeveLen;
      arm.sleeveGroup.add(cuff);
    }
  }

  // -------------------------------------------------------------------------
  // BOTTOM layer: loose shorts with waistband, drawstrings and hemmed legs
  // -------------------------------------------------------------------------

  private rebuildBottoms(app: CharacterAppearance): void {
    clearGroup(this.shortsBodyGroup);
    clearGroup(this.leftLeg.shortsGroup);
    clearGroup(this.rightLeg.shortsGroup);

    // Waist/pelvis stays strictly inside the flared shirt hem so they never clip
    const shortsProfile: Array<[number, number]> = [
      [0.128, 0.7],
      [0.162, 0.735],
      [0.175, 0.8],
      [0.172, 0.865],
      [0.165, 0.912],
      [0.158, 0.935],
    ];
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(shortsProfile.map(([r, y]) => new THREE.Vector2(r, y)), 36),
      this.shortsMat
    );
    body.scale.z = TORSO_DEPTH;
    body.castShadow = true;
    body.name = 'bottom:shorts-body';
    this.shortsBodyGroup.add(body);

    // Elastic waistband & drawstrings (visible when top layer is hidden, cleanly tucked under shirt otherwise)
    this.shortsBodyGroup.add(flatRing(0.16, 0.011, TORSO_DEPTH, this.topAccentMat, 0.928));
    for (const s of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.046, 4, 6), this.whiteMat);
      cord.position.set(s * 0.016, 0.896, 0.122);
      cord.rotation.z = s * 0.15;
      this.shortsBodyGroup.add(cord);
    }

    const isLong = app.bottomStyle !== 'volleyball_shorts';
    const legLen = isLong ? 0.25 : 0.17;
    const topR = isLong ? 0.096 : 0.094;
    const botR = isLong ? 0.093 : 0.088;

    const legs: Array<[ArticulatedLeg, number]> = [
      [this.leftLeg, -1],
      [this.rightLeg, 1],
    ];
    for (const [leg, side] of legs) {
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(topR, botR, legLen, 24, 1, true),
        this.shortsMat
      );
      tube.position.y = 0.02 - legLen / 2;
      tube.castShadow = true;
      leg.shortsGroup.add(tube);

      const hem = new THREE.Mesh(new THREE.TorusGeometry(botR, 0.008, 8, 30), this.shortsMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.02 - legLen;
      leg.shortsGroup.add(hem);

      if (app.bottomStyle === 'striped_shorts') {
        // Curved athletic side stripe hugging the leg tube surface cleanly
        const thetaCenter = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(
            topR + 0.0025,
            botR + 0.0025,
            legLen - 0.01,
            8,
            1,
            true,
            thetaCenter - 0.18,
            0.36
          ),
          this.topAccentMat
        );
        stripe.position.y = 0.02 - legLen / 2;
        leg.shortsGroup.add(stripe);
      }
    }
  }

  private rebuildWristbands(app: CharacterAppearance): void {
    clearGroup(this.leftArm.wristbandGroup);
    clearGroup(this.rightArm.wristbandGroup);
    if (app.wristbands === 'none') return;

    const addBand = (arm: ArticulatedArm) => {
      const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.048, 0.058, 18), this.accessoryMat);
      wb.position.y = -0.205;
      arm.wristbandGroup.add(wb);
    };

    if (app.wristbands === 'both') {
      addBand(this.leftArm);
      addBand(this.rightArm);
    } else if (app.wristbands === 'right') {
      addBand(this.rightArm);
    }
  }

  // -------------------------------------------------------------------------
  // SHOES layer (socks + shoes)
  // -------------------------------------------------------------------------

  private rebuildSocks(app: CharacterAppearance): void {
    clearGroup(this.leftLeg.sockGroup);
    clearGroup(this.rightLeg.sockGroup);
    if (app.socks === 'none') return;

    const isLong = app.socks === 'long';
    const sockH = isLong ? 0.2 : 0.07;
    const sockTop = isLong ? -0.14 : -0.275;

    for (const leg of [this.leftLeg, this.rightLeg]) {
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.057, sockH, 18, 1, true),
        this.sockMat
      );
      sock.position.y = sockTop - sockH / 2;
      leg.sockGroup.add(sock);

      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.007, 6, 24), this.sockMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = sockTop;
      leg.sockGroup.add(rib);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0615, 0.061, 0.016, 18, 1, true),
        this.topAccentMat
      );
      stripe.position.y = sockTop - 0.022;
      leg.sockGroup.add(stripe);
    }
  }

  private rebuildShoes(app: CharacterAppearance): void {
    clearGroup(this.leftLeg.footGroup);
    clearGroup(this.rightLeg.footGroup);

    const legs: Array<[ArticulatedLeg, number]> = [
      [this.leftLeg, -1],
      [this.rightLeg, 1],
    ];

    for (const [leg, side] of legs) {
      const isBarefoot = app.shoeStyle === 'barefoot';
      const isFlipFlop = app.shoeStyle === 'flip_flop';

      // Bare foot always belongs to the 'body' layer (visible barefoot, on top of flip-flop, or when hiding shoes)
      const footRadius = isBarefoot || isFlipFlop ? 0.041 : 0.034;
      const footLen = isBarefoot || isFlipFlop ? 0.115 : 0.092;
      const foot = tagLayer(
        new THREE.Mesh(new THREE.CapsuleGeometry(footRadius, footLen, 6, 14), this.skinMat),
        'body',
        'foot'
      );
      foot.rotation.x = Math.PI / 2;
      foot.scale.set(1.02, 1.0, 0.64);
      foot.position.set(0, isFlipFlop ? -0.356 : isBarefoot ? -0.375 : -0.362, isFlipFlop ? 0.044 : 0.048);
      foot.castShadow = true;
      leg.footGroup.add(foot);
      if (isBarefoot) continue;

      const shoe = tagLayer(new THREE.Group(), 'shoes', app.shoeStyle);
      leg.footGroup.add(shoe);

      if (isFlipFlop) {
        // Beach Flip-Flop (Chinelo): contoured rounded footbed + contrasting bottom sole + Y-straps
        const footbed = new THREE.Mesh(buildFootprintGeometry(0.094, 0.012), this.shoeMat);
        footbed.position.set(0, -0.382, -0.004);
        footbed.castShadow = true;
        shoe.add(footbed);

        const bottomSole = new THREE.Mesh(buildFootprintGeometry(0.092, 0.006), this.shoeSoleMat);
        bottomSole.position.set(0, -0.394, -0.004);
        shoe.add(bottomSole);

        // Toe post between big toe and second toe
        const toeX = -side * 0.008;
        const toePost = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.007, 0.048, 10), this.shoeMat);
        toePost.position.set(toeX, -0.358, 0.114);
        toePost.rotation.x = -0.22;
        shoe.add(toePost);

        // Classic Y-shaped rubber straps sweeping smoothly over the bare instep
        for (const s of [-1, 1]) {
          const strapCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(toeX, -0.334, 0.108),
            new THREE.Vector3(toeX + s * 0.02, -0.324, 0.078),
            new THREE.Vector3(s * 0.042, -0.334, 0.036),
            new THREE.Vector3(s * 0.046, -0.382, 0.002),
          ]);
          const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 18, 0.0075, 8, false), this.shoeMat);
          strap.castShadow = true;
          shoe.add(strap);
        }

        // Small colorful accent pin on the outer strap
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), this.topAccentMat);
        pin.position.set(side * 0.042, -0.336, 0.034);
        pin.scale.set(0.7, 0.7, 1.3);
        shoe.add(pin);
        continue;
      }

      // Unified Rounded Athletic Sneaker (Tênis) — smooth rounded outsole with ZERO boxy plank!
      const sole = new THREE.Mesh(buildFootprintGeometry(0.098, 0.022), this.shoeSoleMat);
      sole.position.set(0, -0.376, -0.002);
      sole.castShadow = true;
      shoe.add(sole);

      // Rounded sneaker upper nestled cleanly inside the outsole silhouette
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.108, 8, 18), this.shoeMat);
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1.02, 1.0, 0.76);
      upper.position.set(0, -0.352, 0.044);
      upper.castShadow = true;
      shoe.add(upper);

      // Sculpted padded ankle collar
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.056, 20), this.shoeMat);
      collar.position.set(0, -0.338, -0.006);
      collar.castShadow = true;
      shoe.add(collar);

      // Curved sleek laces hugging the instep (no chunky blocks)
      for (let i = 0; i < 3; i++) {
        const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.036, 4, 8), this.topAccentMat);
        lace.rotation.z = Math.PI / 2;
        lace.position.set(0, -0.314 - i * 0.007, 0.042 + i * 0.02);
        shoe.add(lace);
      }

      // Smooth curved heel accent flush against the back of the collar
      const heelArc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0525, 0.051, 0.034, 14, 1, true, Math.PI - 0.55, 1.1),
        this.topAccentMat
      );
      heelArc.position.set(0, -0.346, -0.006);
      shoe.add(heelArc);
    }
  }

  // -------------------------------------------------------------------------
  // Animation (smooth joint blending + walk/run/actions/point celebration)
  // -------------------------------------------------------------------------

  /** Triggers joyous victory hops + raised arms when this player's team scores a point */
  public triggerCelebration(duration = 1.45): void {
    this.celebrateTimer = Math.max(this.celebrateTimer, duration);
  }

  /** Reports whether the player just jumped off or landed on the sand this frame (for sand puff VFX) */
  public consumeGroundTransition(isGrounded: boolean): 'jumped' | 'landed' | null {
    const prev = this.prevGrounded;
    this.prevGrounded = isGrounded;
    if (prev && !isGrounded) return 'jumped';
    if (!prev && isGrounded) return 'landed';
    return null;
  }

  /** Smooth showcase idle animation for the Customizer and Main Menu preview */
  public syncShowcase(dt: number, yaw: number): void {
    this.idlePhase += dt * 2.6;
    const breath = Math.sin(this.idlePhase) * 0.012;

    this.bodyPivot.position.set(0, breath, 0);
    this.bodyPivot.rotation.set(0, yaw, 0);
    this.upperBody.rotation.set(0.03 + breath * 0.5, 0, 0);
    this.headPivot.rotation.set(0, Math.sin(this.idlePhase * 0.45) * 0.1, 0);

    this.leftLeg.hip.rotation.set(-0.06, 0, -0.04);
    this.rightLeg.hip.rotation.set(0.04, 0, 0.04);
    this.leftLeg.knee.rotation.set(0.12, 0, 0);
    this.rightLeg.knee.rotation.set(0.08, 0, 0);

    this.leftArm.shoulder.rotation.set(-0.08, 0, -0.19);
    this.rightArm.shoulder.rotation.set(-0.08, 0, 0.19);
    this.leftArm.elbow.rotation.set(-0.28, 0, 0.03);
    this.rightArm.elbow.rotation.set(-0.28, 0, -0.03);
  }

  private blendRot(
    euler: THREE.Euler,
    tx: number,
    ty: number,
    tz: number,
    alpha: number
  ): void {
    euler.x += (tx - euler.x) * alpha;
    euler.y += (ty - euler.y) * alpha;
    euler.z += (tz - euler.z) * alpha;
  }

  public sync(player: PlayerState, dt: number): void {
    if (player.name !== this.displayedName) {
      this.displayedName = player.name;
      this.root.remove(this.nameTag);
      const oldMat = this.nameTag.material as THREE.SpriteMaterial;
      oldMat.map?.dispose();
      oldMat.dispose();
      this.nameTag = createNameTagSprite(player.name, this.isLocal, player.team);
      this.root.add(this.nameTag);
    }

    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    this.idlePhase += safeDt * 3.2;
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - safeDt);
    }

    this.root.position.set(player.position.x, 0, player.position.z);
    this.bodyPivot.rotation.y = player.facingYaw;

    // Soft radial contact shadow scales and fades naturally with jump height
    const jumpScale = Math.max(0.42, 1.02 - player.position.y * 0.24);
    this.shadowDisc.scale.set(jumpScale, jumpScale, 1);
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.18,
      0.74 - player.position.y * 0.22
    );

    if (this.localRing) {
      const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.06;
      this.localRing.scale.set(pulse, pulse, 1);
    }

    this.nameTag.position.y = player.position.y + 2.34;
    const speed = Math.hypot(player.velocity.x, player.velocity.z);

    // Target pose values (blended smoothly so transitions between states never snap harshly)
    let targetBodyY = player.position.y;
    let targetBodyPitch = 0;
    let uX = 0, uY = 0, uZ = 0;
    let hX = 0, hY = 0;
    let laSX = 0, laSY = 0, laSZ = 0;
    let raSX = 0, raSY = 0, raSZ = 0;
    let laEX = 0, laEY = 0, laEZ = 0;
    let raEX = 0, raEY = 0, raEZ = 0;
    let llHX = 0, llHZ = 0, rlHX = 0, rlHZ = 0;
    let llKX = 0, rlKX = 0;
    let blendSpeed = 16;

    // --- 1. Dive Horizontal Stretch Pose ---
    if (player.diveTimer > 0 || player.diveRecoveryTimer > 0) {
      blendSpeed = 22;
      targetBodyPitch = player.diveTimer > 0 ? 1.28 : 0.52 * (player.diveRecoveryTimer / 0.46);
      targetBodyY = player.diveTimer > 0 ? 0.34 : 0.16;
      hX = -0.55;
      laSX = -2.55; laSZ = -0.18;
      raSX = -2.55; raSZ = 0.18;
      laEX = -0.22; raEX = -0.22;
      llHX = 0.32; rlHX = 0.18;
      llKX = 0.45; rlKX = 0.3;
    }
    // --- 2. Full Vertical Block Pose ---
    else if (player.isBlocking) {
      blendSpeed = 24;
      uX = 0.06; hX = -0.25;
      laSX = -3.02; laSZ = -0.06;
      raSX = -3.02; raSZ = 0.06;
      laEX = -0.08; raEX = -0.08;
      llHX = 0.14; rlHX = -0.1;
      llKX = 0.28; rlKX = 0.2;
    }
    // --- 3. Contextual Action Animations (Spike, Serve, Set, Tip, Bump) ---
    else if (player.actionAnimTimer > 0) {
      blendSpeed = 26;
      const t = player.actionAnimTimer;
      if (player.lastAction === 'spike' || player.lastAction === 'serve_jump') {
        const progress = Math.max(0, Math.min(1, (0.38 - t) / 0.38));
        uX = -0.24 + progress * 0.56;
        uY = 0.38 - progress * 0.65;
        hX = -0.2;
        raSX = -3.1 + progress * 3.15; raSZ = -0.18;
        raEX = -1.15 * (1 - progress);
        laSX = -1.85 + progress * 1.45; laSZ = 0.25;
        laEX = -0.55 - progress * 0.4;
        llHX = -0.22 + progress * 0.35;
        rlHX = -0.12 + progress * 0.25;
        llKX = 0.72 - progress * 0.35;
        rlKX = 0.62 - progress * 0.35;
      } else if (player.lastAction === 'set' || player.lastAction === 'tip') {
        uX = -0.06; hX = -0.35;
        laSX = -2.35; laSZ = -0.28;
        raSX = -2.35; raSZ = 0.28;
        laEX = -0.65; laEZ = 0.22;
        raEX = -0.65; raEZ = -0.22;
        llHX = -0.18; rlHX = -0.18;
        llKX = 0.32; rlKX = 0.32;
      } else if (player.lastAction === 'serve_underhand') {
        const progress = Math.max(0, Math.min(1, (0.32 - t) / 0.32));
        uX = 0.22 - progress * 0.16;
        uY = -0.18 + progress * 0.32;
        hX = -0.15;
        raSX = 0.55 - progress * 1.85; raSZ = 0.12;
        raEX = -0.22;
        laSX = -0.65; laSZ = -0.14;
        laEX = -0.38;
        llHX = -0.24; rlHX = 0.18;
        llKX = 0.38; rlKX = 0.25;
      } else {
        // Bump / forearm receive platform
        uX = 0.24; hX = -0.22;
        laSX = -0.98; laSZ = 0.34;
        raSX = -0.98; raSZ = -0.34;
        laEX = -0.18; raEX = -0.18;
        llHX = -0.28; rlHX = -0.28;
        llKX = 0.5; rlKX = 0.5;
      }
    }
    // --- 4. Mid-air Athletic Jump Pose ---
    else if (!player.isGrounded) {
      blendSpeed = 18;
      const rising = player.velocity.y > 0.5;
      uX = rising ? -0.1 : -0.04;
      hX = -0.18;
      laSX = rising ? -2.15 : -1.8; laSZ = -0.2;
      raSX = rising ? -2.45 : -2.1; raSZ = 0.22;
      laEX = -0.45; raEX = -0.82;
      llHX = -0.24; rlHX = 0.16;
      llKX = rising ? 0.68 : 0.48;
      rlKX = rising ? 0.54 : 0.38;
    }
    // --- 5. Victory Point Celebration (joyous hops + raised arms!) ---
    else if (this.celebrateTimer > 0 && speed < 1.2) {
      blendSpeed = 16;
      const hop = Math.abs(Math.sin(this.idlePhase * 2.6));
      targetBodyY = player.position.y + hop * 0.22;
      uX = -0.06;
      uZ = Math.sin(this.idlePhase * 2.6) * 0.08;
      hX = -0.22;
      hY = Math.sin(this.idlePhase * 1.3) * 0.18;
      laSX = -2.72 + Math.sin(this.idlePhase * 2.6) * 0.28; laSZ = -0.32;
      raSX = -2.72 - Math.sin(this.idlePhase * 2.6) * 0.28; raSZ = 0.32;
      laEX = -0.32; raEX = -0.32;
      llHX = -0.16 * hop; rlHX = -0.16 * hop;
      llKX = 0.35 * hop; rlKX = 0.35 * hop;
    }
    // --- 6. Athletic Walk / Sprint Stride (distinct walk vs run dynamics!) ---
    else if (speed > 0.28) {
      blendSpeed = 18;
      const isSprinting = speed >= 3.2;
      const strideGain = isSprinting ? 0.74 : 0.42;
      const freqGain = isSprinting ? 2.15 : 2.65;
      this.walkPhase += safeDt * speed * freqGain;
      const swing = Math.sin(this.walkPhase) * strideGain;
      const bounce = Math.abs(Math.cos(this.walkPhase)) * (isSprinting ? 0.048 : 0.022);
      targetBodyY = player.position.y + bounce;
      uX = isSprinting ? 0.16 : 0.07;
      uY = Math.sin(this.walkPhase) * (isSprinting ? 0.09 : 0.045);
      uZ = -Math.cos(this.walkPhase) * (isSprinting ? 0.03 : 0.015);
      hX = -0.06;

      llHX = swing;
      rlHX = -swing;
      llKX = Math.max(0.1, -swing * 0.95 + (isSprinting ? 0.26 : 0.16));
      rlKX = Math.max(0.1, swing * 0.95 + (isSprinting ? 0.26 : 0.16));

      laSX = -swing * (isSprinting ? 0.7 : 0.55) - (isSprinting ? 0.18 : 0.08);
      laSZ = -0.12;
      raSX = swing * (isSprinting ? 0.7 : 0.55) - (isSprinting ? 0.18 : 0.08);
      raSZ = 0.12;
      laEX = isSprinting ? -0.92 : -0.45;
      raEX = isSprinting ? -0.92 : -0.45;
    }
    // --- 7. Athletic Ready Stance ---
    else {
      blendSpeed = 12;
      const breath = Math.sin(this.idlePhase) * 0.014;
      targetBodyY = player.position.y - 0.04 + breath;
      uX = 0.12 + breath * 0.6;
      hX = -0.1;
      hY = Math.sin(this.idlePhase * 0.45) * 0.06;
      llHX = -0.18; llHZ = -0.05;
      rlHX = -0.18; rlHZ = 0.05;
      llKX = 0.32; rlKX = 0.32;
      laSX = -0.34; laSZ = -0.16;
      raSX = -0.34; raSZ = 0.16;
      laEX = -0.72; laEZ = 0.12;
      raEX = -0.72; raEZ = -0.12;
    }

    const alpha = 1 - Math.exp(-blendSpeed * safeDt);
    // Keep vertical jump/fall position snappy while smoothing subtle bob/dive offsets
    if (!player.isGrounded) {
      this.smoothBodyY = targetBodyY;
    } else {
      this.smoothBodyY += (targetBodyY - this.smoothBodyY) * Math.min(1, alpha * 1.25);
    }
    this.smoothBodyPitch += (targetBodyPitch - this.smoothBodyPitch) * alpha;
    this.bodyPivot.position.y = this.smoothBodyY;
    this.bodyPivot.rotation.x = this.smoothBodyPitch;

    this.blendRot(this.upperBody.rotation, uX, uY, uZ, alpha);
    this.blendRot(this.headPivot.rotation, hX, hY, 0, alpha);
    this.blendRot(this.leftArm.shoulder.rotation, laSX, laSY, laSZ, alpha);
    this.blendRot(this.rightArm.shoulder.rotation, raSX, raSY, raSZ, alpha);
    this.blendRot(this.leftArm.elbow.rotation, laEX, laEY, laEZ, alpha);
    this.blendRot(this.rightArm.elbow.rotation, raEX, raEY, raEZ, alpha);
    this.blendRot(this.leftLeg.hip.rotation, llHX, 0, llHZ, alpha);
    this.blendRot(this.rightLeg.hip.rotation, rlHX, 0, rlHZ, alpha);
    this.blendRot(this.leftLeg.knee.rotation, llKX, 0, 0, alpha);
    this.blendRot(this.rightLeg.knee.rotation, rlKX, 0, 0, alpha);
  }

  public dispose(): void {
    const mat = this.nameTag.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.shirtTex.dispose();
  }
}
