/* TRIGGER ZONES: squares on the map that do something when the party gets
   there. A pressure plate, a glyph of warding, a tripwire bell, the room
   where the ambush waits.

   The fight is played with miniatures, so nothing here knows where a model
   is standing. What the map does know is what the DM tells it as the party
   moves: the square they have got to (the viewpoint, set by revealing where
   they are or by opening a door from it), and what is in view on the table's
   screen. A trigger listens for one of those:

     entered   the party is placed on one of its squares
     seen      one of its squares comes into view on the table

   and the DM can spring any trigger by hand.

   What it does, any of:

     reveal    the fog lifts off its room
     contacts  what lies in wait in its room is brought out: seen
     doors     its room's doors slam shut, lock (shut and jammed), or open
     light     its room goes to that light: darkness falls, or the torches flare
     hazard    its own squares catch fire, fill with poison...
     obscure   its room fills with fog, smoke or a cloud
     noise     a noise from it, which pings anything hidden within earshot
     note      words for the DM alone: what happened, and what to roll

   This module is the record only, and imports nothing from the map: the map's
   own reader keeps triggers with it. Springing one is triggerfire.js.

   Pure: see triggers.check.mjs. */

export const TRIGGER_WHEN = [
  { id: 'entered', name: 'When the party steps in' },
  { id: 'seen', name: 'When the party first sees it' }
];
export const TRIGGER_DOORS = [
  { id: '', name: 'Leave the doors' },
  { id: 'closed', name: 'Slam its room’s doors shut' },
  { id: 'jammed', name: 'Lock them: shut and jammed' },
  { id: 'open', name: 'Open them' }
];

/* READY-MADE TRAPS: a preset fills in what a trap does and what to roll. Its
   squares and its name stay the DM's to change. The DCs and damage follow the
   DMG's trap guidance (a save DC of 10-11 for a setback, 12-15 for a dangerous
   trap, 16-20 for a deadly one; damage by party level, here for levels 1-4:
   1d10 setback, 2d10 dangerous, 4d10 deadly). Scale them for a higher party.
   Spells are named where the trap is one, and use the caster's save DC.
   Where a number is the table's own rather than the DMG's, the note says
   House. */
export const TRIGGER_PRESETS = [
  { id: 'hidden_pit', name: 'Hidden pit',
    patch: { when: 'entered', once: true, noise: 'footsteps', hazard: 'spikes', obscure: '', doors: '', light: '', reveal: false, contacts: false,
      note: 'The floor gives. DC 15 Wisdom (Perception) spots the seam a step early. Fall 10 ft: 1d6 bludgeoning, more with spikes. House: a DC 12 Dexterity save to catch the edge.' } },
  { id: 'alarm', name: 'Alarm (bell or spell)',
    patch: { when: 'entered', once: true, noise: 'shout', hazard: '', obscure: '', doors: '', light: '', reveal: false, contacts: true,
      note: 'A bell, a shriek, an Alarm spell. Everything in earshot knows where the party is; what waited in this room comes out.' } },
  { id: 'glyph', name: 'Glyph of warding',
    patch: { when: 'entered', once: true, noise: 'thunder', hazard: 'arcane', obscure: '', doors: '', light: '', reveal: false, contacts: false,
      note: 'Explosive runes. Intelligence (Investigation) against the caster’s save DC finds it first. Dexterity save, 5d8 damage of the glyph’s type in a 20-ft radius, half on a success.' } },
  { id: 'poison_gas', name: 'Poison gas room',
    patch: { when: 'entered', once: true, noise: 'door', hazard: 'poison', obscure: 'medium', doors: 'jammed', light: '', reveal: false, contacts: false,
      note: 'The doors slam and lock, the vents hiss. DC 13 Constitution save each round in the gas, or 2d10 poison and poisoned. DC 15 Strength (Athletics) to force a door.' } },
  { id: 'ambush', name: 'Ambush',
    patch: { when: 'seen', once: true, noise: '', hazard: '', obscure: '', doors: '', light: '', reveal: true, contacts: true,
      note: 'They stand up from hiding. Their Stealth against each character’s passive Perception: anyone who does not notice them is surprised.' } },
  { id: 'darkness', name: 'Darkness falls',
    patch: { when: 'entered', once: true, noise: '', hazard: '', obscure: '', doors: '', light: 'dark', reveal: false, contacts: false,
      note: 'The torches die, or a Darkness spell goes up. Heavily obscured: anyone without darkvision is effectively blinded. Magical darkness defeats darkvision too.' } },
  { id: 'portcullis', name: 'Portcullis drops',
    patch: { when: 'entered', once: true, noise: 'melee', hazard: '', obscure: '', doors: 'jammed', light: '', reveal: false, contacts: false,
      note: 'Iron gates crash down and the party is shut in. House: DC 20 Strength (Athletics) to lift one, or DC 15 Thieves’ tools on the winch.' } },
  { id: 'collapsing_roof', name: 'Collapsing roof',
    patch: { when: 'entered', once: true, noise: 'thunder', hazard: '', obscure: 'light', doors: '', light: '', reveal: false, contacts: false,
      note: 'A tripwire brings the ceiling down. DC 15 Dexterity save, 4d10 bludgeoning, half on a success. The rubble is difficult terrain.' } },
  { id: 'fire_jets', name: 'Fire jets',
    patch: { when: 'entered', once: false, noise: 'whisper', hazard: 'fire', obscure: '', doors: '', light: '', reveal: false, contacts: false,
      note: 'Every time something crosses: DC 13 Dexterity save, 2d10 fire, half on a success. A jammed nozzle, DC 15 Thieves’ tools, stops it.' } }
];
export const triggerPresetById = (id) => TRIGGER_PRESETS.find((p) => p.id === id) || null;

// A trigger made over to a preset: its squares kept, armed again.
export function applyTriggerPreset(t, presetId) {
  const p = triggerPresetById(presetId);
  if (!p || !t) return t;
  return readTrigger({ ...t, ...p.patch, name: p.name, id: t.id, cells: t.cells, armed: true });
}

/* EVENT CARDS: a trigger that asks the party something. Beside what it does
   when it goes off, it carries a SCENE (read out to the table) and two or
   three CHOICES. The DM takes the party's answer by pressing it; the choice's
   outcome is told and its own effects (doors, contacts, light, a hazard, a
   cloud, a noise, the fog) land on the trigger's room, the same way the
   trigger's own do. A choice with no effect is the DM's to narrate.

   The presets are this builder's own: small scenes for a dungeon, written to
   be dropped anywhere. DCs follow the DMG's 10 easy / 15 medium / 20 hard. */
export const MAX_CHOICES = 3;

export const EVENT_PRESETS = [
  { id: 'dying_adventurer', name: 'Dying adventurer',
    scene: 'Slumped against the wall is an adventurer in a torn cloak, breathing in shallow gasps. "Water," they whisper. "Then I\u2019ll tell you what\u2019s ahead."',
    choices: [
      { label: 'Tend their wounds', outcome: 'DC 10 Wisdom (Medicine), or any healing. They live long enough to describe the next room and what waits there.', reveal: true },
      { label: 'Search their pack', outcome: 'A potion of healing and 2d10 gp. They curse you with their last breath; the DM decides whether it sticks.' },
      { label: 'Leave them', outcome: 'Their breathing stops behind you. Later, the party may meet whatever got them.' }
    ] },
  { id: 'sealed_sarcophagus', name: 'Sealed sarcophagus',
    scene: 'A stone sarcophagus, its lid carved with a sleeping knight and a line of worn script. Something inside scrapes once against the stone.',
    choices: [
      { label: 'Force the lid', outcome: 'DC 15 Strength (Athletics). Inside: a magic weapon, and whatever was keeping it company.', noise: 'melee', contacts: true },
      { label: 'Read the inscription', outcome: 'DC 13 Intelligence (Religion or History). Success: the right words, and it opens quietly. Failure: as if forced.' },
      { label: 'Leave it sealed', outcome: 'The scraping stops when the party moves away. It starts again when they come back.' }
    ] },
  { id: 'goblin_parley', name: 'A rag on a stick',
    scene: 'A goblin leans round the corner waving a grubby rag on a stick. "Not fight! Sell secret! Shiny for secret!"',
    choices: [
      { label: 'Pay it', outcome: '10 gp buys the truth: it points out the nearest trap and what is in the next room.', reveal: true },
      { label: 'Threaten it', outcome: 'DC 12 Charisma (Intimidation). Success: the secret for free. Failure: it runs off shrieking.', noise: 'shout' },
      { label: 'Attack', outcome: 'It was never alone. Roll initiative.', noise: 'melee', contacts: true }
    ] },
  { id: 'whispering_idol', name: 'Whispering idol',
    scene: 'A small idol of black stone sits in a niche, warm to the touch. In your head, a voice offers you a gift.',
    choices: [
      { label: 'Accept the gift', outcome: 'One boon of the DM\u2019s choosing, and one small price that comes due later. DC 15 Wisdom save to see the price first.' },
      { label: 'Smash it', outcome: 'It shatters with a crack of thunder. The voice screams, and the room goes dark.', noise: 'thunder', light: 'dark' },
      { label: 'Leave it', outcome: 'The voice keeps talking for a while. It knows their names now.' }
    ] },
  { id: 'strange_fountain', name: 'Strange fountain',
    scene: 'A fountain of green-veined marble bubbles in the middle of the room. The water glows faintly and smells of nothing at all.',
    choices: [
      { label: 'Drink', outcome: 'Roll a d4. 1: poisoned for an hour. 2: regain 1d8 hit points. 3: nothing. 4: darkvision 60 ft for an hour.' },
      { label: 'Toss in a coin', outcome: 'The water stills and shows the room beyond the next door, and whatever is in it.', reveal: true },
      { label: 'Disturb the water', outcome: 'A cold mist rolls out over the floor. DC 12 Constitution save or 1d6 cold.', obscure: 'medium' }
    ] }
];
export const eventPresetById = (id) => EVENT_PRESETS.find((p) => p.id === id) || null;

// A trigger made over to an event card: its squares kept, armed again. It
// goes off when the party steps in, and does nothing on its own but ask.
export function applyEventPreset(t, presetId) {
  const p = eventPresetById(presetId);
  if (!p || !t) return t;
  return readTrigger({
    ...t, name: p.name, id: t.id, cells: t.cells, armed: true, once: true, when: 'entered',
    reveal: false, contacts: false, doors: '', light: '', hazard: '', obscure: '', noise: '',
    note: 'Read the scene out and let the party choose.', scene: p.scene, choices: p.choices
  });
}

export function readChoice(v) {
  if (!v || typeof v !== 'object') return null;
  // A choice being retyped keeps its place: an emptied label reads 'Choice'.
  const label = String(v.label == null ? '' : v.label).slice(0, 60) || 'Choice';
  const word = (x) => (typeof x === 'string' && /^[a-z_]{1,24}$/.test(x) ? x : '');
  return {
    label,
    outcome: String(v.outcome == null ? '' : v.outcome).slice(0, 400),
    reveal: Boolean(v.reveal),
    contacts: Boolean(v.contacts),
    doors: TRIGGER_DOORS.some((d) => d.id === v.doors) ? v.doors : '',
    light: word(v.light),
    hazard: word(v.hazard),
    obscure: word(v.obscure),
    noise: word(v.noise)
  };
}

// Whether a choice changes the map, or is the DM's to narrate.
export const choiceActs = (c) => Boolean(c && (c.reveal || c.contacts || c.doors || c.light || c.hazard || c.obscure || c.noise));

export const MAX_TRIGGERS = 40;
export const MAX_TRIGGER_CELLS = 400;

const ID = /^t[a-z0-9]{3,40}$/;
const WORD = /^[a-z_]{1,24}$/;
const KEY = /^-?\d{1,4},-?\d{1,4}$/;

let seq = 0;
export const newTriggerId = () => 't' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);

export function readTrigger(v) {
  if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const cells = [...new Set((Array.isArray(v.cells) ? v.cells : []).filter((k) => typeof k === 'string' && KEY.test(k)))]
    .slice(0, MAX_TRIGGER_CELLS);
  const word = (x) => (typeof x === 'string' && WORD.test(x) ? x : '');
  return {
    id: v.id,
    name: String(v.name == null ? '' : v.name).slice(0, 40),
    cells,
    when: TRIGGER_WHEN.some((w) => w.id === v.when) ? v.when : 'entered',
    armed: v.armed !== false,
    once: v.once !== false,
    note: String(v.note == null ? '' : v.note).slice(0, 600),
    reveal: Boolean(v.reveal),
    contacts: Boolean(v.contacts),
    doors: TRIGGER_DOORS.some((d) => d.id === v.doors) ? v.doors : '',
    light: word(v.light),
    hazard: word(v.hazard),
    obscure: word(v.obscure),
    noise: word(v.noise),
    scene: String(v.scene == null ? '' : v.scene).slice(0, 500),
    choices: (Array.isArray(v.choices) ? v.choices : []).map(readChoice).filter(Boolean).slice(0, MAX_CHOICES)
  };
}

export function readTriggers(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const t = readTrigger(raw);
    if (!t || seen.has(t.id) || out.length >= MAX_TRIGGERS) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

export const newTrigger = (n = 1) => readTrigger({ id: newTriggerId(), name: `Trigger ${n}` });

export const triggerById = (list, id) => (list || []).find((t) => t.id === id) || null;

// The trigger a square belongs to, the first that claims it.
export const triggerAt = (list, key) => (list || []).find((t) => t.cells.includes(key)) || null;

// Squares added to a trigger, or taken off it. A square belongs to one trigger
// at a time: painting it into one takes it out of any other.
export function paintTrigger(list, id, keys, on = true) {
  const add = new Set(keys);
  return readTriggers((list || []).map((t) => {
    if (t.id === id) {
      const cells = on ? [...new Set([...t.cells, ...keys])] : t.cells.filter((k) => !add.has(k));
      return { ...t, cells: cells.slice(0, MAX_TRIGGER_CELLS) };
    }
    return on ? { ...t, cells: t.cells.filter((k) => !add.has(k)) } : t;
  }));
}

export const updateTrigger = (list, id, patch) =>
  readTriggers((list || []).map((t) => (t.id === id ? { ...t, ...patch, id: t.id } : t)));

// Every trigger ready again: a map put on the table afresh, or a DM resetting.
export const rearmAll = (list) => readTriggers((list || []).map((t) => ({ ...t, armed: true })));

// Whether anything on the map is waiting to go off, asked before any work.
export const anyArmed = (list) => (list || []).some((t) => t.armed && t.cells.length);
