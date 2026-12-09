import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../tools/alien-sheets/model.js';
import * as MM from '../tools/alien-marine/model.js';
import * as SM from '../tools/alien-worlds/model.js';
import * as CM from '../tools/alien-colony/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

test('every sheet type starts blank, with its tables', () => {
  for (const t of Object.keys(S.TYPES)) {
    const s = S.newSheet(t);
    assert.equal(s.type, t);
    for (const k of Object.keys(S.TABLE_SETS[t] || {})) assert.ok(Array.isArray(s.tables[k]), `${t}.${k}`);
  }
  assert.deepEqual(S.newSheet('ship').tables.crew.map(r => r.post), S.SHIP_POSTS);
  assert.deepEqual(S.newSheet('creature').tables.attacks.map(r => r.roll), ['1', '2', '3', '4', '5', '6']);
  assert.equal(S.newSheet('npc').entries.length, 3);
  assert.equal(S.SKILL_LIST.length, 12);
});

test('Health is Strength plus talents, and the carry limit is twice Strength', () => {
  const d = S.character({ strength: 4, healthBonus: 1, health: 0 }, {});
  assert.equal(d.healthMax, 5);
  assert.equal(d.carry, 8);
  assert.equal(d.carryMax, 16);
  assert.equal(d.broken, true);
  assert.equal(S.character({}, {}).healthMax, null);
});

test('encumbrance counts sizes, quantities, weapons, armour, food and water', () => {
  const tables = {
    gear: [{ item: 'Rope', size: 'Regular' }, { item: 'Unsized thing' }, { item: 'Flares', size: 'Light', qty: 4 }, { item: 'Lighter', size: 'Tiny' }, { item: 'Cutter', size: 'Heavy' }, { item: '' , size: 'Heavy (4)' }],
    weapons: [{ name: 'Rifle', size: 'Regular' }, { name: 'Knife', size: 'Light' }]
  };
  const d = S.character({ strength: 3, armour: 'Vest', armourSize: 'Regular', food: 5, water: 3 }, tables);
  /* rope 1 + flares 2 + lighter 0 + cutter 2 + rifle 1 + knife ½ + vest 1 + food 2 + water 1 */
  assert.equal(d.load, 10.5);
  assert.equal(d.unsized, 1, 'an item with no size is counted apart');
  assert.equal(d.state, 'over-encumbered');
  assert.equal(S.character({ strength: 1 }, tables).state, 'too much', '6.5 against a most of 4');
  assert.deepEqual([0, 1, 4, 5, 8, 9, 13].map(S.supplyWeight), [0, 1, 1, 2, 2, 3, 4]);
});

test('ranges: attributes 1–5, 8 for a synthetic, skills 0–5', () => {
  assert.equal(S.rangeWarning('attr', 3), '');
  assert.match(S.rangeWarning('attr', 6), /1–5/);
  assert.equal(S.rangeWarning('attr', 7, { kind: 'Synthetic' }), '');
  assert.match(S.rangeWarning('attr', 9, { kind: 'Synthetic' }), /1–8/);
  assert.match(S.rangeWarning('skill', 6), /0–5/);
  assert.equal(S.rangeWarning('skill', ''), '');
});

test('a ship works out hull left, signature and the days of a jump', () => {
  const d = S.ship({ hull: 5, hullDamage: 2, sig: 1, sensorsDown: true, enginesDown: true, ftl: 4, parsecs: 3 });
  assert.equal(d.hullLeft, 3);
  assert.equal(d.sig, -2);
  assert.equal(d.days, 12);
  assert.equal(d.disabled, false);
  assert.equal(S.ship({ hull: 4, hullDamage: 4 }).disabled, true);
});

test('an archive round-trips, and anything odd in one is refused', () => {
  const s = S.newSheet('character'); s.values.name = 'Ripley'; s.tables.gear[0] = { item: 'Tracker', qty: 1 };
  const back = S.validateArchive({ format: S.FORMAT, sheets: [s] });
  assert.equal(back[0].values.name, 'Ripley');
  assert.notEqual(back[0].id, s.id, 'imported sheets get new ids');
  assert.throws(() => S.validateArchive({ format: 'nope', sheets: [s] }));
  assert.throws(() => S.validateArchive({ format: S.FORMAT, sheets: [{ ...s, type: 'tank' }] }));
  assert.throws(() => S.validateArchive({ format: S.FORMAT, sheets: [{ ...s, values: { name: { x: 1 } } }] }));
  assert.throws(() => S.validateArchive({ format: S.FORMAT, sheets: [{ ...s, values: JSON.parse('{"__proto__":"x"}') }] }));
});

test('a Marine comes across with what Marine Builder worked out', () => {
  const squad = MM.blankSquad('Bravo');
  const a = MM.addMarine(squad), b = MM.addMarine(squad);
  Object.assign(a, { name: 'Hicks', buddy: b.id, rival: '', appearance: 'Calm', agenda: 'Get everyone home', signature: 'Shotgun', cash: 120, notes: 'Reliable' });
  b.name = 'Hudson';
  a.skills.rangedCombat = 3;
  const built = MM.sheet(MM.EMPTY, squad, a);
  const s = S.fromMarine(a, built, squad);
  assert.equal(s.type, 'character');
  assert.equal(s.values.name, 'Hicks');
  assert.equal(s.values.buddy, 'Hudson');
  assert.equal(s.values.strength, built.attrs.strength);
  assert.equal(s.values.rangedCombat, 3);
  assert.equal(s.values.health, built.health);
  assert.equal(s.values.cash, '$120');
  assert.match(s.values.career, /^Colonial Marine/);
  assert.match(s.values.from, /Bravo/);
  assert.doesNotThrow(() => S.validateArchive({ format: S.FORMAT, sheets: [s] }));
});

test('a colony comes across from a Survey, by either rule set', () => {
  const T = SM.readPack(json('./fixtures/alien-worlds.sample.json')).tables;
  for (const rules of ['core', 'bbw']) {
    const sv = SM.blankSurvey(); sv.rules = rules; sv.name = 'Tamar'; sv.world = 'Kessler';
    const run = SM.runSurvey(T, sv);
    const s = S.fromSurvey(sv, run, SM.describeStep);
    assert.equal(s.type, 'colony');
    assert.equal(s.values.world, 'Kessler');
    assert.equal(s.values.system, 'Tamar');
    assert.doesNotThrow(() => S.validateArchive({ format: S.FORMAT, sheets: [s] }), rules);
    if (rules === 'bbw') assert.ok(S.colonyTotal(s.values) > 0, 'BBW attributes come across');
  }
});

test('a colony comes across from Colony Cycle with its command team', () => {
  const c = CM.blankColony();
  Object.assign(c, { name: 'Hadley’s Hope', world: 'LV-426', cycle: 3 });
  c.attrs.economy = 4;
  c.team[0].name = 'Simpson';
  const s = S.fromColonyCycle(c, CM.ROLES, 'Outpost');
  assert.equal(s.values.name, 'Hadley’s Hope');
  assert.equal(s.values.economy, 4);
  assert.equal(s.values.development, 'Outpost');
  assert.equal(s.tables.people[0].post, 'Colonial Supervisor');
  assert.equal(s.tables.people[0].name, 'Simpson');
  assert.match(s.values.from, /Cycle 3/);
});
