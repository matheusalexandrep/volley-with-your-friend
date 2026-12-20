import * as THREE from 'three';

/** Deterministic pseudo-random helper for crisp repeatable procedural textures */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Rich Cartoon 3D beach sand color + sculpted ripple bump map (512x512, seamlessly tiled).
 * Uses baked directional sunlight/shadow sand ripples, multi-scale warm grains, and sparkling
 * quartz flecks so it reads unmistakably as tactile beach sand even on Low quality!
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

  // Rich warm golden beach sand base
  ctx.fillStyle = '#efd090';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  // Soft organic sun-dappled micro-dunes (tiled seamlessly across wrap borders)
  for (let i = 0; i < 32; i++) {
    const cx = hash01(i * 3.1 + 1.2) * S;
    const cy = hash01(i * 7.3 + 2.4) * S;
    const rad = 48 + hash01(i * 11.7) * 82;
    const warm = i % 2 === 0;
    const col = warm ? 'rgba(208, 150, 78, 0.30)' : 'rgba(255, 245, 212, 0.34)';
    const bCol = warm ? 'rgba(72, 72, 72, 0.28)' : 'rgba(198, 198, 198, 0.28)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 4, cx + ox, cy + oy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(239, 208, 144, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        ctx.fill();

        const bg = bCtx.createRadialGradient(cx + ox, cy + oy, 4, cx + ox, cy + oy, rad);
        bg.addColorStop(0, bCol);
        bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
        bCtx.fillStyle = bg;
        bCtx.beginPath();
        bCtx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Distinct sculpted wind-swept beach sand ripples (paired warm shadow trough + sunlit cream crest!)
  const rippleCount = 15;
  for (let r = 0; r < rippleCount; r++) {
    const baseY = ((r + 0.5) / rippleCount) * S;
    const drawWave = (target: CanvasRenderingContext2D, dyOffset: number) => {
      target.beginPath();
      for (let x = 0; x <= S; x += 6) {
        const ang = (x / S) * Math.PI * 2;
        const y =
          baseY +
          dyOffset +
          Math.sin(ang * 2 + r * 1.15) * 6.5 +
          Math.cos(ang * 3 - r * 0.7) * 2.8;
        if (x === 0) target.moveTo(x, y);
        else target.lineTo(x, y);
      }
      target.stroke();
    };

    // Draw wrapped vertically so top/bottom tile edges never cut a ripple
    for (const wrapY of [-S, 0, S]) {
      // Soft wide warm ochre shadow valley
      ctx.strokeStyle = 'rgba(184, 126, 58, 0.34)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      drawWave(ctx, wrapY - 3);

      // Crisp deeper sand crease
      ctx.strokeStyle = 'rgba(156, 102, 42, 0.24)';
      ctx.lineWidth = 4;
      drawWave(ctx, wrapY - 4);

      // Sun-catching creamy crest directly beside the shadow trough (gives instant 3D sand relief!)
      ctx.strokeStyle = 'rgba(255, 249, 226, 0.48)';
      ctx.lineWidth = 4.5;
      drawWave(ctx, wrapY + 3.5);

      // High-contrast bump trough & ridge for raking sunlight
      bCtx.strokeStyle = 'rgba(55, 55, 55, 0.65)';
      bCtx.lineWidth = 9;
      drawWave(bCtx, wrapY - 3.5);

      bCtx.strokeStyle = 'rgba(235, 235, 235, 0.72)';
      bCtx.lineWidth = 6.5;
      drawWave(bCtx, wrapY + 3.5);
    }
  }

  // Tactile multi-scale sand grains + bright sunlit quartz sparkles (readable from 3rd-person camera!)
  for (let i = 0; i < 6400; i++) {
    const px = hash01(i * 1.13 + 0.5) * S;
    const py = hash01(i * 2.71 + 4.2) * S;
    const sz = 1.6 + hash01(i * 5.3) * 2.4;
    const t = i % 9;
    if (t === 0) {
      // Sparkling sunlit quartz crystal
      ctx.fillStyle = 'rgba(255, 253, 242, 0.74)';
      bCtx.fillStyle = 'rgba(242, 242, 242, 0.52)';
    } else if (t < 4) {
      // Deep warm sienna sand grain
      ctx.fillStyle = 'rgba(164, 110, 48, 0.38)';
      bCtx.fillStyle = 'rgba(72, 72, 72, 0.45)';
    } else if (t < 7) {
      // Toasted honey grain
      ctx.fillStyle = 'rgba(210, 156, 86, 0.34)';
      bCtx.fillStyle = 'rgba(148, 148, 148, 0.34)';
    } else {
      // Bright cream grain
      ctx.fillStyle = 'rgba(255, 244, 210, 0.45)';
      bCtx.fillStyle = 'rgba(205, 205, 205, 0.38)';
    }
    ctx.fillRect(px, py, sz, sz);
    bCtx.fillRect(px, py, sz, sz);
  }

  // Delicate tiny beach shells & warm pebbles (sparse natural coastal detail)
  for (let i = 0; i < 30; i++) {
    const px = hash01(i * 19.3 + 8) * S;
    const py = hash01(i * 29.1 + 3) * S;
    const ang = hash01(i * 4.1) * Math.PI;
    ctx.fillStyle = 'rgba(148, 98, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px + 1.4, py + 1.4, 3.6, 2.3, ang, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 248, 238, 0.78)' : 'rgba(232, 182, 134, 0.65)';
    ctx.beginPath();
    ctx.ellipse(px, py, 3.4, 2.1, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  // Repeat is kept at (1, 1) so meshes apply exact world-space UVs (zero stretching or court seam!)
  map.repeat.set(1, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 1);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/** Smooth tropical sky gradient seamlessly matched to ocean & horizon fog (#c4eefb) */
export function createCartoonSkyTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#125ec4'); // deep tropical zenith azure
  grad.addColorStop(0.22, '#2a94f0'); // vibrant cartoon sky blue
  grad.addColorStop(0.39, '#6fd0fa'); // sunny mid sky
  grad.addColorStop(0.49, '#c4eefb'); // exact fog / ocean horizon blend
  grad.addColorStop(0.55, '#dff6fc'); // gentle bright horizon band
  grad.addColorStop(0.66, '#7dc4e0'); // calm sea bounce below horizon
  grad.addColorStop(1.0, '#176da8'); // deep ocean underside
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Soft golden sun glow aligned near back-right horizon (matching sun orb & sunLight)
  const sunU = W * 0.68;
  const sunV = H * 0.38;
  const halo = ctx.createRadialGradient(sunU, sunV, 6, sunU, sunV, 145);
  halo.addColorStop(0.0, 'rgba(255, 252, 232, 0.92)');
  halo.addColorStop(0.22, 'rgba(255, 240, 184, 0.45)');
  halo.addColorStop(0.62, 'rgba(255, 232, 168, 0.14)');
  halo.addColorStop(1.0, 'rgba(255, 232, 168, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp volleyball net mesh texture with clean high-contrast cords & knots (ideal for alphaTest cutout) */
export function createVolleyNetTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const step = 32;
  // Subtle dark cord outline for instant contrast against bright sky/sand
  ctx.strokeStyle = 'rgba(24, 42, 66, 0.55)';
  ctx.lineWidth = 7;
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

  ctx.strokeStyle = 'rgba(248, 251, 255, 0.98)';
  ctx.lineWidth = 4.5;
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

  // Crisp cord knots at intersections
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x <= S; x += step) {
    for (let y = 0; y <= S; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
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

/** Iconic Brazilian wavy black-and-white Portuguese stone promenade (Calçadão de praia de cidade) */
export function createCalcadaoTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm cream limestone base
  ctx.fillStyle = '#f1ece0';
  ctx.fillRect(0, 0, W, H);

  // Classic Copacabana-inspired dark basalt wave bands (tiles seamlessly in X and Y!)
  const bands = 4;
  const bandH = H / bands;
  ctx.fillStyle = '#2d343e';
  for (let b = 0; b < bands; b++) {
    const yCenter = (b + 0.5) * bandH;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 4) {
      const ang = (x / W) * Math.PI * 2;
      const y = yCenter + Math.sin(ang) * (bandH * 0.28) - bandH * 0.22;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = W; x >= 0; x -= 4) {
      const ang = (x / W) * Math.PI * 2;
      const y = yCenter + Math.sin(ang) * (bandH * 0.28) + bandH * 0.22;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle cobblestone texture speckles so it looks crafted, not harsh
  for (let i = 0; i < 650; i++) {
    const px = hash01(i * 4.7 + 1) * W;
    const py = hash01(i * 9.3 + 2) * H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(20,25,35,0.12)';
    ctx.fillRect(px, py, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Stylized 2-lane coastal avenue asphalt with crisp lane markings and warm beach dust edges */
export function createBeachRoadTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm sun-baked cartoon asphalt
  ctx.fillStyle = '#3c434f';
  ctx.fillRect(0, 0, W, H);

  // Subtle asphalt grain
  for (let i = 0; i < 900; i++) {
    const px = hash01(i * 3.17) * W;
    const py = hash01(i * 7.83) * H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(12,16,22,0.08)';
    ctx.fillRect(px, py, 2.5, 2.5);
  }

  // Solid crisp white outer road edge lines (top & bottom of UV V)
  ctx.fillStyle = '#edf2f7';
  ctx.fillRect(0, 14, W, 8);
  ctx.fillRect(0, H - 22, W, 8);

  // Dashed sunny yellow double/center lane divider
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(24, H / 2 - 5, 92, 10);
  ctx.fillRect(152, H / 2 - 5, 80, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(22, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp Cartoon 3D coastal apartment building facade with sunlit windows & balconies */
export function createBuildingFacadeTexture(
  wallHex: string,
  trimHex: string,
  windowHex: string,
  cols = 4,
  floors = 8
): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base wall color with subtle warm vertical sun gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
  wallGrad.addColorStop(0, wallHex);
  wallGrad.addColorStop(1, trimHex);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, W, H);

  const padX = 14;
  const padTop = 18;
  const groundH = 68;
  const usableH = H - padTop - groundH;
  const cellW = (W - padX * 2) / cols;
  const cellH = usableH / floors;

  for (let f = 0; f < floors; f++) {
    const y0 = padTop + f * cellH;

    // Subtle concrete floor ledge / balcony slab strip
    ctx.fillStyle = trimHex;
    ctx.fillRect(4, y0 + cellH - 8, W - 8, 6);
    ctx.fillStyle = 'rgba(20, 32, 48, 0.14)';
    ctx.fillRect(4, y0 + cellH - 2, W - 8, 2);

    for (let c = 0; c < cols; c++) {
      const x0 = padX + c * cellW + 5;
      const wW = cellW - 10;
      const wH = cellH - 16;
      const wy = y0 + 5;

      // Window frame shadow
      ctx.fillStyle = 'rgba(18, 32, 52, 0.32)';
      ctx.fillRect(x0 - 2, wy - 2, wW + 4, wH + 4);

      // Sunlit turquoise/sky-reflecting glass pane
      const glassGrad = ctx.createLinearGradient(x0, wy, x0 + wW, wy + wH);
      glassGrad.addColorStop(0, '#99e9f2');
      glassGrad.addColorStop(0.42, windowHex);
      glassGrad.addColorStop(1, '#1b3a5c');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(x0, wy, wW, wH);

      // Crisp cartoon diagonal glass sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x0 + 2, wy + 2);
      ctx.lineTo(x0 + wW * 0.55, wy + 2);
      ctx.lineTo(x0 + 2, wy + wH * 0.65);
      ctx.closePath();
      ctx.fill();

      // Balcony glass railing bar on lower third
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fillRect(x0 - 1, wy + wH * 0.68, wW + 2, 3);
    }
  }

  // Ground-floor beachfront lobby / cafe storefront
  ctx.fillStyle = '#2b3444';
  ctx.fillRect(0, H - groundH, W, groundH);
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, H - groundH, W, 6);
  // Warm glowing lobby windows
  for (let i = 0; i < 3; i++) {
    const gx = 16 + i * 78;
    ctx.fillStyle = '#ffe8a3';
    ctx.fillRect(gx, H - groundH + 16, 60, groundH - 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(gx + 4, H - groundH + 20, 18, groundH - 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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
  g.addColorStop(0.0, 'rgba(42, 24, 8, 0.84)');
  g.addColorStop(0.42, 'rgba(56, 35, 14, 0.56)');
  g.addColorStop(0.75, 'rgba(72, 46, 18, 0.2)');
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
