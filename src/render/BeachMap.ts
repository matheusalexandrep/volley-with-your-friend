import * as THREE from 'three';
import { GAME_CONFIG } from '../game/config';
import type { GraphicsQuality, TeamId } from '../game/types';
import {
  createAntennaTexture,
  createBeachRoadTexture,
  createBeachSandTextures,
  createBuildingFacadeTexture,
  createCalcadaoTexture,
  createCartoonSkyTexture,
  createStripeTexture,
  createVolleyNetTexture,
  createWoodPlankTexture,
  getSoftShadowTexture,
} from './BeachTextures';
import type { MatchEventBus } from './MatchEventBus';
import {
  NpcCrowdSystem,
  type NpcFrameInput,
  type NpcPose,
  type SpectatorPlacement,
} from './NpcSystem';

export interface MapDefinition {
  id: string;
  name: string;
  build(scene: THREE.Scene): MapInstance;
}

export interface MapInstance {
  group: THREE.Group;
  update(timeSec: number, crowdExcitement: number, npcFrame?: NpcFrameInput, dt?: number): void;
  attachEventBus?(bus: MatchEventBus): void;
  triggerNetRipple?(hitX: number, intensity?: number): void;
  setQuality?(quality: GraphicsQuality): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Parallel Urban Coastline Height Function (shared by Terrain & Ocean Shader!)
// Court runs ALONG the beach (Z axis: endless golden sand straight ahead & behind!).
// East (+X): gently curved shoreline sloping smoothly underwater into the ocean.
// West (-X): flat golden sand meeting the raised Copacabana Calçadão seawall curb.
// ---------------------------------------------------------------------------

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Organic wavy eastern coastline X coordinate (around x ≈ +14.8, running along Z) */
function sampleEastShoreX(z: number): number {
  return 14.8 + Math.sin(z * 0.045) * 1.15 + Math.cos(z * 0.09) * 0.45;
}

/** Builds a clean +Y-facing indexed BufferGeometry from non-uniform X and Z coordinate arrays */
function buildNonUniformGrid(xCoords: number[], zCoords: number[]): THREE.BufferGeometry {
  const nx = xCoords.length;
  const nz = zCoords.length;
  const positions = new Float32Array(nx * nz * 3);
  const uvs = new Float32Array(nx * nz * 2);
  const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);

  let vi = 0;
  for (let iz = 0; iz < nz; iz++) {
    const z = zCoords[iz];
    for (let ix = 0; ix < nx; ix++) {
      const x = xCoords[ix];
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = 0;
      positions[vi * 3 + 2] = z;
      uvs[vi * 2] = x / 5.4;
      uvs[vi * 2 + 1] = z / 5.4;
      vi++;
    }
  }

  let ii = 0;
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix;
      const b = a + 1;
      const c = (iz + 1) * nx + ix;
      const d = c + 1;
      // Counter-clockwise from +Y: (a, c, b) and (b, c, d) face strictly upward (+Y)
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Single seamless coastal beach terrain running PARALLEL to the court along Z
 * (ZERO stacked court planes = ZERO Z-fighting!):
 * - West edge (x = -12.0) meets the raised Calçadão seawall cleanly.
 * - Flat sunlit playable beach across the court (x ∈ [-12.0 .. shoreX(z)]).
 * - Smooth 1m-resolution sloping wet sand & seabed east of shoreX(z) into the ocean.
 */
function buildCoastalBeachGeometry(): THREE.BufferGeometry {
  const xCoords: number[] = [-12.0, -10.5, -8.0, -6.0, -4.5, -2.25, 0, 2.25, 4.5, 6.5, 9.0, 11.5];
  // 1-meter resolution across the entire curved eastern shoreline & surf slope!
  for (let x = 13; x <= 29; x += 1) xCoords.push(x);
  xCoords.push(32, 36, 40);

  const zCoords: number[] = [-220, -185, -150, -118, -90, -66, -48, -36, -26];
  for (let z = -21; z <= -12; z += 3) zCoords.push(z);
  zCoords.push(-9, -6, -3, 0, 3, 6, 9);
  for (let z = 12; z <= 21; z += 3) zCoords.push(z);
  zCoords.push(26, 36, 48, 66, 90, 118, 150, 185, 220);

  const geo = buildNonUniformGrid(xCoords, zCoords);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const courtCol = new THREE.Color('#fff9ed'); // Bright groomed raked court sand
  const outerCol = new THREE.Color('#f4d8a2'); // Warm sun-kissed natural beach sand
  const duneTint = new THREE.Color('#e9c282'); // Subtle organic dune warmth variation
  const wetCol = new THREE.Color('#b07a42'); // Damp darkened shoreline sand
  const deepCol = new THREE.Color('#6f5638'); // Submerged sandy seabed
  const tmpCol = new THREE.Color();

  const { halfWidth, halfLength } = GAME_CONFIG.court;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const sx = sampleEastShoreX(z);

    // Flat playable beach at y = 0.0 from x = -12.0 east to shorelineX(z);
    // east of shorelineX(z) slopes monotonically underwater down to y = -2.6 over 15m!
    const slopeT = smoothstepJS(0, 15.0, x - sx);
    const y = -slopeT * 2.6;
    pos.setY(i, y);

    // Smooth court-to-beach grooming tint (zero rectangular plane seams!)
    const courtEdgeDist = Math.max(Math.abs(x) - halfWidth, Math.abs(z) - halfLength);
    const outerBlend = smoothstepJS(-0.2, 2.4, courtEdgeDist);
    const naturalVar = 0.5 + 0.5 * Math.sin(x * 0.12 + z * 0.09) * Math.cos(x * 0.07 - z * 0.14);

    tmpCol.copy(courtCol).lerp(outerCol, outerBlend).lerp(duneTint, outerBlend * naturalVar * 0.35);

    const wetFactor = smoothstepJS(-0.01, -0.32, y);
    const deepFactor = smoothstepJS(-0.45, -1.65, y);
    tmpCol.lerp(wetCol, wetFactor).lerp(deepCol, deepFactor);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** High-precision eastern ocean mesh running parallel to the beach along Z */
function buildOceanGeometry(): THREE.BufferGeometry {
  const xCoords: number[] = [12.2];
  for (let x = 13.5; x <= 34.5; x += 1.5) xCoords.push(x);
  xCoords.push(38, 44, 54, 68, 86, 110, 140, 178, 222);

  const zCoords: number[] = [-215, -175, -140, -110, -84, -62];
  for (let z = -48; z <= 48; z += 3) zCoords.push(z);
  zCoords.push(62, 84, 110, 140, 175, 215);

  return buildNonUniformGrid(xCoords, zCoords);
}

// ---------------------------------------------------------------------------
// Realistic Cartoon 3D Beach Ocean Shader (East Coastline along +X)
// Exact seabed depth translucency, underwater caustics, inward-rolling surf foam,
// Fresnel sky reflections & sparkling sunlit wave glints!
// ---------------------------------------------------------------------------

function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLowQuality: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0.68, 0.54, -0.49).normalize() },
      uWetSandColor: { value: new THREE.Color('#b07c45') },
      uShallowColor: { value: new THREE.Color('#2ce0d8') },
      uMidColor: { value: new THREE.Color('#0f84c8') },
      uDeepColor: { value: new THREE.Color('#0a4b92') },
      uSkyReflectColor: { value: new THREE.Color('#a4e3ff') },
      uFoamColor: { value: new THREE.Color('#f7feff') },
      uHorizonColor: { value: new THREE.Color('#c4eefb') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uLowQuality;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float eastShoreX(float z) {
        return 14.8 + sin(z * 0.045) * 1.15 + cos(z * 0.09) * 0.45;
      }

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float shoreX = eastShoreX(worldPos.z);
        // Waterline meets sloping seabed (y = -0.18) right at x = shoreX + 2.42
        float offshoreDist = worldPos.x - (shoreX + 2.42);

        float offshoreMask = smoothstep(1.2, 8.5, offshoreDist);
        // Coastal swells roll INWARD toward the beach (-X)
        float swell1 = sin(offshoreDist * 0.34 + uTime * 2.05 + sin(worldPos.z * 0.08) * 0.85) * 0.085;
        float h = swell1 * offshoreMask;
        if (uLowQuality < 0.5) {
          float swell2 = sin(worldPos.z * 0.16 + worldPos.x * 0.11 + uTime * 1.45) * 0.05;
          float swell3 = cos((worldPos.z - worldPos.x) * 0.24 - uTime * 1.85) * 0.025;
          h = (swell1 + swell2 + swell3) * offshoreMask;
        }

        float swashZone = 1.0 - smoothstep(0.0, 4.5, max(0.0, offshoreDist));
        float swashLift = swashZone * (0.5 + 0.5 * sin(uTime * 1.65 + worldPos.z * 0.075)) * 0.032;

        worldPos.y += h + swashLift;
        vWorldPos = worldPos.xyz;
        vWaveH = h;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLowQuality;
      uniform vec3 uSunDir;
      uniform vec3 uWetSandColor;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyReflectColor;
      uniform vec3 uFoamColor;
      uniform vec3 uHorizonColor;

      varying vec3 vWorldPos;
      varying float vWaveH;

      float eastShoreX(float z) {
        return 14.8 + sin(z * 0.045) * 1.15 + cos(z * 0.09) * 0.45;
      }

      float waterCaustic(vec2 p, float t) {
        vec2 p1 = vec2(p.x * 0.82 - p.y * 0.57, p.x * 0.57 + p.y * 0.82);
        vec2 p2 = vec2(p.x * 0.52 + p.y * 0.85, -p.x * 0.85 + p.y * 0.52);
        float a = sin(p1.x * 1.2 + t * 1.35 + sin(p1.y * 0.92 - t * 0.85));
        float b = sin(p2.x * 1.42 - t * 1.15 + cos(p2.y * 1.08 + t * 0.95));
        float net = 1.0 - abs(a + b) * 0.5;
        return pow(clamp(net, 0.0, 1.0), 3.6);
      }

      float foamLace(vec2 p, float t) {
        float n1 = sin(p.x * 0.9 + t * 0.6 + cos(p.y * 0.8 - t * 0.5));
        float n2 = cos(p.x * 1.7 - p.y * 1.3 + t * 0.8);
        return 0.5 + 0.28 * n1 + 0.22 * n2;
      }

      void main() {
        float shoreX = eastShoreX(vWorldPos.z);
        float distFromDry = vWorldPos.x - shoreX;
        float slopeT = smoothstep(0.0, 15.0, distFromDry);
        float bedY = -slopeT * 2.6;
        float waterDepth = max(0.0, vWorldPos.y - bedY);
        float farOffshore = clamp((distFromDry - 2.4) / 85.0, 0.0, 1.0);

        // 1. Translucent Shallow-Water Beer-Lambert Color Ramp
        vec3 col = mix(uWetSandColor, uShallowColor, smoothstep(0.0, 0.17, waterDepth));
        col = mix(col, uMidColor, smoothstep(0.18, 1.15, waterDepth));
        col = mix(col, uDeepColor, smoothstep(0.18, 0.82, farOffshore));

        // 2. Animated Underwater Sunlight Caustics
        float caust = waterCaustic(vWorldPos.xz * 0.52, uTime);
        float shallowMask = smoothstep(0.02, 0.14, waterDepth) * (1.0 - smoothstep(0.8, 2.45, waterDepth));
        col += vec3(0.30, 0.50, 0.46) * caust * shallowMask * 0.85;

        float offshoreCaust = waterCaustic(vWorldPos.xz * 0.28 + vec2(uTime * 0.22, uTime * 0.15), uTime * 0.75);
        col += vec3(0.08, 0.18, 0.22) * offshoreCaust * smoothstep(0.4, 1.6, waterDepth) * (1.0 - farOffshore * 0.75);
        col += vec3(0.06, 0.28, 0.30) * smoothstep(0.02, 0.12, vWaveH) * (1.0 - farOffshore * 0.6);

        // 3. Analytical Rolling Water Surface Normals -> Fresnel & Sun Glints
        float swellPhase = distFromDry * 0.38 + uTime * 2.1 + sin(vWorldPos.z * 0.08) * 0.85;
        float nx = cos(swellPhase) * 0.16 + sin(vWorldPos.x * 0.58 + uTime * 1.85) * 0.06;
        float nz = cos(vWorldPos.z * 0.34 + uTime * 1.45) * 0.12 + sin(vWorldPos.z * 0.65 + vWorldPos.x * 0.42 - uTime * 1.7) * 0.07;
        if (uLowQuality < 0.5) {
          nx += sin(vWorldPos.x * 1.25 + vWorldPos.z * 0.75 - uTime * 2.0) * 0.045;
          nz += cos(vWorldPos.z * 1.15 - vWorldPos.x * 0.85 + uTime * 2.2) * 0.045;
        }
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - NdotV, 3.0);

        float wetReflectMask = smoothstep(0.01, 0.22, waterDepth);
        col = mix(col, uSkyReflectColor, fresnel * 0.52 * wetReflectMask);

        vec3 H = normalize(uSunDir + V);
        float NdotH = max(dot(N, H), 0.0);
        float broadSheen = pow(NdotH, 16.0) * 0.20;
        float sparkle = smoothstep(0.28, 0.76, pow(NdotH, 68.0)) * 0.78;
        col += vec3(1.0, 0.98, 0.88) * (broadSheen + sparkle) * wetReflectMask;

        // 4. Organic Inward-Rolling Frothy Surf Foam Lace
        float lace = foamLace(vWorldPos.xz * 0.65, uTime);
        float edgeFoam = (1.0 - smoothstep(0.02, 0.16 + lace * 0.09, waterDepth)) * smoothstep(0.0, 0.015, waterDepth + 0.01);
        edgeFoam *= smoothstep(0.24, 0.62, lace + (0.14 - waterDepth) * 2.4);

        float surfZone = smoothstep(0.14, 0.34, waterDepth) * (1.0 - smoothstep(0.95, 1.75, waterDepth));
        float waveRoll = sin(distFromDry * 0.82 + uTime * 2.35 + sin(vWorldPos.z * 0.12) * 1.15);
        float breaker = smoothstep(0.58 - lace * 0.28, 0.92, waveRoll) * surfZone;

        float whitecap = smoothstep(0.065, 0.135, vWaveH) * smoothstep(0.45, 0.78, lace) * (1.0 - farOffshore * 0.8);
        float totalFoam = clamp(edgeFoam * 0.92 + breaker * 0.82 + whitecap * 0.38, 0.0, 1.0);
        col = mix(col, uFoamColor, totalFoam);

        // 5. Smooth atmospheric horizon merge into coastal sky haze (#c4eefb)
        float horizonDist = length(vec2(max(0.0, vWorldPos.x - 16.0), vWorldPos.z * 0.78)) / 172.0;
        float farFade = smoothstep(0.50, 1.0, horizonDist);
        col = mix(col, uHorizonColor, farFade * 0.95);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
  });
}

// ---------------------------------------------------------------------------
// Optimized Geometry & Coastal Prop Builders
// ---------------------------------------------------------------------------

function buildArchedPalmFrondGeometry(): THREE.BufferGeometry {
  const segsL = 7;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsL; i++) {
    const t = i / segsL;
    const x = t * 3.1;
    const y = Math.sin(t * Math.PI * 0.86) * 0.78 - t * t * 0.82;
    const halfW = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.44 + (1 - t) * 0.05;
    const archDrop = halfW * 0.28;

    positions.push(x, y - archDrop, -halfW);
    positions.push(x, y + 0.04, 0);
    positions.push(x, y - archDrop, halfW);
  }

  for (let i = 0; i < segsL; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function mergeSimpleGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geoms) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geoms) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    let nrm = g.attributes.normal as THREE.BufferAttribute | undefined;
    if (!nrm) {
      g.computeVertexNormals();
      nrm = g.attributes.normal as THREE.BufferAttribute;
    }
    for (let i = 0; i < pos.count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      normals[(vOffset + i) * 3] = nrm.getX(i);
      normals[(vOffset + i) * 3 + 1] = nrm.getY(i);
      normals[(vOffset + i) * 3 + 2] = nrm.getZ(i);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function buildMergedCrownGeometries(frondTemplate: THREE.BufferGeometry): {
  evenGeo: THREE.BufferGeometry;
  oddGeo: THREE.BufferGeometry;
} {
  const evenParts: THREE.BufferGeometry[] = [];
  const oddParts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const pos = new THREE.Vector3();

  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const tilt = i % 2 === 0 ? 0.1 : -0.08;
    const clone = frondTemplate.clone();
    euler.set(0, angle, tilt);
    q.setFromEuler(euler);
    scale.set(i % 2 === 0 ? 1.05 : 0.92, 1.0, i % 2 === 0 ? 1.05 : 0.94);
    pos.set(0, i % 2 === 0 ? 0.08 : -0.02, 0);
    m.compose(pos, q, scale);
    clone.applyMatrix4(m);
    if (i % 2 === 0) evenParts.push(clone);
    else oddParts.push(clone);
  }

  return {
    evenGeo: mergeSimpleGeometries(evenParts),
    oddGeo: mergeSimpleGeometries(oddParts),
  };
}

function addContactShadow(
  parent: THREE.Object3D,
  x: number,
  z: number,
  sizeX: number,
  sizeZ = sizeX,
  opacity = 0.54,
  y = 0.016
): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(sizeX, sizeZ),
    new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(x, y, z);
  shadow.renderOrder = 1;
  parent.add(shadow);
  return shadow;
}

function buildUmbrella(
  colorA: string,
  colorB: string,
  woodMat: THREE.Material,
  disposables: THREE.Texture[]
): THREE.Group {
  const group = new THREE.Group();

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 2.7, 8), woodMat);
  pole.position.y = 1.35;
  pole.castShadow = true;
  group.add(pole);

  const tex = createStripeTexture(colorA, colorB, 4);
  disposables.push(tex);
  const canopyMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.72, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36),
    canopyMat
  );
  canopy.position.y = 1.88;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  group.add(canopy);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.6, 0.16, 16, 1, true), canopyMat);
  rim.position.y = 2.52;
  group.add(rim);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), woodMat);
  finial.position.y = 3.63;
  group.add(finial);

  return group;
}

function buildBeachChair(fabricHex: number, woodMat: THREE.Material): THREE.Group {
  const chair = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({ color: fabricHex, roughness: 0.72 });

  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 1.65), woodMat);
    rail.position.set(s * 0.34, 0.28, 0);
    chair.add(rail);

    const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.8), woodMat);
    backRail.position.set(s * 0.34, 0.56, -0.78);
    backRail.rotation.x = 0.68;
    chair.add(backRail);

    for (const lz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), woodMat);
      leg.position.set(s * 0.34, 0.14, lz);
      chair.add(leg);
    }
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 1.48), fabricMat);
  seat.position.set(0, 0.31, 0.05);
  seat.castShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.74), fabricMat);
  back.position.set(0, 0.56, -0.76);
  back.rotation.x = 0.68;
  back.castShadow = true;
  chair.add(back);

  const pillow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.07, 0.38, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 })
  );
  pillow.rotation.z = Math.PI / 2;
  pillow.position.set(0, 0.76, -0.96);
  chair.add(pillow);

  return chair;
}

function buildSurfboard(colorHex: number, stripeHex: number): THREE.Group {
  const board = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 1.65, 6, 12),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.34, metalness: 0.05 })
  );
  body.scale.set(1.0, 1.0, 0.16);
  body.position.y = 1.05;
  body.castShadow = true;
  board.add(body);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 1.85, 0.105),
    new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.36 })
  );
  stripe.position.y = 1.05;
  board.add(stripe);

  return board;
}

/** Iconic Brazilian Beach Lifeguard Watchtower (Posto de Salva-Vidas) for the ocean shoreline */
function buildLifeguardTower(
  woodMat: THREE.Material,
  disposables: THREE.Texture[]
): THREE.Group {
  const tower = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.48 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.48 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.45 });

  // 4 angled sturdy wooden stilts + cross braces
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.25, 8), woodMat);
      leg.position.set(sx * 0.88, 1.08, sz * 0.88);
      leg.rotation.z = sx * 0.08;
      leg.rotation.x = -sz * 0.08;
      leg.castShadow = true;
      tower.add(leg);
    }
  }
  const crossBrace = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.08), woodMat);
  crossBrace.position.set(0, 1.05, -0.82);
  crossBrace.rotation.z = 0.48;
  tower.add(crossBrace);

  // Elevated watch deck + cabin walls/railings
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 2.15), woodMat);
  deck.position.y = 2.15;
  deck.castShadow = true;
  deck.receiveShadow = true;
  tower.add(deck);

  for (const sx of [-0.96, 0.96]) {
    for (const sz of [-0.96, 0.96]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.65, 0.09), whiteMat);
      post.position.set(sx, 3.02, sz);
      post.castShadow = true;
      tower.add(post);
    }
  }

  // Painted rescue lower waist panels (red & yellow accents)
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.68, 0.08), redMat);
  frontPanel.position.set(0, 2.56, 0.96);
  tower.add(frontPanel);

  const sidePanelL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 1.92), whiteMat);
  sidePanelL.position.set(-0.96, 2.56, 0);
  tower.add(sidePanelL);

  const sidePanelR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 1.92), whiteMat);
  sidePanelR.position.set(0.96, 2.56, 0);
  tower.add(sidePanelR);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.68, 0.08), whiteMat);
  backPanel.position.set(0, 2.56, -0.96);
  tower.add(backPanel);

  // Climbing ladder on the back-side (-Z)
  for (const lx of [-0.28, 0.28]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.35, 7), woodMat);
    rail.position.set(lx, 1.12, -1.26);
    rail.rotation.x = 0.2;
    tower.add(rail);
  }
  for (let r = 0; r < 5; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.06), woodMat);
    rung.position.set(0, 0.35 + r * 0.42, -1.42 + r * 0.08);
    tower.add(rung);
  }

  // Sloped red-and-yellow striped sun roof
  const roofTex = createStripeTexture('#e03131', '#ffd43b', 4);
  disposables.push(roofTex);
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.12, 2.55),
    new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.58 })
  );
  roof.position.set(0, 3.88, 0.05);
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  tower.add(roof);

  // Iconic orange/red life-preserver ring mounted on the front rescue panel
  const buoyRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 10, 18), redMat);
  buoyRing.position.set(0, 2.58, 1.04);
  tower.add(buoyRing);
  for (let b = 0; b < 4; b++) {
    const a = (b * Math.PI) / 2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.165), whiteMat);
    band.position.set(Math.cos(a) * 0.28, 2.58 + Math.sin(a) * 0.28, 1.04);
    tower.add(band);
  }

  // Yellow rescue torpedo buoy leaning cleanly at the base
  const rescueCan = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.72, 6, 10), yellowMat);
  rescueCan.position.set(1.05, 0.46, 0.75);
  rescueCan.rotation.set(0.22, 0.3, -0.18);
  rescueCan.castShadow = true;
  tower.add(rescueCan);

  return tower;
}

/** Colorful coastal kayak + paddle resting on the shoreline sand */
function buildBeachKayak(bodyHex: number, stripeHex: number, woodMat: THREE.Material): THREE.Group {
  const kayak = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.38, 2.35, 8, 14),
    new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.38 })
  );
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.0, 1.0, 0.52);
  hull.position.y = 0.18;
  hull.castShadow = true;
  kayak.add(hull);

  const cockpit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.24, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.75 })
  );
  cockpit.scale.set(0.95, 1.0, 1.55);
  cockpit.position.set(0, 0.34, 0);
  kayak.add(cockpit);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.032, 6, 16),
    new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.42 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.96, 1.56, 1.0);
  rim.position.set(0, 0.39, 0);
  kayak.add(rim);

  // Double-bladed paddle resting diagonally across the kayak
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.25, 7), woodMat);
  shaft.rotation.set(Math.PI / 2, 0, 0.45);
  shaft.position.set(0.08, 0.42, 0.05);
  kayak.add(shaft);

  const bladeMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.44 });
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.44), bladeMat);
    blade.position.set(0.08 - s * 0.46, 0.42, 0.05 + s * 0.96);
    blade.rotation.y = 0.45;
    kayak.add(blade);
  }

  return kayak;
}

/** Classic Brazilian beach freshwater rinse shower post (Ducha de Praia) */
function buildBeachShower(woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xdce2e9, roughness: 0.32, metalness: 0.58 });

  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 1.05), woodMat);
  grate.position.y = 0.03;
  grate.receiveShadow = true;
  g.add(grate);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.45, 8), woodMat);
  post.position.set(0, 1.24, -0.34);
  post.castShadow = true;
  g.add(post);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 7), metalMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0, 2.34, -0.08);
  g.add(pipe);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.11, 10), metalMat);
  head.position.set(0, 2.26, 0.18);
  g.add(head);

  return g;
}

function buildRefereeChair(woodMat: THREE.Material, accentMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 1.68, 7), woodMat);
      leg.position.set(sx * 0.34, 0.82, sz * 0.32);
      leg.rotation.z = sx * 0.07;
      leg.rotation.x = -sz * 0.07;
      leg.castShadow = true;
      g.add(leg);
    }
  }
  for (let r = 0; r < 3; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.08), woodMat);
    rung.position.set(0, 0.35 + r * 0.42, 0.34 - r * 0.03);
    g.add(rung);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.72), woodMat);
  platform.position.set(0, 1.64, 0);
  platform.castShadow = true;
  g.add(platform);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.5), accentMat);
  seat.position.set(0, 1.72, -0.04);
  seat.castShadow = true;
  g.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.07), accentMat);
  backrest.position.set(0, 1.98, -0.26);
  backrest.castShadow = true;
  g.add(backrest);

  return g;
}

function buildBeachKiosk(
  woodMat: THREE.Material,
  awningTex: THREE.CanvasTexture
): THREE.LOD {
  const lod = new THREE.LOD();

  const hi = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.15, 1.7), woodMat);
  counter.position.y = 0.58;
  counter.castShadow = true;
  counter.receiveShadow = true;
  hi.add(counter);

  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.9, 0.12, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.55 })
  );
  counterTop.position.y = 1.22;
  counterTop.castShadow = true;
  hi.add(counterTop);

  for (const sx of [-1.62, 1.62]) {
    for (const sz of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.85, 8), woodMat);
      post.position.set(sx, 1.42, sz);
      post.castShadow = true;
      hi.add(post);
    }
  }

  const roofMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.65 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.15, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1.0, 0.75);
  roof.position.y = 3.35;
  roof.castShadow = true;
  hi.add(roof);

  const cupColors = [0xff6b6b, 0xffd43b, 0x20c997];
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: cupColors[i], roughness: 0.45 })
    );
    cup.position.set(-0.8 + i * 0.8, 1.35, 0.55);
    hi.add(cup);
  }

  const lo = new THREE.Group();
  const simpleBox = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.6, 1.8), woodMat);
  simpleBox.position.y = 1.3;
  lo.add(simpleBox);
  const simpleRoof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.15, 4), roofMat);
  simpleRoof.rotation.y = Math.PI / 4;
  simpleRoof.scale.set(1.15, 1.0, 0.75);
  simpleRoof.position.y = 3.2;
  lo.add(simpleRoof);

  lod.addLevel(hi, 0);
  lod.addLevel(lo, 42);
  return lod;
}

function buildSailboat(): THREE.Group {
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.45, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 })
  );
  hull.position.y = 0.18;
  boat.add(hull);

  const hullStripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.14, 2.82),
    new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.45 })
  );
  hullStripe.position.y = 0.28;
  boat.add(hullStripe);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 3.2, 7),
    new THREE.MeshStandardMaterial({ color: 0x8d5b3c, roughness: 0.75 })
  );
  mast.position.set(0, 1.75, 0.1);
  boat.add(mast);

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(0, 2.55);
  sailShape.quadraticCurveTo(0.85, 1.35, 1.45, 0.1);
  sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape, 6);
  const sail = new THREE.Mesh(
    sailGeo,
    new THREE.MeshStandardMaterial({ color: 0xfff9db, roughness: 0.65, side: THREE.DoubleSide })
  );
  sail.rotation.y = Math.PI / 2;
  sail.position.set(0.05, 0.62, 0.05);
  boat.add(sail);

  return boat;
}

function buildDistantIsland(radius: number, height: number): THREE.Group {
  const island = new THREE.Group();
  const sandBase = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius * 1.08, height * 0.36, 14),
    new THREE.MeshStandardMaterial({ color: 0xf2cf91, roughness: 0.92 })
  );
  sandBase.position.y = height * 0.08 - 0.35;
  island.add(sandBase);

  const hillMat = new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.86 });
  const hill1 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.72, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hillMat
  );
  hill1.scale.set(1.0, height / (radius * 0.72), 0.88);
  hill1.position.set(-radius * 0.12, height * 0.14 - 0.25, 0);
  island.add(hill1);

  const hill2 = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
    new THREE.MeshStandardMaterial({ color: 0x40c057, roughness: 0.84 })
  );
  hill2.scale.set(1.1, (height * 0.72) / (radius * 0.52), 0.9);
  hill2.position.set(radius * 0.32, height * 0.12 - 0.25, radius * 0.12);
  island.add(hill2);

  return island;
}

function buildCartoonCar(
  bodyHex: number,
  geoms: {
    chassis: THREE.BufferGeometry;
    cabin: THREE.BufferGeometry;
    glass: THREE.BufferGeometry;
    axle: THREE.BufferGeometry;
    lightBar: THREE.BufferGeometry;
  },
  mats: {
    tire: THREE.Material;
    glass: THREE.Material;
    headlight: THREE.Material;
    taillight: THREE.Material;
  }
): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.36,
    metalness: 0.15,
    emissive: bodyHex,
    emissiveIntensity: 0.08,
  });

  const chassis = new THREE.Mesh(geoms.chassis, bodyMat);
  chassis.position.y = 0.5;
  car.add(chassis);

  const cabin = new THREE.Mesh(geoms.cabin, bodyMat);
  cabin.position.set(-0.18, 1.0, 0);
  car.add(cabin);

  const glass = new THREE.Mesh(geoms.glass, mats.glass);
  glass.position.set(-0.18, 1.0, 0);
  car.add(glass);

  for (const ax of [-1.02, 1.02]) {
    const axle = new THREE.Mesh(geoms.axle, mats.tire);
    axle.position.set(ax, 0.32, 0);
    car.add(axle);
  }

  const frontLights = new THREE.Mesh(geoms.lightBar, mats.headlight);
  frontLights.position.set(1.74, 0.52, 0);
  car.add(frontLights);

  const rearLights = new THREE.Mesh(geoms.lightBar, mats.taillight);
  rearLights.position.set(-1.74, 0.54, 0);
  car.add(rearLights);

  return car;
}

// ---------------------------------------------------------------------------
// Main Sunny Urban Beach Map (Court Parallel to the Beach — Endless Sand Ahead!)
// East (+X): Ocean, Lifeguard Tower, Surfboards, Kayaks, Shower, Buoys & Sailboats
// West (-X): Copacabana Calçadão (Walkers!), Ciclovia, Avenida Beira-Mar, Cars & City Skyline
// Along Sand (-Z / +Z): Open sunlit beach with umbrellas, palms & casual sand-side spectators!
// ---------------------------------------------------------------------------

export const BeachMap: MapDefinition = {
  id: 'sunny-beach',
  name: 'Praia do Sol',

  build(scene: THREE.Scene): MapInstance {
    const group = new THREE.Group();
    const { court } = GAME_CONFIG;
    const disposableTextures: THREE.Texture[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];

    interface BeachNpcVisual {
      root: THREE.Group;
      shadow: THREE.Mesh;
      torso: THREE.Group;
      head: THREE.Group;
      leftArm: THREE.Group;
      rightArm: THREE.Group;
      leftLeg: THREE.Group;
      leftKnee: THREE.Group;
      rightLeg: THREE.Group;
      rightKnee: THREE.Group;
      phoneProp: THREE.Object3D;
      drinkProp: THREE.Object3D;
    }

    const spectatorVisuals: BeachNpcVisual[] = [];
    const walkerVisuals: BeachNpcVisual[] = [];
    const palmCrowns: THREE.Object3D[] = [];
    const clouds: Array<{ mesh: THREE.Object3D; speed: number; baseY: number; phase: number }> = [];
    const floatingProps: Array<{
      mesh: THREE.Object3D;
      baseY: number;
      phase: number;
      driftZ?: number;
    }> = [];
    const cars: Array<{ mesh: THREE.Group; speed: number; dir: 1 | -1 }> = [];
    const lowHiddenProps: THREE.Object3D[] = [];
    const sandBumpMaterials: Array<{ mat: THREE.MeshStandardMaterial; bumpScale: number }> = [];

    // --- 1. Cartoon Sky Dome, Radiant Sun (over Ocean Side) & Merged Fluffy Clouds ---
    const skyTex = createCartoonSkyTexture();
    disposableTextures.push(skyTex);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 28, 18),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    skyDome.renderOrder = -10;
    group.add(skyDome);

    const sunPos = new THREE.Vector3(78, 52, -62);
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(6.8, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff9db, fog: false })
    );
    sunOrb.position.copy(sunPos);
    group.add(sunOrb);

    const sunGlow = new THREE.Mesh(
      new THREE.CircleGeometry(16, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffe89e,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        fog: false,
      })
    );
    sunGlow.position.copy(sunPos);
    sunGlow.lookAt(0, 6, 0);
    group.add(sunGlow);

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      emissive: 0xfff5e0,
      emissiveIntensity: 0.16,
      fog: false,
    });
    const baseCloudPuff = new THREE.SphereGeometry(1.0, 10, 8);
    const buildCloudGeo = (variant: number): THREE.BufferGeometry => {
      const parts: THREE.BufferGeometry[] = [];
      const puffs = 4 + (variant % 2);
      const mat4 = new THREE.Matrix4();
      const quat = new THREE.Quaternion();
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();
      for (let p = 0; p < puffs; p++) {
        const isCenter = p === 1 || p === 2;
        const r = isCenter ? 2.8 + (p % 2) * 0.5 : 1.95;
        const g = baseCloudPuff.clone();
        pos.set((p - (puffs - 1) * 0.5) * 2.35, isCenter ? 0.65 : 0.0, (p % 2) * 0.65);
        scl.set(r * 1.25, r * 0.72, r * 0.9);
        mat4.compose(pos, quat, scl);
        g.applyMatrix4(mat4);
        parts.push(g);
      }
      return mergeSimpleGeometries(parts);
    };
    const cloudGeoA = buildCloudGeo(0);
    const cloudGeoB = buildCloudGeo(1);
    baseCloudPuff.dispose();

    const cloudSpecs: Array<[number, number, number, number]> = [
      [54, 26, -78, 0.36],
      [68, 28, -22, 0.42],
      [62, 25, 42, 0.38],
      [-42, 27, -86, 0.44],
      [8, 29, -92, 0.34],
      [-28, 25, 84, 0.4],
      [22, 27, 90, 0.38],
    ];
    for (let i = 0; i < cloudSpecs.length; i++) {
      const [cx, cy, cz, speed] = cloudSpecs[i];
      const mesh = new THREE.Mesh(i % 2 === 0 ? cloudGeoA : cloudGeoB, cloudMat);
      mesh.position.set(cx, cy, cz);
      group.add(mesh);
      clouds.push({ mesh, speed, baseY: cy, phase: i * 1.15 });
    }

    // --- 2. Single Seamless Beach Terrain (Parallel to Coastline, Endless Sand Ahead & Behind!) ---
    const sandTex = createBeachSandTextures();
    disposableTextures.push(sandTex.map, sandTex.bumpMap);

    const beachSandMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.09,
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    });
    sandBumpMaterials.push({ mat: beachSandMat, bumpScale: 0.09 });
    const beachGeo = buildCoastalBeachGeometry();
    disposableGeometries.push(beachGeo);
    const beachTerrain = new THREE.Mesh(beachGeo, beachSandMat);
    beachTerrain.receiveShadow = true;
    group.add(beachTerrain);

    // --- 3. Eastern (+X) Animated Cartoon Ocean, Tropical Islands, Sailboats & Safety Buoys ---
    const oceanMat = createOceanMaterial();
    const oceanGeo = buildOceanGeometry();
    disposableGeometries.push(oceanGeo);
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, -0.18, 0);
    group.add(ocean);

    const islandNE = buildDistantIsland(13, 6.2);
    islandNE.position.set(88, 0, -58);
    group.add(islandNE);

    const islandSE = buildDistantIsland(15, 7.0);
    islandSE.position.set(96, 0, 54);
    group.add(islandSE);

    // Two sailboats gliding parallel along the eastern coast (along Z)
    const sailboat1 = buildSailboat();
    sailboat1.position.set(44, -0.16, -24);
    sailboat1.rotation.y = 0.08;
    group.add(sailboat1);
    floatingProps.push({ mesh: sailboat1, baseY: -0.16, phase: 0.5, driftZ: 0.58 });

    const sailboat2 = buildSailboat();
    sailboat2.position.set(66, -0.16, 28);
    sailboat2.rotation.y = Math.PI - 0.1;
    group.add(sailboat2);
    lowHiddenProps.push(sailboat2);
    floatingProps.push({ mesh: sailboat2, baseY: -0.16, phase: 2.3, driftZ: -0.45 });

    // Floating beach safety buoy line parallel to the shore (+X)
    const buoyGeo = new THREE.SphereGeometry(0.32, 10, 8);
    disposableGeometries.push(buoyGeo);
    const buoyColors = [0xff6b6b, 0xffd43b, 0xff6b6b, 0xffd43b];
    for (let i = 0; i < 4; i++) {
      const buoy = new THREE.Mesh(
        buoyGeo,
        new THREE.MeshStandardMaterial({ color: buoyColors[i], roughness: 0.38 })
      );
      buoy.position.set(25.5 + (i % 2) * 2.4, -0.08, -24 + i * 16);
      group.add(buoy);
      lowHiddenProps.push(buoy);
      floatingProps.push({ mesh: buoy, baseY: -0.08, phase: i * 1.4 });
    }

    // Playful floating swim ring gently bobbing in the shallow turquoise water!
    const swimRingGeo = new THREE.TorusGeometry(0.42, 0.15, 10, 18);
    disposableGeometries.push(swimRingGeo);
    const swimRing = new THREE.Mesh(
      swimRingGeo,
      new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.36 })
    );
    swimRing.rotation.x = Math.PI / 2;
    swimRing.position.set(19.6, -0.1, -3.4);
    group.add(swimRing);
    lowHiddenProps.push(swimRing);
    floatingProps.push({ mesh: swimRing, baseY: -0.1, phase: 1.9 });

    // --- 4. 3D Court Boundary Ribbons & Corner Anchors (Z-Fight-Free) ---
    const lineMat = new THREE.MeshStandardMaterial({ color: 0x1864ab, roughness: 0.52 });
    const lineTrimMat = new THREE.MeshStandardMaterial({ color: 0xe7f5ff, roughness: 0.5 });
    const anchorMat = new THREE.MeshStandardMaterial({ color: 0xfcc419, roughness: 0.42 });
    const lineWidth = 0.13;
    const lineH = 0.018;

    const addCourtTape = (w: number, l: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, lineH, l), lineMat);
      m.position.set(x, lineH * 0.5 + 0.002, z);
      m.receiveShadow = true;
      group.add(m);
    };

    addCourtTape(lineWidth, court.halfLength * 2 + lineWidth, -court.halfWidth, 0);
    addCourtTape(lineWidth, court.halfLength * 2 + lineWidth, court.halfWidth, 0);
    addCourtTape(court.halfWidth * 2 + lineWidth, lineWidth, 0, -court.halfLength);
    addCourtTape(court.halfWidth * 2 + lineWidth, lineWidth, 0, court.halfLength);

    const cornerGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.032, 10);
    disposableGeometries.push(cornerGeo);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(cornerGeo, anchorMat);
        corner.position.set(sx * court.halfWidth, 0.016, sz * court.halfLength);
        group.add(corner);
      }
    }

    const softLineMat = new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.65 });
    const addFlatLine = (w: number, l: number, x: number, z: number, mat = softLineMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, l), mat);
      m.position.set(x, 0.007, z);
      m.receiveShadow = true;
      group.add(m);
    };
    addFlatLine(court.halfWidth * 2, 0.068, 0, 0);
    addFlatLine(court.halfWidth * 2, 0.052, 0, court.attackZoneZ);
    addFlatLine(court.halfWidth * 2, 0.052, 0, -court.attackZoneZ);

    const serveLineMat = new THREE.MeshStandardMaterial({ color: 0x5c9bd1, roughness: 0.72 });
    const serveW = (court.halfWidth + court.serveZoneExtraX) * 2;
    const serveBackZ = court.serveLineZ + court.serveZoneDepth;
    addFlatLine(serveW, 0.052, 0, serveBackZ, serveLineMat);
    addFlatLine(serveW, 0.052, 0, -serveBackZ, serveLineMat);

    // --- 5. Crisp Cutout Volleyball Net, Posts, Antennas & Referee Chair ---
    const netSpan = (court.halfWidth + court.postOffset) * 2;
    const netMeshHeight = court.netHeight - court.netBottomHeight;
    const netTex = createVolleyNetTexture();
    disposableTextures.push(netTex);

    const netGeo = new THREE.PlaneGeometry(netSpan, netMeshHeight, 26, 5);
    const netPosAttr = netGeo.attributes.position as THREE.BufferAttribute;
    const netBaseZ = new Float32Array(netPosAttr.count);
    for (let i = 0; i < netPosAttr.count; i++) netBaseZ[i] = netPosAttr.getZ(i);

    const netMesh = new THREE.Mesh(
      netGeo,
      new THREE.MeshStandardMaterial({
        map: netTex,
        alphaTest: 0.32,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.68,
      })
    );
    netMesh.position.set(0, court.netBottomHeight + netMeshHeight * 0.5, 0);
    group.add(netMesh);

    const topTape = new THREE.Mesh(
      new THREE.BoxGeometry(netSpan, 0.11, 0.068),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 })
    );
    topTape.position.set(0, court.netHeight, 0);
    topTape.castShadow = true;
    group.add(topTape);

    const bottomTape = new THREE.Mesh(
      new THREE.BoxGeometry(netSpan, 0.075, 0.052),
      new THREE.MeshStandardMaterial({ color: 0x1c7ed6, roughness: 0.48 })
    );
    bottomTape.position.set(0, court.netBottomHeight, 0);
    group.add(bottomTape);

    for (const sign of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.08, netMeshHeight + 0.08, 0.075), lineTrimMat);
      sleeve.position.set(sign * court.halfWidth, court.netBottomHeight + netMeshHeight * 0.5, 0);
      group.add(sleeve);
    }

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xfcc419,
      roughness: 0.34,
      metalness: 0.28,
    });
    const postPadMat = new THREE.MeshStandardMaterial({ color: 0x1864ab, roughness: 0.62 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x495057, roughness: 0.4, metalness: 0.55 });
    const antennaTex = createAntennaTexture();
    disposableTextures.push(antennaTex);
    const antennaMat = new THREE.MeshStandardMaterial({ map: antennaTex, roughness: 0.42 });

    const postX = court.halfWidth + court.postOffset;
    for (const sign of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.085, court.netHeight + 0.32, 12),
        postMat
      );
      post.position.set(sign * postX, (court.netHeight + 0.32) * 0.5, 0);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), postPadMat);
      cap.position.set(sign * postX, court.netHeight + 0.32, 0);
      group.add(cap);

      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 10), cableMat);
      basePlate.position.set(sign * postX, 0.04, 0);
      group.add(basePlate);
      addContactShadow(group, sign * postX, 0, 1.0, 1.0, 0.52);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 1.55, 12), postPadMat);
      pad.position.set(sign * postX, 0.82, 0);
      pad.castShadow = true;
      group.add(pad);
      for (const ry of [0.22, 0.82, 1.42]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.127, 0.012, 6, 12), anchorMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(sign * postX, ry, 0);
        group.add(strap);
      }

      const guy = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.75, 6), cableMat);
      guy.position.set(sign * (postX + 0.72), 1.2, 0);
      guy.rotation.z = sign * 0.52;
      group.add(guy);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.86, 8), antennaMat);
      ant.position.set(sign * court.halfWidth, court.netHeight + 0.43, 0);
      group.add(ant);
    }

    const woodTex = createWoodPlankTexture('#d79d61', '#9e6232');
    disposableTextures.push(woodTex);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1971c2, roughness: 0.48, metalness: 0.2 });

    const refChair = buildRefereeChair(woodMat, frameMat);
    refChair.position.set(postX + 0.95, 0, 0);
    refChair.rotation.y = -Math.PI / 2;
    group.add(refChair);
    addContactShadow(group, postX + 0.95, 0, 1.4, 1.4, 0.5);

    // --- 6. Articulated Living Beach NPC Builder (Torso, Knees, Handheld Phone/Drink Props + Team Fan Colors!) ---
    const bpTeamAShirtMats = [0x228be6, 0x20c997, 0x2e9a62, 0x339af0, 0x15aabf].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.66 })
    );
    const bpTeamBShirtMats = [0xff6b6b, 0xff922b, 0xfcc419, 0xf06595, 0xe8590c].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.66 })
    );
    const bpNeutralShirtMats = [0xf8f9fa, 0xffe066, 0x51cf66, 0x339af0, 0xff6b6b, 0xff922b, 0x20c997, 0xf06595].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.66 })
    );
    const bpShortMats = [0x1c2541, 0x23395b, 0x343a40, 0x1864ab, 0x5c3a21, 0x0ca678].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.74 })
    );
    const bpSkinMats = [0xf6caa2, 0xe4ad80, 0xc18155, 0xfddbc0, 0x8f572c].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 })
    );
    const bpHairMats = [0x2b231e, 0x54351f, 0xd4a03a, 0x1a1a22, 0x8c4223].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.66 })
    );
    const bpCapMats = [0xe03131, 0x1971c2, 0xfcc419, 0x2e9a62, 0xf76707].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })
    );
    const bpShoeMats = [0xf8f9fa, 0x212529, 0x1c7ed6, 0xe03131].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 })
    );
    const shadesMat = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.28, metalness: 0.35 });
    const bpSmileMat = new THREE.MeshStandardMaterial({ color: 0x9e5d52, roughness: 0.68 });
    const bpEyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfafbfc, roughness: 0.35 });
    const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.35, metalness: 0.3 });
    const phoneScreenMat = new THREE.MeshBasicMaterial({ color: 0x74c0fc });
    const drinkCupMat = new THREE.MeshStandardMaterial({ color: 0x2b9a42, roughness: 0.55 });
    const drinkStrawMat = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.4 });

    // Sculpted standing/sitting/walking human proportions (height ~1.72m, zero stick limbs!)
    const bpTorsoGeo = new THREE.LatheGeometry(
      [
        [0.16, 0.0],
        [0.155, 0.08],
        [0.172, 0.19],
        [0.195, 0.3],
        [0.2, 0.37],
        [0.168, 0.43],
        [0.108, 0.465],
        [0.08, 0.48],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      14
    );
    bpTorsoGeo.scale(1.0, 1.0, 0.74);

    const bpPelvisGeo = new THREE.CylinderGeometry(0.158, 0.165, 0.18, 12);
    bpPelvisGeo.scale(1.0, 1.0, 0.78);

    // Articulated upper thigh + knee-pivoted lower shin & sneaker (supports sitting on benches & jumping!)
    const bpLegShortGeo = new THREE.CylinderGeometry(0.086, 0.076, 0.25, 10);
    bpLegShortGeo.translate(0, -0.12, 0);

    const bpThighSkinGeo = new THREE.CylinderGeometry(0.068, 0.058, 0.16, 10);
    bpThighSkinGeo.translate(0, -0.3, 0);

    const bpShinSkinGeo = new THREE.LatheGeometry(
      [
        [0.038, -0.34],
        [0.046, -0.25],
        [0.058, -0.15],
        [0.056, -0.02],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      10
    );

    const bpShoeGeo = new THREE.CapsuleGeometry(0.044, 0.095, 5, 8);
    bpShoeGeo.rotateX(Math.PI / 2);
    bpShoeGeo.scale(1.0, 0.7, 1.0);
    bpShoeGeo.translate(0, -0.38, 0.035);

    const bpHeadBase = new THREE.SphereGeometry(0.145, 14, 10);
    const bpHeadPos = bpHeadBase.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bpHeadPos.count; i++) {
      let hx = bpHeadPos.getX(i) * 0.94;
      let hy = bpHeadPos.getY(i) * 1.08;
      let hz = bpHeadPos.getZ(i) * 0.98;
      if (hy < -0.02) {
        const jt = Math.min(1, (-hy - 0.02) / 0.13);
        hx *= 1 - jt * jt * 0.22;
        if (hz > 0) hz += Math.sin(jt * Math.PI * 0.8) * 0.012;
      }
      bpHeadPos.setXYZ(i, hx, hy, hz);
    }
    bpHeadBase.computeVertexNormals();
    const bpNeckPart = new THREE.CylinderGeometry(0.055, 0.066, 0.14, 10);
    bpNeckPart.translate(0, -0.16, -0.005);
    const bpNosePart = new THREE.SphereGeometry(0.014, 8, 6);
    bpNosePart.translate(0, -0.012, 0.142);
    const bpEarL = new THREE.SphereGeometry(0.026, 8, 6);
    bpEarL.scale(0.46, 1.1, 0.8);
    bpEarL.translate(-0.136, -0.004, -0.005);
    const bpEarR = new THREE.SphereGeometry(0.026, 8, 6);
    bpEarR.scale(0.46, 1.1, 0.8);
    bpEarR.translate(0.136, -0.004, -0.005);
    const bpHeadGeo = mergeSimpleGeometries([bpHeadBase, bpNeckPart, bpNosePart, bpEarL, bpEarR]);

    const bpEyeWhiteParts: THREE.BufferGeometry[] = [];
    const bpEyePupilParts: THREE.BufferGeometry[] = [];
    for (const sx of [-0.046, 0.046]) {
      const ew = new THREE.SphereGeometry(0.019, 8, 6);
      ew.scale(1.05, 0.85, 0.45);
      ew.translate(sx, 0.014, 0.13);
      bpEyeWhiteParts.push(ew);

      const ep = new THREE.SphereGeometry(0.011, 8, 6);
      ep.scale(1.0, 1.0, 0.48);
      ep.translate(sx, 0.014, 0.137);
      bpEyePupilParts.push(ep);
    }
    const bpEyeWhiteGeo = mergeSimpleGeometries(bpEyeWhiteParts);
    const bpEyePupilGeo = mergeSimpleGeometries(bpEyePupilParts);
    const bpSmileGeo = new THREE.TorusGeometry(0.024, 0.005, 6, 12, Math.PI * 0.68);
    bpSmileGeo.rotateZ(Math.PI + Math.PI * 0.16);
    bpSmileGeo.translate(0, -0.044, 0.136);

    const bpHairCapGeo = new THREE.SphereGeometry(0.152, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const bpHairTuftGeo = new THREE.SphereGeometry(0.052, 10, 8);
    const bpCapBrimGeo = new THREE.BoxGeometry(0.16, 0.02, 0.11);
    const bpShadesGeo = new THREE.BoxGeometry(0.168, 0.042, 0.045);

    const bpArmLimb = new THREE.LatheGeometry(
      [
        [0.032, -0.44],
        [0.042, -0.37],
        [0.049, -0.25],
        [0.052, -0.18],
        [0.058, -0.08],
        [0.06, 0.0],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      10
    );
    const bpHandPart = new THREE.CapsuleGeometry(0.034, 0.052, 5, 8);
    bpHandPart.scale(0.76, 1.0, 1.2);
    bpHandPart.translate(0, -0.47, 0.01);
    const bpArmGeo = mergeSimpleGeometries([bpArmLimb, bpHandPart]);

    const bpSleeveGeo = new THREE.LatheGeometry(
      [
        [0.07, -0.14],
        [0.074, -0.04],
        [0.072, 0.02],
        [0.05, 0.06],
        [0.0, 0.072],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      10
    );

    const bpPhoneGeo = new THREE.BoxGeometry(0.062, 0.115, 0.012);
    const bpPhoneScreenGeo = new THREE.PlaneGeometry(0.052, 0.098);
    const bpDrinkCupGeo = new THREE.CylinderGeometry(0.048, 0.038, 0.12, 9);
    const bpDrinkStrawGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.1, 6);

    disposableGeometries.push(
      bpTorsoGeo,
      bpPelvisGeo,
      bpLegShortGeo,
      bpThighSkinGeo,
      bpShinSkinGeo,
      bpShoeGeo,
      bpHeadGeo,
      bpEyeWhiteGeo,
      bpEyePupilGeo,
      bpSmileGeo,
      bpHairCapGeo,
      bpHairTuftGeo,
      bpCapBrimGeo,
      bpShadesGeo,
      bpArmGeo,
      bpSleeveGeo,
      bpPhoneGeo,
      bpPhoneScreenGeo,
      bpDrinkCupGeo,
      bpDrinkStrawGeo
    );

    const buildBeachNpc = (seed: number, favoriteTeam?: TeamId): BeachNpcVisual => {
      const root = new THREE.Group();
      const shirtPool =
        favoriteTeam === 'A'
          ? bpTeamAShirtMats
          : favoriteTeam === 'B'
            ? bpTeamBShirtMats
            : bpNeutralShirtMats;
      const shirtMat = shirtPool[seed % shirtPool.length];
      const shortMat = bpShortMats[(seed + 2) % bpShortMats.length];
      const skinMat = bpSkinMats[(seed + 1) % bpSkinMats.length];
      const hairMat = bpHairMats[(seed + 3) % bpHairMats.length];
      const shoeMat = bpShoeMats[(seed + 1) % bpShoeMats.length];

      // Pelvis & articulated 2-segment legs (hip -> knee -> sneaker flush at y = 0.0!)
      const pelvis = new THREE.Mesh(bpPelvisGeo, shortMat);
      pelvis.position.set(0, 0.82, 0);
      lowHiddenProps.push(pelvis);
      root.add(pelvis);

      const makeLeg = (sx: number) => {
        const hip = new THREE.Group();
        hip.position.set(sx * 0.1, 0.78, 0);
        const sMesh = new THREE.Mesh(bpLegShortGeo, shortMat);
        const tMesh = new THREE.Mesh(bpThighSkinGeo, skinMat);
        tMesh.castShadow = true;
        hip.add(sMesh, tMesh);

        const knee = new THREE.Group();
        knee.position.set(0, -0.37, 0);
        const shinMesh = new THREE.Mesh(bpShinSkinGeo, skinMat);
        const fMesh = new THREE.Mesh(bpShoeGeo, shoeMat);
        shinMesh.castShadow = true;
        knee.add(shinMesh, fMesh);
        hip.add(knee);
        return { hip, knee };
      };
      const leftLegParts = makeLeg(-1);
      const rightLegParts = makeLeg(1);
      root.add(leftLegParts.hip, rightLegParts.hip);

      // Articulated waist/torso pivot so NPCs lean forward, turn toward ball/neighbors & hug!
      const torso = new THREE.Group();
      torso.position.set(0, 0.88, 0);
      torso.rotation.order = 'YXZ';
      const torsoMesh = new THREE.Mesh(bpTorsoGeo, shirtMat);
      torsoMesh.castShadow = true;
      torso.add(torsoMesh);
      root.add(torso);

      const head = new THREE.Group();
      head.position.set(0, 0.65, 0.01);
      const headMesh = new THREE.Mesh(bpHeadGeo, skinMat);
      headMesh.castShadow = true;
      head.add(headMesh);

      const wearsCap = seed % 4 === 0;
      const capOrHairMat = wearsCap
        ? favoriteTeam === 'A'
          ? bpCapMats[1 + (seed % 2) * 2]
          : favoriteTeam === 'B'
            ? bpCapMats[(seed % 2) * 4]
            : bpCapMats[seed % bpCapMats.length]
        : hairMat;
      const hair = new THREE.Mesh(bpHairCapGeo, capOrHairMat);
      hair.position.set(0, 0.018, -0.01);
      hair.rotation.x = -0.22;
      head.add(hair);

      if (wearsCap) {
        const brim = new THREE.Mesh(bpCapBrimGeo, capOrHairMat);
        brim.position.set(0, 0.056, 0.142);
        brim.rotation.x = 0.12;
        head.add(brim);
      } else {
        const tuft = new THREE.Mesh(bpHairTuftGeo, hairMat);
        if (seed % 3 === 0) {
          tuft.scale.set(0.9, 1.4, 0.9);
          tuft.position.set(0, 0.055, -0.152);
        } else {
          tuft.scale.set(1.36, 0.56, 1.05);
          tuft.position.set(0.015, 0.144, 0.032);
        }
        lowHiddenProps.push(tuft);
        head.add(tuft);
      }

      if (seed % 4 === 1) {
        const shades = new THREE.Mesh(bpShadesGeo, shadesMat);
        shades.position.set(0, 0.015, 0.136);
        lowHiddenProps.push(shades);
        head.add(shades);
      } else {
        const ewMesh = new THREE.Mesh(bpEyeWhiteGeo, bpEyeWhiteMat);
        const epMesh = new THREE.Mesh(bpEyePupilGeo, shadesMat);
        lowHiddenProps.push(ewMesh, epMesh);
        head.add(ewMesh, epMesh);
      }
      const smileMesh = new THREE.Mesh(bpSmileGeo, bpSmileMat);
      lowHiddenProps.push(smileMesh);
      head.add(smileMesh);
      torso.add(head);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.215, 0.39, 0);
      leftArm.add(new THREE.Mesh(bpSleeveGeo, shirtMat), new THREE.Mesh(bpArmGeo, skinMat));

      // Pooled micro-props attached cleanly to dominant hand (toggled visible on 'phone' / 'drink')
      const phoneProp = new THREE.Group();
      const phoneBody = new THREE.Mesh(bpPhoneGeo, phoneBodyMat);
      const phoneScreen = new THREE.Mesh(bpPhoneScreenGeo, phoneScreenMat);
      phoneScreen.position.z = 0.007;
      phoneProp.add(phoneBody, phoneScreen);
      phoneProp.position.set(0.02, -0.49, 0.055);
      phoneProp.rotation.set(-0.4, 0.25, 0);
      phoneProp.visible = false;
      leftArm.add(phoneProp);

      const drinkProp = new THREE.Group();
      const drinkCup = new THREE.Mesh(bpDrinkCupGeo, drinkCupMat);
      const drinkStraw = new THREE.Mesh(bpDrinkStrawGeo, drinkStrawMat);
      drinkStraw.position.set(0.015, 0.08, 0);
      drinkStraw.rotation.z = -0.22;
      drinkProp.add(drinkCup, drinkStraw);
      drinkProp.position.set(0.01, -0.48, 0.06);
      drinkProp.rotation.x = 0.35;
      drinkProp.visible = false;
      leftArm.add(drinkProp);

      torso.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.215, 0.39, 0);
      rightArm.add(new THREE.Mesh(bpSleeveGeo, shirtMat), new THREE.Mesh(bpArmGeo, skinMat));
      torso.add(rightArm);

      const scaleVar = 0.94 + (seed % 5) * 0.032;
      root.scale.setScalar(scaleVar);

      const shadow = addContactShadow(group, 0, 0, 0.94, 0.94, 0.42);
      group.add(root);

      return {
        root,
        shadow,
        torso,
        head,
        leftArm,
        rightArm,
        leftLeg: leftLegParts.hip,
        leftKnee: leftLegParts.knee,
        rightLeg: rightLegParts.hip,
        rightKnee: rightLegParts.knee,
        phoneProp,
        drinkProp,
      };
    };

    const applyNpcPoseToVisual = (vis: BeachNpcVisual, pose: NpcPose, active: boolean): void => {
      vis.root.visible = active;
      vis.shadow.visible = active;
      if (!active) return;

      vis.root.position.set(pose.x, pose.y, pose.z);
      vis.root.rotation.y = pose.yaw;
      vis.shadow.position.set(pose.x, pose.x <= -11.4 ? 0.215 : 0.016, pose.z);

      if (pose.lod === 2) {
        vis.phoneProp.visible = false;
        vis.drinkProp.visible = false;
        return;
      }

      vis.torso.rotation.set(pose.torsoX, pose.torsoY, pose.torsoZ);
      vis.head.rotation.set(pose.headX, pose.headY, 0);
      vis.leftArm.rotation.set(pose.leftArmX, 0, pose.leftArmZ);
      vis.rightArm.rotation.set(pose.rightArmX, 0, pose.rightArmZ);
      vis.leftLeg.rotation.x = pose.leftLegX;
      vis.leftKnee.rotation.x = pose.leftKneeX;
      vis.rightLeg.rotation.x = pose.rightLegX;
      vis.rightKnee.rotation.x = pose.rightKneeX;
      vis.phoneProp.visible = pose.activeProp === 'phone';
      vis.drinkProp.visible = pose.activeProp === 'drink';
    };

    // Casual low wooden beach benches (2 on West sand sideline + 2 on Copacabana Calçadão for walkers!)
    const buildWoodenBench = (length: number, hasBackrest: boolean): THREE.Group => {
      const bench = new THREE.Group();
      const metalLegMat = new THREE.MeshStandardMaterial({ color: 0x3b4858, roughness: 0.45, metalness: 0.35 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, length), woodMat);
      seat.position.set(0, 0.43, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;
      bench.add(seat);

      for (const lz of [-length * 0.38, length * 0.38]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.41, 0.08), metalLegMat);
        leg.position.set(0, 0.205, lz);
        leg.castShadow = true;
        bench.add(leg);
      }

      if (hasBackrest) {
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, length), woodMat);
        back.position.set(-0.24, 0.72, 0);
        back.rotation.z = 0.14;
        back.castShadow = true;
        bench.add(back);
        for (const lz of [-length * 0.38, length * 0.38]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), metalLegMat);
          post.position.set(-0.22, 0.62, lz);
          post.rotation.z = 0.14;
          bench.add(post);
        }
      }
      return bench;
    };

    // 2 casual spectator wooden benches along West sand edge (seated fans rise up on big plays!)
    const sandBenchN = buildWoodenBench(3.6, false);
    sandBenchN.position.set(-9.6, 0, -5.0);
    group.add(sandBenchN);
    addContactShadow(group, -9.6, -5.0, 1.0, 4.0, 0.42);

    const sandBenchS = buildWoodenBench(3.6, false);
    sandBenchS.position.set(-9.6, 0, 4.4);
    group.add(sandBenchS);
    addContactShadow(group, -9.6, 4.4, 1.0, 4.0, 0.42);

    // 2 promenade wooden benches along the Calçadão edge (exact match to walker waypoint benchSeatOffset!)
    for (const bz of [-15.5, 15.5]) {
      const promBench = buildWoodenBench(2.4, true);
      promBench.position.set(-12.35, 0.2, bz);
      group.add(promBench);
    }

    // 20 Lively Spectators (mix of seated & standing on both sidelines, split by favoriteTeam A vs B!)
    // Indices 0..11 stay active even on Low quality; 12..15 added on Medium; 16..19 added on High.
    const spectatorSpecs: SpectatorPlacement[] = [
      // Core 12 (visible on Low, Medium, High): balanced West/East, Seated/Standing, Team A & B!
      { id: 0, x: -9.5, y: 0, z: -6.1, baseYaw: Math.PI * 0.44, favoriteTeam: 'B', seated: true, neighborIndex: 1, waveOrder: 0, seed: 11, side: -1 },
      { id: 1, x: -9.5, y: 0, z: -4.9, baseYaw: Math.PI * 0.47, favoriteTeam: 'B', seated: true, neighborIndex: 0, waveOrder: 1, seed: 17, side: -1 },
      { id: 2, x: -8.5, y: 0, z: -2.0, baseYaw: Math.PI * 0.48, favoriteTeam: 'B', seated: false, neighborIndex: 3, waveOrder: 2, seed: 23, side: -1 },
      { id: 3, x: -8.6, y: 0, z: 1.5, baseYaw: Math.PI * 0.52, favoriteTeam: 'A', seated: false, neighborIndex: 2, waveOrder: 3, seed: 29, side: -1 },
      { id: 4, x: -9.5, y: 0, z: 3.3, baseYaw: Math.PI * 0.53, favoriteTeam: 'A', seated: true, neighborIndex: 5, waveOrder: 4, seed: 31, side: -1 },
      { id: 5, x: -9.5, y: 0, z: 4.5, baseYaw: Math.PI * 0.55, favoriteTeam: 'A', seated: true, neighborIndex: 4, waveOrder: 5, seed: 37, side: -1 },
      { id: 6, x: -8.6, y: 0, z: 7.4, baseYaw: Math.PI * 0.6, favoriteTeam: 'A', seated: false, neighborIndex: 5, waveOrder: 6, seed: 43, side: -1 },
      { id: 7, x: 8.5, y: 0, z: -6.2, baseYaw: -Math.PI * 0.44, favoriteTeam: 'B', seated: false, neighborIndex: 8, waveOrder: 1, seed: 47, side: 1 },
      { id: 8, x: 9.4, y: 0, z: -4.8, baseYaw: -Math.PI * 0.47, favoriteTeam: 'B', seated: false, neighborIndex: 7, waveOrder: 2, seed: 53, side: 1 },
      { id: 9, x: 8.6, y: 0, z: 3.1, baseYaw: -Math.PI * 0.54, favoriteTeam: 'A', seated: false, neighborIndex: 10, waveOrder: 4, seed: 59, side: 1 },
      { id: 10, x: 9.5, y: 0, z: 4.4, baseYaw: -Math.PI * 0.56, favoriteTeam: 'A', seated: false, neighborIndex: 9, waveOrder: 5, seed: 61, side: 1 },
      { id: 11, x: 8.8, y: 0, z: 8.1, baseYaw: -Math.PI * 0.62, favoriteTeam: 'A', seated: false, neighborIndex: 10, waveOrder: 6, seed: 67, side: 1 },
      // Medium extra 4 (indices 12..15)
      { id: 12, x: -9.5, y: 0, z: -3.7, baseYaw: Math.PI * 0.49, favoriteTeam: 'B', seated: true, neighborIndex: 1, waveOrder: 1, seed: 71, side: -1 },
      { id: 13, x: -9.5, y: 0, z: 5.7, baseYaw: Math.PI * 0.56, favoriteTeam: 'A', seated: true, neighborIndex: 5, waveOrder: 5, seed: 73, side: -1 },
      { id: 14, x: 8.7, y: 0, z: -2.4, baseYaw: -Math.PI * 0.49, favoriteTeam: 'B', seated: false, neighborIndex: 8, waveOrder: 3, seed: 79, side: 1 },
      { id: 15, x: 9.2, y: 0, z: 6.4, baseYaw: -Math.PI * 0.59, favoriteTeam: 'A', seated: false, neighborIndex: 10, waveOrder: 6, seed: 83, side: 1 },
      // High extra 4 (indices 16..19)
      { id: 16, x: -8.8, y: 0, z: -8.3, baseYaw: Math.PI * 0.39, favoriteTeam: 'B', seated: false, neighborIndex: 0, waveOrder: 0, seed: 89, side: -1 },
      { id: 17, x: -9.4, y: 0, z: -0.4, baseYaw: Math.PI * 0.5, favoriteTeam: 'A', seated: false, neighborIndex: 3, waveOrder: 3, seed: 97, side: -1 },
      { id: 18, x: 9.3, y: 0, z: -7.8, baseYaw: -Math.PI * 0.4, favoriteTeam: 'B', seated: false, neighborIndex: 7, waveOrder: 0, seed: 103, side: 1 },
      { id: 19, x: 8.6, y: 0, z: 1.4, baseYaw: -Math.PI * 0.51, favoriteTeam: 'A', seated: false, neighborIndex: 9, waveOrder: 4, seed: 109, side: 1 },
    ];

    const npcSystem = new NpcCrowdSystem(spectatorSpecs, GAME_CONFIG.npc.walkerCount.high);

    for (const spAgent of npcSystem.spectators) {
      const vis = buildBeachNpc(spAgent.info.seed, spAgent.info.favoriteTeam);
      applyNpcPoseToVisual(vis, spAgent.pose, true);
      spectatorVisuals.push(vis);
    }

    for (const wkAgent of npcSystem.walkers) {
      const vis = buildBeachNpc(wkAgent.seed);
      applyNpcPoseToVisual(vis, wkAgent.pose, true);
      walkerVisuals.push(vis);
    }

    // --- 7. INSTANCED Lush Cartoon Palm Trees (Framing Calçadão + Endless Beach Horizon Along Z!) ---
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x9b6441, roughness: 0.86 });
    const palmBarkRingMat = new THREE.MeshStandardMaterial({ color: 0x724528, roughness: 0.9 });
    const palmLeafMatA = new THREE.MeshStandardMaterial({
      color: 0x2b9a42,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const palmLeafMatB = new THREE.MeshStandardMaterial({
      color: 0x40c057,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const palmCocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.76 });

    const palmPlacements: Array<[number, number, number, number, number]> = [
      // Along the West Calçadão beachfront border (leaves center z ∈ [-13..+13] open for clean promenade views!)
      [-10.6, -48.0, 7.6, 0.35, 0.25],
      [-10.6, -32.0, 7.4, 0.4, -0.2],
      [-10.6, -16.5, 7.2, 0.45, 0.25],
      [-10.6, 16.5, 7.5, 0.42, -0.22],
      [-10.6, 32.0, 7.3, 0.38, 0.25],
      [-10.6, 48.0, 7.7, 0.35, -0.25],
      // Distant beach palms down the endless golden sand (-Z and +Z, outside court X corridor!)
      [10.2, -26.0, 7.1, -0.5, 0.25],
      [-8.5, -39.0, 6.9, 0.4, 0.3],
      [9.4, -44.0, 7.5, -0.45, -0.2],
      [10.4, 24.5, 7.0, -0.48, -0.25],
      [-8.2, 38.5, 7.2, 0.35, -0.25],
      [9.2, 43.0, 6.8, -0.42, 0.2],
    ];

    const dummy = new THREE.Object3D();
    const segsPerTrunk = 6;
    const trunkUnitGeo = new THREE.CylinderGeometry(0.86, 1.0, 1.08, 8);
    const ringUnitGeo = new THREE.TorusGeometry(0.98, 0.09, 5, 10);
    ringUnitGeo.rotateX(Math.PI / 2);
    const cocoUnitGeo = new THREE.SphereGeometry(0.16, 8, 6);

    const trunkInst = new THREE.InstancedMesh(
      trunkUnitGeo,
      palmTrunkMat,
      palmPlacements.length * segsPerTrunk
    );
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    const ringInst = new THREE.InstancedMesh(
      ringUnitGeo,
      palmBarkRingMat,
      palmPlacements.length * (segsPerTrunk - 1)
    );
    const cocoInst = new THREE.InstancedMesh(
      cocoUnitGeo,
      palmCocoMat,
      palmPlacements.length * 4
    );
    cocoInst.castShadow = true;
    group.add(trunkInst, ringInst, cocoInst);

    const frondTemplate = buildArchedPalmFrondGeometry();
    const mergedCrown = buildMergedCrownGeometries(frondTemplate);
    frondTemplate.dispose();

    let tIdx = 0;
    let rIdx = 0;
    let cIdx = 0;

    for (let pi = 0; pi < palmPlacements.length; pi++) {
      const [px, pz, height, leanX, leanZ] = palmPlacements[pi];
      const segH = height / segsPerTrunk;
      let curX = px;
      let curY = 0;
      let curZ = pz;

      addContactShadow(group, px, pz, 2.2, 2.2, 0.44);

      for (let i = 0; i < segsPerTrunk; i++) {
        const t = i / segsPerTrunk;
        const radius = 0.28 - t * 0.13;
        curX += leanX * t * 0.38;
        curZ += leanZ * t * 0.38;

        dummy.position.set(curX, curY + segH * 0.5, curZ);
        dummy.rotation.set(leanZ * 0.15 * (t + 0.28), 0, -leanX * 0.15 * (t + 0.28));
        dummy.scale.set(radius, segH, radius);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(tIdx++, dummy.matrix);

        if (i > 0) {
          dummy.position.set(curX, curY + 0.03, curZ);
          dummy.rotation.set(leanZ * 0.12 * t, 0, -leanX * 0.12 * t);
          dummy.scale.set(radius, radius, radius);
          dummy.updateMatrix();
          ringInst.setMatrixAt(rIdx++, dummy.matrix);
        }
        curY += segH * 0.96;
      }

      for (let ci = 0; ci < 4; ci++) {
        const a = (ci / 4) * Math.PI * 2 + 0.3;
        dummy.position.set(curX + Math.cos(a) * 0.22, curY - 0.12, curZ + Math.sin(a) * 0.22);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.92, 1.12, 0.92);
        dummy.updateMatrix();
        cocoInst.setMatrixAt(cIdx++, dummy.matrix);
      }

      const crown = new THREE.Group();
      crown.position.set(curX, curY + 0.06, curZ);
      crown.rotation.y = pi * 0.65;
      const evenMesh = new THREE.Mesh(mergedCrown.evenGeo, palmLeafMatA);
      evenMesh.castShadow = true;
      const oddMesh = new THREE.Mesh(mergedCrown.oddGeo, palmLeafMatB);
      oddMesh.castShadow = true;
      crown.add(evenMesh, oddMesh);
      group.add(crown);
      palmCrowns.push(crown);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    ringInst.instanceMatrix.needsUpdate = true;
    cocoInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    ringInst.computeBoundingSphere();
    cocoInst.computeBoundingSphere();

    // --- 8. Ocean-Side (+X) & Endless Sand Props (Lifeguard Tower, Surfboards, Kayaks, Shower, Lounges, Kiosks!) ---

    // 8a. Iconic Brazilian Beach Lifeguard Watchtower (Posto de Salva-Vidas) facing the waves!
    const lifeguardTower = buildLifeguardTower(woodMat, disposableTextures);
    lifeguardTower.position.set(12.2, 0, -11.4);
    lifeguardTower.rotation.y = Math.PI * 0.24;
    group.add(lifeguardTower);
    addContactShadow(group, 12.2, -11.4, 3.2, 3.2, 0.5);

    // 8b. Surfboards planted in the sand along the ocean side
    const surf1 = buildSurfboard(0x22b8cf, 0xffe066);
    surf1.position.set(12.1, -0.14, 4.4);
    surf1.rotation.set(0.12, -0.45, 0.15);
    group.add(surf1);

    const surf2 = buildSurfboard(0xff6b6b, 0xffffff);
    surf2.position.set(12.6, -0.16, 5.1);
    surf2.rotation.set(-0.08, -0.82, -0.14);
    group.add(surf2);
    lowHiddenProps.push(surf2);

    const surf3 = buildSurfboard(0xfcc419, 0x1864ab);
    surf3.position.set(11.6, -0.14, -13.6);
    surf3.rotation.set(0.1, -0.55, 0.12);
    group.add(surf3);
    lowHiddenProps.push(surf3);

    // 8c. Colorful coastal kayak + paddle resting near the shoreline
    const kayak = buildBeachKayak(0xf76707, 0xffe066, woodMat);
    kayak.position.set(13.2, 0.0, 11.4);
    kayak.rotation.y = -0.52;
    group.add(kayak);
    addContactShadow(group, 13.2, 11.4, 1.3, 3.2, 0.42);

    const kayak2 = buildBeachKayak(0x15aabf, 0xffffff, woodMat);
    kayak2.position.set(12.6, 0.0, -21.2);
    kayak2.rotation.y = 0.65;
    group.add(kayak2);
    lowHiddenProps.push(kayak2);

    // 8d. Freshwater Beach Shower Post (Ducha de Praia)
    const shower = buildBeachShower(woodMat);
    shower.position.set(10.6, 0, -18.8);
    shower.rotation.y = -Math.PI * 0.5;
    group.add(shower);
    lowHiddenProps.push(shower);

    // 8e. Ocean-Side & Endless-Sand Umbrellas, Loungers, Beach Towels & Coolers!
    const towelGeo = new THREE.BoxGeometry(1.02, 0.014, 1.85);
    disposableGeometries.push(towelGeo);
    const addBeachTowel = (x: number, z: number, rotY: number, hex: number) => {
      const towel = new THREE.Mesh(
        towelGeo,
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.84 })
      );
      towel.position.set(x, 0.009, z);
      towel.rotation.y = rotY;
      towel.receiveShadow = true;
      group.add(towel);
      lowHiddenProps.push(towel);
    };

    const umbOcean1 = buildUmbrella('#ff6b6b', '#ffffff', woodMat, disposableTextures);
    umbOcean1.position.set(10.5, 0, 6.8);
    umbOcean1.rotation.z = 0.06;
    group.add(umbOcean1);
    addContactShadow(group, 10.5, 6.8, 3.2, 3.2, 0.44);

    const chair1 = buildBeachChair(0x22b8cf, woodMat);
    chair1.position.set(11.1, 0, 5.4);
    chair1.rotation.y = Math.PI * 0.42; // Facing the ocean waves!
    group.add(chair1);
    lowHiddenProps.push(chair1);
    addBeachTowel(10.8, 7.9, 0.2, 0x20c997);

    const umbOcean2 = buildUmbrella('#22b8cf', '#ffd43b', woodMat, disposableTextures);
    umbOcean2.position.set(10.6, 0, -4.6);
    umbOcean2.rotation.z = -0.05;
    group.add(umbOcean2);
    addContactShadow(group, 10.6, -4.6, 3.2, 3.2, 0.44);

    const chair2 = buildBeachChair(0xff922b, woodMat);
    chair2.position.set(11.3, 0, -6.0);
    chair2.rotation.y = Math.PI * 0.56; // Facing the ocean waves!
    group.add(chair2);
    lowHiddenProps.push(chair2);
    addBeachTowel(10.9, -3.4, -0.18, 0xffd43b);

    // Distant umbrellas down the endless golden sand (-Z and +Z) so straight-ahead view feels vibrant!
    const distantUmbs: Array<[number, number, string, string]> = [
      [-6.8, -22.5, '#ffd43b', '#ff922b'],
      [7.2, -29.0, '#339af0', '#ffffff'],
      [-3.5, -36.5, '#20c997', '#fff9db'],
      [5.8, 22.8, '#f06595', '#ffffff'],
      [-6.5, 29.5, '#22b8cf', '#ffd43b'],
      [3.2, 37.5, '#ff6b6b', '#fff9db'],
    ];
    for (let i = 0; i < distantUmbs.length; i++) {
      const [ux, uz, cA, cB] = distantUmbs[i];
      const u = buildUmbrella(cA, cB, woodMat, disposableTextures);
      u.position.set(ux, 0, uz);
      u.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.05;
      group.add(u);
      const uShadow = addContactShadow(group, ux, uz, 3.0, 3.0, 0.38);
      if (i >= 4) lowHiddenProps.push(u, uShadow);
    }

    // Classic red/white beach cooler beside the right-side umbrella
    const cooler = new THREE.Group();
    const coolerBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.44, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.45 })
    );
    coolerBody.position.y = 0.22;
    coolerBody.castShadow = true;
    const coolerLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.1, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 })
    );
    coolerLid.position.y = 0.46;
    cooler.add(coolerBody, coolerLid);
    cooler.position.set(9.8, 0, 7.6);
    cooler.rotation.y = 0.35;
    group.add(cooler);
    lowHiddenProps.push(cooler);

    // Two colorful beachfront kiosks (Quiosques) tucked cleanly alongside the West Calçadão!
    const kioskAwningTex = createStripeTexture('#ff6b6b', '#fff9db', 5);
    disposableTextures.push(kioskAwningTex);
    const kioskN = buildBeachKiosk(woodMat, kioskAwningTex);
    kioskN.position.set(-10.1, 0, -23.5);
    kioskN.rotation.y = Math.PI * 0.5; // Facing +X toward the beach!
    group.add(kioskN);
    addContactShadow(group, -10.1, -23.5, 3.2, 4.6, 0.46);

    const kioskS = buildBeachKiosk(woodMat, kioskAwningTex);
    kioskS.position.set(-10.1, 0, 24.5);
    kioskS.rotation.y = Math.PI * 0.5;
    group.add(kioskS);
    addContactShadow(group, -10.1, 24.5, 3.2, 4.6, 0.46);

    // --- 9. West (-X) Urban Beachfront Orla: Calçadão + Walkers, Ciclovia, Avenida Beira-Mar, Cars, Skyline & Morros ---
    // Built in canonical local coordinates then rotated -90° around Y so it runs PARALLEL to the beach along Z!
    // Mapping: World X = 11.4 - localZ, World Z = localX!
    const urbanGroup = new THREE.Group();
    urbanGroup.position.set(11.4, 0, 0);
    urbanGroup.rotation.y = -Math.PI / 2;

    // 9a. Raised light limestone seawall curb separating golden sand from the Calçadão (world X = -11.4)
    const seawallMat = new THREE.MeshStandardMaterial({
      color: 0xebe4d5,
      roughness: 0.82,
      emissive: 0xfff8eb,
      emissiveIntensity: 0.08,
    });
    const seawallCapMat = new THREE.MeshStandardMaterial({
      color: 0xf8f9fa,
      roughness: 0.72,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
    });
    const seawallGeo = new THREE.BoxGeometry(430, 0.36, 0.46);
    const seawallCapGeo = new THREE.BoxGeometry(430, 0.06, 0.54);
    disposableGeometries.push(seawallGeo, seawallCapGeo);

    const seawall = new THREE.Mesh(seawallGeo, seawallMat);
    seawall.position.set(0, 0.16, 22.8);
    seawall.receiveShadow = true;
    urbanGroup.add(seawall);

    const seawallCap = new THREE.Mesh(seawallCapGeo, seawallCapMat);
    seawallCap.position.set(0, 0.35, 22.8);
    urbanGroup.add(seawallCap);

    // 9b. Copacabana Wavy Portuguese-Stone Calçadão (world X = -11.6..-17.0, top y = +0.20)
    const calcadaoTex = createCalcadaoTexture();
    calcadaoTex.repeat.set(50, 1.5);
    disposableTextures.push(calcadaoTex);
    const calcadaoMat = new THREE.MeshStandardMaterial({
      map: calcadaoTex,
      roughness: 0.84,
      emissive: 0xfff9ed,
      emissiveIntensity: 0.07,
    });
    const calcadaoGeo = new THREE.BoxGeometry(430, 0.24, 5.4);
    disposableGeometries.push(calcadaoGeo);
    const calcadao = new THREE.Mesh(calcadaoGeo, calcadaoMat);
    calcadao.position.set(0, 0.08, 25.7);
    calcadao.receiveShadow = true;
    urbanGroup.add(calcadao);

    // 9c. Vibrant Red Beach Ciclovia (Bike Path) with crisp white center divider
    const cicloviaMat = new THREE.MeshStandardMaterial({
      color: 0xd6453a,
      roughness: 0.78,
      emissive: 0x45120e,
      emissiveIntensity: 0.14,
    });
    const cicloviaGeo = new THREE.BoxGeometry(430, 0.25, 2.0);
    const bikeStripeGeo = new THREE.BoxGeometry(430, 0.014, 0.09);
    disposableGeometries.push(cicloviaGeo, bikeStripeGeo);

    const ciclovia = new THREE.Mesh(cicloviaGeo, cicloviaMat);
    ciclovia.position.set(0, 0.09, 29.42);
    ciclovia.receiveShadow = true;
    urbanGroup.add(ciclovia);

    const bikeStripe = new THREE.Mesh(bikeStripeGeo, seawallCapMat);
    bikeStripe.position.set(0, 0.224, 29.42);
    urbanGroup.add(bikeStripe);

    // 9d. 2-Lane Avenida Beira-Mar Asphalt + Instanced Zebra Crosswalks
    const roadTex = createBeachRoadTexture();
    roadTex.repeat.set(32, 1);
    disposableTextures.push(roadTex);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.86,
      emissive: 0x1e242d,
      emissiveIntensity: 0.14,
    });
    const roadGeo = new THREE.PlaneGeometry(430, 9.6);
    disposableGeometries.push(roadGeo);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0.05, 35.2);
    roadMesh.receiveShadow = true;
    urbanGroup.add(roadMesh);

    const crosswalkGeo = new THREE.BoxGeometry(2.6, 0.014, 0.62);
    disposableGeometries.push(crosswalkGeo);
    const crosswalkCenters = [-15.5, 15.5];
    const stripesPerCrosswalk = 6;
    const crosswalkInst = new THREE.InstancedMesh(
      crosswalkGeo,
      seawallCapMat,
      crosswalkCenters.length * stripesPerCrosswalk
    );
    let cwIdx = 0;
    for (const cx of crosswalkCenters) {
      for (let s = 0; s < stripesPerCrosswalk; s++) {
        dummy.position.set(cx, 0.058, 31.4 + s * 1.52);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crosswalkInst.setMatrixAt(cwIdx++, dummy.matrix);
      }
    }
    crosswalkInst.instanceMatrix.needsUpdate = true;
    crosswalkInst.computeBoundingSphere();
    urbanGroup.add(crosswalkInst);

    // 9e. Far Sidewalk & Continuous Urban Ground Slab
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xdce2e9,
      roughness: 0.85,
      emissive: 0xf1f5f9,
      emissiveIntensity: 0.08,
    });
    const farSidewalkGeo = new THREE.BoxGeometry(430, 0.24, 4.2);
    const urbanGroundGeo = new THREE.PlaneGeometry(430, 128);
    disposableGeometries.push(farSidewalkGeo, urbanGroundGeo);

    const farSidewalk = new THREE.Mesh(farSidewalkGeo, sidewalkMat);
    farSidewalk.position.set(0, 0.08, 42.1);
    urbanGroup.add(farSidewalk);

    const urbanGround = new THREE.Mesh(
      urbanGroundGeo,
      new THREE.MeshStandardMaterial({ color: 0xaab4bf, roughness: 0.92 })
    );
    urbanGround.rotation.x = -Math.PI / 2;
    urbanGround.position.set(0, 0.02, 106);
    urbanGroup.add(urbanGround);

    // 9f. 19 Coastal Promenade Streetlights via 3 InstancedMeshes
    const lampPoleMat = new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      roughness: 0.42,
      metalness: 0.35,
    });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff3bf });
    const lampPoleGeo = new THREE.CylinderGeometry(0.085, 0.12, 5.4, 7);
    const lampArmGeo = new THREE.BoxGeometry(0.11, 0.1, 1.55);
    const lampHeadGeo = new THREE.SphereGeometry(0.24, 8, 6);
    disposableGeometries.push(lampPoleGeo, lampArmGeo, lampHeadGeo);

    const lampXs: number[] = [];
    for (let lx = -108; lx <= 108; lx += 12) lampXs.push(lx);

    const lampPolesInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampXs.length);
    const lampArmsInst = new THREE.InstancedMesh(lampArmGeo, lampPoleMat, lampXs.length);
    const lampHeadsInst = new THREE.InstancedMesh(lampHeadGeo, lampGlowMat, lampXs.length);

    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      dummy.position.set(lx, 2.88, 28.15);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPolesInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 5.56, 28.88);
      dummy.rotation.set(-0.08, 0, 0);
      dummy.updateMatrix();
      lampArmsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 5.52, 29.62);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.0, 0.65, 1.3);
      dummy.updateMatrix();
      lampHeadsInst.setMatrixAt(i, dummy.matrix);
    }
    lampPolesInst.instanceMatrix.needsUpdate = true;
    lampArmsInst.instanceMatrix.needsUpdate = true;
    lampHeadsInst.instanceMatrix.needsUpdate = true;
    lampPolesInst.computeBoundingSphere();
    lampArmsInst.computeBoundingSphere();
    lampHeadsInst.computeBoundingSphere();
    urbanGroup.add(lampPolesInst, lampArmsInst, lampHeadsInst);

    // 9g. Cute Low-Poly Cartoon Cars cruising along Avenida Beira-Mar
    const carGeoms = {
      chassis: new THREE.BoxGeometry(3.45, 0.56, 1.66),
      cabin: new THREE.BoxGeometry(1.82, 0.54, 1.44),
      glass: new THREE.BoxGeometry(1.88, 0.34, 1.48),
      axle: new THREE.CylinderGeometry(0.32, 0.32, 1.76, 10),
      lightBar: new THREE.BoxGeometry(0.08, 0.15, 1.2),
    };
    carGeoms.axle.rotateX(Math.PI / 2);
    disposableGeometries.push(
      carGeoms.chassis,
      carGeoms.cabin,
      carGeoms.glass,
      carGeoms.axle,
      carGeoms.lightBar
    );

    const carMats = {
      tire: new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.85 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x99e9f2,
        roughness: 0.2,
        metalness: 0.25,
        emissive: 0x66d9e8,
        emissiveIntensity: 0.18,
      }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfff9db }),
      taillight: new THREE.MeshBasicMaterial({ color: 0xff5252 }),
    };

    const carSpecs: Array<{ hex: number; x: number; z: number; dir: 1 | -1; speed: number; lowVisible: boolean }> = [
      { hex: 0x22b8cf, x: -34, z: 32.8, dir: 1, speed: 6.4, lowVisible: true },
      { hex: 0xfcc419, x: 42, z: 32.8, dir: 1, speed: 5.8, lowVisible: false },
      { hex: 0xff6b6b, x: 26, z: 37.6, dir: -1, speed: 7.2, lowVisible: true },
      { hex: 0xf8f9fa, x: -58, z: 37.6, dir: -1, speed: 6.1, lowVisible: false },
    ];
    for (const spec of carSpecs) {
      const car = buildCartoonCar(spec.hex, carGeoms, carMats);
      car.position.set(spec.x, 0.05, spec.z);
      car.rotation.y = spec.dir === 1 ? 0 : Math.PI;
      urbanGroup.add(car);
      cars.push({ mesh: car, speed: spec.speed, dir: spec.dir });
      if (!spec.lowVisible) lowHiddenProps.push(car);
    }

    // 9h. Beachfront City Skyline (30 varied towers across 2 depth rows — ONLY 7 draw calls total!)
    const facadeConfigs: Array<[string, string, string, number, number]> = [
      ['#faf6ee', '#e3dac8', '#228be6', 4, 8],
      ['#f6cbb4', '#dda185', '#1c7ed6', 4, 7],
      ['#d6eef8', '#add5e8', '#1864ab', 5, 9],
      ['#f7e2b5', '#dfc188', '#1098ad', 4, 8],
    ];
    const facadeMats = facadeConfigs.map(([wall, trim, win, cols, floors]) => {
      const tex = createBuildingFacadeTexture(wall, trim, win, cols, floors);
      disposableTextures.push(tex);
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.72,
        emissive: 0xfff8ec,
        emissiveIntensity: 0.16,
      });
    });

    interface BuildingSpec {
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      palette: number;
      isFront: boolean;
    }

    const buildings: BuildingSpec[] = [];
    const frontHeights = [16, 23, 14, 28, 19, 25, 17, 30, 21, 27, 15, 24, 29, 18, 22, 26, 16];
    let curBx = -114;
    for (let i = 0; i < frontHeights.length; i++) {
      const w = 9.4 + ((i * 5) % 4) * 0.95;
      const d = 8.8 + ((i * 3) % 3) * 0.9;
      const h = frontHeights[i];
      const zStagger = 49.5 + ((i * 7) % 3) * 1.1;
      buildings.push({
        x: curBx + w * 0.5,
        z: zStagger,
        w,
        h,
        d,
        palette: i % facadeMats.length,
        isFront: true,
      });
      curBx += w + 2.2 + ((i * 2) % 3) * 0.65;
    }

    const backHeights = [29, 36, 26, 40, 32, 38, 28, 42, 34, 37, 27, 35, 30];
    let backBx = -121;
    for (let i = 0; i < backHeights.length; i++) {
      const w = 10.8 + ((i * 3) % 4) * 1.05;
      const d = 9.8 + (i % 3) * 1.0;
      const h = backHeights[i];
      const zStagger = 67.5 + ((i * 5) % 4) * 2.4;
      buildings.push({
        x: backBx + w * 0.5,
        z: zStagger,
        w,
        h,
        d,
        palette: (i + 2) % facadeMats.length,
        isFront: false,
      });
      backBx += w + 5.6 + (i % 3) * 1.1;
    }

    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    disposableGeometries.push(unitBoxGeo);

    const byPalette: BuildingSpec[][] = facadeMats.map(() => []);
    for (const b of buildings) byPalette[b.palette].push(b);

    for (let p = 0; p < facadeMats.length; p++) {
      const list = byPalette[p];
      if (list.length === 0) continue;
      const inst = new THREE.InstancedMesh(unitBoxGeo, facadeMats[p], list.length);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        dummy.position.set(b.x, b.h * 0.5 + 0.18, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      urbanGroup.add(inst);
    }

    const roofCapMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.78,
      emissive: 0xffffff,
      emissiveIntensity: 0.14,
    });
    const penthouseMat = new THREE.MeshStandardMaterial({
      color: 0xd0dce8,
      roughness: 0.72,
      emissive: 0xe7f5ff,
      emissiveIntensity: 0.1,
    });
    const parapetInst = new THREE.InstancedMesh(unitBoxGeo, roofCapMat, buildings.length);
    const penthouseInst = new THREE.InstancedMesh(unitBoxGeo, penthouseMat, buildings.length);

    const frontBuildings = buildings.filter((b) => b.isFront);
    const awningMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      emissive: 0x302618,
      emissiveIntensity: 0.14,
    });
    const awningInst = new THREE.InstancedMesh(unitBoxGeo, awningMat, frontBuildings.length);
    const awningPalette = [
      new THREE.Color(0xff6b6b),
      new THREE.Color(0x22b8cf),
      new THREE.Color(0xfcc419),
      new THREE.Color(0x20c997),
      new THREE.Color(0x339af0),
    ];

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      dummy.position.set(b.x, b.h + 0.45, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w + 0.42, 0.65, b.d + 0.42);
      dummy.updateMatrix();
      parapetInst.setMatrixAt(i, dummy.matrix);

      const phW = b.w * (0.34 + (i % 3) * 0.08);
      const phH = 1.8 + (i % 4) * 0.85;
      const phD = b.d * 0.42;
      const phOffX = ((i % 3) - 1) * b.w * 0.14;
      dummy.position.set(b.x + phOffX, b.h + 0.75 + phH * 0.5, b.z);
      dummy.scale.set(phW, phH, phD);
      dummy.updateMatrix();
      penthouseInst.setMatrixAt(i, dummy.matrix);
    }
    parapetInst.instanceMatrix.needsUpdate = true;
    penthouseInst.instanceMatrix.needsUpdate = true;
    parapetInst.computeBoundingSphere();
    penthouseInst.computeBoundingSphere();
    urbanGroup.add(parapetInst, penthouseInst);

    for (let i = 0; i < frontBuildings.length; i++) {
      const b = frontBuildings[i];
      dummy.position.set(b.x, 3.15, b.z - b.d * 0.5 - 0.65);
      dummy.rotation.set(-0.24, 0, 0);
      dummy.scale.set(b.w * 0.82, 0.2, 1.45);
      dummy.updateMatrix();
      awningInst.setMatrixAt(i, dummy.matrix);
      awningInst.setColorAt(i, awningPalette[i % awningPalette.length]);
    }
    awningInst.instanceMatrix.needsUpdate = true;
    if (awningInst.instanceColor) awningInst.instanceColor.needsUpdate = true;
    awningInst.computeBoundingSphere();
    urbanGroup.add(awningInst);

    // 9i. Lush Green Rio-Style Coastal Hills (Morros) rising behind the skyline
    const hillDomeGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    disposableGeometries.push(hillDomeGeo);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      emissive: 0x1b4332,
      emissiveIntensity: 0.18,
    });
    const hillSpecs: Array<[number, number, number, number, number]> = [
      [-104, 118, 48, 42, 0x2f9e44],
      [-48, 124, 54, 56, 0x2b8a3e],
      [6, 130, 58, 48, 0x37b24d],
      [60, 122, 52, 58, 0x2b8a3e],
      [112, 116, 46, 44, 0x40c057],
    ];
    const hillsInst = new THREE.InstancedMesh(hillDomeGeo, hillMat, hillSpecs.length);
    const hillCol = new THREE.Color();
    for (let i = 0; i < hillSpecs.length; i++) {
      const [hx, hz, hr, hh, hHex] = hillSpecs[i];
      dummy.position.set(hx, -1.5, hz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(hr, hh, hr * 0.72);
      dummy.updateMatrix();
      hillsInst.setMatrixAt(i, dummy.matrix);
      hillCol.setHex(hHex);
      hillsInst.setColorAt(i, hillCol);
    }
    hillsInst.instanceMatrix.needsUpdate = true;
    if (hillsInst.instanceColor) hillsInst.instanceColor.needsUpdate = true;
    hillsInst.computeBoundingSphere();
    urbanGroup.add(hillsInst);

    group.add(urbanGroup);
    scene.add(group);

    // Net ripple & quality state
    let netRippleAmp = 0;
    let netRippleHitX = 0;
    let netRippleTime = 0;
    let isLowQuality = true;
    let ambientFrameCounter = 0;

    const applyMapQuality = (quality: GraphicsQuality) => {
      isLowQuality = quality === 'low';
      oceanMat.uniforms.uLowQuality.value = isLowQuality ? 1.0 : 0.0;

      for (const entry of sandBumpMaterials) {
        entry.mat.bumpMap = isLowQuality ? null : sandTex.bumpMap;
        entry.mat.bumpScale = isLowQuality ? 0 : entry.bumpScale;
        entry.mat.needsUpdate = true;
      }

      for (const obj of lowHiddenProps) {
        obj.visible = !isLowQuality;
      }

      for (let i = 0; i < clouds.length; i++) {
        clouds[i].mesh.visible = !isLowQuality || i % 2 === 0;
      }

      npcSystem.applyQuality(quality);
      for (let i = 0; i < npcSystem.spectators.length; i++) {
        const active = npcSystem.spectators[i].active;
        spectatorVisuals[i].root.visible = active;
        spectatorVisuals[i].shadow.visible = active;
      }
      for (let i = 0; i < npcSystem.walkers.length; i++) {
        const active = npcSystem.walkers[i].active;
        walkerVisuals[i].root.visible = active;
        walkerVisuals[i].shadow.visible = active;
      }
    };

    const defaultNpcFrame: NpcFrameInput = {
      timeSec: 0,
      ballPos: { x: 0, y: 1.8, z: 0 },
      ballInPlay: false,
      playerPositions: [],
      cameraPos: { x: 0, y: 6.4, z: 15 },
      cameraForward: { x: 0, y: -0.25, z: -0.96 },
    };

    applyMapQuality('low');

    return {
      group,
      setQuality: applyMapQuality,
      attachEventBus(bus: MatchEventBus): void {
        npcSystem.attachToBus(bus);
      },
      triggerNetRipple(hitX: number, intensity = 1.0): void {
        netRippleHitX = Math.max(-court.halfWidth, Math.min(court.halfWidth, hitX));
        netRippleAmp = Math.min(0.28, Math.max(netRippleAmp, 0.14 * intensity));
        netRippleTime = 0;
      },
      update(timeSec: number, _crowdExcitement: number, npcFrame?: NpcFrameInput, dt = 0.016): void {
        oceanMat.uniforms.uTime.value = timeSec;

        if (netRippleAmp > 0.002) {
          netRippleTime += 0.016;
          netRippleAmp *= 0.92;
          const halfSpan = netSpan * 0.5;
          for (let i = 0; i < netPosAttr.count; i++) {
            const vx = netPosAttr.getX(i);
            const vy = netPosAttr.getY(i);
            const edgePin = Math.max(0, 1 - Math.abs(vx) / Math.max(0.1, halfSpan));
            const vPin = Math.max(0.15, 1 - Math.abs(vy) / Math.max(0.1, netMeshHeight * 0.55));
            const dist = Math.abs(vx - netRippleHitX);
            const env = Math.exp(-dist * 0.45) * edgePin * vPin;
            const wave = Math.sin(netRippleTime * 28 - dist * 2.4) * netRippleAmp * env;
            netPosAttr.setZ(i, netBaseZ[i] + wave);
          }
          netPosAttr.needsUpdate = true;
          topTape.position.z = Math.sin(netRippleTime * 28) * netRippleAmp * 0.25;
        } else if (Math.abs(topTape.position.z) > 0.0005) {
          topTape.position.z = 0;
          for (let i = 0; i < netPosAttr.count; i++) netPosAttr.setZ(i, netBaseZ[i]);
          netPosAttr.needsUpdate = true;
        }

        // Smoothly glide beachfront avenue cars every frame
        for (const car of cars) {
          if (!car.mesh.visible) continue;
          car.mesh.position.x += car.speed * car.dir * 0.016;
          if (car.dir === 1 && car.mesh.position.x > 118) {
            car.mesh.position.x = -118;
          } else if (car.dir === -1 && car.mesh.position.x < -118) {
            car.mesh.position.x = 118;
          }
        }

        // Step living waypoint Walkers + event-reactive Spectators with 3-tier camera LOD!
        const frame = npcFrame ?? defaultNpcFrame;
        frame.timeSec = timeSec;
        npcSystem.update(dt, frame);

        for (let i = 0; i < npcSystem.walkers.length; i++) {
          const wk = npcSystem.walkers[i];
          if (!wk.active) continue;
          applyNpcPoseToVisual(walkerVisuals[i], wk.pose, true);
        }
        for (let i = 0; i < npcSystem.spectators.length; i++) {
          const sp = npcSystem.spectators[i];
          if (!sp.active) continue;
          applyNpcPoseToVisual(spectatorVisuals[i], sp.pose, true);
        }

        ambientFrameCounter++;
        if (isLowQuality && ambientFrameCounter % 2 !== 0) {
          return;
        }
        const driftStep = isLowQuality ? 0.032 : 0.016;

        for (let i = 0; i < palmCrowns.length; i++) {
          palmCrowns[i].rotation.z = Math.sin(timeSec * 1.35 + i) * 0.052;
          palmCrowns[i].rotation.x = Math.cos(timeSec * 1.05 + i * 0.7) * 0.032;
        }

        for (const c of clouds) {
          if (!c.mesh.visible) continue;
          c.mesh.position.z += c.speed * driftStep;
          c.mesh.position.y = c.baseY + Math.sin(timeSec * 0.4 + c.phase) * 0.35;
          if (c.mesh.position.z > 98) c.mesh.position.z = -98;
        }

        for (const fp of floatingProps) {
          if (!fp.mesh.visible) continue;
          fp.mesh.position.y = fp.baseY + Math.sin(timeSec * 1.7 + fp.phase) * 0.1;
          fp.mesh.rotation.z = Math.sin(timeSec * 1.4 + fp.phase) * 0.055;
          fp.mesh.rotation.x = Math.cos(timeSec * 1.2 + fp.phase) * 0.035;
          if (fp.driftZ) {
            fp.mesh.position.z += fp.driftZ * driftStep;
            if (fp.mesh.position.z > 54) fp.mesh.position.z = -54;
            else if (fp.mesh.position.z < -54) fp.mesh.position.z = 54;
          }
        }
      },
      dispose(): void {
        npcSystem.dispose();
        scene.remove(group);
        for (const t of disposableTextures) t.dispose();
        for (const g of disposableGeometries) g.dispose();
        oceanMat.dispose();
        mergedCrown.evenGeo.dispose();
        mergedCrown.oddGeo.dispose();
        trunkUnitGeo.dispose();
        ringUnitGeo.dispose();
        cocoUnitGeo.dispose();
        cloudGeoA.dispose();
        cloudGeoB.dispose();
      },
    };
  },
};
