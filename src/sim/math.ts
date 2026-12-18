import type { Vec3 } from '../game/types';

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function lengthVec3(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function lengthXZ(v: Vec3): number {
  return Math.hypot(v.x, v.z);
}

export function distVec3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function distXZ(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function normalizeVec3(v: Vec3): Vec3 {
  const len = lengthVec3(v);
  if (len < 1e-6) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Solves initial velocity to launch from `start` to `target` in `flightTime` seconds
 * under vertical gravity `g` (approximating gentle air drag compensation).
 */
export function solveBallisticVelocity(
  start: Vec3,
  target: Vec3,
  flightTime: number,
  gravity: number,
  drag = 0.055
): Vec3 {
  const t = Math.max(0.22, flightTime);
  // Compensate slightly for linear air drag over flight time
  const dragComp = 1 + drag * t * 0.5;
  const vx = ((target.x - start.x) / t) * dragComp;
  const vz = ((target.z - start.z) / t) * dragComp;
  const vy = ((target.y - start.y + 0.5 * gravity * t * t) / t) * (1 + drag * t * 0.22);
  return { x: vx, y: vy, z: vz };
}
