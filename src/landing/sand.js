// The sand of the hourglass: 60 round grains that fall, push each other and pile up.
// Lengths are in the units of the drawing; the neck is at y = 0 and down is positive.
export const GRAINS = 60;
export const R = 11;
export const HALF = 232; // from the neck to each end
export const BELLY = 126;
const NECK = 15;
const CURVE = 128;
const GATE = 30;

export const width = (y) => { const u = Math.min(1, Math.abs(y) / CURVE); return NECK + (BELLY - NECK) * u * u * (3 - 2 * u); };
const slope = (y) => { const u = Math.min(1, Math.abs(y) / CURVE); return (Math.sign(y) * (BELLY - NECK) * 6 * u * (1 - u)) / CURVE; };

export function createSand(random = Math.random) {
  const grains = Array.from({ length: GRAINS }, (_, i) => {
    const x = ((i % 8) - 3.5) * 24 + random() * 4;
    const y = -HALF + 16 + Math.floor(i / 8) * 22;
    return { x, y, px: x, py: y, down: false, falling: false, shade: random() };
  });
  let waiting = 0;
  let pause = 0;

  /** `turn` is how far the glass is turned over, 0 to PI. Returns how far the fastest grain moved. */
  function move(turn = 0) {
    if (waiting && --pause <= 0) {
      const next = grains.filter((g) => !g.down).sort((a, b) => b.y - a.y)[0];
      if (next) { next.down = true; next.falling = true; }
      waiting -= 1; pause = 7;
    }
    const gx = Math.sin(turn) * 0.42;
    const gy = Math.cos(turn) * 0.42;
    for (const g of grains) {
      const vx = (g.x - g.px) * 0.985; const vy = (g.y - g.py) * 0.985;
      g.px = g.x; g.py = g.y;
      g.x += vx + gx; g.y += vy + gy;
      if (g.falling) { g.x *= 0.82; if (g.y < 0) g.y += 1.4; if (g.y > 26) g.falling = false; }
    }
    for (let round = 0; round < 7; round += 1) {
      for (let i = 0; i < GRAINS; i += 1) {
        const a = grains[i];
        if (a.falling) continue;
        for (let k = i + 1; k < GRAINS; k += 1) {
          const b = grains[k];
          if (b.falling || a.down !== b.down) continue;
          const dx = b.x - a.x; const dy = b.y - a.y;
          const far = dx * dx + dy * dy;
          if (far >= 4 * R * R || far === 0) continue;
          const d = Math.sqrt(far); const push = ((2 * R - d) / d) * 0.5;
          a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
        }
      }
      for (const g of grains) {
        if (!g.falling) {
          const s = slope(g.y); const cos = 1 / Math.hypot(1, s);
          const over = (Math.abs(g.x) - width(g.y)) * cos + R;
          if (over > 0) { g.x -= Math.sign(g.x) * cos * over; g.y += s * cos * over; }
          if (g.down) g.y = Math.max(GATE, g.y); else g.y = Math.min(-GATE, g.y);
        }
        g.y = Math.min(HALF - R, Math.max(-HALF + R, g.y));
      }
    }
    // Rubbing against each other makes them come to rest.
    let fastest = 0;
    for (const g of grains) {
      const v = Math.hypot(g.x - g.px, g.y - g.py);
      if (v < 0.5 && !g.falling) { g.px = g.x - (g.x - g.px) * 0.6; g.py = g.y - (g.y - g.py) * 0.6; }
      fastest = Math.max(fastest, v);
    }
    return waiting ? 9 : fastest;
  }

  return {
    grains, move,
    pour(count) { waiting += count; },
    /** After turning the glass over: what was below is above. */
    turned() {
      waiting = 0;
      for (const g of grains) { g.x = -g.x; g.y = -g.y; g.px = -g.px; g.py = -g.py; g.falling = false; g.down = g.y > 0; }
    },
    busy: () => waiting > 0 || grains.some((g) => g.falling),
  };
}
