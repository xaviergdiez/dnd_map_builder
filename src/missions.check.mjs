// Self-check for missions.js. Run: node src/missions.check.mjs
import assert from 'node:assert/strict';
import {
  QUEST_TYPES, placeQuest, questRooms, readQuest, tickGoal, freshQuest, questDone, RELICS_MAX
} from './missions.js';
import { generateDeck } from './mapgen.js';
import { readMap, startPlay } from './battlemap.js';
import { readTriggers } from './triggers.js';

const gen = generateDeck({ cols: 40, rows: 30, style: 'dungeon', seed: 'audit-1' });
assert.ok(questRooms(gen).length >= 4, 'a 40x30 map has rooms to hide things in');

// Steps over the floor, for checking "deepest" and "far apart".
const steps = (floor, a) => {
  const k = (p) => `${p.x},${p.y}`;
  const d = { [k(a)]: 0 }; const q = [k(a)];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i].split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = `${x + dx},${y + dy}`;
      if (floor[n] && d[n] == null) { d[n] = d[q[i]] + 1; q.push(n); }
    }
  }
  return d;
};

assert.equal(placeQuest(gen, { type: '' }), null, 'no quest, nothing laid');
assert.equal(placeQuest(gen, { type: 'nonsense' }), null);
assert.equal(placeQuest({ floor: { '1,1': true }, rooms: [{ x0: 1, y0: 1, x1: 1, y1: 1 }] }, { type: 'boss' }), null,
  'a map too small for a quest says so');

for (const { id } of QUEST_TYPES.filter((q) => q.id)) {
  const q = placeQuest(gen, { type: id, seed: 'audit-1' });
  assert.ok(q, `${id} places`);
  assert.ok(gen.floor[`${q.start.x},${q.start.y}`], `${id}: the party starts on floor`);
  for (const k of [...Object.keys(q.markers), ...Object.keys(q.contacts)]) assert.ok(gen.floor[k], `${id}: ${k} stands on floor`);
  assert.equal(readTriggers(q.triggers).length, q.triggers.length, `${id}: every trigger is one the map keeps`);
  for (const t of q.triggers) assert.ok(t.cells.length && t.cells.every((k) => gen.floor[k]), `${id}: ${t.name} covers floor`);
  assert.equal(q.quest.type, id);
  assert.ok(q.quest.brief && q.quest.gm && q.quest.goals.length >= 2, `${id}: briefed, with goals`);
  // Same seed, same quest.
  const again = placeQuest(gen, { type: id, seed: 'audit-1' });
  assert.deepEqual(Object.keys(again.markers).sort(), Object.keys(q.markers).sort(), `${id}: a seed places it again`);
  assert.deepEqual(again.start, q.start);
}

{
  // The boss is as far from the start as any room is.
  const q = placeQuest(gen, { type: 'boss', seed: 'audit-1' });
  const d = steps(gen.floor, q.start);
  const lair = Object.entries(q.contacts).find(([, c]) => c.name === 'The boss')[0];
  const farthestRoom = Math.max(...questRooms(gen).map((r) => d[r.mid] ?? 0));
  assert.ok(d[lair] >= farthestRoom - 3, 'the boss waits in the deepest room');
  assert.ok(q.triggers.some((t) => t.when === 'seen' && t.contacts && t.reveal), 'its lair comes alive on sight');
}
{
  const q = placeQuest(gen, { type: 'relics', seed: 'r', relics: 4 });
  const relics = Object.entries(q.markers).filter(([, m]) => /^Relic/.test(m.label));
  assert.ok(relics.every(([, m]) => m.type === 'treasure'), 'relics are treasure');
  assert.equal(relics.length, 4);
  assert.equal(q.quest.goals.length, 5, 'one goal a relic, and one for getting back');
  // No two relics share a room's worth of floor: they are spread.
  for (let i = 0; i < relics.length; i++) {
    const d = steps(gen.floor, Object.fromEntries([['x', +relics[i][0].split(',')[0]], ['y', +relics[i][0].split(',')[1]]]));
    for (let j = i + 1; j < relics.length; j++) assert.ok(d[relics[j][0]] >= 4, 'relics are spread over the map');
  }
  assert.equal(Object.values(placeQuest(gen, { type: 'relics', relics: 99 }).markers).filter((m) => /^Relic/.test(m.label)).length,
    Math.min(RELICS_MAX, questRooms(gen).length - 1), 'never more relics than the cap');
}
{
  const q = placeQuest(gen, { type: 'rescue', seed: 'r' });
  assert.equal(Object.values(q.contacts).filter((c) => c.name === 'Jailer').length, 2, 'two jailers, on two squares');
  assert.ok(q.triggers.some((t) => !t.once), 'the alarm at the way out can go off when they come back');
}
{
  const q = placeQuest(gen, { type: 'escape', seed: 'r' });
  const types = Object.values(q.markers).map((m) => m.type).sort();
  assert.deepEqual(types, ['objective', 'trap']);
  const startKey = `${q.start.x},${q.start.y}`;
  assert.ok(q.triggers.find((t) => t.name === 'Collapse').cells.includes(startKey), 'the collapse is where they arrive');
}
{
  // Caverns have rooms too.
  const cave = generateDeck({ cols: 40, rows: 30, style: 'caves', seed: 'c1' });
  const q = placeQuest(cave, { type: 'boss', seed: 'c1' });
  if (q) assert.ok(cave.floor[`${q.start.x},${q.start.y}`]);
}

/* ---- the record ---- */
assert.equal(readQuest(null), null);
assert.equal(readQuest({ type: 'nope' }), null);
{
  const q = readQuest({ type: 'boss', title: 'x'.repeat(99), goals: ['a', '', { label: 'b', done: 1 }, ...Array(20).fill('c')] });
  assert.equal(q.title.length, 60);
  assert.equal(q.goals.length, 8);
  assert.deepEqual(q.goals[1], { label: 'b', done: true });
  const t = tickGoal(q, 0);
  assert.equal(t.goals[0].done, true);
  assert.equal(tickGoal(t, 0).goals[0].done, false);
  assert.equal(questDone(q), false);
  const all = { ...q, goals: q.goals.map((g) => ({ ...g, done: true })) };
  assert.equal(questDone(all), true);
  assert.ok(freshQuest(all).goals.every((g) => !g.done));
}

/* ---- on the map ---- */
{
  const q = placeQuest(gen, { type: 'boss', seed: 'm' });
  const m = readMap({ cols: 40, rows: 30, floor: gen.floor, doors: gen.doors, ...q, quest: tickGoal(q.quest, 0) });
  assert.equal(m.quest.title, 'Slay the boss');
  assert.equal(m.quest.goals[0].done, true);
  assert.deepEqual(m.start, q.start);
  assert.equal(Object.keys(m.contacts).length, Object.keys(q.contacts).length, 'contacts with no encounter are kept');
  const began = readMap({ ...m, ...startPlay(m) });
  assert.equal(began.quest.goals[0].done, false, 'starting play starts the quest afresh');
  assert.ok(began.explored[`${q.start.x},${q.start.y}`], 'the party starts in the quest\u2019s starting room');
  assert.equal(readMap({}).quest, null);
}

console.log('missions.check: ok');

/* ---- custom quests ---- */
{
  const { readCustomQuest, readCustomQuests, saveCustomQuest, dropCustomQuest, blankCustomQuest, MAX_CUSTOM_QUESTS } = await import('./missions.js');
  assert.equal(readCustomQuest(null), null);
  assert.equal(readCustomQuest({ title: '  ' }), null, 'a quest needs a name');
  const c = readCustomQuest({ title: 'Steal the idol', brief: 'Take it.', gm: 'Mind the boulder.', goals: 'Find the idol\n\nGet out\n',
    place: 'far', marker: 'treasure', label: 'The idol', guard: 'Temple guardian', trap: 'A boulder rolls. DC 15 Dex.', when: 'entered' });
  assert.deepEqual(c.goals, ['Find the idol', 'Get out'], 'goals one a line');
  assert.match(c.id, /^cq/);
  assert.equal(readCustomQuest({ ...c, place: 'moon', marker: 'dragon', count: 99 }).place, 'deepest');
  assert.equal(readCustomQuest({ ...c, marker: 'dragon' }).marker, 'objective');
  assert.equal(readCustomQuest({ ...c, place: 'spread', count: 99 }).count, 5);

  const q = placeQuest(gen, { type: 'custom', custom: c, seed: 'x' });
  assert.equal(q.quest.type, 'custom');
  assert.equal(q.quest.title, 'Steal the idol');
  assert.deepEqual(q.quest.goals.map((g) => g.label), ['Find the idol', 'Get out']);
  const idol = Object.entries(q.markers).find(([, m]) => m.label === 'The idol');
  assert.ok(idol && idol[1].type === 'treasure');
  assert.ok(Object.values(q.contacts).some((x) => x.name === 'Temple guardian'));
  assert.equal(q.triggers.length, 1);
  assert.equal(q.triggers[0].when, 'entered');
  assert.ok(q.triggers[0].contacts, 'the trap brings out its guard');
  assert.ok(q.triggers[0].cells.includes(idol[0]), 'the trap is on the objective’s room');
  assert.ok(gen.floor[`${q.start.x},${q.start.y}`]);
  assert.equal(readMap({ floor: gen.floor, quest: q.quest }).quest.type, 'custom', 'the map keeps a custom quest');

  const sp = placeQuest(gen, { type: 'custom', custom: { ...c, place: 'spread', count: 3, goals: [], guard: '', trap: '' }, seed: 'x' });
  assert.equal(Object.values(sp.markers).filter((m) => /^The idol \d of 3$/.test(m.label)).length, 3);
  assert.equal(sp.quest.goals.length, 4, 'with no goals written: one a find, and getting back');
  assert.equal(sp.triggers.length, 0);
  const none = placeQuest(gen, { type: 'custom', custom: { ...c, place: 'none' } });
  assert.deepEqual(none.markers, {}); assert.ok(none.start, 'text only still picks the starting room');
  assert.equal(placeQuest(gen, { type: 'custom', custom: { title: '' } }), null);

  let lib = saveCustomQuest([], c);
  assert.equal(lib.length, 1);
  lib = saveCustomQuest(lib, { ...c, title: 'Steal the golden idol' });
  assert.equal(lib.length, 1, 'saved over itself by id');
  assert.equal(lib[0].title, 'Steal the golden idol');
  lib = saveCustomQuest(lib, blankCustomQuest());
  assert.equal(lib.length, 2);
  assert.equal(dropCustomQuest(lib, c.id).length, 1);
  assert.equal(readCustomQuests([c, c, null, { title: '' }]).length, 1);
  assert.equal(readCustomQuests(Array.from({ length: 40 }, (_, i) => ({ id: `cq${i}aa`, title: `Q${i}` }))).length, MAX_CUSTOM_QUESTS);
  console.log('custom quests: ok');
}
