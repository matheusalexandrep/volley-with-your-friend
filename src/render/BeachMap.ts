import * as THREE from 'three';
import { GAME_CONFIG } from '../game/config';
import type { GraphicsQuality } from '../game/types';
import {
  createAntennaTexture,
  createBeachSandTextures,
  createCartoonSkyTexture,
  createStripeTexture,
  createVolleyNetTexture,
  createWoodPlankTexture,
} from './BeachTextures';

export interface MapDefinition {
  id: string;
  name: string;
  build(scene: THREE.Scene): MapInstance;
}

export interface MapInstance {
  group: THREE.Group;
  update(timeSec: number, crowdExcitement: number): void;
  triggerNetRipple?(hitX: number, intensity?: number): void;
  setQuality?(quality: GraphicsQuality): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Cartoon 3D Water Shader (animated swells, depth gradient, shore foam, sun glint)
// ---------------------------------------------------------------------------

function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLowQuality: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.69).normalize() },
      uShallowColor: { value: new THREE.Color('#38e2dc') },
      uMidColor: { value: new THREE.Color('#139cd9') },
      uDeepColor: { value: new THREE.Color('#0c5aa6') },
      uFoamColor: { value: new THREE.Color('#f4feff') },
      uHorizonColor: { value: new THREE.Color('#b8f0fb') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uLowQuality;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // uv.y = 0 at far horizon, uv.y = 1 at beach shoreline (PlaneGeometry rotated -PI/2 around X)
        float shoreMask = smoothstep(1.0, 0.84, uv.y);
        float w1 = sin(pos.x * 0.17 + uTime * 1.45) * 0.14;
        float h = w1 * shoreMask;
        if (uLowQuality < 0.5) {
          float w2 = cos(pos.y * 0.24 - uTime * 1.85 + pos.x * 0.08) * 0.11;
          float w3 = sin((pos.x - pos.y) * 0.36 + uTime * 2.2) * 0.045;
          h = (w1 + w2 + w3) * shoreMask;
        }
        pos.z += h;
        vWaveH = h;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLowQuality;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uHorizonColor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        // Distance from shoreline: 0 at beach edge (vUv.y = 1), 1 at far horizon (vUv.y = 0)
        float distShore = 1.0 - vUv.y;

        // Multi-band cartoon depth gradient
        vec3 col = mix(uShallowColor, uMidColor, smoothstep(0.02, 0.24, distShore));
        col = mix(col, uDeepColor, smoothstep(0.24, 0.72, distShore));

        // Fast cartoon path for Low graphics: keeps depth gradient, animated shore foam & horizon blend
        if (uLowQuality > 0.5) {
          float lap = 0.02 + sin(uTime * 1.4 + vWorldPos.x * 0.07) * 0.011;
          float foamEdge = 1.0 - smoothstep(lap - 0.012, lap + 0.012, distShore);
          col = mix(col, uFoamColor, foamEdge * 0.85);
          col = mix(col, uHorizonColor, smoothstep(0.68, 1.0, distShore) * 0.78);
          float alpha = smoothstep(0.0, 0.014, distShore);
          gl_FragColor = vec4(col, alpha);
          return;
        }

        // Subtle stylized caustic / water shimmer cells (cartoon feel, not noisy)
        float p1 = sin(vWorldPos.x * 0.55 + uTime * 1.15) * cos(vWorldPos.z * 0.52 - uTime * 0.95);
        float p2 = sin(vWorldPos.x * 0.92 - uTime * 1.35 + vWorldPos.z * 0.45);
        float shimmer = smoothstep(0.58, 0.94, p1 * 0.6 + p2 * 0.45);
        col += vec3(0.14, 0.22, 0.24) * shimmer * (1.0 - distShore * 0.55);

        // Soft cartoon wave normal for sun reflection & specular highlights
        float nx = cos(vWorldPos.x * 0.32 + uTime * 1.4) * 0.14 + cos(vWorldPos.x * 0.7 - uTime * 1.8) * 0.05;
        float nz = sin(vWorldPos.z * 0.36 - uTime * 1.6) * 0.14 + sin(vWorldPos.z * 0.75 + uTime * 1.5) * 0.05;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0);
        float softSpec = smoothstep(0.18, 0.62, spec);
        col = mix(col, vec3(1.0, 0.98, 0.88), softSpec * 0.52);

        // Crisp stylized wave-crest foam lines
        float crest = smoothstep(0.15, 0.24, vWaveH) * (1.0 - smoothstep(0.55, 0.9, distShore));
        col = mix(col, uFoamColor, crest * 0.35);

        // Dual animated shoreline surf foam waves lapping gently on the beach
        float curve = sin(vWorldPos.x * 0.11 + uTime * 0.55) * 0.012 + cos(vWorldPos.x * 0.26 - uTime * 0.8) * 0.006;
        float lap1 = 0.018 + sin(uTime * 1.55 + vWorldPos.x * 0.06) * 0.011 + curve;
        float foamEdge1 = 1.0 - smoothstep(lap1 - 0.012, lap1 + 0.012, distShore);

        float lap2 = 0.055 + sin(uTime * 1.55 - 1.4 + vWorldPos.x * 0.08) * 0.012 + curve;
        float foamLine2 = smoothstep(lap2 - 0.009, lap2, distShore) * (1.0 - smoothstep(lap2, lap2 + 0.012, distShore));

        float foamMask = clamp(foamEdge1 * 0.9 + foamLine2 * 0.58, 0.0, 1.0);
        col = mix(col, uFoamColor, foamMask);

        // Soft horizon atmospheric blend into sky mist
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col = mix(col, uHorizonColor, clamp(smoothstep(0.68, 1.0, distShore) * 0.78 + fresnel * 0.16, 0.0, 0.85));

        // Soft alpha feather right at the sand edge so water meets wet sand smoothly
        float alpha = smoothstep(0.0, 0.014, distShore);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

// ---------------------------------------------------------------------------
// Cartoon 3D Props & Nature Builders
// ---------------------------------------------------------------------------

function buildPalmTree(
  height: number,
  leanX: number,
  leanZ: number,
  trunkMat: THREE.Material,
  barkRingMat: THREE.Material,
  leafMatA: THREE.Material,
  leafMatB: THREE.Material,
  cocoMat: THREE.Material
): THREE.Group {
  const tree = new THREE.Group();
  const segments = 7;
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  const segH = height / segments;

  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const rBottom = 0.28 - t * 0.13;
    const rTop = 0.24 - t * 0.12;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, segH * 1.08, 9), trunkMat);
    curX += leanX * t * 0.34;
    curZ += leanZ * t * 0.34;
    seg.position.set(curX, curY + segH * 0.5, curZ);
    seg.rotation.z = -leanX * 0.14 * (t + 0.28);
    seg.rotation.x = leanZ * 0.14 * (t + 0.28);
    seg.castShadow = true;
    seg.receiveShadow = true;
    tree.add(seg);

    // Subtle cartoon bark collar ring between trunk segments
    if (i > 0) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rBottom * 0.96, 0.025, 6, 12), barkRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(curX, curY + 0.03, curZ);
      tree.add(ring);
    }
    curY += segH * 0.96;
  }

  // Cluster of smooth rounded coconuts
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cocoMat);
    coco.scale.set(0.92, 1.12, 0.92);
    coco.position.set(curX + Math.cos(a) * 0.22, curY - 0.12, curZ + Math.sin(a) * 0.22);
    coco.castShadow = true;
    tree.add(coco);
  }

  // Lush arched cartoon palm fronds (two-tone tropical greens)
  const crown = new THREE.Group();
  crown.position.set(curX, curY + 0.06, curZ);
  crown.name = 'crown';

  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.12;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = angle;
    const mat = i % 2 === 0 ? leafMatA : leafMatB;

    // 3 gracefully drooping segments forming a lush tropical arc
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.1, 4, 8), mat);
    seg1.scale.set(1.0, 1.0, 0.18);
    seg1.rotation.z = -Math.PI * 0.32;
    seg1.position.set(0.75, 0.38, 0);
    seg1.castShadow = true;
    frondPivot.add(seg1);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.15, 4, 8), mat);
    seg2.scale.set(1.0, 1.0, 0.16);
    seg2.rotation.z = -Math.PI * 0.54;
    seg2.position.set(1.78, 0.34, 0);
    seg2.castShadow = true;
    frondPivot.add(seg2);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.25, 6), mat);
    tip.scale.set(1.0, 1.0, 0.16);
    tip.rotation.z = -Math.PI * 0.72;
    tip.position.set(2.72, -0.14, 0);
    tip.castShadow = true;
    frondPivot.add(tip);

    crown.add(frondPivot);
  }

  tree.add(crown);
  return tree;
}

function buildUmbrella(
  colorA: string,
  colorB: string,
  woodMat: THREE.Material,
  disposables: THREE.Texture[]
): THREE.Group {
  const group = new THREE.Group();

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 2.7, 10), woodMat);
  pole.position.y = 1.35;
  pole.castShadow = true;
  group.add(pole);

  const tex = createStripeTexture(colorA, colorB, 4);
  disposables.push(tex);
  const canopyMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  // Domed cartoon umbrella canopy (rounded hemisphere feel instead of sharp flat cone)
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.72, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36),
    canopyMat
  );
  canopy.position.y = 1.88;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  group.add(canopy);

  // Scalloped hanging valance rim
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.6, 0.16, 16, 1, true), canopyMat);
  rim.position.y = 2.52;
  group.add(rim);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), woodMat);
  finial.position.y = 3.63;
  group.add(finial);

  return group;
}

function buildBeachChair(fabricHex: number, woodMat: THREE.Material): THREE.Group {
  const chair = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({ color: fabricHex, roughness: 0.72 });

  // Wooden frame rails
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 1.65), woodMat);
    rail.position.set(s * 0.34, 0.28, 0);
    rail.castShadow = true;
    chair.add(rail);

    const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.8), woodMat);
    backRail.position.set(s * 0.34, 0.56, -0.78);
    backRail.rotation.x = 0.68;
    backRail.castShadow = true;
    chair.add(backRail);

    for (const lz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), woodMat);
      leg.position.set(s * 0.34, 0.14, lz);
      chair.add(leg);
    }
  }

  // Cushioned beach sling + backrest + rolled towel pillow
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
    new THREE.CapsuleGeometry(0.07, 0.38, 6, 10),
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
    new THREE.CapsuleGeometry(0.28, 1.65, 8, 16),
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

function buildRefereeChair(woodMat: THREE.Material, accentMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // 4 splayed legs + footrest ladder + elevated seat with backrest
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 1.68, 8), woodMat);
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

  // High-detail cartoon beach shack / juice bar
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
  counterTop.position.y = 1.2;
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

  // Tropical sloped roof + striped beach awning
  const roofMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.65 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.15, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1.0, 0.75);
  roof.position.y = 3.35;
  roof.castShadow = true;
  hi.add(roof);

  // Cute decorative coconuts/cups on counter
  const cupColors = [0xff6b6b, 0xffd43b, 0x20c997];
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: cupColors[i], roughness: 0.45 })
    );
    cup.position.set(-0.8 + i * 0.8, 1.35, 0.55);
    hi.add(cup);
  }

  // Simplified distant LOD representation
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
    new THREE.CylinderGeometry(0.045, 0.055, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x8d5b3c, roughness: 0.75 })
  );
  mast.position.set(0, 1.75, 0.1);
  boat.add(mast);

  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(0, 2.55);
  sailShape.quadraticCurveTo(0.85, 1.35, 1.45, 0.1);
  sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape, 8);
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
    new THREE.CylinderGeometry(radius * 0.72, radius, height * 0.35, 14),
    new THREE.MeshStandardMaterial({ color: 0xf2cf91, roughness: 0.92 })
  );
  sandBase.position.y = height * 0.12;
  island.add(sandBase);

  const hill = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.74, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0x37b24d, roughness: 0.85 })
  );
  hill.scale.set(1, height / (radius * 0.72), 0.92);
  hill.position.y = height * 0.22;
  island.add(hill);

  return island;
}

// ---------------------------------------------------------------------------
// Main Sunny Beach Map (Praia do Sol — Cartoon 3D Overhaul)
// ---------------------------------------------------------------------------

export const BeachMap: MapDefinition = {
  id: 'sunny-beach',
  name: 'Praia do Sol',

  build(scene: THREE.Scene): MapInstance {
    const group = new THREE.Group();
    const { court } = GAME_CONFIG;
    const disposableTextures: THREE.Texture[] = [];

    const spectators: Array<{
      mesh: THREE.Object3D;
      leftArm: THREE.Object3D;
      rightArm: THREE.Object3D;
      head: THREE.Object3D;
      baseY: number;
      phase: number;
    }> = [];
    const palmCrowns: THREE.Object3D[] = [];
    const clouds: Array<{ mesh: THREE.Object3D; speed: number; baseY: number; phase: number }> = [];
    const floatingProps: Array<{ mesh: THREE.Object3D; baseY: number; phase: number; drift?: number }> = [];
    const lowHiddenProps: THREE.Object3D[] = [];
    const sandBumpMaterials: Array<{ mat: THREE.MeshStandardMaterial; bumpScale: number }> = [];

    // --- 1. Cartoon Sky Dome, Radiant Sun & Fluffy Clouds ---
    const skyTex = createCartoonSkyTexture();
    disposableTextures.push(skyTex);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(155, 28, 18),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false })
    );
    group.add(skyDome);

    const sunPos = new THREE.Vector3(44, 44, -74);
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
    );
    sunOrb.position.copy(sunPos);
    group.add(sunOrb);

    const sunGlow = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe89e,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    sunGlow.position.copy(sunPos);
    sunGlow.lookAt(0, 6, 0);
    group.add(sunGlow);

    // Smooth puffy Cartoon 3D clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      emissive: 0xfff5e0,
      emissiveIntensity: 0.14,
    });
    const puffGeo = new THREE.SphereGeometry(1.0, 14, 10);
    for (let i = 0; i < 10; i++) {
      const cGroup = new THREE.Group();
      const puffs = 4 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const isCenter = p === 1 || p === 2;
        const r = isCenter ? 2.8 + (p % 2) * 0.5 : 1.95;
        puff.scale.set(r * 1.25, r * 0.72, r * 0.9);
        puff.position.set((p - (puffs - 1) * 0.5) * 2.35, isCenter ? 0.65 : 0.0, (p % 2) * 0.65);
        cGroup.add(puff);
      }
      const cy = 22 + (i % 3) * 4.5;
      cGroup.position.set(-72 + i * 16.5, cy, -52 - (i % 4) * 14);
      group.add(cGroup);
      clouds.push({ mesh: cGroup, speed: 0.35 + (i % 3) * 0.16, baseY: cy, phase: i * 1.1 });
    }

    // --- 2. Beach Sand, Gentle Peripheral Dunes & Groomed Court ---
    const sandTex = createBeachSandTextures();
    disposableTextures.push(sandTex.map, sandTex.bumpMap);

    const beachSandMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.055,
      color: 0xf7dca9,
      roughness: 0.92,
      metalness: 0.0,
    });
    sandBumpMaterials.push({ mat: beachSandMat, bumpScale: 0.055 });
    const beachSand = new THREE.Mesh(new THREE.PlaneGeometry(180, 120), beachSandMat);
    beachSand.rotation.x = -Math.PI / 2;
    beachSand.position.set(0, -0.025, 22);
    beachSand.receiveShadow = true;
    group.add(beachSand);

    // Soft transition apron around the playable court (blends groomed court into beach sand)
    const courtApronMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.032,
      color: 0xfce4b6,
      roughness: 0.9,
    });
    sandBumpMaterials.push({ mat: courtApronMat, bumpScale: 0.032 });
    const courtApron = new THREE.Mesh(
      new THREE.PlaneGeometry(court.halfWidth * 2 + 5.8, court.halfLength * 2 + 6.4),
      courtApronMat
    );
    courtApron.rotation.x = -Math.PI / 2;
    courtApron.position.y = -0.008;
    courtApron.receiveShadow = true;
    group.add(courtApron);

    // Groomed inner court sand (slightly brighter golden sand for instant readability)
    const innerCourtMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      bumpMap: sandTex.bumpMap,
      bumpScale: 0.024,
      color: 0xffebc2,
      roughness: 0.88,
    });
    sandBumpMaterials.push({ mat: innerCourtMat, bumpScale: 0.024 });
    const innerCourt = new THREE.Mesh(
      new THREE.PlaneGeometry(court.halfWidth * 2, court.halfLength * 2),
      innerCourtMat
    );
    innerCourt.rotation.x = -Math.PI / 2;
    innerCourt.position.y = 0.002;
    innerCourt.receiveShadow = true;
    group.add(innerCourt);

    // Subtle organic sand dunes far outside the playable area (adds natural beach topography without affecting gameplay)
    const duneMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      color: 0xf4d399,
      roughness: 0.94,
    });
    const duneSpecs: Array<[number, number, number, number, number]> = [
      [21, -8, 12, 1.1, 8],
      [23, 14, 14, 1.3, 10],
      [-24, -10, 11, 1.0, 9],
      [-23, 16, 13, 1.25, 11],
      [0, 26, 22, 1.15, 9],
    ];
    for (const [dx, dz, rx, ry, rz] of duneSpecs) {
      const dune = new THREE.Mesh(
        new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        duneMat
      );
      dune.scale.set(rx, ry, rz);
      dune.position.set(dx, -0.06, dz);
      dune.receiveShadow = true;
      group.add(dune);
      lowHiddenProps.push(dune);
    }

    // Wet shoreline sand strip (darker damp sand with subtle glossy sheen where waves lap)
    const wetSand = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 7.2),
      new THREE.MeshStandardMaterial({
        map: sandTex.map,
        color: 0xd3a56b,
        roughness: 0.36,
        metalness: 0.04,
      })
    );
    wetSand.rotation.x = -Math.PI / 2;
    wetSand.position.set(0, -0.015, -21.2);
    wetSand.receiveShadow = true;
    group.add(wetSand);

    // --- 3. Animated Cartoon 3D Ocean + Horizon Islands, Sailboat & Buoys ---
    const oceanMat = createOceanMaterial();
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(280, 125, 96, 40), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.03, -83.2); // Shoreline sits right at z = -20.7!
    group.add(ocean);

    // Distant tropical islands breaking up the ocean horizon
    const islandL = buildDistantIsland(11, 5.2);
    islandL.position.set(-46, -0.1, -78);
    group.add(islandL);

    const islandR = buildDistantIsland(14, 6.6);
    islandR.position.set(54, -0.1, -92);
    group.add(islandR);

    // Cute cartoon sailboat gently bobbing & gliding in the bay
    const sailboat = buildSailboat();
    sailboat.position.set(-18, -0.04, -46);
    sailboat.rotation.y = Math.PI * 0.45;
    group.add(sailboat);
    lowHiddenProps.push(sailboat);
    floatingProps.push({ mesh: sailboat, baseY: -0.04, phase: 0.5, drift: 0.55 });

    // Floating colorful beach safety buoys
    const buoyGeo = new THREE.SphereGeometry(0.32, 12, 10);
    const buoyColors = [0xff6b6b, 0xffd43b, 0xff6b6b, 0xffd43b];
    for (let i = 0; i < 4; i++) {
      const buoy = new THREE.Mesh(
        buoyGeo,
        new THREE.MeshStandardMaterial({ color: buoyColors[i], roughness: 0.38 })
      );
      buoy.position.set(-22 + i * 15, 0.05, -29 - (i % 2) * 3.5);
      group.add(buoy);
      lowHiddenProps.push(buoy);
      floatingProps.push({ mesh: buoy, baseY: 0.05, phase: i * 1.4 });
    }

    // --- 4. 3D Court Boundary Ribbons & Corner Anchors ---
    const lineMat = new THREE.MeshStandardMaterial({ color: 0x1864ab, roughness: 0.55 });
    const lineTrimMat = new THREE.MeshStandardMaterial({ color: 0xe7f5ff, roughness: 0.5 });
    const anchorMat = new THREE.MeshStandardMaterial({ color: 0xfcc419, roughness: 0.42 });
    const lineWidth = 0.12;
    const lineH = 0.016;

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

    // Corner anchor plates on all 4 court corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.03, 10), anchorMat);
        corner.position.set(sx * court.halfWidth, 0.016, sz * court.halfLength);
        group.add(corner);
      }
    }

    // Center & attack zone subtle indicators
    const softLineMat = new THREE.MeshBasicMaterial({
      color: 0x1864ab,
      transparent: true,
      opacity: 0.34,
    });
    const addFlatLine = (w: number, l: number, x: number, z: number, mat = softLineMat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.011, z);
      group.add(m);
    };
    addFlatLine(court.halfWidth * 2, 0.07, 0, 0);
    addFlatLine(court.halfWidth * 2, 0.05, 0, court.attackZoneZ);
    addFlatLine(court.halfWidth * 2, 0.05, 0, -court.attackZoneZ);

    const serveLineMat = new THREE.MeshBasicMaterial({
      color: 0x1864ab,
      transparent: true,
      opacity: 0.24,
    });
    const serveW = (court.halfWidth + court.serveZoneExtraX) * 2;
    const serveBackZ = court.serveLineZ + court.serveZoneDepth;
    addFlatLine(serveW, 0.05, 0, serveBackZ, serveLineMat);
    addFlatLine(serveW, 0.05, 0, -serveBackZ, serveLineMat);

    // --- 5. Detailed Volleyball Net (with live impact ripple!), Posts, Antennas & Referee Chair ---
    const netSpan = (court.halfWidth + court.postOffset) * 2;
    const netMeshHeight = court.netHeight - court.netBottomHeight;
    const netTex = createVolleyNetTexture();
    disposableTextures.push(netTex);

    const netGeo = new THREE.PlaneGeometry(netSpan, netMeshHeight, 28, 6);
    const netPosAttr = netGeo.attributes.position as THREE.BufferAttribute;
    const netBaseZ = new Float32Array(netPosAttr.count);
    for (let i = 0; i < netPosAttr.count; i++) netBaseZ[i] = netPosAttr.getZ(i);

    const netMesh = new THREE.Mesh(
      netGeo,
      new THREE.MeshStandardMaterial({
        map: netTex,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        roughness: 0.72,
      })
    );
    netMesh.position.set(0, court.netBottomHeight + netMeshHeight * 0.5, 0);
    group.add(netMesh);

    // Top tape (bright sports white + gold accent stripe) & bottom tension tape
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

    // White sideline sleeves along the net edges over the sidelines
    for (const sign of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.08, netMeshHeight + 0.08, 0.075), lineTrimMat);
      sleeve.position.set(sign * court.halfWidth, court.netBottomHeight + netMeshHeight * 0.5, 0);
      group.add(sleeve);
    }

    // Metallic posts, base collars, padded guards, tension cables & striped official antennas
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xfcc419,
      roughness: 0.34,
      metalness: 0.32,
    });
    const postPadMat = new THREE.MeshStandardMaterial({ color: 0x1864ab, roughness: 0.62 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x495057, roughness: 0.4, metalness: 0.6 });
    const antennaTex = createAntennaTexture();
    disposableTextures.push(antennaTex);
    const antennaMat = new THREE.MeshStandardMaterial({ map: antennaTex, roughness: 0.42 });

    const postX = court.halfWidth + court.postOffset;
    for (const sign of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.085, court.netHeight + 0.32, 14),
        postMat
      );
      post.position.set(sign * postX, (court.netHeight + 0.32) * 0.5, 0);
      post.castShadow = true;
      group.add(post);

      // Post cap & ground base plate
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), postPadMat);
      cap.position.set(sign * postX, court.netHeight + 0.32, 0);
      group.add(cap);

      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 12), cableMat);
      basePlate.position.set(sign * postX, 0.04, 0);
      group.add(basePlate);

      // Segmented foam post protector pad
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 1.55, 14), postPadMat);
      pad.position.set(sign * postX, 0.82, 0);
      pad.castShadow = true;
      group.add(pad);
      for (const ry of [0.22, 0.82, 1.42]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.127, 0.012, 6, 16), anchorMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(sign * postX, ry, 0);
        group.add(strap);
      }

      // Guy-wire tension cable to sand anchor
      const guyGeo = new THREE.CylinderGeometry(0.012, 0.012, 2.75, 6);
      const guy = new THREE.Mesh(guyGeo, cableMat);
      guy.position.set(sign * (postX + 0.72), 1.2, 0);
      guy.rotation.z = sign * 0.52;
      group.add(guy);

      // Official red-and-white striped fiberglass antenna above sidelines
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.86, 8), antennaMat);
      ant.position.set(sign * court.halfWidth, court.netHeight + 0.43, 0);
      group.add(ant);
    }

    // --- 6. Detailed Wood & Steel Bleachers with Individual Seats, Canopy & Optimized Crowd ---
    const woodTex = createWoodPlankTexture('#d79d61', '#9e6232');
    const awningTex = createStripeTexture('#1c7ed6', '#ffffff', 6);
    disposableTextures.push(woodTex, awningTex);

    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1971c2, roughness: 0.48, metalness: 0.2 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.42, metalness: 0.25 });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });

    // Referee high chair beside the right net post
    const refChair = buildRefereeChair(woodMat, frameMat);
    refChair.position.set(postX + 0.95, 0, 0);
    refChair.rotation.y = -Math.PI / 2;
    group.add(refChair);

    const bleacherGroup = new THREE.Group();
    bleacherGroup.position.set(-12.6, 0, 0);

    // Base timber deck under bleachers
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 15.6), woodMat);
    deck.position.set(-1.35, 0.07, 0);
    deck.receiveShadow = true;
    bleacherGroup.add(deck);

    // Individual stadium seat palette (shared materials!)
    const seatMats = [
      new THREE.MeshStandardMaterial({ color: 0x228be6, roughness: 0.52 }),
      new THREE.MeshStandardMaterial({ color: 0xfcc419, roughness: 0.52 }),
      new THREE.MeshStandardMaterial({ color: 0x12b886, roughness: 0.52 }),
    ];
    const seatBaseGeo = new THREE.BoxGeometry(0.54, 0.09, 0.68);
    const seatBackGeo = new THREE.BoxGeometry(0.08, 0.34, 0.68);

    // Shared spectator materials pool (zero per-spectator material duplication -> huge GPU perf boost!)
    const spShirtMats = [0xff6b6b, 0xffd43b, 0x51cf66, 0x339af0, 0xf06595, 0xff922b, 0x20c997, 0xffffff].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.66 })
    );
    const spShortMats = [0x1c2541, 0x2b2d42, 0x343a40, 0x1864ab, 0x5c3a21].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.74 })
    );
    const spSkinMats = [0xf6caa2, 0xe4ad80, 0xc18155, 0xfddbc0, 0x8f572c].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })
    );
    const spHairMats = [0x231a14, 0x54351f, 0xd4a03a, 0x1a1a22, 0x8c4223].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
    );
    const spCapMats = [0xe03131, 0x1971c2, 0xfcc419, 0x0ca678, 0xf76707].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })
    );
    const shadesMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.22, metalness: 0.45 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.65 });
    const eyeDotMat = new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.25 });

    // Shared spectator geometries
    const spPelvisGeo = new THREE.CylinderGeometry(0.145, 0.16, 0.16, 10);
    const spTorsoGeo = new THREE.CylinderGeometry(0.18, 0.142, 0.42, 12);
    const spShoulderGeo = new THREE.CapsuleGeometry(0.09, 0.22, 4, 8);
    const spNeckGeo = new THREE.CylinderGeometry(0.052, 0.064, 0.1, 8);
    const spHeadGeo = new THREE.SphereGeometry(0.14, 14, 10);
    const spHairCapGeo = new THREE.SphereGeometry(0.148, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const spBrimGeo = new THREE.BoxGeometry(0.18, 0.022, 0.12);
    const spShadesGeo = new THREE.BoxGeometry(0.17, 0.044, 0.04);
    const spEyeGeo = new THREE.SphereGeometry(0.015, 6, 6);
    const spArmGeo = new THREE.CapsuleGeometry(0.043, 0.34, 4, 8);
    const spThighGeo = new THREE.CapsuleGeometry(0.06, 0.26, 4, 8);
    const spShinGeo = new THREE.CapsuleGeometry(0.048, 0.28, 4, 8);
    const spFootGeo = new THREE.CapsuleGeometry(0.038, 0.1, 4, 6);
    const spPonyGeo = new THREE.ConeGeometry(0.046, 0.16, 6);

    for (let tier = 0; tier < 3; tier++) {
      const tx = -tier * 1.18;
      const ty = 0.55 + tier * 0.68;

      // Wooden tier floor plank + steel riser
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.2, 15.0), woodMat);
      plank.position.set(tx, ty, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bleacherGroup.add(plank);

      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.18, ty, 14.8), frameMat);
      riser.position.set(tx + 0.5, ty * 0.5, 0);
      bleacherGroup.add(riser);

      // Individual contoured stadium seats + animated spectators
      const tierSeatMat = seatMats[tier % seatMats.length];
      for (let s = -6; s <= 6; s++) {
        if (s === 0) continue; // central aisle steps!
        const seatZ = s * 1.08;

        const seatBase = new THREE.Mesh(seatBaseGeo, tierSeatMat);
        seatBase.position.set(tx + 0.1, ty + 0.14, seatZ);
        seatBase.castShadow = true;
        bleacherGroup.add(seatBase);

        const seatBack = new THREE.Mesh(seatBackGeo, tierSeatMat);
        seatBack.position.set(tx - 0.18, ty + 0.32, seatZ);
        seatBack.castShadow = true;
        bleacherGroup.add(seatBack);

        // Populate ~72% of seats with varied stylized spectators
        if ((Math.abs(s) + tier) % 4 === 0) continue;
        const seed = Math.abs(s * 7 + tier * 13 + 5);
        const spec = new THREE.Group();

        const shirtMat = spShirtMats[seed % spShirtMats.length];
        const shortMat = spShortMats[(seed + 2) % spShortMats.length];
        const skinMat = spSkinMats[(seed + 1) % spSkinMats.length];
        const hairMat = spHairMats[(seed + 3) % spHairMats.length];

        const pelvis = new THREE.Mesh(spPelvisGeo, shortMat);
        pelvis.scale.set(1.1, 1, 0.82);
        pelvis.position.set(0, 0.08, 0);
        spec.add(pelvis);

        for (const side of [-1, 1]) {
          const thigh = new THREE.Mesh(spThighGeo, shortMat);
          thigh.rotation.x = Math.PI / 2 - 0.1;
          thigh.position.set(side * 0.1, 0.08, 0.2);
          spec.add(thigh);

          const shin = new THREE.Mesh(spShinGeo, skinMat);
          shin.position.set(side * 0.1, -0.13, 0.34);
          shin.rotation.x = 0.08;
          spec.add(shin);

          const foot = new THREE.Mesh(spFootGeo, shoeMat);
          foot.rotation.x = Math.PI / 2;
          foot.position.set(side * 0.1, -0.32, 0.39);
          spec.add(foot);
        }

        const torso = new THREE.Mesh(spTorsoGeo, shirtMat);
        torso.scale.set(1.12, 1, 0.74);
        torso.position.set(0, 0.35, -0.02);
        torso.castShadow = true;
        spec.add(torso);

        const shoulders = new THREE.Mesh(spShoulderGeo, shirtMat);
        shoulders.rotation.z = Math.PI / 2;
        shoulders.scale.set(1, 1, 0.82);
        shoulders.position.set(0, 0.52, -0.02);
        spec.add(shoulders);

        const neck = new THREE.Mesh(spNeckGeo, skinMat);
        neck.position.set(0, 0.6, -0.01);
        spec.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.72, 0);
        const headMesh = new THREE.Mesh(spHeadGeo, skinMat);
        headMesh.scale.set(0.92, 1.08, 0.98);
        headMesh.castShadow = true;
        headGroup.add(headMesh);

        if (seed % 4 === 0) {
          const capMat = spCapMats[seed % spCapMats.length];
          const cap = new THREE.Mesh(spHairCapGeo, capMat);
          cap.position.set(0, 0.015, -0.012);
          cap.rotation.x = -0.22;
          headGroup.add(cap);
          const brim = new THREE.Mesh(spBrimGeo, capMat);
          brim.position.set(0, 0.068, 0.14);
          brim.rotation.x = 0.08;
          headGroup.add(brim);
        } else {
          const hair = new THREE.Mesh(spHairCapGeo, hairMat);
          hair.scale.set(0.95, 1.06, 1.0);
          hair.position.set(0, 0.015, -0.012);
          hair.rotation.x = -0.24;
          headGroup.add(hair);
          if (seed % 3 === 1) {
            const pony = new THREE.Mesh(spPonyGeo, hairMat);
            pony.rotation.x = -Math.PI * 0.72;
            pony.position.set(0, -0.02, -0.18);
            headGroup.add(pony);
          }
        }

        if (seed % 2 === 0) {
          const shades = new THREE.Mesh(spShadesGeo, shadesMat);
          shades.position.set(0, 0.015, 0.132);
          headGroup.add(shades);
        } else {
          for (const es of [-1, 1]) {
            const eye = new THREE.Mesh(spEyeGeo, eyeDotMat);
            eye.position.set(es * 0.044, 0.016, 0.132);
            headGroup.add(eye);
          }
        }
        spec.add(headGroup);

        const leftArm = new THREE.Group();
        leftArm.position.set(-0.23, 0.51, -0.01);
        const lArmMesh = new THREE.Mesh(spArmGeo, skinMat);
        lArmMesh.position.y = -0.17;
        leftArm.add(lArmMesh);
        spec.add(leftArm);

        const rightArm = new THREE.Group();
        rightArm.position.set(0.23, 0.51, -0.01);
        const rArmMesh = new THREE.Mesh(spArmGeo, skinMat);
        rArmMesh.position.y = -0.17;
        rightArm.add(rArmMesh);
        spec.add(rightArm);

        const scaleVar = 0.93 + (seed % 5) * 0.035;
        spec.scale.setScalar(scaleVar);

        const baseY = ty + 0.19;
        spec.position.set(tx + 0.16, baseY, seatZ);
        spec.rotation.y = Math.PI / 2 + ((seed % 5) - 2) * 0.06;
        bleacherGroup.add(spec);
        spectators.push({
          mesh: spec,
          leftArm,
          rightArm,
          head: headGroup,
          baseY,
          phase: s * 0.85 + tier * 1.7,
        });
      }
    }

    // Bleacher side safety railings + back canopy support pillars + striped sun awning
    for (const sz of [-7.55, 7.55]) {
      const railPostBack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 8), railMat);
      railPostBack.position.set(-2.9, 1.5, sz);
      bleacherGroup.add(railPostBack);

      const railPostFront = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.45, 8), railMat);
      railPostFront.position.set(0.52, 0.72, sz);
      bleacherGroup.add(railPostFront);

      const handRail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.8, 8), railMat);
      handRail.position.set(-1.18, 2.15, sz);
      handRail.rotation.z = 1.15;
      bleacherGroup.add(handRail);
    }

    for (const pz of [-6.8, -2.2, 2.2, 6.8]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.65, 10), frameMat);
      pillar.position.set(-3.0, 2.32, pz);
      pillar.castShadow = true;
      bleacherGroup.add(pillar);
    }

    // Sloped striped sun canopy shading the bleachers
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 15.6), canopyMat);
    canopyRoof.position.set(-1.45, 4.65, 0);
    canopyRoof.rotation.z = -0.14;
    canopyRoof.castShadow = true;
    bleacherGroup.add(canopyRoof);

    // Front valance banner on bleacher roof
    const canopyValance = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.34, 15.6),
      new THREE.MeshStandardMaterial({ color: 0xfcc419, roughness: 0.5 })
    );
    canopyValance.position.set(0.82, 4.2, 0);
    bleacherGroup.add(canopyValance);

    group.add(bleacherGroup);

    // --- 7. Lush Cartoon Palm Trees around Perimeter (Shared Materials) ---
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x9b6441, roughness: 0.88 });
    const palmBarkRingMat = new THREE.MeshStandardMaterial({ color: 0x76482b, roughness: 0.92 });
    const palmLeafMatA = new THREE.MeshStandardMaterial({
      color: 0x2f9e44,
      roughness: 0.66,
      side: THREE.DoubleSide,
    });
    const palmLeafMatB = new THREE.MeshStandardMaterial({
      color: 0x40c057,
      roughness: 0.66,
      side: THREE.DoubleSide,
    });
    const palmCocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78 });

    const palmPlacements: Array<[number, number, number, number, number]> = [
      [11.8, -13.5, 7.4, -0.5, 0.4],
      [14.2, -4.5, 6.6, -0.7, -0.2],
      [12.5, 11.4, 7.8, -0.4, -0.5],
      [-10.8, -15.0, 7.1, 0.6, 0.3],
      [-16.2, 11.8, 7.6, 0.5, -0.4],
      [5.0, -17.8, 6.3, 0.2, 0.6],
      [-4.6, -18.4, 6.8, -0.3, 0.5],
      [17.5, 4.2, 6.9, -0.5, 0.2],
    ];

    for (let pi = 0; pi < palmPlacements.length; pi++) {
      const [px, pz, h, lx, lz] = palmPlacements[pi];
      const palm = buildPalmTree(
        h,
        lx,
        lz,
        palmTrunkMat,
        palmBarkRingMat,
        palmLeafMatA,
        palmLeafMatB,
        palmCocoMat
      );
      palm.position.set(px, 0, pz);
      group.add(palm);
      // Keep 4 framing palms on Low quality, hiding 4 outer palms (~60 fewer draw calls)
      if (pi % 2 === 1) {
        lowHiddenProps.push(palm);
      }
      const crown = palm.getObjectByName('crown');
      if (crown) palmCrowns.push(crown);
    }

    // --- 8. Right-Side Beach Lounge: Umbrellas, Chairs, Surfboards, Cooler & Kiosk ---
    const umb1 = buildUmbrella('#ff6b6b', '#ffffff', woodMat, disposableTextures);
    umb1.position.set(10.8, 0, 3.0);
    umb1.rotation.z = 0.07;
    group.add(umb1);

    const chair1 = buildBeachChair(0x22b8cf, woodMat);
    chair1.position.set(11.3, 0, 1.5);
    chair1.rotation.y = -Math.PI * 0.42;
    group.add(chair1);
    lowHiddenProps.push(chair1);

    const umb2 = buildUmbrella('#22b8cf', '#ffd43b', woodMat, disposableTextures);
    umb2.position.set(11.0, 0, -5.2);
    umb2.rotation.z = -0.06;
    group.add(umb2);

    const chair2 = buildBeachChair(0xff922b, woodMat);
    chair2.position.set(11.6, 0, -6.7);
    chair2.rotation.y = -Math.PI * 0.58;
    group.add(chair2);
    lowHiddenProps.push(chair2);

    // Colorful surfboards planted in the sand near the beach edge
    const surf1 = buildSurfboard(0x22b8cf, 0xffe066);
    surf1.position.set(9.6, -0.15, -15.2);
    surf1.rotation.set(0.14, -0.4, 0.12);
    group.add(surf1);
    lowHiddenProps.push(surf1);

    const surf2 = buildSurfboard(0xff6b6b, 0xffffff);
    surf2.position.set(10.35, -0.18, -14.8);
    surf2.rotation.set(-0.08, -0.75, -0.16);
    group.add(surf2);
    lowHiddenProps.push(surf2);

    // Beach cooler box beside umbrella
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
    cooler.position.set(10.2, 0, 4.15);
    cooler.rotation.y = 0.35;
    group.add(cooler);
    lowHiddenProps.push(cooler);

    // Tropical beach juice kiosk on the far right (LOD-enabled)
    const kioskAwningTex = createStripeTexture('#ff922b', '#fff4e6', 5);
    disposableTextures.push(kioskAwningTex);
    const kiosk = buildBeachKiosk(woodMat, kioskAwningTex);
    kiosk.position.set(15.6, 0, -10.8);
    kiosk.rotation.y = -Math.PI * 0.34;
    group.add(kiosk);
    lowHiddenProps.push(kiosk);

    // Court perimeter low beach barrier with wooden posts & colorful tournament banner
    const barrierTex = createStripeTexture('#0b7285', '#15aabf', 8);
    disposableTextures.push(barrierTex);
    const barrierMat = new THREE.MeshStandardMaterial({ map: barrierTex, roughness: 0.65 });
    const backBanner = new THREE.Mesh(new THREE.BoxGeometry(20, 0.68, 0.16), barrierMat);
    backBanner.position.set(0, 0.36, -17.6);
    backBanner.castShadow = true;
    backBanner.receiveShadow = true;
    group.add(backBanner);

    for (let bx = -10; bx <= 10; bx += 4) {
      const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.82, 8), woodMat);
      bPost.position.set(bx, 0.41, -17.6);
      group.add(bPost);
    }

    scene.add(group);

    // Net ripple animation state (triggered when ball contacts the net!)
    let netRippleAmp = 0;
    let netRippleHitX = 0;
    let netRippleTime = 0;
    let isLowQuality = true;
    let ambientFrameCounter = 0;

    const applyMapQuality = (quality: GraphicsQuality) => {
      isLowQuality = quality === 'low';
      oceanMat.uniforms.uLowQuality.value = isLowQuality ? 1.0 : 0.0;

      // Disable sand bump maps on Low quality to skip per-pixel screen-space derivatives
      for (const entry of sandBumpMaterials) {
        const wantBump = !isLowQuality ? sandTex.bumpMap : null;
        if (entry.mat.bumpMap !== wantBump) {
          entry.mat.bumpMap = wantBump;
          entry.mat.bumpScale = isLowQuality ? 0 : entry.bumpScale;
          entry.mat.needsUpdate = true;
        }
      }

      // Hide secondary peripheral props on Low quality to cut draw calls & vertex load
      for (const obj of lowHiddenProps) {
        obj.visible = !isLowQuality;
      }

      // On Low quality, keep 4 puffy clouds and 4 front/mid spectators (saves ~220+ WebGL draw calls!)
      for (let i = 0; i < clouds.length; i++) {
        clouds[i].mesh.visible = !isLowQuality || i % 3 === 0;
      }
      for (let i = 0; i < spectators.length; i++) {
        spectators[i].mesh.visible = !isLowQuality || i % 6 === 0;
      }
    };

    applyMapQuality('low');

    return {
      group,
      setQuality: applyMapQuality,
      triggerNetRipple(hitX: number, intensity = 1.0): void {
        netRippleHitX = Math.max(-court.halfWidth, Math.min(court.halfWidth, hitX));
        netRippleAmp = Math.min(0.28, Math.max(netRippleAmp, 0.14 * intensity));
        netRippleTime = 0;
      },
      update(timeSec: number, crowdExcitement: number): void {
        // Advance Cartoon 3D Ocean Shader
        oceanMat.uniforms.uTime.value = timeSec;

        // Smooth damped net ripple wave when ball hits the net (always 60Hz for crisp feedback)
        if (netRippleAmp > 0.002) {
          netRippleTime += 0.016;
          netRippleAmp *= 0.92;
          const halfSpan = netSpan * 0.5;
          for (let i = 0; i < netPosAttr.count; i++) {
            const vx = netPosAttr.getX(i);
            const vy = netPosAttr.getY(i);
            // Pin edges at the posts so the net stays anchored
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

        // On Low quality, throttle ambient prop & crowd animations to every 2nd frame (~30Hz)
        ambientFrameCounter++;
        if (isLowQuality && ambientFrameCounter % 2 !== 0) {
          return;
        }
        const driftStep = isLowQuality ? 0.032 : 0.016;

        // Gentle tropical breeze in palm fronds
        for (let i = 0; i < palmCrowns.length; i++) {
          palmCrowns[i].rotation.z = Math.sin(timeSec * 1.35 + i) * 0.055;
          palmCrowns[i].rotation.x = Math.cos(timeSec * 1.05 + i * 0.7) * 0.035;
        }

        // Drifting cartoon clouds with soft vertical bob
        for (const c of clouds) {
          if (!c.mesh.visible) continue;
          c.mesh.position.x += c.speed * driftStep;
          c.mesh.position.y = c.baseY + Math.sin(timeSec * 0.4 + c.phase) * 0.35;
          if (c.mesh.position.x > 84) c.mesh.position.x = -84;
        }

        // Bobbing sailboat & floating ocean buoys (skipped when hidden on Low)
        if (!isLowQuality) {
          for (const fp of floatingProps) {
            fp.mesh.position.y = fp.baseY + Math.sin(timeSec * 1.7 + fp.phase) * 0.12;
            fp.mesh.rotation.z = Math.sin(timeSec * 1.4 + fp.phase) * 0.06;
            fp.mesh.rotation.x = Math.cos(timeSec * 1.2 + fp.phase) * 0.04;
            if (fp.drift) {
              fp.mesh.position.x += fp.drift * driftStep;
              if (fp.mesh.position.x > 46) fp.mesh.position.x = -46;
            }
          }
        }

        // Spectator human bounce, head look & cheering arms on points
        const amp = 0.018 + crowdExcitement * 0.17;
        const freq = 2.3 + crowdExcitement * 8.2;
        for (const sp of spectators) {
          if (!sp.mesh.visible) continue;
          const wave = Math.sin(timeSec * freq + sp.phase);
          sp.mesh.position.y = sp.baseY + Math.abs(wave) * amp;
          sp.head.rotation.y = Math.sin(timeSec * 0.9 + sp.phase) * 0.22;
          if (crowdExcitement > 0.06) {
            const cheerLift = -2.45 * Math.min(1, crowdExcitement * 1.6);
            sp.leftArm.rotation.x = cheerLift + wave * 0.35;
            sp.rightArm.rotation.x = cheerLift - wave * 0.35;
            sp.leftArm.rotation.z = -0.25 - crowdExcitement * 0.22;
            sp.rightArm.rotation.z = 0.25 + crowdExcitement * 0.22;
          } else {
            sp.leftArm.rotation.x = -0.58 + wave * 0.05;
            sp.rightArm.rotation.x = -0.58 - wave * 0.05;
            sp.leftArm.rotation.z = -0.14;
            sp.rightArm.rotation.z = 0.14;
          }
        }
      },
      dispose(): void {
        scene.remove(group);
        for (const t of disposableTextures) t.dispose();
        oceanMat.dispose();
      },
    };
  },
};
