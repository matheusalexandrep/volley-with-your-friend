import * as THREE from 'three';

/** Deterministic pseudo-random helper for crisp repeatable procedural textures */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Rich Cartoon 3D beach sand color + subtle bump map (512x512, seamlessly tiled).
 * Gives warm tonal shifts, wind-swept sand ripples, and fine sunlit grains without noise clutter.
 */
export function createBeachSandTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = S;
  colorCanvas.height = S;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base warm golden beach sand
  ctx.fillStyle = '#f6dca9';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  // Soft tonal dunes / warm patches (tiled seamlessly across wrap borders)
  for (let i = 0; i < 28; i++) {
    const cx = hash01(i * 3.1) * S;
    const cy = hash01(i * 7.3 + 2) * S;
    const rad = 55 + hash01(i * 11.7) * 75;
    const warm = i % 2 === 0;
    const col = warm ? 'rgba(232, 184, 118, 0.22)' : 'rgba(255, 244, 214, 0.26)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 4, cx + ox, cy + oy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(246, 220, 169, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Gentle wind-swept sand ripples (periodic in X and Y for seamless tiling)
  const rippleCount = 12;
  for (let r = 0; r < rippleCount; r++) {
    const baseY = (r / rippleCount) * S;
    ctx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= S; x += 8) {
      const ang = (x / S) * Math.PI * 2;
      const y = baseY + Math.sin(ang * 2 + r * 0.9) * 5.5 + Math.cos(ang + r) * 2.5;
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = 'rgba(214, 162, 98, 0.20)';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 248, 226, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(215, 215, 215, 0.45)';
    bCtx.lineWidth = 7;
    bCtx.stroke();
  }

  // Fine stylized sand grains + occasional tiny bright quartz sparkles & shells
  for (let i = 0; i < 4200; i++) {
    const px = hash01(i * 1.13 + 0.5) * S;
    const py = hash01(i * 2.71 + 4.2) * S;
    const sz = 1.4 + hash01(i * 5.3) * 1.8;
    const t = i % 7;
    if (t === 0) {
      ctx.fillStyle = 'rgba(255, 252, 238, 0.45)';
      bCtx.fillStyle = 'rgba(225, 225, 225, 0.35)';
    } else if (t < 4) {
      ctx.fillStyle = 'rgba(206, 156, 94, 0.24)';
      bCtx.fillStyle = 'rgba(95, 95, 95, 0.32)';
    } else {
      ctx.fillStyle = 'rgba(240, 200, 140, 0.26)';
      bCtx.fillStyle = 'rgba(155, 155, 155, 0.25)';
    }
    ctx.fillRect(px, py, sz, sz);
    bCtx.fillRect(px, py, sz, sz);
  }

  // Subtle cartoon shell/pebble speckles (very sparse for charm)
  for (let i = 0; i < 22; i++) {
    const px = hash01(i * 19.3 + 8) * S;
    const py = hash01(i * 29.1 + 3) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 245, 235, 0.55)' : 'rgba(224, 175, 128, 0.45)';
    ctx.beginPath();
    ctx.ellipse(px, py, 3.2, 2.0, hash01(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 14);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(14, 14);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/** Smooth tropical sky gradient with warm horizon glow and sun halo */
export function createCartoonSkyTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#1462c4'); // rich zenith azure
  grad.addColorStop(0.24, '#2d93ee'); // vibrant cartoon sky blue
  grad.addColorStop(0.42, '#69c9f9'); // crisp mid sky
  grad.addColorStop(0.51, '#b5f0fb'); // bright turquoise horizon mist
  grad.addColorStop(0.56, '#fff2c9'); // warm sunny horizon glow
  grad.addColorStop(0.68, '#ffdca4'); // soft warm lower bounce
  grad.addColorStop(1.0, '#2a8ab8'); // ocean underside blend
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft golden sun glow centered near horizon-back-right (matching sun orb azimuth)
  const sunU = W * 0.65;
  const sunV = H * 0.41;
  const halo = ctx.createRadialGradient(sunU, sunV, 6, sunU, sunV, 135);
  halo.addColorStop(0.0, 'rgba(255, 251, 224, 0.85)');
  halo.addColorStop(0.25, 'rgba(255, 236, 173, 0.42)');
  halo.addColorStop(0.65, 'rgba(255, 220, 145, 0.12)');
  halo.addColorStop(1.0, 'rgba(255, 220, 145, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp volleyball net mesh texture with subtle knot intersections */
export function createVolleyNetTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const step = 32;
  ctx.strokeStyle = 'rgba(246, 250, 255, 0.9)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= S; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  // Tiny cord knots at intersections
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  for (let x = 0; x <= S; x += step) {
    for (let y = 0; y <= S; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 2.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Warm stylized wood plank texture for bleachers, boardwalk, lifeguard/referee chair, and kiosk */
export function createWoodPlankTexture(baseHex = '#d9a066', grainHex = '#b07442'): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, W, H);

  const planks = 4;
  const pH = H / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * pH;
    // Slight per-plank warm tone shift
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 240, 210, 0.1)' : 'rgba(90, 50, 20, 0.08)';
    ctx.fillRect(0, y0, W, pH);

    // Subtle wood grain waves
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      const gy = y0 + 8 + g * ((pH - 16) / 5);
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const dy = Math.sin((x / W) * Math.PI * 2 + p * 1.4 + g) * 2.2;
        if (x === 0) ctx.moveTo(x, gy + dy);
        else ctx.lineTo(x, gy + dy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plank seam
    ctx.fillStyle = 'rgba(65, 38, 16, 0.42)';
    ctx.fillRect(0, y0, W, 3);
    ctx.fillStyle = 'rgba(255, 245, 225, 0.16)';
    ctx.fillRect(0, y0 + 3, W, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp two-tone beach stripe texture for umbrellas and bleacher canopy awnings */
export function createStripeTexture(colorA: string, colorB: string, pairs = 4): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const stripeW = W / (pairs * 2);
  for (let i = 0; i < pairs * 2; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * stripeW, 0, Math.ceil(stripeW), H);
  }

  // Subtle fabric weave highlight
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Red-and-white official volleyball antenna stripe texture */
export function createAntennaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const sh = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#fa5252' : '#ffffff';
    ctx.fillRect(0, i * sh, 16, sh);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial ground contact shadow texture (shared across players, ball, and beach props) */
let cachedSoftShadowTex: THREE.CanvasTexture | null = null;

export function getSoftShadowTexture(): THREE.CanvasTexture {
  if (cachedSoftShadowTex) return cachedSoftShadowTex;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgba(54, 34, 14, 0.72)');
  g.addColorStop(0.45, 'rgba(66, 44, 18, 0.44)');
  g.addColorStop(0.78, 'rgba(78, 52, 22, 0.14)');
  g.addColorStop(1.0, 'rgba(78, 52, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  cachedSoftShadowTex = new THREE.CanvasTexture(canvas);
  return cachedSoftShadowTex;
}

/**
 * Generates a lightweight sunny-beach PMREM environment texture for subtle global illumination
 * and natural specular highlights on water, ball, posts, and characters (zero extra dynamic lights).
 */
export function createBeachEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Sky dome gradient inside mini env scene
  const skyTex = createCartoonSkyTexture();
  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  envScene.add(skyMesh);

  // Warm sand bounce hemisphere below
  const sandBounce = new THREE.Mesh(
    new THREE.CircleGeometry(18, 16),
    new THREE.MeshBasicMaterial({ color: 0xf7dda8, side: THREE.DoubleSide })
  );
  sandBounce.rotation.x = -Math.PI / 2;
  sandBounce.position.y = -4;
  envScene.add(sandBounce);

  // Bright sun emitter for soft highlights
  const sunSpot = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc })
  );
  sunSpot.position.set(10, 12, -12);
  envScene.add(sunSpot);

  const rt = pmrem.fromScene(envScene, 0.04);
  skyTex.dispose();
  skyMesh.geometry.dispose();
  (skyMesh.material as THREE.Material).dispose();
  sandBounce.geometry.dispose();
  (sandBounce.material as THREE.Material).dispose();
  sunSpot.geometry.dispose();
  (sunSpot.material as THREE.Material).dispose();
  pmrem.dispose();

  return rt.texture;
}
