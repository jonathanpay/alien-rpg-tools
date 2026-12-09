import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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

/* ---------- the data file ---------- */

const DATA = {
  format: S.DATA_FORMAT, name: 'Invented',
  careers: [{ n: 'Hauler', key: 'strength', skills: ['heavyMachinery', 'stamina', 'flying'], talents: ['Grip', 'Missing'], cash: 'D6×10', agendas: ['Get paid.'], signatures: ['A lucky bolt'], gear: [['Wrench', 'Rope'], ['Bad']] }],
  talents: [{ n: 'Grip', career: 'Hauler', d: 'Hold on.' }, { n: 'Calm', career: '', d: 'Breathe.' }],
  gear: [
    { n: 'Nail gun', group: 'Tools', kind: 'weapon', bonus: '+1', damage: '2', range: 'Short', size: 'Regular', d: 'Loud.' },
    { n: 'Vest', kind: 'armour', rating: '3', size: 'Light' },
    { n: 'Wrench', kind: 'item', size: 'Light', d: 'HEAVY MACHINERY +1.' },
    { n: 'Oddity', kind: 'spell', size: 'Enormous' }
  ]
};

test('a data file is read, tidied and checked', () => {
  const D = S.readData(DATA);
  assert.equal(D.careers[0].key, 'strength');
  assert.deepEqual(D.careers[0].skills, ['heavyMachinery', 'stamina'], 'an unknown skill is dropped');
  assert.ok(D.warnings.some(w => /flying|one of the twelve/.test(w)));
  assert.ok(D.warnings.some(w => /Missing/.test(w)), 'a career talent missing from the list is flagged');
  assert.equal(D.gear[3].kind, 'item');
  assert.equal(D.gear[3].size, '');
  assert.throws(() => S.readData({ format: 'nope' }));
  assert.throws(() => S.readData(null));
});

test('a pick fills its row, and never over what is typed', () => {
  const D = S.readData(DATA);
  const w = { name: 'nail gun' };
  assert.equal(S.fillRow('weapons', w, D), true);
  assert.deepEqual([w.bonus, w.damage, w.range, w.size, w.notes], ['+1', '2', 'Short', 'Regular', 'Loud.']);
  const g = { item: 'Wrench', notes: 'mine' };
  S.fillRow('gear', g, D);
  assert.equal(g.size, 'Light');
  assert.equal(g.notes, 'mine', 'what was typed stays');
  const t = { name: 'Calm' };
  S.fillRow('talents', t, D);
  assert.equal(t.notes, 'Breathe.');
  const v = { armour: 'Vest' };
  S.fillRow('armour', v, D);
  assert.deepEqual([v.armourRating, v.armourSize], [3, 'Light']);
  assert.equal(S.fillRow('weapons', { name: 'Wrench' }, D), false, 'an item is not a weapon');
  assert.equal(S.fillRow('gear', { item: 'Anything' }, null), false, 'no data file, no fill');
});

test('a career note names the key attribute, skills, talents, cash and gear', () => {
  const D = S.readData(DATA);
  const c = S.careerNote(D, 'hauler');
  assert.ok(c);
  const text = c.lines.join(' | ');
  assert.match(text, /Key attribute Strength/);
  assert.match(text, /Heavy Machinery, Stamina/);
  assert.match(text, /Wrench or Rope; Bad/);
  assert.equal(S.careerNote(D, 'Nobody'), null);
});

test('book weights become sizes', () => {
  assert.deepEqual(['0', '1/4', '1/2', '1', '2', '3', '4', '—', ''].map(S.weightToSize), ['Tiny', 'Tiny (¼)', 'Light', 'Regular', 'Heavy', 'Heavy (3)', 'Heavy (4)', '', '']);
});

test('the committed template is the blank one', () => {
  assert.deepEqual(json('../tools/alien-sheets/alien-sheets-data-template.json'), JSON.parse(JSON.stringify(S.blankTemplate())));
});

/* Transcription checks: they read the real file in the private alien-rpg repository, so they skip without it. */
const REAL = `${process.env.ALIEN_DATA || fileURLToPath(new URL('../../alien-rpg/Tools Data', import.meta.url))}/alien-sheets-data.private.json`;
const have = existsSync(REAL);
test('the private data file reads cleanly and covers the nine careers', { skip: !have && 'private data not present' }, () => {
  const D = S.readData(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.deepEqual(D.warnings, []);
  assert.equal(D.careers.length, 9);
  for (const c of D.careers) {
    assert.ok(c.key && c.skills.length === 3 && c.talents.length === 3, c.n);
    for (const t of c.talents) assert.ok(S.findTalent(D, t), `${c.n}: ${t}`);
  }
  assert.ok(D.gear.filter(g => g.kind === 'weapon').every(g => g.damage));
  assert.ok(D.gear.filter(g => g.kind === 'armour').every(g => g.rating));
});
