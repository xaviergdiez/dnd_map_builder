import assert from 'node:assert/strict';
import { MAP_THEMES, WALL_EAST, WALL_SOUTH } from './battlemap.js';
import {
  STEEL, WALL_LOOKS, wallLook, wallLookFromFloor, parseHex, thinSides, floorRooms,
  roomTileTransform, noiseTile, grimeStrength, hash32, floorLoops, shapeLoop, deckOutline, CHAMFER_CUT, ORGANIC_REACH } from './maplook.js';

// Every built-in ground has a wall of its own, and every wall colour is a colour.
for (const t of MAP_THEMES) {
  const look = wallLook(t);
  assert.ok(WALL_LOOKS[t.id], `${t.id} has a wall look`);
  for (const k of ['wall', 'light', 'dark']) assert.ok(parseHex(look[k]), `${t.id}.${k} is a hex colour`);
}
// Each built-in ground has its own material, none of them a ship's steel.
assert.notDeepEqual(wallLook({ id: 'forest' }), STEEL);
assert.notDeepEqual(wallLook({ id: 'dungeon' }), wallLook({ id: 'tundra' }));

// A generated ground's wall is read off its floor: darker than the floor, and lit lighter than it is dark.
const fen = wallLookFromFloor('#556b2f');
const lum = (h) => { const c = parseHex(h); return c.r + c.g + c.b; };
assert.ok(lum(fen.wall) < lum('#556b2f'), 'wall darker than its floor');
assert.ok(lum(fen.light) > lum(fen.wall) && lum(fen.wall) > lum(fen.dark), 'light > wall > dark');
assert.deepEqual(wallLook({ id: 'custom-x', fallback: '#556b2f' }), fen);
assert.deepEqual(wallLookFromFloor('not a colour'), STEEL);
// A near-black floor still gets a wall that is not black.
assert.ok(lum(wallLookFromFloor('#050505').wall) > 60);

// Thin walls: stored once by the square west or north of the edge, seen from both sides.
const walls = { '2,2': WALL_EAST | WALL_SOUTH };
assert.equal(thinSides(walls, 2, 2), 2 | 4, 'east and south of the owner');
assert.equal(thinSides(walls, 3, 2), 8, 'west of the square east of it');
assert.equal(thinSides(walls, 2, 3), 1, 'north of the square south of it');
assert.equal(thinSides(walls, 5, 5), 0);
assert.equal(thinSides(null, 1, 1), 0);

// Rooms: a partition splits a room, a door is its own room, labels are the room's first square.
const floor = {};
for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) floor[`${x},${y}`] = true;
const rooms = floorRooms(floor, {}, { '2,0': WALL_EAST, '2,1': WALL_EAST, '2,2': WALL_EAST });
assert.equal(rooms.get('0,2'), '0,0');
assert.equal(rooms.get('5,2'), '3,0');
assert.equal(new Set(Object.keys(floor).map((k) => rooms.get(k))).size, 2, 'two rooms either side of the partition');
assert.equal(rooms.at(4, 1), '3,0', 'looked up by x and y too');
assert.equal(rooms.at(9, 9), null, 'off the deck is no room');
const withDoor = floorRooms({ '0,0': true, '1,0': true, '2,0': true }, { '1,0': { kind: 'bulkhead', state: 'closed' } });
assert.equal(withDoor.get('1,0'), '1,0', 'a door is a room of its own');
assert.notEqual(withDoor.get('0,0'), withDoor.get('2,0'), 'a door splits the rooms it joins');
assert.equal(floorRooms({}).size, 0);

// Tile transforms: stable for a room, one of the eight orientations, offset inside the tile.
const a = roomTileTransform('3,4', 'dungeon', 1024);
assert.deepEqual(a, roomTileTransform('3,4', 'dungeon', 1024), 'same room, same lie');
const [m11, m12, m21, m22, ox, oy] = a;
assert.equal(Math.abs(m11 * m22 - m12 * m21), 1, 'a turn or a mirror, never a stretch');
assert.ok(ox >= 0 && ox < 1024 && oy >= 0 && oy < 1024);
const lies = new Set();
for (let i = 0; i < 400; i++) lies.add(roomTileTransform(`${i},0`, 'forest', 1024).slice(0, 4).join());
assert.equal(lies.size, 8, 'all eight orientations turn up');

// Grime noise tiles: the last column runs smoothly back into the first.
const size = 64, n = noiseTile(size, 4, 7);
assert.equal(n.length, size * size);
let maxStep = 0, wrapStep = 0;
for (let y = 0; y < size; y++) {
  for (let x = 1; x < size; x++) maxStep = Math.max(maxStep, Math.abs(n[y * size + x] - n[y * size + x - 1]));
  wrapStep = Math.max(wrapStep, Math.abs(n[y * size] - n[y * size + size - 1]));
}
assert.ok(wrapStep <= maxStep * 1.5, `the wrap is no bigger a step than the field takes (${wrapStep} vs ${maxStep})`);
for (const v of n) assert.ok(v >= 0 && v <= 1);
assert.deepEqual(noiseTile(16, 4, 7), noiseTile(16, 4, 7), 'seeded');

// Clean grounds get less grime than dirty ones.
assert.ok(grimeStrength({ wash: 0.14 }) < grimeStrength({ wash: 0.25 }));
assert.equal(typeof hash32('x'), 'number');

/* ---- the shape of the hull ---- */
{
  const sq = (cells) => Object.fromEntries(cells.map(([x, y]) => [x + ',' + y, true]));
  const box = (x0, y0, w, h) => { const c = []; for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) c.push([x, y]); return c; };
  // A 3x3 room is one loop of four corners, clockwise on screen.
  const room = floorLoops(sq(box(1, 1, 3, 3)));
  assert.equal(room.length, 1);
  assert.deepEqual(room[0].map((p) => [p.x, p.y]).sort(), [[1, 1], [1, 4], [4, 1], [4, 4]].sort());
  // Two rooms apart are two loops; two touching only at a corner, too.
  assert.equal(floorLoops(sq([...box(0, 0, 2, 2), ...box(5, 0, 2, 2)])).length, 2);
  assert.equal(floorLoops(sq([[0, 0], [1, 1]])).length, 2, 'a corner touch is not a join');
  // A room round a pillar of void: an outer loop and an inner one.
  const ring = box(0, 0, 3, 3).filter(([x, y]) => !(x === 1 && y === 1));
  assert.equal(floorLoops(sq(ring)).length, 2);
  // An L: six corners.
  assert.equal(floorLoops(sq([...box(0, 0, 3, 1), ...box(0, 1, 1, 2)]))[0].length, 6);

  // Chamfered: each of the four outer corners becomes two points, CHAMFER_CUT back.
  const ch = shapeLoop(room[0], 'chamfer');
  assert.equal(ch.length, 8);
  for (const p of ch) {
    const nearCorner = [[1, 1], [1, 4], [4, 1], [4, 4]].some(([x, y]) => Math.abs(Math.hypot(p.x - x, p.y - y) - CHAMFER_CUT) < 1e-9);
    assert.ok(nearCorner, 'every point is a cut back from a corner');
  }
  // An inner corner is left square: the L keeps one corner point as it was.
  const L = floorLoops(sq([...box(0, 0, 3, 1), ...box(0, 1, 1, 2)]))[0];
  const lc = shapeLoop(L, 'chamfer');
  assert.equal(lc.length, 11, 'five outer corners cut, the inner one kept');
  assert.ok(lc.some((p) => p.x === 1 && p.y === 1));
  // A one-square stub is cut at most halfway along each side.
  const stub = shapeLoop(floorLoops(sq([[0, 0]]))[0], 'chamfer');
  for (const p of stub) assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);

  // Rock: inside the squares, never further in than its reach, and the same
  // every time it is asked.
  const rock = shapeLoop(room[0], 'organic', 'seed');
  assert.ok(rock.length > 40, 'a worn line, not a polygon of corners');
  for (const p of rock) {
    assert.ok(p.x >= 1 - 1e-9 && p.x <= 4 + 1e-9 && p.y >= 1 - 1e-9 && p.y <= 4 + 1e-9, 'never out past the squares');
    const inFrom = Math.min(p.x - 1, 4 - p.x, p.y - 1, 4 - p.y);
    assert.ok(inFrom <= 0.5 + ORGANIC_REACH, 'never far into the room');
  }
  assert.deepEqual(shapeLoop(room[0], 'organic', 'seed'), rock);
  assert.notDeepEqual(shapeLoop(room[0], 'organic', 'other'), rock);
  assert.deepEqual(shapeLoop(room[0], 'square'), room[0]);

  // Remembered by the floor it was traced from.
  const fl = sq(box(0, 0, 4, 4));
  assert.equal(deckOutline(fl, 'chamfer'), deckOutline(fl, 'chamfer'));
  assert.notEqual(deckOutline(fl, 'chamfer'), deckOutline(fl, 'organic'));
  assert.deepEqual(deckOutline(null, 'chamfer'), []);
}

console.log('maplook: ok');
