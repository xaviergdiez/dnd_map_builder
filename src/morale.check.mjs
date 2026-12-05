// Self-check for morale.js. Run: node src/morale.check.mjs
import assert from 'node:assert/strict';
import { moraleDue, moraleSave, markMorale, moraleLine, MORALE_DC } from './morale.js';
import { readMap, packMap, readContact } from './battlemap.js';

const c = (name, extra = {}) => ({ name, state: 'seen', ...extra });

assert.deepEqual(moraleDue({}), []);
assert.deepEqual(moraleDue({ '1,1': c('Orc'), '2,1': c('Orc') }), [], 'nobody hurt, nobody asked');
// Bloodied: its own save.
assert.deepEqual(moraleDue({ '1,1': c('Orc', { hurt: 'bloodied' }), '2,1': c('Orc') }),
  [{ reason: 'bloodied', keys: ['1,1'], name: 'Orc' }]);
// Hidden contacts are not in the fight.
assert.deepEqual(moraleDue({ '1,1': c('Orc', { hurt: 'bloodied', state: 'hidden' }) }), []);
// Half the side down: one save for everyone still standing.
{
  const due = moraleDue({ '1,1': c('Gnoll', { hurt: 'down' }), '2,1': c('Gnoll'), '3,1': c('Gnoll', { fleeing: true }), '4,1': c('Gnoll', { hurt: 'down' }) });
  assert.deepEqual(due, [{ reason: 'losses', keys: ['2,1'], name: 'The monsters' }], 'the fleeing and the fallen are not asked');
  assert.deepEqual(moraleDue({ '1,1': c('Gnoll', { hurt: 'down' }), '2,1': c('Gnoll'), '3,1': c('Gnoll') }), [], 'one in three is not half');
}
// The leader falls: the side saves, before anyone's own save.
{
  const due = moraleDue({ '1,1': c('Hobgoblin captain', { leader: true, hurt: 'down' }), '2,1': c('Hobgoblin', { hurt: 'bloodied' }),
    '3,1': c('Hobgoblin'), '4,1': c('Hobgoblin'), '5,1': c('Zombie', { fearless: true }) });
  assert.deepEqual(due.map((d) => [d.reason, d.keys]), [['leader', ['2,1', '3,1', '4,1']], ['bloodied', ['2,1']]]);
}
// A save made is not asked again.
assert.deepEqual(moraleDue({ '1,1': c('Orc', { hurt: 'bloodied', tested: ['bloodied'] }) }), []);

/* ---- the save ---- */
{
  const s = moraleSave({ wis: 1, rolls: [9] });
  assert.equal(s.total, 10); assert.equal(s.holds, true, 'meets DC 10');
  const d = moraleSave({ wis: 1, rolls: [15, 6], disadvantage: true });
  assert.equal(d.d20, 6); assert.equal(d.holds, false, 'disadvantage keeps the lower');
  assert.equal(moraleSave({ rolls: [] }), null);
  assert.equal(moraleSave({ rolls: [12], disadvantage: true }), null, 'disadvantage needs two dice');
  assert.equal(moraleSave({ rolls: [25] }), null);
  assert.equal(MORALE_DC, 10);
  assert.match(moraleLine('Orc', d), /It flees/);
  assert.match(moraleLine('The monsters', d, true), /They flee/);
  assert.match(moraleLine('Orc', moraleSave({ wis: -1, rolls: [12] })), /12 − 1 = 11.*holds/);
}

/* ---- marking it ---- */
{
  const before = { '1,1': c('Orc', { hurt: 'bloodied' }), '2,1': c('Orc') };
  const after = markMorale(before, { reason: 'bloodied', keys: ['1,1'], holds: false });
  assert.equal(after['1,1'].fleeing, true);
  assert.deepEqual(after['1,1'].tested, ['bloodied']);
  assert.equal(after['2,1'].fleeing, undefined);
  assert.equal(before['1,1'].fleeing, undefined, 'a new record, not an edit');
  const held = markMorale(before, { reason: 'losses', keys: ['1,1', '2,1'], holds: true });
  assert.ok(!held['1,1'].fleeing && held['2,1'].tested.includes('losses'));
  assert.equal(markMorale(before, { reason: 'whim', keys: ['1,1'] }), before);
}

/* ---- on the map ---- */
{
  const m = readMap({ floor: { '1,1': true, '2,1': true }, contacts: {
    '1,1': { name: 'Orc', state: 'seen', hurt: 'bloodied', leader: 1, fearless: true, fleeing: true, tested: ['bloodied', 'nope', 'bloodied'] },
    '2,1': { name: 'Orc', state: 'seen', hurt: 'maimed' } } });
  assert.deepEqual(m.contacts['1,1'], { name: 'Orc', state: 'seen', hurt: 'bloodied', leader: true, fearless: true, fleeing: true, tested: ['bloodied'] });
  assert.deepEqual(m.contacts['2,1'], { name: 'Orc', state: 'seen' }, 'a plain contact stays short');
  assert.deepEqual(readMap(packMap(m)).contacts, m.contacts);
  assert.deepEqual(readContact({ name: 'x' }), { name: 'x', state: 'hidden' });
}

console.log('morale.check: ok');
