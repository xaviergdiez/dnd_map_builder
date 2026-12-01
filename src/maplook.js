/* How the battle map LOOKS, apart from what it is.

   battlemap.js says where the walls, doors and rooms are; BattleMap.jsx draws
   them. This module holds the pure decisions in between that the drawing
   needs and a test can check: what a wall is made of on a given ground, which
   sides of a square are partitions rather than hull, which room a square
   belongs to (so each room can lay its floor its own way round), and the soft
   noise that breaks up a tiled floor.

   WHY ANY OF IT. A floor here is one 1024px tile repeated. At a projector's
   ~34px a square that tile comes round every 30 squares, and on a big deck
   the eye finds the repeat before it finds the room. Walls were one steel
   grey on every ground, jungle and ice shelf included, and flat: no height,
   no shadow, so a deck read as a floor plan rather than a place. Everything
   here is about those two things, and none of it changes a rule.

   Ported from the Rogue Trader builder, where a map is a "deck" and its
   outer wall the "hull". Pure. See maplook.check.mjs. */

import { cellKey, WALL_EAST, WALL_SOUTH } from './battlemap.js';

/* ------------------------------ wall looks ------------------------------
   Three colours per ground: the wall's body, the edge that catches the light
   (the map is lit from the top left, like nearly every printed battle map, so
   the eye reads height without being told), and the edge in shadow.

   The built-in grounds are chosen by eye against their own floors: dressed
   stone in a dungeon, pale marble in a crypt, timber in a tavern, hedge and
   trunk in a forest, ice on the tundra. A ground the DM generated or uploaded
   has no entry, so
   its wall is read off its own floor colour: a darker, denser version of the
   ground, which is what a rock face or a hedge looks like next to the earth
   it stands in. */
export const STEEL = { wall: '#3e444f', light: '#66707e', dark: '#12151a' };

export const WALL_LOOKS = {
  dungeon: { wall: '#4a4740', light: '#7d776a', dark: '#16140f' },
  catacombs: { wall: '#8c867a', light: '#c9c2b2', dark: '#3a362f' },
  cavern: { wall: '#3d3a33', light: '#6c665a', dark: '#14120e' },
  volcanic: { wall: '#2a2624', light: '#5a4a40', dark: '#0a0807' },
  tavern: { wall: '#4a3727', light: '#86694c', dark: '#1a120b' },
  forest: { wall: '#2c3320', light: '#566240', dark: '#0f120a' },
  swamp: { wall: '#2e2f24', light: '#5a5c45', dark: '#10110c' },
  desert: { wall: '#7a5f40', light: '#b08d62', dark: '#33271a' },
  tundra: { wall: '#62798a', light: '#b3c6d2', dark: '#253540' },
  cobbles: { wall: '#4f4a42', light: '#857d70', dark: '#1a1814' },
};

const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => clampByte(v).toString(16).padStart(2, '0')).join('');

export function parseHex(hex) {
  const m = typeof hex === 'string' && /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/* A wall for a ground that has no entry above, read off its floor colour. */
export function wallLookFromFloor(fallback) {
  const c = parseHex(fallback);
  if (!c) return STEEL;
  const lum = (c.r + c.g + c.b) / 3;
  // A dark floor still needs a wall that reads against the void around it,
  // so the darkest grounds are lifted before they are shaded.
  const lift = lum < 40 ? 28 : 0;
  const base = { r: c.r * 0.62 + lift, g: c.g * 0.62 + lift, b: c.b * 0.62 + lift };
  return {
    wall: toHex(base.r, base.g, base.b),
    light: toHex(base.r * 1.55 + 18, base.g * 1.55 + 18, base.b * 1.55 + 18),
    dark: toHex(base.r * 0.35, base.g * 0.35, base.b * 0.35),
  };
}

export function wallLook(theme) {
  if (!theme) return STEEL;
  return WALL_LOOKS[theme.id] || wallLookFromFloor(theme.fallback);
}

/* ------------------------------ wall sides ------------------------------
   Which sides of a square are partitions (thin walls put up on a grid line
   between two squares of deck) rather than the edge of the deck. A
   partition is drawn thinner than a hull wall, so the shape of the ship
   reads from across the table before the rooms inside it do.

   Bits as in battlemap.js: N 1, E 2, S 4, W 8. Each thin wall is stored
   once, by the square west or north of it. */
export function thinSides(walls, x, y) {
  if (!walls) return 0;
  const at = (cx, cy) => walls[cellKey(cx, cy)] || 0;
  return ((at(x, y - 1) & WALL_SOUTH) ? 1 : 0)
    | ((at(x, y) & WALL_EAST) ? 2 : 0)
    | ((at(x, y) & WALL_SOUTH) ? 4 : 0)
    | ((at(x - 1, y) & WALL_EAST) ? 8 : 0);
}

/* ------------------------------ rooms ------------------------------
   Every square of deck, labelled with the room it is in: squares joined
   without crossing a partition, with a doorway as the boundary. A door
   square is a room of its own (its art covers it anyway).

   The label is the key of the room's first square in reading order, so it
   stays the same while a room keeps its top-left corner, however the rest of
   the deck changes. Used to give each room its own way round for the floor
   tile: a seamless tile turned or mirrored is still seamless, and the walls
   and doorways hide the joins between rooms. */
export function floorRooms(floor, doors = {}, walls = {}) {
  /* On flat arrays rather than string keys: it runs every time the floor
     changes, a deck can be 500 x 500, and the string version took most of a
     second there, which a GM painting a corridor would feel on every stroke. */
  const keys = Object.keys(floor || {}).filter((k) => floor[k]);
  if (!keys.length) return { size: 0, at: () => null, get: () => undefined };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const xs = new Int32Array(keys.length), ys = new Int32Array(keys.length);
  keys.forEach((k, i) => {
    const c = k.indexOf(',');
    const x = +k.slice(0, c), y = +k.slice(c + 1);
    xs[i] = x; ys[i] = y;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  });
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  // 0 = not deck, 1 = deck, 2 = door.
  const kind = new Uint8Array(W * H);
  for (let i = 0; i < keys.length; i++) kind[(ys[i] - y0) * W + (xs[i] - x0)] = doors && doors[keys[i]] ? 2 : 1;
  // Thin walls as bits on the square that owns them (east 1, south 2).
  const wall = new Uint8Array(W * H);
  for (const k of Object.keys(walls || {})) {
    const c = k.indexOf(',');
    const x = +k.slice(0, c) - x0, y = +k.slice(c + 1) - y0;
    if (x >= 0 && y >= 0 && x < W && y < H) wall[y * W + x] = walls[k] & (WALL_EAST | WALL_SOUTH);
  }
  const label = new Int32Array(W * H).fill(-1);
  const stack = new Int32Array(W * H);
  // Reading order, so a room is labelled by its first square: top row first, then left to right.
  for (let i = 0; i < W * H; i++) {
    if (!kind[i] || label[i] !== -1) continue;
    label[i] = i;
    if (kind[i] === 2) continue;      // a door is a room of its own
    let top = 0;
    stack[top++] = i;
    while (top) {
      const j = stack[--top];
      const x = j % W, y = (j - x) / W;
      // north, east, south, west, each with the wall bit that would stop it
      if (y > 0) { const n = j - W; if (kind[n] === 1 && label[n] === -1 && !(wall[n] & WALL_SOUTH)) { label[n] = i; stack[top++] = n; } }
      if (x < W - 1) { const n = j + 1; if (kind[n] === 1 && label[n] === -1 && !(wall[j] & WALL_EAST)) { label[n] = i; stack[top++] = n; } }
      if (y < H - 1) { const n = j + W; if (kind[n] === 1 && label[n] === -1 && !(wall[j] & WALL_SOUTH)) { label[n] = i; stack[top++] = n; } }
      if (x > 0) { const n = j - 1; if (kind[n] === 1 && label[n] === -1 && !(wall[n] & WALL_EAST)) { label[n] = i; stack[top++] = n; } }
    }
  }
  const keyOf = (l) => `${x0 + (l % W)},${y0 + Math.floor(l / W)}`;
  const at = (x, y) => {
    const lx = x - x0, ly = y - y0;
    if (lx < 0 || ly < 0 || lx >= W || ly >= H) return null;
    const l = label[ly * W + lx];
    return l === -1 ? null : keyOf(l);
  };
  return {
    size: keys.length,
    at,
    get: (k) => { const c = k.indexOf(','); return at(+k.slice(0, c), +k.slice(c + 1)) || undefined; },
  };
}

/* FNV-1a, as mapgen.js seeds; any string to a 32-bit number. */
export function hash32(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* One of the eight ways a square tile can lie (four turns, mirrored or
   not), plus where the tile starts, for a room. `size` is the tile's side in
   map pixels. Returned as the six numbers of a 2D matrix: a, b, c, d, e, f. */
export function roomTileTransform(roomKey, groundId, size) {
  const h = hash32(`${groundId}|${roomKey}`);
  const turn = h & 3, flip = (h >> 2) & 1;
  const ox = ((h >>> 8) & 1023) / 1024 * size, oy = ((h >>> 18) & 1023) / 1024 * size;
  const cos = [1, 0, -1, 0][turn], sin = [0, 1, 0, -1][turn];
  const fx = flip ? -1 : 1;
  return [cos * fx, sin * fx, -sin, cos, ox, oy];
}

/* ------------------------------ grime ------------------------------
   Wrapping value noise: a size x size field that tiles seamlessly, smooth at
   the scale of `cells` lattice points across. Two of these at unrelated
   scales, laid as a faint darkening over the floor, give it the stains and
   wear of use and hide the floor tile's repeat, because the three periods
   only line up every few hundred squares. */
export function noiseTile(size, cells, seed = 1) {
  const n = Math.max(2, Math.floor(cells));
  let s = hash32('grime' + seed) || 1;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  const lattice = Array.from({ length: n * n }, rand);
  const at = (i, j) => lattice[((j % n) + n) % n * n + ((i % n) + n) % n];
  const smooth = (t) => t * t * (3 - 2 * t);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const gy = (y / size) * n, j = Math.floor(gy), ty = smooth(gy - j);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * n, i = Math.floor(gx), tx = smooth(gx - i);
      const top = at(i, j) + (at(i + 1, j) - at(i, j)) * tx;
      const bot = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx;
      out[y * size + x] = top + (bot - top) * ty;
    }
  }
  return out;
}

/* How hard the grime is laid on a ground. A scrubbed bright deck (the T'au
   station, the medicae ward) is clean on purpose; the wash already says how
   bright a floor is, so the grime follows it. */
export function grimeStrength(theme) {
  const wash = theme && Number.isFinite(theme.wash) ? theme.wash : 0.25;
  // Kept faint: on a dark plate a heavy stain only muddies the floor, and the
  // point is to break the repeat, not to dim the deck.
  return Math.max(0.06, Math.min(0.14, wash * 0.5));
}

/* ------------------------------ the shape of the hull ------------------------------

   A deck is squares, and its outline is stepped at every corner. That is
   right for a ship's compartments and wrong for a cave. So the outline the
   hull wall is DRAWN along can be shaped, while every rule (movement, sight,
   cover, the fog) stays on the squares:

     'square'   as it always was
     'chamfer'  every outer corner cut at 45 degrees, as a ship's plating is
     'organic'  rock: the edge wanders inward by a little, never outward past
                the squares, and the corners are worn round

   The shaped line only ever moves INTO the deck, never out past its squares,
   so the floor under it is always there to cut back to, and nothing drawn
   claims a square that is not deck. (At an inner corner the smoothing may
   lean a hair into the void; that sliver is drawn as wall.)

   floorLoops traces the outline: every edge between deck and not-deck, joined
   into closed loops with the deck on the RIGHT of the direction of travel
   (screen coordinates, y down). An island room is one loop; a room round a
   pillar of void is two, the inner one running the other way. Where two
   squares touch only at a corner, the trace turns right, so they stay two
   loops rather than one figure of eight.

   floor: { 'x,y': true }. Loops are arrays of corner points {x, y}, in
   squares, with the points along straight runs left out. */
export function floorLoops(floor) {
  // Corners keyed by number, not by text: a big cave has a hundred thousand.
  const key = (x, y) => (y + 2) * 1048576 + (x + 2);
  const out = new Map();     // a start corner -> edges leaving it
  const add = (ax, ay, bx, by) => {
    const k = key(ax, ay);
    const list = out.get(k);
    const e = { ax, ay, bx, by, used: false };
    if (list) list.push(e); else out.set(k, [e]);
  };
  for (const k of Object.keys(floor)) {
    if (!floor[k]) continue;
    const [x, y] = k.split(',').map(Number);
    const has = (dx, dy) => Boolean(floor[(x + dx) + ',' + (y + dy)]);
    // Clockwise round the square on screen, so the square is on the right.
    if (!has(0, -1)) add(x, y, x + 1, y);
    if (!has(1, 0)) add(x + 1, y, x + 1, y + 1);
    if (!has(0, 1)) add(x + 1, y + 1, x, y + 1);
    if (!has(-1, 0)) add(x, y + 1, x, y);
  }
  const loops = [];
  for (const list of out.values()) {
    for (const first of list) {
      if (first.used) continue;
      const pts = [];
      let e = first;
      while (e && !e.used) {
        e.used = true;
        pts.push({ x: e.ax, y: e.ay });
        const dx = e.bx - e.ax, dy = e.by - e.ay;
        // Right first, then straight on, then left.
        let best = null, bestRank = 9;
        for (const n of out.get(key(e.bx, e.by)) || []) {
          if (n.used) continue;
          const cross = dx * (n.by - n.ay) - dy * (n.bx - n.ax);
          const rank = cross > 0 ? 0 : cross === 0 ? 1 : 2;
          if (rank < bestRank) { best = n; bestRank = rank; }
        }
        e = best;
      }
      // Only the corners: drop a point where the line runs straight through.
      const n = pts.length;
      const corners = pts.filter((p, i) => {
        const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
        return (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x) !== 0;
      });
      if (corners.length >= 3) loops.push(corners);
    }
  }
  return loops;
}

// Smooth value noise on the plane, 0..1, the same at the same point however
// it is reached: two rooms sharing nothing still agree about a corner.
const SEED_NUM = new Map();
function noise2(x, y, seed) {
  let sn = SEED_NUM.get(seed);
  if (sn === undefined) { sn = hash32(seed) | 0; SEED_NUM.set(seed, sn); }
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (i, j) => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + sn) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  };
  const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

// Is the corner at b, coming from a and going to c, an outer one? With the
// deck on the right, a right turn is.
const convexAt = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0;

export const OUTLINE_STYLES = ['square', 'chamfer', 'organic'];
export const CHAMFER_CUT = 0.35;      // squares cut off each outer corner
export const ORGANIC_REACH = 0.2;     // how far rock wanders in from the squares
const ORGANIC_ROUND = 0.45;
const ORGANIC_STEP = 0.25;

/* One loop, shaped. Returns points in squares, in the same order. */
export function shapeLoop(loop, style, seed = 'rock') {
  const n = loop.length;
  if (style !== 'chamfer' && style !== 'organic') return loop.slice();
  const cut = style === 'chamfer' ? CHAMFER_CUT : ORGANIC_ROUND;
  // Outer corners cut: the corner replaced by a point back along each side.
  const cutPts = [];
  for (let i = 0; i < n; i++) {
    const a = loop[(i - 1 + n) % n], b = loop[i], c = loop[(i + 1) % n];
    if (!convexAt(a, b, c)) { cutPts.push({ x: b.x, y: b.y, corner: true }); continue; }
    const la = Math.hypot(b.x - a.x, b.y - a.y), lc = Math.hypot(c.x - b.x, c.y - b.y);
    // Never more than a third of a side, so a one-square stub keeps a flat
    // end rather than coming to a point (and two cuts never cross).
    const ka = Math.min(cut, la / 3), kc = Math.min(cut, lc / 3);
    cutPts.push({ x: b.x + ((a.x - b.x) / la) * ka, y: b.y + ((a.y - b.y) / la) * ka });
    cutPts.push({ x: b.x + ((c.x - b.x) / lc) * kc, y: b.y + ((c.y - b.y) / lc) * kc });
  }
  if (style === 'chamfer') return cutPts.map(({ x, y }) => ({ x, y }));

  // Rock: walk the cut outline in short steps, push each step in along the
  // side's inward normal by a wandering amount, then wear it smooth.
  const dense = [];
  const m = cutPts.length;
  for (let i = 0; i < m; i++) {
    const a = cutPts[i], b = cutPts[(i + 1) % m];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    // The deck is on the right: in screen coordinates that is (-uy, ux).
    const nx = -uy, ny = ux;
    const steps = Math.max(1, Math.round(len / ORGANIC_STEP));
    for (let s = 0; s < steps; s++) {
      const t = (s / steps) * len;
      const px = a.x + ux * t, py = a.y + uy * t;
      const d = ORGANIC_REACH * (0.65 * noise2(px * 1.3, py * 1.3, seed) + 0.35 * noise2(px * 3.1, py * 3.1, seed + '2'));
      dense.push({ x: px + nx * d, y: py + ny * d });
    }
  }
  let pts = dense;
  for (let pass = 0; pass < 2; pass++) {
    const next = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      next.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 });
      next.push({ x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 });
    }
    pts = next;
  }
  return pts;
}

/* The deck's outline, traced and shaped, remembered by the floor it was
   traced from (a deck redrawn sixty times a second traces it once per
   edit). [{ loop, shaped }] */
const OUTLINE_CACHE = new WeakMap();
export function deckOutline(floor, style, seed = 'rock') {
  if (!floor || typeof floor !== 'object') return [];
  const hit = OUTLINE_CACHE.get(floor);
  if (hit && hit.style === style && hit.seed === seed) return hit.value;
  const value = floorLoops(floor).map((loop) => ({ loop, shaped: shapeLoop(loop, style, seed) }));
  OUTLINE_CACHE.set(floor, { style, seed, value });
  return value;
}
