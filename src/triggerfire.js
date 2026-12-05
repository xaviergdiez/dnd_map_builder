/* Springing a trigger zone (see triggers.js): what changes on the map, and
   what the DM is told.

   springTriggers compares the map before a change with the map after it and
   fires whatever that change set off: a zone the party has just been placed
   in, or one that has just come into view. Only on a map being played (fog
   on), and only from a map that was already being played, so switching the
   fog on is not the party seeing everything at once.

   A trigger's effects on the map are applied here, as one new map; its note
   is handed back for the caller to show the DM.

   Pure: see triggers.check.mjs. */

import {
  readMap, cellKey, parseKey, regionAt, visibleExplored, workRoomDoors,
  LIGHTING_PRESETS, hazardById, obscuringById
} from './battlemap.js';
import { noisePing, noiseById } from './awareness.js';
import { anyArmed } from './triggers.js';

// The squares of the zone that are floor, and the rooms they stand in.
function zoneRooms(m, t) {
  const cells = t.cells.map(parseKey).filter((c) => c && m.floor[cellKey(c.x, c.y)]);
  const room = new Set();
  const reps = [];
  for (const c of cells) {
    const k = cellKey(c.x, c.y);
    if (room.has(k)) continue;
    reps.push(c);
    for (const r of regionAt(m, c)) room.add(cellKey(r.x, r.y));
  }
  return { cells, room, reps };
}

// One trigger's effects, as the map after them. Spent unless it repeats.
export function fireTrigger(map, t) {
  let m = readMap(map);
  const { cells, room, reps } = zoneRooms(m, t);

  if (t.doors) {
    for (const p of reps) {
      const wp = workRoomDoors(m, p, t.doors);
      if (wp) m = readMap({ ...m, ...wp });
    }
  }
  if (t.reveal) {
    const explored = { ...m.explored };
    for (const k of room) explored[k] = true;
    m = readMap({ ...m, explored });
  }
  if (t.contacts) {
    const contacts = { ...m.contacts };
    const explored = { ...m.explored };
    for (const [k, c] of Object.entries(m.contacts)) {
      if (!room.has(k)) continue;
      contacts[k] = { ...c, state: 'seen' };
      explored[k] = true;
    }
    m = readMap({ ...m, contacts, explored });
  }
  if (t.light && LIGHTING_PRESETS.some((p) => p.id === t.light)) {
    const light = { ...m.light };
    // The map's own light is the absence of paint.
    for (const k of room) { if (t.light === m.lighting) delete light[k]; else light[k] = t.light; }
    m = readMap({ ...m, light });
  }
  if (t.hazard && hazardById(t.hazard)) {
    const hazards = { ...m.hazards };
    for (const c of cells) hazards[cellKey(c.x, c.y)] = t.hazard;
    m = readMap({ ...m, hazards });
  }
  // A cloud fills the room it is set off in, not just the plate that set it
  // off, and stops at the doors like the fog does. Not in the doorways: a
  // door square belongs to both rooms, and the cloud is in one.
  if (t.obscure && obscuringById(t.obscure)) {
    const obscuring = { ...m.obscuring };
    for (const k of room) if (!m.doors[k]) obscuring[k] = t.obscure;
    m = readMap({ ...m, obscuring });
  }
  if (t.noise && noiseById(t.noise) && cells.length) {
    m = readMap({ ...m, contacts: noisePing(m, cells[0], t.noise) });
  }
  if (t.once) {
    m = readMap({ ...m, triggers: m.triggers.map((x) => (x.id === t.id ? { ...x, armed: false } : x)) });
  }
  return m;
}

// What the caller is told of a trigger that went off.
const told = (t) => ({
  id: t.id, name: t.name, note: t.note,
  // An event card asks: the scene and the choices, and the squares a choice
  // lands on.
  ...(t.choices && t.choices.length ? { scene: t.scene, choices: t.choices, cells: t.cells } : {})
});

/* The party's answer to an event card: the choice's effects on the trigger's
   room, as the map after them. The trigger itself is not spent again. */
export function chooseEvent(map, fired, i) {
  const c = fired && fired.choices && fired.choices[i];
  if (!c) return { map: readMap(map), told: null };
  const m = fireTrigger(map, { ...c, id: fired.id, cells: fired.cells || [], once: false });
  return {
    map: m,
    told: { id: `${fired.id}-${i}`, name: `${fired.name || 'Event'}: ${c.label}`, note: c.outcome, chosen: true }
  };
}

export function springTriggers(prevMap, nextMap) {
  const next = readMap(nextMap);
  if (!next.fog || !anyArmed(next.triggers)) return { map: next, fired: [] };
  const prev = readMap(prevMap);
  if (!prev.fog) return { map: next, fired: [] };
  let nowShown = null, wasShown = null;
  const due = [];
  for (const t of next.triggers) {
    if (!t.armed || !t.cells.length) continue;
    if (t.when === 'entered') {
      const vp = next.viewpoint, was = prev.viewpoint;
      const moved = vp && (!was || was.x !== vp.x || was.y !== vp.y);
      if (moved && t.cells.includes(cellKey(vp.x, vp.y))) due.push(t);
    } else {
      nowShown = nowShown || visibleExplored(next);
      wasShown = wasShown || visibleExplored(prev);
      if (t.cells.some((k) => nowShown[k]) && !t.cells.some((k) => wasShown[k])) due.push(t);
    }
  }
  let m = next;
  for (const t of due) m = fireTrigger(m, t);
  return { map: m, fired: due.map(told) };
}

// Sprung by the DM's own hand, armed or not.
export const springNow = (map, t) => ({ map: fireTrigger(map, t), fired: [told(t)] });
