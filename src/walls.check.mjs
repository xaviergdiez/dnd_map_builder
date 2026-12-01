// Self-check for thin walls on grid lines (battlemap.js). Run: node src/walls.check.mjs
import assert from 'node:assert/strict';
import {
  readMap, packMap, regionAt, lineBlocked, rotateMap, expandMap, wallMask, cornerPillar, setWall, hasWall,
  clearWallsAround, edgeNear, wallBetween, playDoor, doorEdge, WALL_EAST, WALL_SOUTH, WALL_E, WALL_W
} from './battlemap.js';

// A hall 8 by 4, split down the middle by a wall between columns 3 and 4.
const floor = {};
for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) floor[`${x},${y}`] = true;
const walls = {};
for (let y = 0; y < 4; y++) walls[`3,${y}`] = WALL_EAST;
const hall = readMap({ cols: 12, rows: 8, floor, walls });

assert.deepEqual(readMap({ walls: { '1,1': 3, '2,2': 4, 'x': 1, '3,3': 'east' } }).walls, { '1,1': 3 }, 'only the two bits, on real squares');
assert.deepEqual(readMap(packMap(hall)).walls, hall.walls, 'through storage');

// The fog's rooms stop at it.
const west = regionAt(hall, { x: 1, y: 1 }).map((c) => `${c.x},${c.y}`);
assert.equal(west.length, 16);
assert.ok(!west.includes('4,1'));
// Sight and spells stop at it.
assert.equal(lineBlocked(hall, { x: 1, y: 1 }, { x: 6, y: 1 }).reason, 'wall');
assert.equal(lineBlocked(hall, { x: 0, y: 0 }, { x: 3, y: 3 }), null, 'not on its own side');
// Drawn as the walls of the two rooms it makes.
assert.ok(wallMask(hall.floor, 3, 1, hall) & WALL_E);
assert.ok(wallMask(hall.floor, 4, 1, hall) & WALL_W);
assert.equal(wallMask(hall.floor, 3, 1) & WALL_E, 0, 'without the map, only the void makes walls');
assert.ok(cornerPillar(hall.floor, 3, 1, 1, 1, hall), 'a pillar where it runs');

// A door against it stands in it: the two halves join through it.
{
  const m = readMap({ ...hall, doors: { '3,1': { kind: 'wooden', state: 'closed' } } });
  assert.equal(wallBetween(m, 3, 1, 1, 0), false, 'the doorway is open wall');
  assert.equal(doorEdge(m, 3, 1), 'e');
  assert.equal(doorEdge(readMap({ ...hall, doors: { '1,1': { kind: 'wooden', state: 'closed' } } }), 1, 1), null, 'a door in the open is no doorway');
  const fogged = readMap({ ...m, fog: true, explored: {}, viewpoint: { x: 1, y: 1 } });
  const p = playDoor(fogged, { x: 3, y: 1 }, 'open');
  assert.ok(p.explored['6,2'], 'opened, it lights the far half');
}

// Laid and lifted by edge.
{
  const e = edgeNear(5.95, 2.4);
  assert.deepEqual(e, { x: 5, y: 2, bit: WALL_EAST });
  assert.deepEqual(edgeNear(5.5, 0.05), { x: 5, y: -1, bit: WALL_SOUTH } && null, 'the top edge of the grid is no edge to lay');
  let w = setWall({}, e, true);
  assert.ok(hasWall(w, e));
  w = setWall(w, e, false);
  assert.deepEqual(w, {});
  assert.deepEqual(clearWallsAround(hall.walls, [{ x: 4, y: 1 }]), { '3,0': 1, '3,2': 1, '3,3': 1 }, 'erasing a square takes its walls');
}

// Turned and repeated with the map.
{
  const turned = rotateMap(hall, 1);
  assert.equal(Object.keys(turned.walls).length, 4);
  assert.ok(Object.values(turned.walls).every((b) => b === WALL_SOUTH), 'an east wall turned a quarter is a south wall');
  const back = rotateMap(rotateMap(rotateMap(turned, 1), 1), 1);
  // The turns keep the painted area on the grid, so it may come back shifted;
  // the walls come back with the floor, wherever that is.
  const fb = (m) => { const ks = Object.keys(m.floor).map((k) => k.split(',').map(Number)); return [Math.min(...ks.map((p) => p[0])), Math.min(...ks.map((p) => p[1]))]; };
  const [dx, dy] = [fb(back)[0] - fb(hall)[0], fb(back)[1] - fb(hall)[1]];
  const shifted = Object.fromEntries(Object.entries(hall.walls).map(([k, v]) => { const [x, y] = k.split(',').map(Number); return [`${x + dx},${y + dy}`, v]; }));
  assert.deepEqual(back.walls, shifted, 'four turns bring it back, with the floor');
  const two = expandMap(readMap({ ...hall, cols: 8, rows: 4 }), 16, 4);
  assert.equal(Object.keys(two.walls).length, 8, 'a copy has its own wall');
  assert.ok(two.walls['11,0'] & WALL_EAST, 'mirrored: the wall between 3 and 4 is between 11 and 12');
}

console.log('walls OK');
