import { WORLD_W, WORLD_H, OBSTACLES } from './config.js';

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function pointInObstacle(x, y, pad = 0) {
  if (x < pad || x > WORLD_W - pad || y < pad || y > WORLD_H - pad) return true;
  for (const r of OBSTACLES) {
    if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) {
      return true;
    }
  }
  return false;
}

export function resolveCircleWalls(x, y, radius) {
  let nx = clamp(x, radius + 12, WORLD_W - radius - 12);
  let ny = clamp(y, radius + 12, WORLD_H - radius - 12);

  for (const r of OBSTACLES) {
    const cx = clamp(nx, r.x, r.x + r.w);
    const cy = clamp(ny, r.y, r.y + r.h);
    const dx = nx - cx;
    const dy = ny - cy;
    const d2 = dx * dx + dy * dy;

    if (d2 < radius * radius) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        nx += (dx / d) * (radius - d);
        ny += (dy / d) * (radius - d);
      } else {
        // Inside rect fallback: push toward nearest edge
        const left = Math.abs(nx - r.x);
        const right = Math.abs(r.x + r.w - nx);
        const top = Math.abs(ny - r.y);
        const bottom = Math.abs(r.y + r.h - ny);
        const m = Math.min(left, right, top, bottom);
        if (m === left) nx = r.x - radius;
        else if (m === right) nx = r.x + r.w + radius;
        else if (m === top) ny = r.y - radius;
        else ny = r.y + r.h + radius;
      }
    }
  }

  return { x: nx, y: ny };
}

export function hasLineOfSight(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by);
  const steps = Math.max(1, Math.ceil(d / 24));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointInObstacle(ax + (bx - ax) * t, ay + (by - ay) * t, 4)) {
      return false;
    }
  }
  return true;
}
