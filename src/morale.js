/* MORALE: when the monsters have had enough.

   The optional morale rule of the 2014 Dungeon Master's Guide (chapter 9),
   played from the map. A creature may flee when it is reduced to half its
   hit points or fewer for the first time; a group may flee when its leader
   falls, or when half of it is down. The creature, or the group's leader,
   makes a DC 10 Wisdom saving throw, with disadvantage if the other side is
   overwhelmingly stronger. On a failure it flees by the quickest way, and
   if there is no way out it surrenders.

   This app keeps no hit points, so the DM marks what happened: a contact
   is Bloodied (half its hit points gone) or Down. What follows is worked
   out from that: who is due a save, and one tap to roll it. Each save is
   made once: a creature that held when bloodied is not asked again.

   "The side" here is every contact in the fight: those the party has
   pinged or seen. A creature the DM marks Never flees (a mindless undead,
   a construct, a zealot) is never asked.

   Pure: see morale.check.mjs. */

export const MORALE_DC = 10;

export const MORALE_REASONS = [
  { id: 'bloodied', name: 'Bloodied', side: false, note: 'Down to half its hit points for the first time.' },
  { id: 'leader', name: 'Leader down', side: true, note: 'Their leader has fallen.' },
  { id: 'losses', name: 'Half down', side: true, note: 'Half of them are down.' }
];
export const moraleReasonById = (id) => MORALE_REASONS.find((r) => r.id === id) || null;

export const HURT = [
  { id: '', name: 'Fighting fit' },
  { id: 'bloodied', name: 'Bloodied' },
  { id: 'down', name: 'Down' }
];

const inFight = (c) => c && c.state !== 'hidden';
const standing = (c) => inFight(c) && c.hurt !== 'down' && !c.fleeing;
const asks = (c) => standing(c) && !c.fearless;
const took = (c, r) => Array.isArray(c.tested) && c.tested.includes(r);

/* Who is due a save, and why. A side-wide save is one roll for every
   creature that has not yet made it; a bloodied one is its own. The side's
   saves come first: a leader falling matters to everyone at once. */
export function moraleDue(contacts) {
  const all = Object.entries(contacts || {}).filter(([, c]) => inFight(c));
  if (!all.length) return [];
  const due = [];
  const side = (reason) => {
    const keys = all.filter(([, c]) => asks(c) && !took(c, reason)).map(([k]) => k);
    if (keys.length) due.push({ reason, keys, name: 'The monsters' });
  };
  if (all.some(([, c]) => c.leader && c.hurt === 'down')) side('leader');
  const down = all.filter(([, c]) => c.hurt === 'down').length;
  if (down > 0 && down * 2 >= all.length) side('losses');
  for (const [k, c] of all) {
    if (asks(c) && c.hurt === 'bloodied' && !took(c, 'bloodied')) due.push({ reason: 'bloodied', keys: [k], name: c.name });
  }
  return due;
}

/* One save. `rolls` are the d20s: one, or two with disadvantage (the lower
   is kept). `wis` is the Wisdom save modifier. */
export function moraleSave({ wis = 0, rolls = [], disadvantage = false } = {}) {
  const dice = (Array.isArray(rolls) ? rolls : [rolls]).map(Number).filter((n) => n >= 1 && n <= 20);
  if (!dice.length || (disadvantage && dice.length < 2)) return null;
  const d20 = disadvantage ? Math.min(dice[0], dice[1]) : dice[0];
  const mod = Math.round(Number(wis)) || 0;
  const total = d20 + mod;
  return { d20, mod, total, dc: MORALE_DC, holds: total >= MORALE_DC, disadvantage: Boolean(disadvantage) };
}

/* The save's effect on the contacts: the save marked as made, and the ones
   who failed Fleeing. */
export function markMorale(contacts, { reason, keys = [], holds } = {}) {
  if (!moraleReasonById(reason)) return contacts;
  const out = { ...contacts };
  for (const k of keys) {
    const c = out[k];
    if (!c) continue;
    const tested = [...new Set([...(c.tested || []), reason])];
    out[k] = { ...c, tested, ...(holds ? {} : { fleeing: true }) };
  }
  return out;
}

// What the save came to. `many` for a side-wide save: they hold, or they flee.
export const moraleLine = (who, s, many = false) => `${who}: rolled ${s.d20}${s.disadvantage ? ' (disadvantage)' : ''}`
  + `${s.mod ? (s.mod > 0 ? ` + ${s.mod}` : ` \u2212 ${-s.mod}`) : ''} = ${s.total} against DC ${s.dc}. `
  + (many
    ? (s.holds ? 'They hold.' : 'They flee by the quickest way out; cornered, they surrender.')
    : (s.holds ? 'It holds.' : 'It flees by the quickest way out; cornered, it surrenders.'));
