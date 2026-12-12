import * as THREE from "three";

/* Tileable Perlin / Worley noise baked into textures that drive the cloud shapes. */

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAD = (() => {
  const r = mulberry(90210);
  const g = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const z = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    g[i * 3] = Math.cos(a) * s;
    g[i * 3 + 1] = Math.sin(a) * s;
    g[i * 3 + 2] = z;
  }
  return g;
})();

function gdot(gx: number, gy: number, gz: number, seed: number, dx: number, dy: number, dz: number) {
  let h = Math.imul(gx, 374761393) ^ Math.imul(gy, 668265263) ^ Math.imul(gz, 1440662683) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  const i = (h & 255) * 3;
  return GRAD[i] * dx + GRAD[i + 1] * dy + GRAD[i + 2] * dz;
}

const wrap = (v: number, p: number) => ((v % p) + p) % p;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient noise, periodic with period `P` on every axis. */
function perlin(x: number, y: number, z: number, P: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const x0 = wrap(xi, P), y0 = wrap(yi, P), z0 = wrap(zi, P);
  const x1 = (x0 + 1) % P, y1 = (y0 + 1) % P, z1 = (z0 + 1) % P;
  const u = fade(xf), v = fade(yf), w = fade(zf);

  const n000 = gdot(x0, y0, z0, seed, xf, yf, zf);
  const n100 = gdot(x1, y0, z0, seed, xf - 1, yf, zf);
  const n010 = gdot(x0, y1, z0, seed, xf, yf - 1, zf);
  const n110 = gdot(x1, y1, z0, seed, xf - 1, yf - 1, zf);
  const n001 = gdot(x0, y0, z1, seed, xf, yf, zf - 1);
  const n101 = gdot(x1, y0, z1, seed, xf - 1, yf, zf - 1);
  const n011 = gdot(x0, y1, z1, seed, xf, yf - 1, zf - 1);
  const n111 = gdot(x1, y1, z1, seed, xf - 1, yf - 1, zf - 1);

  const a = n000 + u * (n100 - n000);
  const b = n010 + u * (n110 - n010);
  const c = n001 + u * (n101 - n001);
  const d = n011 + u * (n111 - n011);
  const e = a + v * (b - a);
  const f = c + v * (d - c);
  return e + w * (f - e);
}

function featurePoints(P: number, seed: number) {
  const r = mulberry(seed);
  const pts = new Float32Array(P * P * P * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = r();
  return pts;
}

/** Distance to the nearest feature point, periodic with period `P`. */
function worley(x: number, y: number, z: number, P: number, pts: Float32Array) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let best = 9;
  for (let dz = -1; dz <= 1; dz++) {
    const cz = zi + dz;
    const wz = wrap(cz, P);
    for (let dy = -1; dy <= 1; dy++) {
      const cy = yi + dy;
      const wy = wrap(cy, P);
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx;
        const idx = (wrap(cx, P) + P * (wy + P * wz)) * 3;
        const px = cx + pts[idx] - x;
        const py = cy + pts[idx + 1] - y;
        const pz = cz + pts[idx + 2] - z;
        const d2 = px * px + py * py + pz * pz;
        if (d2 < best) best = d2;
      }
    }
  }
  return Math.min(1, Math.sqrt(best));
}

/** Stretch a float field to 0..255 between its 1st and 99th percentile. */
function stretch(src: Float32Array, dst: Uint8Array, channel: number) {
  const n = src.length;
  const step = Math.max(1, Math.floor(n / 24000));
  const s: number[] = [];
  for (let i = 0; i < n; i += step) s.push(src[i]);
  s.sort((a, b) => a - b);
  const lo = s[Math.floor(s.length * 0.01)];
  const hi = s[Math.floor(s.length * 0.99)];
  const k = 255 / Math.max(hi - lo, 1e-6);
  for (let i = 0; i < n; i++) {
    const v = (src[i] - lo) * k;
    dst[i * 4 + channel] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
}

/**
 * Volume texture.
 *   R: Perlin fbm eroded by Worley (base cloud shape)
 *   G: Worley fbm (billowy detail)
 *   B: Perlin fbm
 */
export function makeNoise3D(N = 64, seed = 7): THREE.Data3DTexture {
  const total = N * N * N;
  const R = new Float32Array(total);
  const G = new Float32Array(total);
  const B = new Float32Array(total);

  const w4 = featurePoints(4, seed + 1);
  const w8 = featurePoints(8, seed + 2);
  const w16 = featurePoints(16, seed + 3);
  const v6 = featurePoints(6, seed + 4);
  const v12 = featurePoints(12, seed + 5);
  const v20 = featurePoints(20, seed + 6);

  let i = 0;
  for (let z = 0; z < N; z++) {
    const w = (z + 0.5) / N;
    for (let y = 0; y < N; y++) {
      const v = (y + 0.5) / N;
      for (let x = 0; x < N; x++, i++) {
        const u = (x + 0.5) / N;
        const pf =
          (perlin(u * 4, v * 4, w * 4, 4, seed) +
            0.5 * perlin(u * 8, v * 8, w * 8, 8, seed + 11) +
            0.25 * perlin(u * 16, v * 16, w * 16, 16, seed + 23)) /
          1.75;
        const wl =
          (1 - worley(u * 4, v * 4, w * 4, 4, w4)) * 0.625 +
          (1 - worley(u * 8, v * 8, w * 8, 8, w8)) * 0.25 +
          (1 - worley(u * 16, v * 16, w * 16, 16, w16)) * 0.125;
        const wh =
          (1 - worley(u * 6, v * 6, w * 6, 6, v6)) * 0.625 +
          (1 - worley(u * 12, v * 12, w * 12, 12, v12)) * 0.25 +
          (1 - worley(u * 20, v * 20, w * 20, 20, v20)) * 0.125;
        R[i] = pf - 0.42 * (1 - wl);
        G[i] = wh;
        B[i] = pf;
      }
    }
  }

  const data = new Uint8Array(total * 4);
  stretch(R, data, 0);
  stretch(G, data, 1);
  stretch(B, data, 2);
  for (let j = 0; j < total; j++) data[j * 4 + 3] = 255;

  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Flat texture.
 *   R: broad Perlin fbm      G: fine Perlin fbm
 *   B: Worley cells          A: second fine Perlin fbm
 */
export function makeNoise2D(N = 256, seed = 31): THREE.DataTexture {
  const total = N * N;
  const R = new Float32Array(total);
  const G = new Float32Array(total);
  const B = new Float32Array(total);
  const A = new Float32Array(total);
  const cells = featurePoints(16, seed + 9);

  const fbm = (u: number, v: number, base: number, octaves: number, s: number) => {
    let sum = 0, amp = 1, p = base;
    for (let o = 0; o < octaves; o++) {
      sum += amp * perlin(u * p, v * p, 0.37 + o * 1.7, p, s + o * 17);
      amp *= 0.5;
      p *= 2;
    }
    return sum;
  };

  let i = 0;
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / N;
    for (let x = 0; x < N; x++, i++) {
      const u = (x + 0.5) / N;
      R[i] = fbm(u, v, 4, 4, seed);
      G[i] = fbm(u, v, 8, 5, seed + 101);
      B[i] = 1 - worley(u * 16, v * 16, 0.5, 16, cells);
      A[i] = fbm(u, v, 6, 5, seed + 211);
    }
  }

  const data = new Uint8Array(total * 4);
  stretch(R, data, 0);
  stretch(G, data, 1);
  stretch(B, data, 2);
  stretch(A, data, 3);

  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
