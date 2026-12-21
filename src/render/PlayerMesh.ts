import * as THREE from 'three';
import { DEFAULT_APPEARANCE } from '../core/Storage';
import { getSoftShadowTexture } from './BeachTextures';
import {
  PlayerAnimator,
  type AnimVisualCues,
  type PlayerAnimContext,
} from './PlayerAnimator';
import {
  CHARACTER_LAYERS,
  type CharacterAppearance,
  type CharacterLayer,
  type GraphicsQuality,
  type HairStyle,
  type PlayerState,
  type TopStyle,
} from '../game/types';

// ---------------------------------------------------------------------------
// Shared cel-shading & thin uniform ink outline helpers
// ---------------------------------------------------------------------------

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Clean stylized cartoon head ellipsoid (~4.8 heads tall for 1.85m character height).
 * Hair, caps, headbands and visors conform mathematically to this exact skull surface.
 */
const HEAD_C = new THREE.Vector3(0, 0.168, 0);
const HEAD_R = new THREE.Vector3(0.168, 0.188, 0.172);

/** Torso depth ovality (flattened athletic torso front-to-back) */
const TORSO_DEPTH = 0.72;
const SHIRT_DEPTH = 0.78;

/** Clean deep charcoal-ink outline color (never harsh jagged pure black) */
const OUTLINE_COLOR = 0x262124;

let sharedToonGradient: THREE.DataTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;

/**
 * Crisp 2-tone cel-shading gradient map (base tone + soft shadow tone).
 * Keeps colors vibrant and clean with subtle cartoon shadow separation.
 */
function getToonGradientMap(): THREE.DataTexture {
  if (sharedToonGradient) return sharedToonGradient;
  // Soft 2-tone cel ramp: shadow tone (~76% brightness) + lit base tone (100%)
  const data = new Uint8Array([194, 194, 255, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

function getOutlineMaterial(): THREE.MeshBasicMaterial {
  if (sharedOutlineMat) return sharedOutlineMat;
  sharedOutlineMat = new THREE.MeshBasicMaterial({
    color: OUTLINE_COLOR,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  return sharedOutlineMat;
}

function makeToonMat(params: THREE.MeshToonMaterialParameters): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap: getToonGradientMap(),
    ...params,
  });
}

/**
 * Builds a clean, seam-free normal-extruded outline geometry with uniform world-space thickness.
 * Welds normals across identical vertex positions so Lathe/Sphere/Cylinder seams never split,
 * and divides displacement by mesh scale so non-uniformly scaled parts stay evenly outlined!
 */
function buildNormalExtrudedOutlineGeometry(
  sourceGeo: THREE.BufferGeometry,
  thickness: number,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1
): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  // Strip unused UVs to keep outline geometry ultra-lightweight
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  if (!geo.attributes.normal) geo.computeVertexNormals();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;

  // Weld smooth normals by quantized position key so UV seams never crack apart
  const smoothMap = new Map<string, [number, number, number]>();
  const keys = new Array<string>(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    keys[i] = key;
    const acc = smoothMap.get(key);
    if (acc) {
      acc[0] += nrm.getX(i);
      acc[1] += nrm.getY(i);
      acc[2] += nrm.getZ(i);
    } else {
      smoothMap.set(key, [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]);
    }
  }

  const sx = Math.max(0.25, Math.abs(scaleX));
  const sy = Math.max(0.25, Math.abs(scaleY));
  const sz = Math.max(0.25, Math.abs(scaleZ));

  for (let i = 0; i < pos.count; i++) {
    const acc = smoothMap.get(keys[i])!;
    // Scale normal to world orientation before normalizing, then convert extrusion back to local space
    const wx = acc[0] / sx;
    const wy = acc[1] / sy;
    const wz = acc[2] / sz;
    const len = Math.hypot(wx, wy, wz) || 1;
    const dx = ((wx / len) * thickness) / sx;
    const dy = ((wy / len) * thickness) / sy;
    const dz = ((wz / len) * thickness) / sz;
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + dy, pos.getZ(i) + dz);
  }

  pos.needsUpdate = true;
  return geo;
}

/** Attaches a crisp thin normal-extruded dark silhouette outline as a child of `mesh`. */
function addCartoonOutline(mesh: THREE.Mesh, thickness = 0.0055): THREE.Mesh {
  const outGeo = buildNormalExtrudedOutlineGeometry(
    mesh.geometry,
    thickness,
    mesh.scale.x,
    mesh.scale.y,
    mesh.scale.z
  );
  const outMesh = new THREE.Mesh(outGeo, getOutlineMaterial());
  outMesh.castShadow = false;
  outMesh.receiveShadow = false;
  outMesh.userData.isOutline = true;
  if (mesh.userData.layer) {
    outMesh.userData.layer = mesh.userData.layer;
  }
  mesh.add(outMesh);
  return outMesh;
}

// ---------------------------------------------------------------------------
// Sculpted cartoon anatomy & garment geometry builders
// ---------------------------------------------------------------------------

/**
 * Stylized athletic cartoon head whose upper cranium matches HEAD_C / HEAD_R
 * while sculpting soft cheeks and a gentle friendly chin below eye level.
 */
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    let x = ux * HEAD_R.x;
    let y = HEAD_C.y + uy * HEAD_R.y;
    let z = HEAD_C.z + uz * HEAD_R.z;

    if (uy < -0.05) {
      const jawT = Math.min(1, (-uy - 0.05) / 0.95);
      const frontMask = Math.max(0, uz);
      // Soft friendly cheek fullness + smooth gentle chin taper
      const cheekFull = Math.sin(jawT * Math.PI) * 0.008 * (1 - frontMask * 0.35);
      const widthTaper = 1 - jawT * jawT * (0.20 + frontMask * 0.06);
      x = x * widthTaper + Math.sign(x) * cheekFull;
      z += Math.sin(jawT * Math.PI * 0.85) * frontMask * 0.011 - jawT * (1 - frontMask) * 0.01;
      y -= jawT * jawT * frontMask * 0.006;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth curved surface patch hugging the front of the sculpted head
 * (used for the crisp open cartoon smile and subtle pink cheek blushes with zero box protrusion).
 */
function buildFaceSurfacePatch(
  azMin: number,
  azMax: number,
  phiMin: number,
  phiMax: number,
  offset: number,
  segAz = 16,
  segPhi = 10
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= segPhi; j++) {
    const vNorm = j / segPhi;
    const phi = phiMin + (phiMax - phiMin) * vNorm;
    for (let i = 0; i <= segAz; i++) {
      const uNorm = i / segAz;
      const az = azMin + (azMax - azMin) * uNorm;

      // Exact matching point on the sculpted head surface
      const ux = Math.sin(phi) * Math.sin(az);
      const uy = Math.cos(phi);
      const uz = Math.sin(phi) * Math.cos(az);

      let x = ux * (HEAD_R.x + offset);
      let y = HEAD_C.y + uy * (HEAD_R.y + offset);
      let z = HEAD_C.z + uz * (HEAD_R.z + offset);

      if (uy < -0.05) {
        const jawT = Math.min(1, (-uy - 0.05) / 0.95);
        const frontMask = Math.max(0, uz);
        const cheekFull = Math.sin(jawT * Math.PI) * 0.008 * (1 - frontMask * 0.35);
        const widthTaper = 1 - jawT * jawT * (0.20 + frontMask * 0.06);
        x = x * widthTaper + Math.sign(x) * cheekFull;
        z += Math.sin(jawT * Math.PI * 0.85) * frontMask * 0.011 - jawT * (1 - frontMask) * 0.01;
        y -= jawT * jawT * frontMask * 0.006;
      }

      positions.push(x, y, z);
      uvs.push(uNorm, 1 - vNorm);
    }
  }

  const cols = segAz + 1;
  for (let j = 0; j < segPhi; j++) {
    for (let i = 0; i < segAz; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an athletic cartoon torso (tapered waist, natural chest, gentle spine curve,
 * smooth sloping trapezius/shoulders — zero boxy edges).
 */
function buildAnatomicalTorsoGeo(
  profile: Array<[number, number]>,
  depthScale: number,
  segments = 44
): THREE.BufferGeometry {
  const geo = latheFromProfile(profile, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i) * depthScale;

    const chestBand = Math.exp(-Math.pow((y - 0.31) / 0.11, 2));
    const lumbarBand = Math.exp(-Math.pow((y - 0.09) / 0.09, 2));
    const hipBand = Math.exp(-Math.pow((y + 0.03) / 0.07, 2));

    if (z > 0) {
      z += chestBand * 0.014 * Math.max(0, 1 - Math.abs(x) * 2.2);
    } else {
      z += lumbarBand * 0.011 * Math.max(0, 1 - Math.abs(x) * 2.8);
      z -= chestBand * 0.01 * Math.max(0, 1 - Math.abs(x) * 2.0);
      z -= hipBand * 0.013 * Math.max(0, 1 - Math.abs(x) * 2.4);
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted tapered cartoon limb with optional Z ovality & muscle curve. */
function buildSculptedLimbGeo(
  profile: Array<[number, number]>,
  scaleZ = 1.04,
  segments = 20,
  zCurveFn?: (y: number) => number
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) * scaleZ + (zCurveFn ? zCurveFn(y) : 0);
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpted limb profiles proportioned to ~4.8 heads tall (total height 1.85m)
const UPPER_ARM_PROFILE: Array<[number, number]> = [
  [0.043, -0.245],
  [0.047, -0.215],
  [0.053, -0.155],
  [0.058, -0.09],
  [0.06, -0.03],
  [0.056, 0.012],
];

const FOREARM_PROFILE: Array<[number, number]> = [
  [0.034, -0.22],
  [0.037, -0.185],
  [0.043, -0.13],
  [0.049, -0.075],
  [0.051, -0.03],
  [0.045, 0.012],
];

const THIGH_PROFILE: Array<[number, number]> = [
  [0.061, -0.378],
  [0.065, -0.34],
  [0.075, -0.255],
  [0.084, -0.16],
  [0.089, -0.065],
  [0.09, 0.02],
];

const CALF_PROFILE: Array<[number, number]> = [
  [0.041, -0.375],
  [0.043, -0.34],
  [0.046, -0.285],
  [0.055, -0.22],
  [0.065, -0.155],
  [0.067, -0.105],
  [0.062, -0.045],
  [0.061, 0.01],
];

function calfZOffset(y: number): number {
  const belly = Math.exp(-Math.pow((y + 0.135) / 0.072, 2));
  return -belly * 0.012;
}

/**
 * Builds a realistic 3D anatomical padded volleyball knee cushion (rounded pillowy squircle
 * curved smoothly over the front of the patella with genuine forward thickness).
 */
function buildKneePadCushionGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 22, 18);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Superellipsoid squircle shaping for authentic padded volleyball knee cushion
    const sx = Math.sign(ux) * Math.pow(Math.abs(ux), 0.72) * 0.056;
    const sy = Math.sign(uy) * Math.pow(Math.abs(uy), 0.72) * 0.064;
    // Wrap rear slightly around the knee cylinder while puffing the front cushion cleanly
    const wrapCurve = -sx * sx * 3.4;
    const frontDepth = uz >= 0 ? Math.pow(uz, 0.78) * 0.028 : uz * 0.012;
    const sz = frontDepth + wrapCurve;

    pos.setXYZ(i, sx, sy, sz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an athletic shorts leg sleeve with a crisp lateral V-notch/slit on the outer side,
 * plus returns the matching 3D bottom hem path so the yellow border hugs the slit!
 */
function buildNotchedShortsLeg(
  topR: number,
  botR: number,
  legLen: number,
  side: -1 | 1,
  scaleZ: number
): { legGeo: THREE.BufferGeometry; hemCurve: THREE.CatmullRomCurve3 } {
  const segs = 36;
  const rows = 5;
  const outerAz = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  const notchHalfWidth = 0.24; // radians
  const notchHeight = 0.036;   // crisp athletic side V-slit height

  const positions: number[] = [];
  const indices: number[] = [];
  const hemPts: THREE.Vector3[] = [];

  for (let i = 0; i <= segs; i++) {
    const az = (i / segs) * Math.PI * 2;
    // Shortest angular distance to outer seam
    let dAz = Math.atan2(Math.sin(az - outerAz), Math.cos(az - outerAz));
    dAz = Math.abs(dAz);
    const notchT = Math.max(0, 1 - dAz / notchHalfWidth);
    const bottomY = 0.02 - legLen + notchT * notchHeight;
    const topY = 0.02;

    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const y = topY + (bottomY - topY) * t;
      const r = topR + (botR - topR) * t;
      positions.push(Math.sin(az) * r, y, Math.cos(az) * r * scaleZ);
    }

    if (i < segs) {
      hemPts.push(new THREE.Vector3(Math.sin(az) * (botR + 0.002), bottomY, Math.cos(az) * (botR + 0.002) * scaleZ));
    }
  }

  const stride = rows + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const legGeo = new THREE.BufferGeometry();
  legGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  legGeo.setIndex(indices);
  legGeo.computeVertexNormals();

  const hemCurve = new THREE.CatmullRomCurve3(hemPts, true, 'centripetal');
  return { legGeo, hemCurve };
}

/**
 * Builds a clean flat-ribbon athletic headband wrapping smoothly around the head
 * with a gentle downward tilt from forehead to back (zero knot/tails, matching reference!).
 */
function buildFlatHeadbandGeometry(
  bandLine: HairlineFn,
  hairline: HairlineFn,
  hairThickness: number,
  bandHalfHeight = 0.024,
  thickness = 0.011
): THREE.BufferGeometry {
  const segAz = 64;
  // Cross-section profile (rounded athletic ribbon): outer top, outer mid, outer bot, inner bot, inner top
  const profile: Array<[number, number]> = [
    [-bandHalfHeight, 0.001],
    [-bandHalfHeight * 0.88, thickness * 0.82],
    [-bandHalfHeight * 0.35, thickness],
    [bandHalfHeight * 0.35, thickness],
    [bandHalfHeight * 0.88, thickness * 0.82],
    [bandHalfHeight, 0.001],
    [bandHalfHeight * 0.85, -0.002],
    [-bandHalfHeight * 0.85, -0.002],
  ];
  const profLen = profile.length;
  const positions: number[] = [];
  const indices: number[] = [];
  const pTmp = new THREE.Vector3();

  for (let i = 0; i <= segAz; i++) {
    const az = (i / segAz) * Math.PI * 2;
    const basePhi = bandLine(az);
    const k = THREE.MathUtils.clamp((hairline(az) - basePhi) / 0.14 + 0.5, 0, 1);
    const baseOffset = 0.003 + k * hairThickness;

    for (let j = 0; j < profLen; j++) {
      const [dPhiM, dRad] = profile[j];
      const phi = basePhi + dPhiM / HEAD_R.y;
      headSurfacePoint(az, phi, baseOffset + dRad, pTmp);
      positions.push(pTmp.x, pTmp.y, pTmp.z);
    }
  }

  for (let i = 0; i < segAz; i++) {
    for (let j = 0; j < profLen; j++) {
      const jNext = (j + 1) % profLen;
      const a = i * profLen + j;
      const b = (i + 1) * profLen + j;
      const c = i * profLen + jNext;
      const d = (i + 1) * profLen + jNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a clean tapered sculpted cartoon hair lock/tuft (soft curved leaf/spike shape,
 * never a stiff geometric cone!).
 */
function buildSculptedHairTuft(length = 0.088, width = 0.032, depth = 0.018, bend = 0.022): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 12, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Map uy from [-1..1] -> t in [0..1] (0 = anchored base, 1 = soft tapered tip)
    const t = (uy + 1) * 0.5;
    const taper = Math.pow(Math.sin(t * Math.PI * 0.88 + 0.12), 0.78) * (1 - t * 0.62);
    const x = ux * width * taper;
    const y = t * length;
    const z = uz * depth * taper + t * t * bend;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sweeps a single seamless closed sculpted hair strand / ponytail along a 3D curve
 * with variable oval cross-section & subtle sculpted lock fluting (zero floating spheres!).
 */
function buildSweptHairStrandGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusNFn: (t: number) => number,
  radiusBFn: (t: number) => number,
  lengthSegs = 24,
  radialSegs = 16,
  fluteAmp = 0.055
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(lengthSegs, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const frameB = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = curve.getPointAt(t);
    const T = frames.tangents[i];
    const N = frames.normals[i];
    // Guarantee strict right-handed frame (T x N = B) so normals always face strictly outward
    frameB.crossVectors(T, N).normalize();

    const rN = Math.max(0.0008, radiusNFn(t));
    const rB = Math.max(0.0008, radiusBFn(t));

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const flute = 1 + fluteAmp * Math.cos(a * 5) * Math.sin(t * Math.PI);
      const ca = Math.cos(a) * rN * flute;
      const sa = Math.sin(a) * rB * flute;
      pt.copy(center).addScaledVector(N, ca).addScaledVector(frameB, sa);
      positions.push(pt.x, pt.y, pt.z);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE cohesive sculpted cartoon curly crown shell with soft organic billowed curls
 * smoothly tapering to flush at the hairline/nape (replaces glued-on golf-ball spheres!).
 */
function buildCurlyCrownGeometry(
  hairline: HairlineFn,
  baseThickness: number,
  underCap: boolean
): THREE.BufferGeometry {
  const segAz = 64;
  const segPhi = 24;
  const rows = segPhi + 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  for (let i = 0; i <= segAz; i++) {
    const az = Math.PI + (i / segAz) * Math.PI * 2;
    const hl = hairline(az);
    for (let j = 0; j <= segPhi; j++) {
      const frac = j / segPhi;
      const phi = frac * hl;
      // Smooth harmonic curl puffs tapering down to 0 at hairline/nape and suppressed beneath a cap
      const edgeFade = Math.sin(Math.min(1, frac * 1.12) * Math.PI * 0.85);
      const capMask = underCap && phi < 1.1 ? 0.12 : 1.0;
      const wave1 = Math.sin(az * 7 + Math.sin(phi * 4) * 0.8) * Math.sin(phi * 6.5);
      const wave2 = Math.cos(az * 11 - phi * 5.2) * 0.45;
      const puff = (0.018 + (wave1 * 0.5 + 0.5) * 0.02 + (wave2 * 0.5 + 0.5) * 0.01) * edgeFade * capMask;
      headSurfacePoint(az, phi, baseThickness + puff, v);
      positions.push(v.x, v.y, v.z);
    }
    headSurfacePoint(az, hl, 0.001, v);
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
  return geo;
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

/**
 * Evaluates a point directly on the sculpted athletic torso surface (including chest & spine contours)
 * so tank top scoop-neck trim and flush shoulder straps sit 100% skin-hugging with ZERO floating gap!
 */
function anatomicalTorsoPoint(
  profile: Array<[number, number]>,
  az: number,
  y: number,
  depthScale: number,
  outOffset = 0
): THREE.Vector3 {
  const r = profileRadiusAt(profile, y) + outOffset;
  const x = Math.sin(az) * r;
  let z = Math.cos(az) * r * depthScale;

  const chestBand = Math.exp(-Math.pow((y - 0.31) / 0.11, 2));
  const lumbarBand = Math.exp(-Math.pow((y - 0.09) / 0.09, 2));
  const hipBand = Math.exp(-Math.pow((y + 0.03) / 0.07, 2));

  if (z > 0) {
    z += chestBand * 0.014 * Math.max(0, 1 - Math.abs(x) * 2.2);
  } else {
    z += lumbarBand * 0.011 * Math.max(0, 1 - Math.abs(x) * 2.8);
    z -= chestBand * 0.01 * Math.max(0, 1 - Math.abs(x) * 2.0);
    z -= hipBand * 0.013 * Math.max(0, 1 - Math.abs(x) * 2.4);
  }
  return new THREE.Vector3(x, y, z);
}

/**
 * Builds a sleek contoured athletic volleyball tank-top body with a smooth curved U-scoop neckline
 * (front & back) and curved low armholes so the deltoid & shoulders remain completely exposed.
 */
function buildSculptedTankBodyGeometry(): {
  geo: THREE.BufferGeometry;
  topEdgeCurve: THREE.CatmullRomCurve3;
} {
  const segAz = 56;
  const segY = 14;
  const yBottom = SHIRT_PROFILE[0][1];

  // Smooth sculpted top contour around the torso:
  // az = 0 (front chest scoop), az = ±0.72 (front straps), az = ±π/2 (low armholes), az = ±2.42 (back straps), az = π (back scoop)
  const topYAt = (az: number): number => {
    const frontScoop = Math.exp(-Math.pow(Math.atan2(Math.sin(az), Math.cos(az)) / 0.56, 2));
    const backScoop = Math.exp(-Math.pow(Math.atan2(Math.sin(az - Math.PI), Math.cos(az - Math.PI)) / 0.58, 2));
    const leftArm = Math.exp(-Math.pow(Math.atan2(Math.sin(az + Math.PI / 2), Math.cos(az + Math.PI / 2)) / 0.48, 2));
    const rightArm = Math.exp(-Math.pow(Math.atan2(Math.sin(az - Math.PI / 2), Math.cos(az - Math.PI / 2)) / 0.48, 2));
    return 0.448 - frontScoop * 0.088 - backScoop * 0.068 - (leftArm + rightArm) * 0.145;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const topPts: THREE.Vector3[] = [];

  for (let i = 0; i <= segAz; i++) {
    const u = i / segAz;
    const az = Math.PI + u * Math.PI * 2; // seam at back, u = 0.5 at front chest!
    const yTop = topYAt(az);

    for (let j = 0; j <= segY; j++) {
      const frac = j / segY;
      const y = yBottom + (yTop - yBottom) * frac;
      const p = anatomicalTorsoPoint(SHIRT_PROFILE, az, y, SHIRT_DEPTH);
      positions.push(p.x, p.y, p.z);
      // Map v linearly against full shirt height so chest/back numbers stay perfectly upright & centered!
      const v = THREE.MathUtils.clamp((y - yBottom) / (0.52 - yBottom), 0, 1);
      uvs.push(u, v);
    }

    if (i < segAz) {
      topPts.push(anatomicalTorsoPoint(SHIRT_PROFILE, az, yTop, SHIRT_DEPTH, 0.002));
    }
  }

  const stride = segY + 1;
  for (let i = 0; i < segAz; i++) {
    for (let j = 0; j < segY; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return {
    geo,
    topEdgeCurve: new THREE.CatmullRomCurve3(topPts, true, 'centripetal'),
  };
}

/**
 * Builds a flat, tailored athletic tank-top shoulder strap that lies MATHEMATICALLY FLUSH
 * across the trapezius shoulder crest (zero floating gap from any angle!).
 */
function buildFlushTankStrapGeometry(side: -1 | 1): THREE.BufferGeometry {
  // Path runs from front chest tank attachment -> flush over trapezius ridge -> rear shoulder-blade attachment
  const steps = 20;
  const halfWidth = 0.024; // ~4.8cm wide flat athletic jersey strap
  const halfThick = 0.0075;
  const crossProfile: Array<[number, number]> = [
    [-halfWidth, -halfThick * 0.4],
    [-halfWidth * 0.9, halfThick],
    [0, halfThick * 1.15],
    [halfWidth * 0.9, halfThick],
    [halfWidth, -halfThick * 0.4],
    [halfWidth * 0.7, -halfThick],
    [-halfWidth * 0.7, -halfThick],
  ];
  const profLen = crossProfile.length;

  // Sample centerline directly on SKIN_TORSO_PROFILE + flush offset!
  const spinePts: THREE.Vector3[] = [];
  const spineNormals: THREE.Vector3[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = front chest, 0.5 = top of trapezius shoulder, 1 = upper back
    const theta = (t - 0.5) * Math.PI; // -π/2 (front) -> 0 (top crest) -> +π/2 (back)
    const archCos = Math.cos(theta); // 0 at front/back ends, 1 at shoulder top
    const y = 0.405 + archCos * 0.088; // 0.405 front/back -> 0.493 top of shoulder!
    const rSkin = profileRadiusAt(SKIN_TORSO_PROFILE, y);
    // Keep strap cleanly inside the skin torso shoulder radius so it NEVER floats past the edge!
    const xCenter = side * Math.min(rSkin * 0.84, 0.104 + (1 - archCos) * 0.018);
    const zMax = Math.sqrt(Math.max(0.0001, rSkin * rSkin - xCenter * xCenter)) * TORSO_DEPTH;
    const zSign = -Math.sin(theta); // +1 front, 0 top, -1 back
    const z = zSign * (zMax + 0.014);
    const yFlush = y + archCos * 0.012; // 1.2cm flush over trapezius skin

    spinePts.push(new THREE.Vector3(xCenter, yFlush, z));
    spineNormals.push(new THREE.Vector3(side * 0.25, archCos * 0.92 + 0.15, zSign * (1 - archCos * 0.6)).normalize());
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const tang = new THREE.Vector3();
  const sideAxis = new THREE.Vector3();
  const upAxis = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const prev = spinePts[Math.max(0, i - 1)];
    const next = spinePts[Math.min(steps, i + 1)];
    tang.subVectors(next, prev).normalize();
    upAxis.copy(spineNormals[i]);
    sideAxis.crossVectors(tang, upAxis).normalize();
    upAxis.crossVectors(sideAxis, tang).normalize();

    for (let j = 0; j < profLen; j++) {
      const [dw, dh] = crossProfile[j];
      p.copy(spinePts[i]).addScaledVector(sideAxis, dw).addScaledVector(upAxis, dh);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < profLen; j++) {
      const jNext = (j + 1) % profLen;
      const a = i * profLen + j;
      const b = (i + 1) * profLen + j;
      const c = i * profLen + jNext;
      const d = (i + 1) * profLen + jNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted volleyball sneaker sole with a slightly upturned toe bumper
 * (gum rubber outsole matching the reference turnaround sheet!).
 */
function buildSneakerSoleGeometry(width = 0.104, thickness = 0.022): THREE.BufferGeometry {
  const rToe = width * 0.49;
  const rHeel = width * 0.43;
  const toeZ = 0.108;
  const heelZ = -0.028;
  const shape = new THREE.Shape();
  shape.absarc(0, toeZ, rToe, 0, Math.PI, false);
  shape.absarc(0, heelZ, rHeel, Math.PI, Math.PI * 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.rotateX(Math.PI / 2);

  // Subtle athletic toe rocker lift at the front tip of the sole
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    let y = pos.getY(i);
    if (z > 0.092) {
      const tipT = Math.min(1, (z - 0.092) / 0.072);
      y += tipT * tipT * 0.016;
    }
    pos.setY(i, y);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted athletic sneaker upper (rounded forefoot toe box, sloped midfoot instep,
 * contoured ankle collar dipping at the sides — zero blocky capsule!).
 */
function buildSneakerUpperGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 24, 18);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Z span: heel (-0.075) to toe (+0.155)
    const z = uz >= 0 ? uz * 0.155 : uz * 0.072;
    const zNorm = THREE.MathUtils.clamp((z + 0.072) / 0.227, 0, 1);

    // Forefoot widens slightly near ball of foot, tapers smoothly at toe & heel
    const widthCurve = 0.049 + Math.sin(zNorm * Math.PI * 0.82) * 0.008 - Math.max(0, zNorm - 0.78) * 0.02;
    const x = ux * widthCurve;

    // Flat athletic base joining sole cleanly, higher ankle collar at heel, sleek sloped toe box in front
    const topHeight =
      zNorm < 0.36
        ? 0.068 - zNorm * 0.025
        : zNorm < 0.72
          ? 0.059 - (zNorm - 0.36) * 0.072
          : 0.033 - (zNorm - 0.72) * 0.028;

    let y = uy >= 0 ? Math.pow(uy, 0.82) * topHeight : uy * 0.012;
    // Slight dip on the outer/inner ankle sides for authentic low-top court shoe silhouette
    if (uy > 0.25 && zNorm > 0.16 && zNorm < 0.45 && Math.abs(ux) > 0.45) {
      y -= 0.011 * (Math.abs(ux) - 0.45);
    }
    // Slight front toe lift matching gum outsole rocker
    if (z > 0.095) {
      const tipT = Math.min(1, (z - 0.095) / 0.065);
      y += tipT * tipT * 0.011;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

type HairlineFn = (az: number) => number;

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
 * Thick skull-hugging hair shell down to a custom hairline with tucked inner rim
 * so the hair sits cleanly flush against the head & nape from every angle.
 */
function buildHeadShellGeometry(
  hairline: HairlineFn,
  thickness: number,
  rimInset = 0.001,
  segAz = 56,
  segPhi = 18
): THREE.BufferGeometry {
  const rows = segPhi + 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  for (let i = 0; i <= segAz; i++) {
    const az = Math.PI + (i / segAz) * Math.PI * 2;
    const hl = hairline(az);
    for (let j = 0; j <= segPhi; j++) {
      const frac = j / segPhi;
      // Gently taper thickness near the nape/hairline edge for a tailored realistic fit
      const edgeTaper = frac > 0.75 ? 1 - ((frac - 0.75) / 0.25) * 0.35 : 1;
      headSurfacePoint(az, frac * hl, thickness * edgeTaper, v);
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

function buildBrimGeometry(
  innerRx: number,
  innerRz: number,
  outerRx: number,
  outerRz: number,
  thickness: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const t0 = 0.08 * Math.PI;
  const t1 = 0.92 * Math.PI;
  const steps = 28;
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
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 8,
  });

  // Gently arch the brim downward at left/right sides (athletic curved cap/visor bill, never flat!)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const reachT = THREE.MathUtils.clamp((y - innerRz * 0.7) / Math.max(0.05, outerRz - innerRz * 0.7), 0, 1);
    const archCurve = x * x * 1.15 * (0.35 + reachT * 0.65);
    pos.setXYZ(i, x, y, z + archCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildFootprintGeometry(width: number, thickness: number): THREE.BufferGeometry {
  const rToe = width * 0.5;
  const rHeel = width * 0.44;
  const toeZ = 0.1;
  const heelZ = -0.025;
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
    curveSegments: 20,
  });
  geo.rotateX(Math.PI / 2);

  // Subtle ergonomic toe rocker lift matching the sleek cartoon sneaker sole language
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    let y = pos.getY(i);
    if (z > 0.09) {
      const tipT = Math.min(1, (z - 0.09) / 0.065);
      y += tipT * tipT * 0.01;
    }
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

// --- Torso / clothing profiles (radius, y) in upperBody space (y = 0 at waist, world y = 0.86) ---

const SKIN_TORSO_PROFILE: Array<[number, number]> = [
  [0.148, -0.08],
  [0.156, -0.02],
  [0.149, 0.06],
  [0.162, 0.155],
  [0.184, 0.255],
  [0.195, 0.34],
  [0.182, 0.41],
  [0.142, 0.462],
  [0.098, 0.496],
  [0.068, 0.522],
];

/** Clean fitted athletic raglan jersey (smooth tapered waist, natural sloping shoulders!) */
const SHIRT_PROFILE: Array<[number, number]> = [
  [0.202, -0.028],
  [0.194, 0.02],
  [0.186, 0.095],
  [0.194, 0.19],
  [0.21, 0.285],
  [0.215, 0.355],
  [0.2, 0.418],
  [0.162, 0.468],
  [0.118, 0.502],
  [0.092, 0.52],
];

function latheFromProfile(profile: Array<[number, number]>, segments = 44): THREE.LatheGeometry {
  // phiStart = π places the UV seam at the BACK, so u = 0.5 is chest center & u = 0/1 is back center
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
    Math.PI,
    Math.PI * 2
  );
}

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
// High-resolution crisp vector textures (Jersey, Open Smile, Cheek Blush, NameTag)
// ---------------------------------------------------------------------------

function createNameTagSprite(name: string, isHuman: boolean, team: 'A' | 'B'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const bg = isHuman
    ? 'rgba(46, 154, 98, 0.94)'
    : team === 'A'
      ? 'rgba(28, 126, 214, 0.86)'
      : 'rgba(217, 72, 15, 0.86)';

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 20);
  ctx.fill();

  ctx.strokeStyle = isHuman ? '#f2d06b' : 'rgba(255,255,255,0.68)';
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

let sharedMouthTex: THREE.CanvasTexture | null = null;
let sharedBlushTex: THREE.CanvasTexture | null = null;

/**
 * Crisp cartoon open-smile texture (happy D-shaped open mouth with bright white upper teeth,
 * warm pinkish-coral tongue, and clean thin dark outline — exact match to reference!).
 */
function getCartoonMouthTexture(): THREE.CanvasTexture {
  if (sharedMouthTex) return sharedMouthTex;
  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Outer D-shape happy open smile path
  const drawSmilePath = () => {
    ctx.beginPath();
    ctx.moveTo(30, 30);
    ctx.quadraticCurveTo(128, 44, 226, 30);
    ctx.bezierCurveTo(222, 114, 178, 116, 128, 116);
    ctx.bezierCurveTo(78, 116, 34, 114, 30, 30);
    ctx.closePath();
  };

  // Clip interior for clean teeth + tongue layers
  ctx.save();
  drawSmilePath();
  ctx.fillStyle = '#7A2E33'; // warm dark interior
  ctx.fill();
  ctx.clip();

  // Crisp bright white upper teeth band
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(22, 24);
  ctx.quadraticCurveTo(128, 38, 234, 24);
  ctx.lineTo(234, 62);
  ctx.quadraticCurveTo(128, 70, 22, 62);
  ctx.closePath();
  ctx.fill();

  // Subtle dark line separating teeth from inner mouth
  ctx.strokeStyle = 'rgba(42, 24, 28, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, 62);
  ctx.quadraticCurveTo(128, 70, 230, 62);
  ctx.stroke();

  // Soft warm pinkish-coral tongue nestled at the bottom
  ctx.fillStyle = '#EB848A';
  ctx.beginPath();
  ctx.ellipse(128, 112, 72, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Clean crisp dark outline around the smile
  drawSmilePath();
  ctx.strokeStyle = '#262124';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  sharedMouthTex = tex;
  return tex;
}

/** Soft translucent warm pink oval blush texture for cartoon cheeks */
function getCheekBlushTexture(): THREE.CanvasTexture {
  if (sharedBlushTex) return sharedBlushTex;
  const W = 128;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(64, 32, 6, 64, 32, 56);
  grad.addColorStop(0, 'rgba(238, 128, 122, 0.52)');
  grad.addColorStop(0.6, 'rgba(238, 128, 122, 0.28)');
  grad.addColorStop(1, 'rgba(238, 128, 122, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedBlushTex = tex;
  return tex;
}

/**
 * Draws a crisp athletic jersey number (with geometric block "1" matching the reference!)
 * in white `#F5F5F5` with a clean thin dark outline `#262124`.
 */
function drawAthleticNumber(
  ctx: CanvasRenderingContext2D,
  numStr: string,
  cx: number,
  cy: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (numStr === '1') {
    // Custom clean geometric athletic "1" matching the reference turnaround sheet
    const s = scale;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -54 * s);
    ctx.lineTo(20 * s, -54 * s);
    ctx.lineTo(20 * s, 56 * s);
    ctx.lineTo(-10 * s, 56 * s);
    ctx.lineTo(-10 * s, -22 * s);
    ctx.lineTo(-28 * s, -10 * s);
    ctx.lineTo(-34 * s, -32 * s);
    ctx.closePath();

    ctx.fillStyle = '#F5F5F5';
    ctx.fill();
    ctx.lineWidth = Math.max(4, 6.5 * s);
    ctx.strokeStyle = '#262124';
    ctx.stroke();
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(112 * scale)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.lineWidth = Math.max(5, 8 * scale);
    ctx.strokeStyle = '#262124';
    ctx.fillStyle = '#F5F5F5';
    ctx.strokeText(numStr, 0, 0);
    ctx.fillText(numStr, 0, 0);
  }
  ctx.restore();
}

/**
 * High-resolution 1024x512 cel-shaded athletic jersey texture wrapped around the lathe torso:
 *  - u = 0.5 (x = 512) is chest center; u = 0/1 (x = 0, 1024) is back center.
 *  - `volleyball_jersey` matches the exact Raglan diagonal yellow shoulder seams, clean crew collar,
 *    yellow bottom hem, front #1, and slightly larger back #1 from the reference turnaround sheet!
 */
function createShirtTexture(
  topStyle: TopStyle,
  topHex: string,
  accentHex: string,
  jerseyNum: number
): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Clean solid vibrant base color (no realistic noise/fabric clutter!)
  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, W, H);

  if (topStyle === 'volleyball_jersey') {
    // Diagonal yellow raglan shoulder stripes sweeping cleanly from collar out toward the sides of the chest!
    const drawRaglanBand = (xTop: number, yTop: number, xBot: number, yBot: number, width: number) => {
      ctx.save();
      ctx.strokeStyle = '#262124';
      ctx.lineWidth = width + 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xTop, yTop);
      ctx.lineTo(xBot, yBot);
      ctx.stroke();

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(xTop, yTop);
      ctx.lineTo(xBot, yBot);
      ctx.stroke();
      ctx.restore();
    };

    // Front raglan diagonal yellow stripes (left & right from crew collar toward armpits)
    drawRaglanBand(442, 46, 306, 178, 17);
    drawRaglanBand(582, 46, 718, 178, 17);

    // Subtle matching raglan seam accent at top-back shoulders (clean, understated like COSTAS view)
    ctx.save();
    ctx.strokeStyle = 'rgba(38, 33, 36, 0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, 48);
    ctx.lineTo(222, 172);
    ctx.moveTo(W - 80, 48);
    ctx.lineTo(W - 222, 172);
    ctx.stroke();
    ctx.restore();

    // Clean yellow crew-neck collar border along top edge + thin ink seam
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, W, 38);
    ctx.fillStyle = '#262124';
    ctx.fillRect(0, 38, W, 4);

    // Clean yellow bottom hem band + thin ink seam (all around front, sides, back!)
    ctx.fillStyle = '#262124';
    ctx.fillRect(0, H - 38, W, 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, H - 34, W, 34);
  } else if (topStyle === 'tank_top') {
    // Sleek cartoon athletic tank panels with thin ink seam lines + yellow bottom hem
    ctx.fillStyle = '#262124';
    ctx.fillRect(232, 0, 42, H);
    ctx.fillRect(750, 0, 42, H);
    ctx.fillStyle = accentHex;
    ctx.fillRect(236, 0, 34, H);
    ctx.fillRect(754, 0, 34, H);

    ctx.fillStyle = '#262124';
    ctx.fillRect(0, H - 38, W, 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, H - 34, W, 34);
  } else if (topStyle === 'short_sleeve') {
    // Crisp modern athletic tee: double-outlined chest & back stripe + yellow collar & hem
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = '#262124';
    ctx.fillRect(0, 34, W, 4);

    ctx.fillStyle = '#262124';
    ctx.fillRect(0, 146, W, 34);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 150, W, 26);

    ctx.fillStyle = '#262124';
    ctx.fillRect(0, H - 38, W, 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, H - 34, W, 34);
  } else {
    // sport_shirt: crisp cel-shaded athletic chevron + tailored 2-button polo placket + yellow hem
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(188, 108);
    ctx.lineTo(512, 198);
    ctx.lineTo(836, 108);
    ctx.lineTo(836, 152);
    ctx.lineTo(512, 242);
    ctx.lineTo(188, 152);
    ctx.closePath();
    ctx.fillStyle = accentHex;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#262124';
    ctx.stroke();
    ctx.restore();

    // Clean polo placket with crisp ink border and buttons
    ctx.fillStyle = '#262124';
    ctx.fillRect(492, 0, 40, 104);
    ctx.fillStyle = accentHex;
    ctx.fillRect(496, 0, 32, 100);
    ctx.fillStyle = '#F5F5F5';
    ctx.strokeStyle = '#262124';
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.arc(512, 30 + k * 38, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#262124';
    ctx.fillRect(0, H - 38, W, 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, H - 34, W, 34);
  }

  // Crisp front #1 (chest center) and slightly larger back #1 (back center across seam x=0 / x=W)
  const numStr = String(Math.max(1, Math.min(99, Math.round(jerseyNum))));
  drawAthleticNumber(ctx, numStr, 512, 284, 1.38);
  for (const x of [0, W]) {
    drawAthleticNumber(ctx, numStr, x, 266, 1.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Distinct cartoon volleyball player archetypes for bots, keeping Team A & Team B easy to read
 * while sharing the exact same clean cel-shaded cartoon 3D style!
 */
function buildDefaultBotAppearance(player: PlayerState): CharacterAppearance {
  const isTeamA = player.team === 'A';
  const idx = (player.slotIndex + (isTeamA ? 0 : 3)) % 6;

  const presets: Array<Partial<CharacterAppearance>> = [
    {
      skinColor: '#f4c7a3',
      hairStyle: 'spiky',
      hairColor: '#3b3532',
      eyeColor: '#2e2623',
      eyebrowStyle: 'determined',
      topStyle: 'volleyball_jersey',
      jerseyNumber: 10,
      bottomStyle: 'volleyball_shorts',
      headAccessory: 'headband',
      wristbands: 'both',
      socks: 'short',
    },
    {
      skinColor: '#f7cfa8',
      hairStyle: 'long',
      hairColor: '#54351f',
      eyeColor: '#2e2623',
      eyebrowStyle: 'arched',
      topStyle: 'volleyball_jersey',
      jerseyNumber: 7,
      bottomStyle: 'volleyball_shorts',
      headAccessory: 'none',
      wristbands: 'both',
      socks: 'short',
    },
    {
      skinColor: '#c68652',
      hairStyle: 'buzz',
      hairColor: '#3b3532',
      eyeColor: '#2e2623',
      eyebrowStyle: 'thick',
      topStyle: 'tank_top',
      jerseyNumber: 9,
      bottomStyle: 'striped_shorts',
      headAccessory: 'none',
      wristbands: 'none',
      socks: 'short',
    },
    {
      skinColor: '#f4c7a3',
      hairStyle: 'short',
      hairColor: '#54351f',
      eyeColor: '#1c7ed6',
      eyebrowStyle: 'natural',
      topStyle: 'volleyball_jersey',
      jerseyNumber: 3,
      bottomStyle: 'volleyball_shorts',
      headAccessory: 'cap',
      wristbands: 'right',
      socks: 'long',
    },
    {
      skinColor: '#9e6238',
      hairStyle: 'long',
      hairColor: '#221d1b',
      eyeColor: '#2e2623',
      eyebrowStyle: 'arched',
      topStyle: 'tank_top',
      jerseyNumber: 4,
      bottomStyle: 'volleyball_shorts',
      headAccessory: 'none',
      wristbands: 'none',
      socks: 'long',
    },
    {
      skinColor: '#8d552b',
      hairStyle: 'curly',
      hairColor: '#221d1b',
      eyeColor: '#2e2623',
      eyebrowStyle: 'determined',
      topStyle: 'volleyball_jersey',
      jerseyNumber: 11,
      bottomStyle: 'striped_shorts',
      headAccessory: 'headband',
      wristbands: 'both',
      socks: 'short',
    },
  ];

  const p = presets[idx];
  return {
    ...DEFAULT_APPEARANCE,
    ...p,
    topColor: isTeamA ? (idx % 2 === 0 ? '#1c7ed6' : '#2e9a62') : idx % 2 === 0 ? '#e8590c' : '#d63333',
    topAccentColor: isTeamA ? '#f2d06b' : '#f2d06b',
    bottomColor: isTeamA ? '#23395b' : '#2b2438',
    shoeStyle: 'sneaker',
    shoeColor: '#f5f5f5',
    accessoryColor: '#f2d06b',
  };
}

/** Per-style hairline (degrees from crown) and shell thickness */
const HAIR_SPECS: Record<HairStyle, { front: number; side: number; back: number; t: number }> = {
  buzz: { front: 54, side: 82, back: 116, t: 0.007 },
  short: { front: 52, side: 84, back: 122, t: 0.017 },
  medium: { front: 56, side: 88, back: 124, t: 0.022 },
  long: { front: 54, side: 92, back: 126, t: 0.022 },
  spiky: { front: 52, side: 84, back: 120, t: 0.016 },
  wavy: { front: 54, side: 86, back: 122, t: 0.02 },
  curly: { front: 50, side: 84, back: 120, t: 0.024 },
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
 * Clean Cartoon 3D / Cel-Shaded Athletic Volleyball Player ("Jogador #1" turnaround design):
 *  - ~4.8 heads tall stylized athletic proportions, smooth sloping shoulders & defined neck
 *  - 2-tone cel-shaded MeshToonMaterial + thin uniform normal-extruded dark silhouette outlines
 *  - Exact identifiable layers: body, face, hair, top, bottom, shoes, accessories
 *  - Preserves 100% of rig hierarchy, collisions, customization options & all game animations.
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

  // Shared live-updatable 2-tone cel-shaded cartoon materials
  private readonly shirtMat: THREE.MeshToonMaterial;
  private readonly topSolidMat: THREE.MeshToonMaterial;
  private readonly topAccentMat: THREE.MeshToonMaterial;
  private readonly shortsMat: THREE.MeshToonMaterial;
  private readonly kneePadMat: THREE.MeshToonMaterial;
  private readonly kneePadCushionMat: THREE.MeshToonMaterial;
  private readonly skinMat: THREE.MeshToonMaterial;
  private readonly earInnerMat: THREE.MeshToonMaterial;
  private readonly hairMat: THREE.MeshToonMaterial;
  private readonly eyeMat: THREE.MeshToonMaterial;
  private readonly accessoryMat: THREE.MeshToonMaterial;
  private readonly shoeMat: THREE.MeshToonMaterial;
  private readonly shoeSoleMat: THREE.MeshToonMaterial;
  private readonly sockMat: THREE.MeshToonMaterial;
  private readonly whiteMat: THREE.MeshToonMaterial;
  private readonly pupilMat: THREE.MeshBasicMaterial;
  private readonly inkMat: THREE.MeshBasicMaterial;

  private shirtTex: THREE.CanvasTexture;
  private nameTag: THREE.Sprite;
  private displayedName: string;
  private readonly isLocal: boolean;
  private readonly animator: PlayerAnimator;
  private readonly swingArcMesh: THREE.Mesh;
  private readonly swingArcMat: THREE.MeshBasicMaterial;
  private idlePhase: number;

  private currentHairline: HairlineFn = makeHairline(52, 84, 122);
  private currentHairT = 0.017;
  private detailQuality: GraphicsQuality = 'high';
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
    this.animator = new PlayerAnimator(player.facingYaw, this.idlePhase);
    // 'YXZ' ensures pitch/roll (diving, sprinting lean, lateral bank) ALWAYS happen in the character's facing plane!
    this.bodyPivot.rotation.order = 'YXZ';
    this.upperBody.rotation.order = 'YXZ';

    const initialApp =
      isLocal && customAppearance ? customAppearance : buildDefaultBotAppearance(player);

    this.shirtTex = createShirtTexture(
      initialApp.topStyle,
      initialApp.topColor,
      initialApp.topAccentColor,
      initialApp.jerseyNumber
    );

    this.shirtMat = makeToonMat({ map: this.shirtTex, side: THREE.DoubleSide });
    this.topSolidMat = makeToonMat({ color: initialApp.topColor, side: THREE.DoubleSide });
    this.topAccentMat = makeToonMat({ color: initialApp.topAccentColor });
    this.shortsMat = makeToonMat({ color: initialApp.bottomColor, side: THREE.DoubleSide });
    this.kneePadMat = makeToonMat({ color: 0x3a3a3a });
    this.kneePadCushionMat = makeToonMat({ color: 0x333333 });
    this.skinMat = makeToonMat({ color: initialApp.skinColor });
    this.earInnerMat = makeToonMat({
      color: new THREE.Color(initialApp.skinColor).multiplyScalar(0.84),
    });
    this.hairMat = makeToonMat({ color: initialApp.hairColor, side: THREE.DoubleSide });
    this.eyeMat = makeToonMat({ color: initialApp.eyeColor });
    this.accessoryMat = makeToonMat({ color: initialApp.accessoryColor, side: THREE.DoubleSide });
    this.shoeMat = makeToonMat({ color: initialApp.shoeColor });
    // Gum / caramel rubber volleyball sole (#C89F73)
    this.shoeSoleMat = makeToonMat({ color: 0xc89f73 });
    this.sockMat = makeToonMat({ color: 0xf5f5f5, side: THREE.DoubleSide });
    this.whiteMat = makeToonMat({ color: 0xffffff });
    this.pupilMat = new THREE.MeshBasicMaterial({ color: 0x1e1817 });
    this.inkMat = new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR });

    // Soft radial ground contact shadow
    this.shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 1.32),
      new THREE.MeshBasicMaterial({
        map: getSoftShadowTexture(),
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.018;
    this.shadowDisc.renderOrder = 2;
    this.root.add(this.shadowDisc);

    // Subtle build variety for bots (local Jogador #1 keeps exact 1.0 reference proportion)
    if (!isLocal) {
      const archetype = (player.slotIndex + (player.team === 'A' ? 0 : 3)) % 6;
      if (archetype === 2) {
        this.bodyPivot.scale.set(1.05, 1.03, 1.03);
      } else if (archetype === 3) {
        this.bodyPivot.scale.set(0.96, 0.95, 0.96);
      } else {
        const s = 0.97 + (archetype % 3) * 0.02;
        this.bodyPivot.scale.setScalar(s);
      }
    }

    if (isLocal && showOverlayExtras) {
      this.localRing = new THREE.Mesh(
        new THREE.RingGeometry(0.54, 0.7, 32),
        new THREE.MeshBasicMaterial({
          color: 0xf2d06b,
          transparent: true,
          opacity: 0.86,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -5,
        })
      );
      this.localRing.rotation.x = -Math.PI / 2;
      this.localRing.position.y = 0.024;
      this.localRing.renderOrder = 3;
      this.root.add(this.localRing);
    }

    this.root.add(this.bodyPivot);

    // --- BOTTOM layer: shorts body ---
    tagLayer(this.shortsBodyGroup, 'bottom', 'shorts-body');
    this.bodyPivot.add(this.shortsBodyGroup);

    // --- Upper body (pivots cleanly at the waist, world y = 0.86) ---
    this.upperBody.position.set(0, 0.86, 0);
    this.bodyPivot.add(this.upperBody);

    // BODY layer: sculpted athletic torso underneath clothing
    const skinTorso = tagLayer(
      new THREE.Mesh(buildAnatomicalTorsoGeo(SKIN_TORSO_PROFILE, TORSO_DEPTH, 36), this.skinMat),
      'body',
      'torso'
    );
    skinTorso.castShadow = true;
    addCartoonOutline(skinTorso, 0.005);
    this.upperBody.add(skinTorso);

    // TOP layer: clean raglan athletic jersey (rebuilt per style)
    tagLayer(this.topGroup, 'top', 'shirt');
    this.upperBody.add(this.topGroup);

    // BODY layer: well-defined athletic cartoon neck
    const neckProfile: Array<[number, number]> = [
      [0.074, 0.49],
      [0.064, 0.535],
      [0.06, 0.585],
      [0.06, 0.625],
    ];
    const neck = tagLayer(
      new THREE.Mesh(buildSculptedLimbGeo(neckProfile, 0.94, 18), this.skinMat),
      'body',
      'neck'
    );
    neck.castShadow = true;
    addCartoonOutline(neck, 0.005);
    this.upperBody.add(neck);

    // --- Head (~4.8 heads tall stylized athletic cartoon proportion!) ---
    this.headPivot.position.set(0, 0.585, 0.004);
    this.upperBody.add(this.headPivot);

    const skull = tagLayer(
      new THREE.Mesh(buildSculptedHeadGeometry(), this.skinMat),
      'body',
      'skull'
    );
    skull.castShadow = true;
    addCartoonOutline(skull, 0.0065);
    this.headPivot.add(skull);

    // Cute clean sculpted cartoon nose (distinct subtle profile!)
    const nose = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.0145, 14, 12), this.skinMat),
      'body',
      'nose'
    );
    nose.scale.set(0.92, 0.78, 1.22);
    nose.position.set(0, 0.141, 0.172);
    addCartoonOutline(nose, 0.003);
    this.headPivot.add(nose);

    // Ears + Large expressive round dark eyes + bright white catchlights + subtle pink cheek blush
    const blushMat = new THREE.MeshBasicMaterial({
      map: getCheekBlushTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    for (const side of [-1, 1]) {
      // Visible rounded cartoon ear with subtle shaded inner hollow & clean outline
      const ear = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 12), this.skinMat),
        'body',
        side < 0 ? 'ear-left' : 'ear-right'
      );
      ear.scale.set(0.46, 1.08, 0.82);
      ear.position.set(side * 0.165, 0.155, -0.01);
      ear.rotation.y = -side * 0.16;
      addCartoonOutline(ear, 0.005);
      this.headPivot.add(ear);

      const earInner = tagLayer(
        new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.earInnerMat),
        'body',
        side < 0 ? 'ear-inner-left' : 'ear-inner-right'
      );
      earInner.scale.set(0.35, 0.85, 0.55);
      earInner.position.set(side * 0.168, 0.155, -0.003);
      earInner.rotation.y = -side * 0.16;
      earInner.userData.lowHidden = true;
      this.headPivot.add(earInner);

      // Large expressive round cartoon eye group angled cleanly tangent to skull curvature
      const eyeGroup = tagLayer(new THREE.Group(), 'face', side < 0 ? 'eye-left' : 'eye-right');
      eyeGroup.position.set(side * 0.058, 0.174, 0.159);
      eyeGroup.rotation.y = side * 0.35;
      this.headPivot.add(eyeGroup);

      // Crisp white sclera oval
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.031, 16, 14), this.whiteMat);
      sclera.scale.set(0.94, 1.06, 0.36);
      eyeGroup.add(sclera);

      // Crisp thin dark upper lash arch hugging the eye silhouette cleanly
      const lashArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.0305, 0.0034, 8, 18, Math.PI * 0.96),
        this.inkMat
      );
      lashArc.scale.set(0.96, 1.07, 0.55);
      lashArc.rotation.z = Math.PI * 0.02;
      lashArc.position.set(0, 0.002, 0.006);
      lashArc.userData.lowHidden = true;
      eyeGroup.add(lashArc);

      // Large expressive dark iris
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0215, 16, 12), this.eyeMat);
      iris.scale.set(0.94, 1.08, 0.38);
      iris.position.set(-side * 0.002, -0.001, 0.007);
      eyeGroup.add(iris);

      // Deep dark pupil center
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), this.pupilMat);
      pupil.scale.set(0.94, 1.08, 0.38);
      pupil.position.set(-side * 0.002, -0.001, 0.011);
      eyeGroup.add(pupil);

      // Bright crisp white circular specular catchlight + tiny lower sparkle (exact ROSTO & CABELO!)
      const catchMain = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 10, 8), this.whiteMat);
      catchMain.scale.set(1.0, 1.0, 0.45);
      catchMain.position.set(-side * 0.002 + 0.0075, 0.009, 0.0155);
      catchMain.userData.lowHidden = true;
      eyeGroup.add(catchMain);

      const catchSub = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 6), this.whiteMat);
      catchSub.scale.set(1.0, 1.0, 0.45);
      catchSub.position.set(-side * 0.002 - 0.0065, -0.0075, 0.015);
      catchSub.userData.lowHidden = true;
      eyeGroup.add(catchSub);

      // Subtle warm pink blush curving smoothly on each cheek below outer eye
      const azStart = side < 0 ? -0.68 : 0.34;
      const azEnd = side < 0 ? -0.34 : 0.68;
      const blush = tagLayer(
        new THREE.Mesh(buildFaceSurfacePatch(azStart, azEnd, 1.72, 1.94, 0.0025, 8, 6), blushMat),
        'face',
        side < 0 ? 'blush-left' : 'blush-right'
      );
      blush.userData.lowHidden = true;
      this.headPivot.add(blush);
    }

    // Happy open cartoon smile with white upper teeth & pink tongue curving smoothly on the face!
    const mouthMat = new THREE.MeshBasicMaterial({
      map: getCartoonMouthTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const mouth = tagLayer(
      new THREE.Mesh(buildFaceSurfacePatch(-0.27, 0.27, 1.84, 2.08, 0.0035, 16, 10), mouthMat),
      'face',
      'mouth'
    );
    this.headPivot.add(mouth);

    tagLayer(this.eyebrowGroup, 'face', 'eyebrows');
    tagLayer(this.hairGroup, 'hair', 'hair');
    tagLayer(this.headAccGroup, 'accessories', 'head-accessory');
    this.headPivot.add(this.eyebrowGroup, this.hairGroup, this.headAccGroup);

    // --- Athletic Articulated Limbs (natural sloping shoulders, 3D kneepads, sculpted sneakers) ---
    this.leftArm = this.createArticulatedArm(-0.21, 0.415, -1);
    this.rightArm = this.createArticulatedArm(0.21, 0.415, 1);
    this.upperBody.add(this.leftArm.shoulder, this.rightArm.shoulder);

    // Subtle pooled curved swing-arc slash attached cleanly to dominant hitting shoulder (-X)
    this.swingArcMat = new THREE.MeshBasicMaterial({
      color: 0xffd43b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.swingArcMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.68, 18, 1, -0.35, 1.85),
      this.swingArcMat
    );
    this.swingArcMesh.rotation.y = Math.PI / 2;
    this.swingArcMesh.position.set(-0.25, 0.44, 0.08);
    this.swingArcMesh.visible = false;
    this.swingArcMesh.renderOrder = 6;
    this.upperBody.add(this.swingArcMesh);

    this.leftLeg = this.createArticulatedLeg(-0.106, 0.84);
    this.rightLeg = this.createArticulatedLeg(0.106, 0.84);
    this.bodyPivot.add(this.leftLeg.hip, this.rightLeg.hip);

    // Floating name tag (hidden in close-up customizer preview)
    this.nameTag = createNameTagSprite(player.name, isLocal, player.team);
    this.nameTag.position.set(0, 2.38, 0);
    this.nameTag.visible = showOverlayExtras;
    this.root.add(this.nameTag);

    this.applyAppearance(initialApp);
  }

  private createArticulatedArm(x: number, y: number, side: -1 | 1): ArticulatedArm {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, y, 0);

    // Natural smooth sloping deltoid (no bulbous puffy spheres!)
    const deltoid = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 12), this.skinMat),
      'body',
      'deltoid'
    );
    deltoid.scale.set(0.95, 0.82, 1.0);
    deltoid.castShadow = true;
    addCartoonOutline(deltoid, 0.005);
    shoulder.add(deltoid);

    // Proportional athletic upper arm
    const upperArm = tagLayer(
      new THREE.Mesh(buildSculptedLimbGeo(UPPER_ARM_PROFILE, 1.04, 18), this.skinMat),
      'body',
      'upper-arm'
    );
    upperArm.castShadow = true;
    addCartoonOutline(upperArm, 0.005);
    shoulder.add(upperArm);

    const sleeveGroup = tagLayer(new THREE.Group(), 'top', 'sleeve');
    shoulder.add(sleeveGroup);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.24, 0);
    shoulder.add(elbow);

    const elbowJoint = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), this.skinMat),
      'body',
      'elbow'
    );
    elbowJoint.scale.set(0.96, 1.0, 1.02);
    addCartoonOutline(elbowJoint, 0.0045);
    elbow.add(elbowJoint);

    // Tapered athletic forearm with clean defined wrist
    const forearm = tagLayer(
      new THREE.Mesh(buildSculptedLimbGeo(FOREARM_PROFILE, 1.03, 18), this.skinMat),
      'body',
      'forearm'
    );
    forearm.castShadow = true;
    addCartoonOutline(forearm, 0.005);
    elbow.add(forearm);

    const wristbandGroup = tagLayer(new THREE.Group(), 'accessories', 'wristband');
    elbow.add(wristbandGroup);

    // Stylized natural cartoon hand (sculpted palm + 4 natural slightly curved fingers + thumb)
    const palm = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.038, 8, 14), this.skinMat),
      'body',
      'hand'
    );
    palm.scale.set(0.68, 1.0, 1.24);
    palm.position.set(0, -0.246, 0.006);
    palm.castShadow = true;
    addCartoonOutline(palm, 0.0042);
    elbow.add(palm);

    const fingerSpecs: Array<[number, number, number, number]> = [
      [0.029, 0.038, -0.292, -0.11],
      [0.011, 0.043, -0.297, -0.02],
      [-0.007, 0.039, -0.294, 0.06],
      [-0.023, 0.031, -0.286, 0.14],
    ];
    for (let fi = 0; fi < fingerSpecs.length; fi++) {
      const [fz, fLen, fy, fSpread] = fingerSpecs[fi];
      const finger = tagLayer(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.0086, fLen, 4, 8), this.skinMat),
        'body',
        `finger-${fi}`
      );
      finger.position.set(-side * 0.005, fy, fz);
      finger.rotation.x = fSpread;
      finger.rotation.z = -side * 0.16;
      finger.castShadow = true;
      finger.userData.lowHidden = true;
      addCartoonOutline(finger, 0.0032);
      elbow.add(finger);
    }

    const thumb = tagLayer(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.031, 5, 10), this.skinMat),
      'body',
      'thumb'
    );
    thumb.position.set(-side * 0.014, -0.252, 0.044);
    thumb.rotation.x = 0.48;
    thumb.rotation.z = -side * 0.28;
    thumb.userData.lowHidden = true;
    addCartoonOutline(thumb, 0.0034);
    elbow.add(thumb);

    return { shoulder, elbow, sleeveGroup, wristbandGroup };
  }

  private createArticulatedLeg(x: number, y: number): ArticulatedLeg {
    const hip = new THREE.Group();
    hip.position.set(x, y, 0);

    const hipJoint = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), this.skinMat),
      'body',
      'hip'
    );
    hipJoint.scale.set(1.0, 1.02, 1.04);
    hipJoint.position.set(0, 0.01, -0.004);
    hipJoint.castShadow = true;
    hip.add(hipJoint);

    // Firm athletic thigh
    const thigh = tagLayer(
      new THREE.Mesh(buildSculptedLimbGeo(THIGH_PROFILE, 1.04, 20), this.skinMat),
      'body',
      'thigh'
    );
    thigh.castShadow = true;
    addCartoonOutline(thigh, 0.0055);
    hip.add(thigh);

    const shortsGroup = tagLayer(new THREE.Group(), 'bottom', 'shorts-leg');
    hip.add(shortsGroup);

    const knee = new THREE.Group();
    knee.position.set(0, -0.37, 0);
    hip.add(knee);

    const kneeCap = tagLayer(
      new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), this.skinMat),
      'body',
      'knee'
    );
    kneeCap.scale.set(0.98, 1.02, 1.04);
    kneeCap.position.z = 0.004;
    knee.add(kneeCap);

    // 3D Anatomical Volleyball Knee Pad (#3A3A3A sleeve wrapping all around + sculpted 3D front cushion!)
    const kneePadGroup = tagLayer(new THREE.Group(), 'bottom', 'kneepad');
    knee.add(kneePadGroup);

    const kneeSleeveProfile: Array<[number, number]> = [
      [0.066, -0.072],
      [0.069, -0.045],
      [0.071, 0.0],
      [0.072, 0.045],
      [0.07, 0.074],
    ];
    const kneeSleeve = new THREE.Mesh(
      buildSculptedLimbGeo(kneeSleeveProfile, 1.06, 22),
      this.kneePadMat
    );
    kneeSleeve.position.set(0, -0.004, 0.003);
    kneeSleeve.castShadow = true;
    kneeSleeve.userData.layer = 'bottom';
    addCartoonOutline(kneeSleeve, 0.005);
    kneePadGroup.add(kneeSleeve);

    // Subtle elastic cuff ribs & back knee fold seams (faithful to COSTAS & PERFIL views)
    for (const seamY of [-0.072, 0.074]) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0045, 6, 24), this.kneePadCushionMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.set(1.0, 1.06, 1.0);
      cuff.position.set(0, seamY - 0.004, 0.003);
      cuff.userData.layer = 'bottom';
      cuff.userData.lowHidden = true;
      kneePadGroup.add(cuff);
    }
    const backCrease = new THREE.Mesh(
      new THREE.TorusGeometry(0.0695, 0.0025, 6, 16, Math.PI * 0.72),
      this.inkMat
    );
    backCrease.rotation.x = Math.PI / 2;
    backCrease.rotation.z = Math.PI * 0.64;
    backCrease.scale.set(1.0, 1.06, 1.0);
    backCrease.position.set(0, -0.006, 0.003);
    backCrease.userData.layer = 'bottom';
    backCrease.userData.lowHidden = true;
    kneePadGroup.add(backCrease);

    // Real 3D padded front knee cushion shell (clearly visible volume in FRENTE, 3/4, and PERFIL!)
    const cushion = new THREE.Mesh(buildKneePadCushionGeometry(), this.kneePadCushionMat);
    cushion.position.set(0, -0.002, 0.062);
    cushion.castShadow = true;
    cushion.userData.layer = 'bottom';
    addCartoonOutline(cushion, 0.0045);
    kneePadGroup.add(cushion);

    // Firm athletic calf tapering cleanly to a defined ankle
    const calf = tagLayer(
      new THREE.Mesh(buildSculptedLimbGeo(CALF_PROFILE, 1.04, 20, calfZOffset), this.skinMat),
      'body',
      'calf'
    );
    calf.castShadow = true;
    addCartoonOutline(calf, 0.0052);
    knee.add(calf);

    const sockGroup = tagLayer(new THREE.Group(), 'shoes', 'socks');
    knee.add(sockGroup);

    const footGroup = new THREE.Group();
    footGroup.name = 'feet';
    knee.add(footGroup);

    return { hip, knee, shortsGroup, sockGroup, footGroup };
  }

  public setQuality(quality: GraphicsQuality): void {
    if (this.detailQuality === quality) return;
    this.detailQuality = quality;
    this.applyLayerVisibility();
  }

  public setLayerVisibility(visibility: Partial<Record<CharacterLayer, boolean>>): void {
    for (const layer of CHARACTER_LAYERS) {
      if (typeof visibility[layer] === 'boolean') {
        this.layerVisibility[layer] = visibility[layer] as boolean;
      }
    }
    this.applyLayerVisibility();
  }

  private applyLayerVisibility(): void {
    const isLow = this.detailQuality === 'low';
    this.root.traverse((obj) => {
      if (obj === this.swingArcMesh || obj === this.nameTag || obj === this.localRing || obj === this.shadowDisc) {
        return;
      }
      const hiddenByLow = isLow && (obj.userData.isOutline === true || obj.userData.lowHidden === true);
      const layer = obj.userData.layer as CharacterLayer | undefined;
      if (layer) {
        obj.visible = this.layerVisibility[layer] && !hiddenByLow;
      } else if (obj.userData.isOutline === true || obj.userData.lowHidden === true) {
        obj.visible = !hiddenByLow;
      }
    });
  }

  public applyAppearance(app: CharacterAppearance): void {
    this.skinMat.color.set(app.skinColor);
    this.earInnerMat.color.set(app.skinColor).multiplyScalar(0.84);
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
      app.jerseyNumber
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
  // FACE layer: expressive dark cartoon eyebrows
  // -------------------------------------------------------------------------

  private rebuildEyebrows(app: CharacterAppearance): void {
    clearGroup(this.eyebrowGroup);
    for (const side of [-1, 1]) {
      let radius = 0.0072;
      let width = 0.044;
      let rotZ = side * 0.14;
      let y = 0.222;

      if (app.eyebrowStyle === 'thick') {
        radius = 0.01;
        width = 0.048;
        rotZ = side * 0.08;
      } else if (app.eyebrowStyle === 'arched') {
        radius = 0.0062;
        width = 0.046;
        rotZ = side * 0.22;
        y = 0.226;
      } else if (app.eyebrowStyle === 'determined') {
        radius = 0.0085;
        width = 0.048;
        rotZ = side * -0.2;
        y = 0.219;
      }

      // Gently curved athletic eyebrow hugging the forehead cleanly below the yellow headband
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-width * 0.5, -0.004, -0.004),
        new THREE.Vector3(0, 0.006, 0.003),
        new THREE.Vector3(width * 0.5, -0.003, -0.004),
      ]);
      const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 10, radius, 8, false), this.hairMat);
      brow.position.set(side * 0.058, y, 0.158);
      brow.rotation.set(0, side * 0.34, rotZ);
      brow.userData.layer = 'face';
      this.eyebrowGroup.add(brow);
    }
  }

  // -------------------------------------------------------------------------
  // HAIR layer: clean sculpted layered hair matching Front, 3/4, Profile & Back!
  // -------------------------------------------------------------------------

  private addHairPiece(
    geo: THREE.BufferGeometry,
    az: number,
    phi: number,
    offset: number,
    scale: [number, number, number],
    tiltBack = 0,
    spin = 0,
    withOutline = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.hairMat);
    headSurfacePoint(az, phi, offset, m.position);
    const n = headSurfaceNormal(az, phi);
    if (tiltBack) n.add(new THREE.Vector3(0, 0, -tiltBack)).normalize();
    m.quaternion.setFromUnitVectors(UP, n);
    if (spin) m.rotateY(spin);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = true;
    m.userData.layer = 'hair';
    if (withOutline) {
      addCartoonOutline(m, 0.0045);
    }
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

    // Skull-hugging hair cap covering crown, sides & fitted smoothly down the nape!
    const shell = new THREE.Mesh(buildHeadShellGeometry(hairline, t), this.hairMat);
    shell.castShadow = true;
    shell.name = 'hair:shell';
    shell.userData.layer = 'hair';
    addCartoonOutline(shell, 0.006);
    this.hairGroup.add(shell);

    // Helper: places a sculpted hair lock flush along the exact skull surface from (az0,phi0) to (az1,phi1)
    const addSurfaceLock = (
      az0: number,
      phi0: number,
      off0: number,
      az1: number,
      phi1: number,
      off1: number,
      width: number,
      depth: number,
      bend = 0.008,
      outlineT = 0.0038
    ) => {
      const p0 = headSurfacePoint(az0, phi0, off0);
      const p1 = headSurfacePoint(az1, phi1, off1);
      const dir = p1.clone().sub(p0);
      const len = dir.length();
      const yAxis = dir.normalize();
      const outN = headSurfaceNormal((az0 + az1) * 0.5, (phi0 + phi1) * 0.5);
      // Gram-Schmidt orthonormal frame: local +Y = lock length, local +Z = outward from skull, local +X = width
      const xAxis = new THREE.Vector3().crossVectors(yAxis, outN).normalize();
      const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
      const rotMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);

      const lock = new THREE.Mesh(buildSculptedHairTuft(len, width, depth, bend), this.hairMat);
      lock.position.copy(p0);
      lock.quaternion.setFromRotationMatrix(rotMat);
      lock.castShadow = true;
      lock.userData.layer = 'hair';
      addCartoonOutline(lock, outlineT);
      this.hairGroup.add(lock);
    };

    // Clean tailored sideburns flush in front of both ears (skipped for buzz; long uses flowing temple strands instead)
    if (app.hairStyle !== 'buzz' && app.hairStyle !== 'long') {
      for (const s of [-1, 1]) {
        addSurfaceLock(s * 1.24, 1.32, t * 0.4, s * 1.28, 1.66, 0.005, 0.02, 0.011, 0.003, 0.0035);
      }
    }

    switch (app.hairStyle) {
      case 'buzz':
        return;

      case 'short': {
        // EXACT match to Jogador #1 reference sheet (Front, 3/4, Profile, Back):
        // 1) Soft layered crown volume + subtle tousled top/back spikes
        if (!underCap) {
          const crownSpikes: Array<[number, number, number, number, number, number]> = [
            [-0.45, 0.22, 0.088, 0.036, 0.32, -0.35],
            [0.35, 0.16, 0.095, 0.038, 0.25, 0.3],
            [1.15, 0.34, 0.082, 0.034, 0.36, 0.4],
            [-1.18, 0.36, 0.082, 0.034, 0.36, -0.4],
            [Math.PI - 0.35, 0.34, 0.088, 0.036, 0.62, -0.2],
            [Math.PI + 0.35, 0.38, 0.084, 0.035, 0.65, 0.2],
            [Math.PI, 0.58, 0.072, 0.034, 0.72, 0],
          ];
          for (const [az, phi, len, w, tb, spin] of crownSpikes) {
            this.addHairPiece(buildSculptedHairTuft(len, w, 0.02, 0.022), az, phi, t - 0.008, [1, 1, 1], tb, spin);
          }

          // 2) Playful forehead bangs emerging from crown and overlapping cleanly OVER the top edge of the yellow headband!
          const bangBaseOff = t + 0.006;
          const bangTipOff = t + 0.019;
          addSurfaceLock(-0.04, 0.64, bangBaseOff, -0.22, 1.02, bangTipOff, 0.032, 0.014, 0.007, 0.0038);
          addSurfaceLock(0.14, 0.66, bangBaseOff, 0.34, 1.0, bangTipOff, 0.028, 0.013, 0.007, 0.0036);
          addSurfaceLock(-0.34, 0.72, bangBaseOff, -0.52, 1.04, bangTipOff - 0.001, 0.024, 0.012, 0.006, 0.0034);
          addSurfaceLock(0.42, 0.74, bangBaseOff, 0.6, 1.04, bangTipOff - 0.001, 0.022, 0.011, 0.006, 0.0034);
        }
        return;
      }

      case 'medium': {
        // Sculpted layered cartoon surfer/skater cut (ZERO glued spheres!)
        const bangBase = t + 0.006;
        const bangTip = t + 0.02;
        if (!underCap) {
          // Swept layered side-parted bangs across forehead
          addSurfaceLock(-0.18, 0.56, bangBase, 0.28, 1.06, bangTip, 0.042, 0.016, 0.009, 0.004);
          addSurfaceLock(-0.42, 0.62, bangBase, -0.1, 1.08, bangTip, 0.036, 0.015, 0.008, 0.0038);
          addSurfaceLock(0.28, 0.66, bangBase, 0.68, 1.08, bangTip, 0.032, 0.014, 0.007, 0.0036);
          // Soft layered crown tufts
          this.addHairPiece(buildSculptedHairTuft(0.082, 0.044, 0.02, 0.024), -0.3, 0.24, t - 0.006, [1, 1, 1], 0.35, -0.2);
          this.addHairPiece(buildSculptedHairTuft(0.086, 0.042, 0.02, 0.024), 0.45, 0.26, t - 0.006, [1, 1, 1], 0.4, 0.25);
        }
        // Sculpted curved locks sweeping smoothly past ears & tapering down the nape
        for (const s of [-1, 1]) {
          const sideCurve = new THREE.CatmullRomCurve3([
            headSurfacePoint(s * 1.48, 1.12, t * 0.65),
            headSurfacePoint(s * 1.62, 1.56, t * 0.92),
            headSurfacePoint(s * 1.72, 1.98, t * 0.85),
            new THREE.Vector3(s * 0.168, HEAD_C.y - 0.155, -0.055),
          ]);
          const sideLock = new THREE.Mesh(
            buildSweptHairStrandGeometry(
              sideCurve,
              (u) => 0.026 * Math.sin(u * Math.PI * 0.85 + 0.15) * (1 - u * 0.55),
              (u) => 0.038 * Math.sin(u * Math.PI * 0.85 + 0.15) * (1 - u * 0.45),
              16,
              12,
              0.04
            ),
            this.hairMat
          );
          sideLock.castShadow = true;
          sideLock.userData.layer = 'hair';
          addCartoonOutline(sideLock, 0.0042);
          this.hairGroup.add(sideLock);
        }
        // Layered tapered nape locks framing the back cleanly
        for (const azOff of [-0.52, -0.22, 0.08, 0.38]) {
          const backCurve = new THREE.CatmullRomCurve3([
            headSurfacePoint(Math.PI + azOff, 1.38, t * 0.72),
            headSurfacePoint(Math.PI + azOff * 1.05, 1.82, t * 0.95),
            headSurfacePoint(Math.PI + azOff * 1.08, 2.22, t * 0.75),
            new THREE.Vector3(Math.sin(Math.PI + azOff) * 0.132, HEAD_C.y - 0.185, -0.145),
          ]);
          const backLock = new THREE.Mesh(
            buildSweptHairStrandGeometry(
              backCurve,
              (u) => 0.022 * (1 - u * 0.62),
              (u) => 0.036 * (1 - u * 0.55),
              14,
              10,
              0.04
            ),
            this.hairMat
          );
          backLock.castShadow = true;
          backLock.userData.layer = 'hair';
          addCartoonOutline(backLock, 0.004);
          this.hairGroup.add(backLock);
        }
        return;
      }

      case 'long': {
        // SINGLE continuous sculpted cartoon ponytail (ZERO floating spheres!) + flowing curved face-framing strands!
        const tiePhi = underCap ? 1.62 : 0.92;
        const tiePos = headSurfacePoint(Math.PI, tiePhi, t + 0.006);

        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.013, 10, 20), this.topAccentMat);
        tie.position.copy(tiePos);
        tie.rotation.x = underCap ? 0.25 : -0.42;
        tie.castShadow = true;
        tie.userData.layer = 'hair';
        addCartoonOutline(tie, 0.0042);
        this.hairGroup.add(tie);

        // Continuous graceful S-curve athletic ponytail sweeping smoothly down upper back to a crisp curved cartoon tip
        const tailCurve = new THREE.CatmullRomCurve3([
          tiePos.clone().add(new THREE.Vector3(0, 0.005, 0.012)),
          new THREE.Vector3(0, tiePos.y + (underCap ? -0.015 : 0.042), tiePos.z - 0.072),
          new THREE.Vector3(0, tiePos.y - 0.068, tiePos.z - 0.142),
          new THREE.Vector3(0, tiePos.y - 0.195, tiePos.z - 0.132),
          new THREE.Vector3(0, tiePos.y - 0.305, tiePos.z - 0.095),
          new THREE.Vector3(0, tiePos.y - 0.365, tiePos.z - 0.125),
        ]);
        const ponytail = new THREE.Mesh(
          buildSweptHairStrandGeometry(
            tailCurve,
            (u) => {
              // Narrow at scrunchie (u=0), full athletic volume at mid-curve (u=0.35), crisp tapered tip (u=1)
              const rootPinch = Math.min(1, 0.38 + u * 2.8);
              const tipTaper = Math.pow(Math.max(0, 1 - u), 0.78);
              return 0.072 * rootPinch * tipTaper;
            },
            (u) => {
              const rootPinch = Math.min(1, 0.4 + u * 2.6);
              const tipTaper = Math.pow(Math.max(0, 1 - u), 0.78);
              return 0.078 * rootPinch * tipTaper;
            },
            28,
            18,
            0.065
          ),
          this.hairMat
        );
        ponytail.castShadow = true;
        ponytail.userData.layer = 'hair';
        addCartoonOutline(ponytail, 0.0052);
        this.hairGroup.add(ponytail);

        // Two subtle sculpted secondary wispy locks hugging the outer ponytail for dynamic cartoon silhouette
        for (const s of [-1, 1]) {
          const wispCurve = new THREE.CatmullRomCurve3([
            tiePos.clone().add(new THREE.Vector3(s * 0.012, 0.0, -0.006)),
            new THREE.Vector3(s * 0.048, tiePos.y - 0.045, tiePos.z - 0.115),
            new THREE.Vector3(s * 0.056, tiePos.y - 0.175, tiePos.z - 0.12),
            new THREE.Vector3(s * 0.038, tiePos.y - 0.275, tiePos.z - 0.105),
          ]);
          const wisp = new THREE.Mesh(
            buildSweptHairStrandGeometry(
              wispCurve,
              (u) => 0.024 * Math.sin(u * Math.PI * 0.86 + 0.14) * (1 - u * 0.65),
              (u) => 0.02 * Math.sin(u * Math.PI * 0.86 + 0.14) * (1 - u * 0.65),
              16,
              10,
              0.03
            ),
            this.hairMat
          );
          wisp.castShadow = true;
          wisp.userData.layer = 'hair';
          addCartoonOutline(wisp, 0.0038);
          this.hairGroup.add(wisp);
        }

        // Sleek sculpted face-framing temple strands curving cleanly past the cheeks & tapering to soft points!
        for (const s of [-1, 1]) {
          const templeCurve = new THREE.CatmullRomCurve3([
            headSurfacePoint(s * 1.15, 1.05, t * 0.55),
            headSurfacePoint(s * 1.24, 1.46, t * 0.62),
            new THREE.Vector3(s * (HEAD_R.x + 0.012), HEAD_C.y - 0.072, 0.024),
            new THREE.Vector3(s * (HEAD_R.x - 0.006), HEAD_C.y - 0.148, 0.042),
          ]);
          const strand = new THREE.Mesh(
            buildSweptHairStrandGeometry(
              templeCurve,
              (u) => 0.014 * Math.sin(u * Math.PI * 0.82 + 0.18) * (1 - u * 0.72),
              (u) => 0.022 * Math.sin(u * Math.PI * 0.82 + 0.18) * (1 - u * 0.68),
              16,
              10,
              0.02
            ),
            this.hairMat
          );
          strand.castShadow = true;
          strand.userData.layer = 'hair';
          addCartoonOutline(strand, 0.0038);
          this.hairGroup.add(strand);
        }

        // Soft swept forehead bangs over top of headband/forehead when not wearing a cap
        if (!underCap) {
          const bangBase = t + 0.006;
          const bangTip = t + 0.02;
          addSurfaceLock(0.08, 0.62, bangBase, -0.34, 1.04, bangTip, 0.034, 0.014, 0.008, 0.0038);
          addSurfaceLock(0.24, 0.66, bangBase, 0.54, 1.04, bangTip, 0.028, 0.013, 0.007, 0.0036);
        }
        return;
      }

      case 'spiky': {
        if (underCap) return;
        // Energetic sculpted cartoon anime-sport spikes + dynamic forehead locks over headband!
        const spikes: Array<[number, number, number, number]> = [
          [0, 0.08, 1.12, 0.35],
          [-0.22, 0.32, 1.08, 0.42],
          [0.32, 0.34, 1.06, 0.42],
          [0.88, 0.48, 1.0, 0.48],
          [-0.88, 0.48, 1.0, 0.48],
          [1.52, 0.6, 0.94, 0.52],
          [-1.52, 0.6, 0.94, 0.52],
          [2.22, 0.56, 0.98, 0.58],
          [-2.22, 0.56, 0.98, 0.58],
          [Math.PI, 0.46, 1.04, 0.62],
          [Math.PI, 0.78, 0.9, 0.68],
        ];
        for (const [az, phi, s, tb] of spikes) {
          this.addHairPiece(buildSculptedHairTuft(0.115, 0.038, 0.024, 0.024), az, phi, t - 0.008, [s, s, s], tb);
        }
        const bangBase = t + 0.006;
        const bangTip = t + 0.02;
        addSurfaceLock(-0.08, 0.6, bangBase, -0.26, 1.03, bangTip, 0.03, 0.014, 0.008, 0.0038);
        addSurfaceLock(0.18, 0.62, bangBase, 0.38, 1.02, bangTip, 0.028, 0.013, 0.008, 0.0036);
        addSurfaceLock(-0.42, 0.7, bangBase, -0.62, 1.05, bangTip, 0.024, 0.012, 0.007, 0.0034);
        return;
      }

      case 'wavy': {
        // Sculpted flowing S-wave cartoon beach hair (ZERO glued spheres!)
        const bangBase = t + 0.006;
        const bangTip = t + 0.02;
        if (!underCap) {
          addSurfaceLock(-0.14, 0.56, bangBase, 0.32, 1.04, bangTip, 0.038, 0.015, 0.01, 0.0038);
          addSurfaceLock(-0.46, 0.64, bangBase, -0.14, 1.06, bangTip, 0.034, 0.014, 0.009, 0.0038);
          addSurfaceLock(0.32, 0.66, bangBase, 0.66, 1.06, bangTip, 0.03, 0.013, 0.008, 0.0036);
        }
        // Sculpted rippling S-wave locks flowing naturally around sides and back
        const lockAngles = [-1.45, -1.95, -2.45, -2.92, 2.92, 2.45, 1.95, 1.45];
        for (let idx = 0; idx < lockAngles.length; idx++) {
          const az = lockAngles[idx];
          const waveSign = idx % 2 === 0 ? 1 : -1;
          const startPhi = underCap ? 1.25 : 0.78;
          const waveCurve = new THREE.CatmullRomCurve3([
            headSurfacePoint(az, startPhi, t * 0.7),
            headSurfacePoint(az + waveSign * 0.12, startPhi + 0.45, t + 0.012),
            headSurfacePoint(az - waveSign * 0.1, startPhi + 0.92, t + 0.01),
            headSurfacePoint(az + waveSign * 0.08, Math.min(2.38, startPhi + 1.32), t * 0.5),
          ]);
          const wLock = new THREE.Mesh(
            buildSweptHairStrandGeometry(
              waveCurve,
              (u) => 0.022 * Math.sin(u * Math.PI * 0.88 + 0.12) * (1 - u * 0.55),
              (u) => 0.036 * Math.sin(u * Math.PI * 0.88 + 0.12) * (1 - u * 0.45),
              16,
              10,
              0.04
            ),
            this.hairMat
          );
          wLock.castShadow = true;
          wLock.userData.layer = 'hair';
          addCartoonOutline(wLock, 0.004);
          this.hairGroup.add(wLock);
        }
        return;
      }

      case 'curly': {
        // ONE cohesive sculpted billowy curly cartoon crown (ZERO golf-ball spheres!)
        const curlyCrown = new THREE.Mesh(
          buildCurlyCrownGeometry(hairline, t * 0.55, underCap),
          this.hairMat
        );
        curlyCrown.castShadow = true;
        curlyCrown.userData.layer = 'hair';
        addCartoonOutline(curlyCrown, 0.006);
        this.hairGroup.add(curlyCrown);

        // Soft curly perimeter tendrils framing forehead over headband when not wearing a cap
        if (!underCap) {
          const bangBase = t + 0.012;
          const bangTip = t + 0.022;
          addSurfaceLock(-0.24, 0.62, bangBase, -0.36, 0.98, bangTip, 0.026, 0.016, 0.011, 0.0036);
          addSurfaceLock(0.06, 0.6, bangBase, -0.06, 0.96, bangTip, 0.028, 0.016, 0.012, 0.0036);
          addSurfaceLock(0.32, 0.64, bangBase, 0.44, 0.98, bangTip, 0.026, 0.016, 0.011, 0.0036);
        }
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // ACCESSORIES layer: wide flat athletic yellow headband (#F2D06B) / cap / visor
  // -------------------------------------------------------------------------

  private rebuildHeadAccessory(app: CharacterAppearance): void {
    clearGroup(this.headAccGroup);
    if (app.headAccessory === 'none') return;

    const hairline = this.currentHairline;
    const hairT = this.currentHairT;

    if (app.headAccessory === 'headband') {
      // Wide continuous flat-ribbon elastic sports headband gently tilted backward (exact reference!)
      const bandLine = makeHairline(57, 70, 84);
      const band = new THREE.Mesh(
        buildFlatHeadbandGeometry(bandLine, hairline, hairT, 0.025, 0.011),
        this.accessoryMat
      );
      band.castShadow = true;
      band.userData.layer = 'accessories';
      addCartoonOutline(band, 0.005);
      this.headAccGroup.add(band);
      return;
    }

    if (app.headAccessory === 'cap') {
      const capOffset = hairT + 0.012;
      const capLine = makeHairline(58, 78, 98);
      const dome = new THREE.Mesh(
        buildHeadShellGeometry(capLine, capOffset, 0.002, 56, 18),
        this.accessoryMat
      );
      dome.castShadow = true;
      dome.userData.layer = 'accessories';
      addCartoonOutline(dome, 0.0055);
      this.headAccGroup.add(dome);

      // Subtle sporty 6-panel crown seams + top accent button + rear adjuster band
      for (const seamAz of [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (-2 * Math.PI) / 3, -Math.PI / 3]) {
        const sPts: THREE.Vector3[] = [];
        const maxPhi = capLine(seamAz);
        for (let k = 1; k <= 6; k++) {
          sPts.push(headSurfacePoint(seamAz, (k / 6) * maxPhi, capOffset + 0.0012));
        }
        const seam = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sPts), 10, 0.0018, 5, false),
          this.inkMat
        );
        seam.userData.layer = 'accessories';
        seam.userData.lowHidden = true;
        this.headAccGroup.add(seam);
      }

      const button = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), this.topAccentMat);
      button.scale.set(1.0, 0.65, 1.0);
      headSurfacePoint(0, 0, capOffset + 0.004, button.position);
      button.userData.layer = 'accessories';
      button.userData.lowHidden = true;
      addCartoonOutline(button, 0.0035);
      this.headAccGroup.add(button);

      // Crisp accent sweatband edge around cap base
      const capRim = new THREE.Mesh(
        buildFlatHeadbandGeometry(capLine, hairline, hairT, 0.008, 0.015),
        this.topAccentMat
      );
      capRim.userData.layer = 'accessories';
      capRim.userData.lowHidden = true;
      this.headAccGroup.add(capRim);

      this.addBrim(capLine(0), capOffset, 0.14, 0.011);
      return;
    }

    // visor
    const visorLine = makeHairline(58, 74, 88);
    const visorBand = new THREE.Mesh(
      buildFlatHeadbandGeometry(visorLine, hairline, hairT, 0.022, 0.01),
      this.accessoryMat
    );
    visorBand.castShadow = true;
    visorBand.userData.layer = 'accessories';
    addCartoonOutline(visorBand, 0.005);
    this.headAccGroup.add(visorBand);
    this.addBrim(visorLine(0), hairT * 0.3 + 0.012, 0.125, 0.01);
  }

  private addBrim(phi: number, offset: number, reach: number, thickness: number): void {
    const sp = Math.sin(phi);
    const rx = sp * (HEAD_R.x + offset);
    const rz = sp * (HEAD_R.z + offset);
    const y = HEAD_C.y + Math.cos(phi) * (HEAD_R.y + offset);
    const brim = new THREE.Mesh(
      buildBrimGeometry(rx * 0.9, rz * 0.9, rx + 0.012, rz + reach, thickness),
      this.accessoryMat
    );
    brim.rotation.x = Math.PI / 2 + 0.1;
    brim.position.set(HEAD_C.x, y + thickness * 0.5, HEAD_C.z);
    brim.castShadow = true;
    brim.userData.layer = 'accessories';
    addCartoonOutline(brim, 0.0045);
    this.headAccGroup.add(brim);
  }

  // -------------------------------------------------------------------------
  // TOP layer: green raglan volleyball jersey (#2E9A62) with yellow trim (#F2D06B)
  // -------------------------------------------------------------------------

  private rebuildTop(app: CharacterAppearance): void {
    clearGroup(this.topGroup);
    clearGroup(this.leftArm.sleeveGroup);
    clearGroup(this.rightArm.sleeveGroup);

    const isTank = app.topStyle === 'tank_top';

    if (isTank) {
      // Sculpted contoured sleeveless volleyball tank top (U-scoop neck + curved armholes + flush flat shoulder straps!)
      const { geo: tankGeo, topEdgeCurve } = buildSculptedTankBodyGeometry();
      const tank = new THREE.Mesh(tankGeo, this.shirtMat);
      tank.castShadow = true;
      tank.receiveShadow = true;
      tank.name = 'top:shirt-body';
      tank.userData.layer = 'top';
      addCartoonOutline(tank, 0.006);
      this.topGroup.add(tank);

      // Tailored yellow bottom hem trim ring
      const hem = flatRing(SHIRT_PROFILE[0][0] - 0.001, 0.011, SHIRT_DEPTH, this.topAccentMat, SHIRT_PROFILE[0][1]);
      hem.name = 'top:hem';
      hem.userData.layer = 'top';
      addCartoonOutline(hem, 0.0045);
      this.topGroup.add(hem);

      // Crisp yellow accent piping following the exact curved scoop neckline & sleeveless armholes!
      const edgeTrim = new THREE.Mesh(
        new THREE.TubeGeometry(topEdgeCurve, 72, 0.0085, 8, true),
        this.topAccentMat
      );
      edgeTrim.castShadow = true;
      edgeTrim.userData.layer = 'top';
      addCartoonOutline(edgeTrim, 0.0038);
      this.topGroup.add(edgeTrim);

      // Flat tailored athletic shoulder straps hugging the trapezius skin 100% flush (ZERO gap!)
      for (const s of [-1, 1] as const) {
        const strap = new THREE.Mesh(buildFlushTankStrapGeometry(s), this.topSolidMat);
        strap.castShadow = true;
        strap.userData.layer = 'top';
        addCartoonOutline(strap, 0.0046);
        this.topGroup.add(strap);
      }
      return;
    }

    const profile = SHIRT_PROFILE;
    const shirt = new THREE.Mesh(buildAnatomicalTorsoGeo(profile, SHIRT_DEPTH, 44), this.shirtMat);
    shirt.castShadow = true;
    shirt.receiveShadow = true;
    shirt.name = 'top:shirt-body';
    shirt.userData.layer = 'top';
    addCartoonOutline(shirt, 0.006);
    this.topGroup.add(shirt);

    // Tailored yellow bottom hem trim ring matching the texture hem
    const hem = flatRing(profile[0][0] - 0.001, 0.011, SHIRT_DEPTH, this.topAccentMat, profile[0][1]);
    hem.name = 'top:hem';
    hem.userData.layer = 'top';
    addCartoonOutline(hem, 0.0045);
    this.topGroup.add(hem);

    const last = profile[profile.length - 1];

    if (app.topStyle === 'volleyball_jersey' || app.topStyle === 'short_sleeve') {
      // Clean athletic crew-neck yellow collar hugging the base of the neck (exact FRENTE/PERFIL/COSTAS!)
      const collar = flatRing(last[0] + 0.002, 0.0135, SHIRT_DEPTH + 0.04, this.topAccentMat, last[1] + 0.002);
      collar.name = 'top:collar';
      collar.userData.layer = 'top';
      addCartoonOutline(collar, 0.0042);
      this.topGroup.add(collar);
    } else {
      // sport_shirt: tailored fold-over athletic polo collar hugging the neck smoothly!
      const collarProfile: Array<[number, number]> = [
        [0.094, last[1] - 0.006],
        [0.096, last[1] + 0.02],
        [0.108, last[1] + 0.036],
        [0.118, last[1] + 0.014],
      ];
      const collar = new THREE.Mesh(
        buildSculptedLimbGeo(collarProfile, SHIRT_DEPTH + 0.05, 32),
        this.topSolidMat
      );
      collar.castShadow = true;
      collar.userData.layer = 'top';
      addCartoonOutline(collar, 0.0045);
      this.topGroup.add(collar);

      const collarTrim = flatRing(0.118, 0.007, SHIRT_DEPTH + 0.05, this.topAccentMat, last[1] + 0.014);
      collarTrim.userData.layer = 'top';
      addCartoonOutline(collarTrim, 0.0035);
      this.topGroup.add(collarTrim);
    }

    // Smooth sloping athletic short sleeves with clean yellow cuff bands (no bulky shoulder pads!)
    const sleeveLen =
      app.topStyle === 'volleyball_jersey' ? 0.132 : app.topStyle === 'short_sleeve' ? 0.148 : 0.142;

    for (const arm of [this.leftArm, this.rightArm]) {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.071, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        this.topSolidMat
      );
      cap.scale.set(0.96, 0.72, 1.02);
      cap.position.y = 0.004;
      cap.castShadow = true;
      cap.userData.layer = 'top';
      addCartoonOutline(cap, 0.005);
      arm.sleeveGroup.add(cap);

      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.065, sleeveLen, 20, 1, true),
        this.topSolidMat
      );
      tube.scale.z = 1.02;
      tube.position.y = 0.004 - sleeveLen / 2;
      tube.castShadow = true;
      tube.userData.layer = 'top';
      addCartoonOutline(tube, 0.005);
      arm.sleeveGroup.add(tube);

      // Crisp yellow sleeve cuff border (#F2D06B) with thin dark outline
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.009, 8, 26), this.topAccentMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.set(1.0, 1.02, 1.0);
      cuff.position.y = 0.004 - sleeveLen;
      cuff.userData.layer = 'top';
      addCartoonOutline(cuff, 0.0042);
      arm.sleeveGroup.add(cuff);
    }
  }

  // -------------------------------------------------------------------------
  // BOTTOM layer: navy volleyball shorts (#23395B) with yellow hem & side V-notch!
  // -------------------------------------------------------------------------

  private rebuildBottoms(app: CharacterAppearance): void {
    clearGroup(this.shortsBodyGroup);
    clearGroup(this.leftLeg.shortsGroup);
    clearGroup(this.rightLeg.shortsGroup);

    const shortsProfile: Array<[number, number]> = [
      [0.14, 0.73],
      [0.17, 0.77],
      [0.18, 0.82],
      [0.176, 0.865],
      [0.168, 0.895],
    ];
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(shortsProfile.map(([r, y]) => new THREE.Vector2(r, y)), 32),
      this.shortsMat
    );
    body.scale.z = TORSO_DEPTH + 0.03;
    body.castShadow = true;
    body.name = 'bottom:shorts-body';
    body.userData.layer = 'bottom';
    addCartoonOutline(body, 0.0055);
    this.shortsBodyGroup.add(body);

    const isLong = app.bottomStyle !== 'volleyball_shorts';
    const legLen = isLong ? 0.235 : 0.19;
    const topR = isLong ? 0.106 : 0.104;
    const botR = isLong ? 0.098 : 0.096;

    const legs: Array<[ArticulatedLeg, -1 | 1]> = [
      [this.leftLeg, -1],
      [this.rightLeg, 1],
    ];
    for (const [leg, side] of legs) {
      const { legGeo, hemCurve } = buildNotchedShortsLeg(topR, botR, legLen, side, 1.05);
      const tube = new THREE.Mesh(legGeo, this.shortsMat);
      tube.castShadow = true;
      tube.userData.layer = 'bottom';
      addCartoonOutline(tube, 0.0052);
      leg.shortsGroup.add(tube);

      // Crisp yellow hem following the exact leg bottom + outer lateral V-slit!
      const hemTrim = new THREE.Mesh(new THREE.TubeGeometry(hemCurve, 44, 0.0095, 8, true), this.topAccentMat);
      hemTrim.castShadow = true;
      hemTrim.userData.layer = 'bottom';
      addCartoonOutline(hemTrim, 0.004);
      leg.shortsGroup.add(hemTrim);

      if (app.bottomStyle === 'striped_shorts') {
        const thetaCenter = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        const stripeLen = legLen - 0.048;
        // Crisp twin athletic vertical side stripes with dark cartoon border
        const border = new THREE.Mesh(
          new THREE.CylinderGeometry(
            topR + 0.002,
            botR + 0.002,
            stripeLen,
            8,
            1,
            true,
            thetaCenter - 0.21,
            0.42
          ),
          this.inkMat
        );
        border.scale.z = 1.05;
        border.position.y = 0.02 - stripeLen / 2;
        border.userData.layer = 'bottom';
        leg.shortsGroup.add(border);

        for (const sOff of [-0.095, 0.095]) {
          const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(
              topR + 0.0032,
              botR + 0.0032,
              stripeLen,
              6,
              1,
              true,
              thetaCenter + sOff - 0.06,
              0.12
            ),
            this.topAccentMat
          );
          stripe.scale.z = 1.05;
          stripe.position.y = 0.02 - stripeLen / 2;
          stripe.userData.layer = 'bottom';
          leg.shortsGroup.add(stripe);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // ACCESSORIES: sculpted athletic yellow wristbands (#F2D06B) with real volume
  // -------------------------------------------------------------------------

  private rebuildWristbands(app: CharacterAppearance): void {
    clearGroup(this.leftArm.wristbandGroup);
    clearGroup(this.rightArm.wristbandGroup);
    if (app.wristbands === 'none') return;

    const addBand = (arm: ArticulatedArm) => {
      const wbProfile: Array<[number, number]> = [
        [0.039, -0.214],
        [0.045, -0.208],
        [0.0465, -0.184],
        [0.047, -0.162],
        [0.042, -0.155],
      ];
      const wb = new THREE.Mesh(buildSculptedLimbGeo(wbProfile, 1.04, 18), this.accessoryMat);
      wb.castShadow = true;
      wb.userData.layer = 'accessories';
      addCartoonOutline(wb, 0.0044);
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
  // SHOES layer: mid-shin white socks with 2 green stripes + sculpted volleyball sneakers!
  // -------------------------------------------------------------------------

  private rebuildSocks(app: CharacterAppearance): void {
    clearGroup(this.leftLeg.sockGroup);
    clearGroup(this.rightLeg.sockGroup);
    if (app.socks === 'none') return;

    const isLong = app.socks === 'long';
    // Mid-shin athletic socks (clearly visible above sneaker collar, matching JOELHEIRA & TÊNIS!)
    const sockProfile: Array<[number, number]> = isLong
      ? [
          [0.046, -0.375],
          [0.049, -0.31],
          [0.058, -0.23],
          [0.069, -0.155],
          [0.071, -0.115],
        ]
      : [
          [0.046, -0.375],
          [0.048, -0.32],
          [0.052, -0.265],
          [0.058, -0.215],
        ];
    const topR = sockProfile[sockProfile.length - 1][0];
    const sockTop = sockProfile[sockProfile.length - 1][1];
    const topZ = calfZOffset(sockTop);

    for (const leg of [this.leftLeg, this.rightLeg]) {
      const sock = new THREE.Mesh(
        buildSculptedLimbGeo(sockProfile, 1.04, 20, calfZOffset),
        this.sockMat
      );
      sock.userData.layer = 'shoes';
      addCartoonOutline(sock, 0.0048);
      leg.sockGroup.add(sock);

      // Ribbed top sock cuff
      const rib = new THREE.Mesh(new THREE.TorusGeometry(topR, 0.0065, 6, 22), this.sockMat);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.0, 1.04, 1.0);
      rib.position.set(0, sockTop, topZ);
      rib.userData.layer = 'shoes';
      rib.userData.lowHidden = true;
      addCartoonOutline(rib, 0.0038);
      leg.sockGroup.add(rib);

      // Two crisp horizontal green stripes (#2E9A62 / topColor) near top edge of sock!
      for (const offsetY of [-0.017, -0.036]) {
        const sy = sockTop + offsetY;
        const sr = topR - Math.abs(offsetY) * 0.08 + 0.0022;
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(sr, sr - 0.001, 0.0095, 22, 1, true),
          this.topSolidMat
        );
        stripe.scale.z = 1.04;
        stripe.position.set(0, sy, calfZOffset(sy));
        stripe.userData.layer = 'shoes';
        leg.sockGroup.add(stripe);
      }
    }
  }

  private rebuildShoes(app: CharacterAppearance): void {
    clearGroup(this.leftLeg.footGroup);
    clearGroup(this.rightLeg.footGroup);

    const legs: Array<[ArticulatedLeg, -1 | 1]> = [
      [this.leftLeg, -1],
      [this.rightLeg, 1],
    ];

    for (const [leg, side] of legs) {
      const isBarefoot = app.shoeStyle === 'barefoot';
      const isFlipFlop = app.shoeStyle === 'flip_flop';

      // Bare foot always belongs to 'body' layer (grounded at knee -0.47 = world y 0.0)
      const footRadius = isBarefoot || isFlipFlop ? 0.041 : 0.033;
      const footLen = isBarefoot || isFlipFlop ? 0.115 : 0.088;
      const foot = tagLayer(
        new THREE.Mesh(new THREE.CapsuleGeometry(footRadius, footLen, 6, 14), this.skinMat),
        'body',
        'foot'
      );
      foot.rotation.x = Math.PI / 2;
      foot.scale.set(1.02, 1.0, 0.64);
      foot.position.set(0, isFlipFlop ? -0.424 : isBarefoot ? -0.442 : -0.426, isFlipFlop ? 0.044 : 0.046);
      foot.castShadow = true;
      if (isBarefoot || isFlipFlop) addCartoonOutline(foot, 0.004);
      leg.footGroup.add(foot);
      if (isBarefoot) continue;

      const shoe = tagLayer(new THREE.Group(), 'shoes', app.shoeStyle);
      leg.footGroup.add(shoe);

      if (isFlipFlop) {
        // Ergonomic cartoon beach flip-flop (chinelo): curved footbed + gum outsole + sleek Y-straps + accent emblem
        const footbed = new THREE.Mesh(buildFootprintGeometry(0.098, 0.012), this.shoeMat);
        footbed.position.set(0, -0.448, -0.004);
        footbed.castShadow = true;
        footbed.userData.layer = 'shoes';
        addCartoonOutline(footbed, 0.0042);
        shoe.add(footbed);

        const bottomSole = new THREE.Mesh(buildFootprintGeometry(0.096, 0.008), this.shoeSoleMat);
        bottomSole.position.set(0, -0.459, -0.004);
        bottomSole.userData.layer = 'shoes';
        addCartoonOutline(bottomSole, 0.0038);
        shoe.add(bottomSole);

        const toeX = -side * 0.009;
        const toePost = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0072, 0.046, 10), this.topSolidMat);
        toePost.position.set(toeX, -0.425, 0.112);
        toePost.rotation.x = -0.22;
        toePost.userData.layer = 'shoes';
        addCartoonOutline(toePost, 0.0028);
        shoe.add(toePost);

        for (const s of [-1, 1]) {
          const strapCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(toeX, -0.402, 0.106),
            new THREE.Vector3(toeX + s * 0.022, -0.391, 0.074),
            new THREE.Vector3(s * 0.044, -0.402, 0.034),
            new THREE.Vector3(s * 0.047, -0.448, 0.002),
          ]);
          const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 18, 0.0082, 8, false), this.topSolidMat);
          strap.castShadow = true;
          strap.userData.layer = 'shoes';
          addCartoonOutline(strap, 0.0034);
          shoe.add(strap);
        }

        // Crisp sporty yellow accent pin on outer strap
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), this.topAccentMat);
        pin.position.set(side * 0.043, -0.402, 0.036);
        pin.scale.set(0.75, 0.75, 1.35);
        pin.userData.layer = 'shoes';
        addCartoonOutline(pin, 0.0025);
        shoe.add(pin);
        continue;
      }

      // ---------------------------------------------------------------------
      // Sculpted Volleyball Sneaker (exact match to JOELHEIRA & TÊNIS reference!)
      // - Gum rubber sole (#C89F73) with slightly upturned toe bumper (bottom flush at y = -0.47!)
      // - White sculpted upper (#F5F5F5) + padded ankle collar & tongue
      // - Green (#2E9A62) heel counter wrap & dynamic side athletic stripes
      // - Crisp visible shoelaces along instep
      // ---------------------------------------------------------------------

      // 1. Gum rubber outsole (#C89F73) with slightly raised toe rocker
      const gumSole = new THREE.Mesh(buildSneakerSoleGeometry(0.104, 0.02), this.shoeSoleMat);
      gumSole.position.set(0, -0.446, -0.002);
      gumSole.castShadow = true;
      gumSole.userData.layer = 'shoes';
      addCartoonOutline(gumSole, 0.0046);
      shoe.add(gumSole);

      // Clean white midsole rim sitting between gum outsole and upper
      const midsole = new THREE.Mesh(buildSneakerSoleGeometry(0.102, 0.011), this.whiteMat);
      midsole.position.set(0, -0.436, -0.002);
      midsole.userData.layer = 'shoes';
      midsole.userData.lowHidden = true;
      shoe.add(midsole);

      // 2. Sculpted white sneaker upper (#F5F5F5)
      const upper = new THREE.Mesh(buildSneakerUpperGeometry(), this.shoeMat);
      upper.position.set(0, -0.438, 0.004);
      upper.castShadow = true;
      upper.userData.layer = 'shoes';
      addCartoonOutline(upper, 0.005);
      shoe.add(upper);

      // Padded ankle collar + athletic tongue rising cleanly up the front instep
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.011, 8, 22), this.shoeMat);
      collar.rotation.x = Math.PI / 2 - 0.14;
      collar.scale.set(0.98, 1.15, 1.0);
      collar.position.set(0, -0.376, -0.004);
      collar.userData.layer = 'shoes';
      collar.userData.lowHidden = true;
      addCartoonOutline(collar, 0.0042);
      shoe.add(collar);

      const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.03, 6, 12), this.shoeMat);
      tongue.scale.set(1.15, 1.0, 0.45);
      tongue.position.set(0, -0.374, 0.042);
      tongue.rotation.x = 0.42;
      tongue.userData.layer = 'shoes';
      tongue.userData.lowHidden = true;
      addCartoonOutline(tongue, 0.0038);
      shoe.add(tongue);

      // 3. Green heel counter stabilizer wrap (#2E9A62 / topColor — super clear in COSTAS & PERFIL!)
      const heelWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.055, 0.046, 16, 1, false, Math.PI * 0.62, Math.PI * 0.76),
        this.topSolidMat
      );
      heelWrap.scale.set(1.0, 1.0, 1.24);
      heelWrap.position.set(0, -0.412, -0.004);
      heelWrap.castShadow = true;
      heelWrap.userData.layer = 'shoes';
      addCartoonOutline(heelWrap, 0.004);
      shoe.add(heelWrap);

      // Subtle white vertical heel accent pull-tab on the back of the sneaker
      const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.008), this.whiteMat);
      heelTab.position.set(0, -0.382, -0.068);
      heelTab.userData.layer = 'shoes';
      heelTab.userData.lowHidden = true;
      shoe.add(heelTab);

      // 4. Dynamic green side athletic stripes on BOTH sides of the shoe (classic volleyball court shoe look!)
      for (const s of [-1, 1]) {
        const stripeMain = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.052, -0.428, -0.024),
          new THREE.Vector3(s * 0.056, -0.412, 0.022),
          new THREE.Vector3(s * 0.052, -0.424, 0.088),
        ]);
        const sMesh1 = new THREE.Mesh(new THREE.TubeGeometry(stripeMain, 14, 0.0062, 6, false), this.topSolidMat);
        sMesh1.userData.layer = 'shoes';
        sMesh1.userData.lowHidden = true;
        shoe.add(sMesh1);

        const stripeCross1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.046, -0.392, 0.018),
          new THREE.Vector3(s * 0.055, -0.414, 0.042),
          new THREE.Vector3(s * 0.053, -0.432, 0.058),
        ]);
        const sMesh2 = new THREE.Mesh(new THREE.TubeGeometry(stripeCross1, 10, 0.0054, 6, false), this.topSolidMat);
        sMesh2.userData.layer = 'shoes';
        sMesh2.userData.lowHidden = true;
        shoe.add(sMesh2);

        const stripeCross2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.042, -0.398, 0.046),
          new THREE.Vector3(s * 0.053, -0.418, 0.066),
          new THREE.Vector3(s * 0.051, -0.432, 0.082),
        ]);
        const sMesh3 = new THREE.Mesh(new THREE.TubeGeometry(stripeCross2, 10, 0.005, 6, false), this.topSolidMat);
        sMesh3.userData.layer = 'shoes';
        sMesh3.userData.lowHidden = true;
        shoe.add(sMesh3);
      }

      // 5. Crisp visible shoelaces across the instep with subtle dark groove backing
      const laceBed = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.006, 0.068), this.inkMat);
      laceBed.position.set(0, -0.398, 0.068);
      laceBed.rotation.x = 0.34;
      laceBed.userData.layer = 'shoes';
      laceBed.userData.lowHidden = true;
      shoe.add(laceBed);

      for (let i = 0; i < 4; i++) {
        const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.036, 4, 8), this.whiteMat);
        lace.rotation.z = Math.PI / 2;
        lace.position.set(0, -0.386 - i * 0.0068, 0.044 + i * 0.017);
        lace.userData.layer = 'shoes';
        lace.userData.lowHidden = true;
        shoe.add(lace);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Animation (delegated to modular PlayerAnimator FSM — fluid, weighty & cancellable!)
  // -------------------------------------------------------------------------

  public triggerCelebration(duration = 1.45): void {
    this.animator.triggerCelebration(duration);
  }

  /** Clean athletic neutral turnaround stance for Customizer & Main Menu preview */
  public syncShowcase(dt: number, yaw: number): void {
    this.idlePhase += dt * 2.4;
    const breath = Math.sin(this.idlePhase) * 0.007;

    this.swingArcMesh.visible = false;
    this.bodyPivot.position.set(0, breath, 0);
    this.bodyPivot.rotation.set(0, yaw, 0);
    this.upperBody.rotation.set(0.015 + breath * 0.4, 0, 0);
    this.headPivot.rotation.set(0, Math.sin(this.idlePhase * 0.42) * 0.05, 0);

    this.leftLeg.hip.rotation.set(-0.02, 0, -0.025);
    this.rightLeg.hip.rotation.set(-0.02, 0, 0.025);
    this.leftLeg.knee.rotation.set(0.04, 0, 0);
    this.rightLeg.knee.rotation.set(0.04, 0, 0);

    // Relaxed natural A-pose arms matching FRENTE / 3/4 / PERFIL / COSTAS reference!
    this.leftArm.shoulder.rotation.set(-0.03, 0, -0.17);
    this.rightArm.shoulder.rotation.set(-0.03, 0, 0.17);
    this.leftArm.elbow.rotation.set(-0.1, 0, 0.04);
    this.rightArm.elbow.rotation.set(-0.1, 0, -0.04);
  }

  public sync(
    player: PlayerState,
    dt: number,
    animCtx?: PlayerAnimContext
  ): AnimVisualCues {
    if (player.name !== this.displayedName) {
      this.displayedName = player.name;
      this.root.remove(this.nameTag);
      const oldMat = this.nameTag.material as THREE.SpriteMaterial;
      oldMat.map?.dispose();
      oldMat.dispose();
      this.nameTag = createNameTagSprite(player.name, this.isLocal, player.team);
      this.root.add(this.nameTag);
    }

    const cues = this.animator.step(player, dt, animCtx);
    const pose = this.animator.pose;

    this.root.position.set(player.position.x, 0, player.position.z);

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

    // Apply smoothed full-body & articulated limb rotations from PlayerAnimator
    this.bodyPivot.position.y = pose.bodyY;
    this.bodyPivot.rotation.set(pose.bodyPitch, pose.bodyYaw, pose.bodyRoll);

    this.upperBody.rotation.set(pose.upperBody.x, pose.upperBody.y, pose.upperBody.z);
    this.headPivot.rotation.set(pose.head.x, pose.head.y, pose.head.z);

    this.leftArm.shoulder.rotation.set(
      pose.leftArmShoulder.x,
      pose.leftArmShoulder.y,
      pose.leftArmShoulder.z
    );
    this.leftArm.elbow.rotation.set(
      pose.leftArmElbow.x,
      pose.leftArmElbow.y,
      pose.leftArmElbow.z
    );
    this.rightArm.shoulder.rotation.set(
      pose.rightArmShoulder.x,
      pose.rightArmShoulder.y,
      pose.rightArmShoulder.z
    );
    this.rightArm.elbow.rotation.set(
      pose.rightArmElbow.x,
      pose.rightArmElbow.y,
      pose.rightArmElbow.z
    );

    this.leftLeg.hip.rotation.set(pose.leftLegHip.x, pose.leftLegHip.y, pose.leftLegHip.z);
    this.leftLeg.knee.rotation.set(pose.leftLegKneeX, 0, 0);
    this.rightLeg.hip.rotation.set(pose.rightLegHip.x, pose.rightLegHip.y, pose.rightLegHip.z);
    this.rightLeg.knee.rotation.set(pose.rightLegKneeX, 0, 0);

    // Subtle arm-swing strike arc during spikes & jump serves
    if (cues.swingArcIntensity > 0.02) {
      this.swingArcMesh.visible = true;
      this.swingArcMesh.rotation.z = -0.35 + cues.swingArcProgress * 1.15;
      const sc = 0.85 + cues.swingArcIntensity * 0.32;
      this.swingArcMesh.scale.setScalar(sc);
      this.swingArcMat.color.setHex(
        player.lastAction === 'serve_jump' ? 0xff922b : 0xffe066
      );
      this.swingArcMat.opacity = cues.swingArcIntensity * 0.56;
    } else {
      this.swingArcMesh.visible = false;
    }

    return cues;
  }

  public dispose(): void {
    const mat = this.nameTag.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.shirtTex.dispose();
    this.swingArcMat.dispose();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    this.shirtMat.dispose();
    this.topSolidMat.dispose();
    this.topAccentMat.dispose();
    this.shortsMat.dispose();
    this.kneePadMat.dispose();
    this.kneePadCushionMat.dispose();
    this.skinMat.dispose();
    this.earInnerMat.dispose();
    this.hairMat.dispose();
    this.eyeMat.dispose();
    this.accessoryMat.dispose();
    this.shoeMat.dispose();
    this.shoeSoleMat.dispose();
    this.sockMat.dispose();
    this.whiteMat.dispose();
    this.pupilMat.dispose();
    this.inkMat.dispose();
  }
}
