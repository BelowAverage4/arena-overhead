/*
 * CPU twin of the atmosphere shader. Used once per frame to derive the colour of direct
 * light, the ambient light the clouds receive, and the exposure.
 * Distances in km.
 */
import type { Vec3 } from "./astro";

const RP = 6371;
const RA = 6471;
const HR = 8;
const HM = 1.2;
const BR: Vec3 = [5.5e-3, 13.0e-3, 22.4e-3];
const BM = 8e-3;
const BO: Vec3 = [0.65e-3, 1.881e-3, 0.085e-3];
const G = 0.76;
export const SUN_INTENSITY = 22;

const ozone = (h: number) => Math.max(0, 1 - Math.abs(h - 25) / 15);

function exitDistance(px: number, py: number, pz: number, dx: number, dy: number, dz: number) {
  const b = px * dx + py * dy + pz * dz;
  const c = px * px + py * py + pz * pz - RA * RA;
  return -b + Math.sqrt(Math.max(b * b - c, 0));
}

/** Optical depth (rayleigh, mie, ozone) from a point toward a direction, out of the atmosphere. */
function depth(px: number, py: number, pz: number, dx: number, dy: number, dz: number, steps: number): Vec3 {
  const L = exitDistance(px, py, pz, dx, dy, dz);
  let r = 0, m = 0, o = 0, prev = 0;
  for (let i = 0; i < steps; i++) {
    const f = (i + 1) / steps;
    const t1 = L * f * f;
    const ds = t1 - prev;
    const t = prev + ds * 0.5;
    prev = t1;
    const x = px + dx * t, y = py + dy * t, z = pz + dz * t;
    const h = Math.max(Math.sqrt(x * x + y * y + z * z) - RP, -40);
    r += Math.exp(-h / HR) * ds;
    m += Math.exp(-h / HM) * ds;
    o += ozone(Math.max(h, 0)) * ds;
  }
  return [r, m, o];
}

/** Fraction of sunlight that reaches altitude `h` when the sun stands at `alt` radians. */
export function transmittance(alt: number, h: number): Vec3 {
  const [r, m, o] = depth(0, RP + h, 0, Math.cos(alt), Math.sin(alt), 0, 48);
  return [
    Math.exp(-(BR[0] * r + BM * 1.1 * m + BO[0] * o)),
    Math.exp(-(BR[1] * r + BM * 1.1 * m + BO[1] * o)),
    Math.exp(-(BR[2] * r + BM * 1.1 * m + BO[2] * o)),
  ];
}

/** Single-scattered sky radiance looking along `d` (y up, d.y >= 0). */
export function skyRadiance(d: Vec3, sun: Vec3): Vec3 {
  const N = 12, M = 5;
  const oy = RP + 0.3;
  const L = exitDistance(0, oy, 0, d[0], d[1], d[2]);
  let odR = 0, odM = 0, odO = 0, prev = 0;
  const sumR: Vec3 = [0, 0, 0];
  const sumM: Vec3 = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const f = (i + 1) / N;
    const t1 = L * f * f;
    const ds = t1 - prev;
    const t = prev + ds * 0.5;
    prev = t1;
    const x = d[0] * t, y = oy + d[1] * t, z = d[2] * t;
    const h = Math.max(Math.sqrt(x * x + y * y + z * z) - RP, 0);
    const dR = Math.exp(-h / HR) * ds;
    const dM = Math.exp(-h / HM) * ds;
    odR += dR;
    odM += dM;
    odO += ozone(h) * ds;
    const [jR, jM, jO] = depth(x, y, z, sun[0], sun[1], sun[2], M);
    for (let c = 0; c < 3; c++) {
      const att = Math.exp(-(BR[c] * (odR + jR) + BM * 1.1 * (odM + jM) + BO[c] * (odO + jO)));
      sumR[c] += dR * att;
      sumM[c] += dM * att;
    }
  }
  const mu = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2];
  const pR = (3 / (16 * Math.PI)) * (1 + mu * mu);
  const g2 = G * G;
  const pM =
    ((3 / (8 * Math.PI)) * ((1 - g2) * (1 + mu * mu))) /
    ((2 + g2) * Math.pow(1 + g2 - 2 * G * mu, 1.5));
  return [
    SUN_INTENSITY * (pR * BR[0] * sumR[0] + pM * BM * sumM[0]),
    SUN_INTENSITY * (pR * BR[1] * sumR[1] + pM * BM * sumM[1]),
    SUN_INTENSITY * (pR * BR[2] * sumR[2] + pM * BM * sumM[2]),
  ];
}
