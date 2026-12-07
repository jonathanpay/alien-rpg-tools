import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/alien-worlds/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SAMPLE = M.readPack(json('./fixtures/alien-worlds.sample.json'));
const T = SAMPLE.tables;

/* A die that returns the values given, in order, then repeats the last. */
function fixed(...faces) {
  let i = 0;
  return () => (faces[Math.min(i++, faces.length - 1)] - 1) / 6 + 0.0001;
}

test('dice parse, roll and range', () => {
  assert.deepEqual(M.parseDice('D66'), { n: 1, sides: 6, d66: true, plus: 0 });
  assert.deepEqual(M.parseDice('2d6+1'), { n: 2, sides: 6, d66: false, plus: 1 });
  assert.deepEqual(M.parseDice('3'), { n: 0, sides: 0, d66: false, plus: 3 });
  assert.equal(M.parseDice('D7'), null);
  assert.equal(M.parseDice('2D66'), null);
  assert.deepEqual(M.diceRange('2D6'), [2, 12]);
  assert.deepEqual(M.diceRange('D6-3'), [-2, 3]);
  assert.equal(M.diceValues('D66').length, 36);
  assert.equal(M.rollRaw('D66', fixed(3, 4)), 34);
  assert.equal(M.rollRaw('2D6', fixed(6, 6)), 12);
  for (let i = 0; i < 200; i++) { const v = M.rollRaw('2D6'); assert.ok(v >= 2 && v <= 12); }
});

test('a modifier on D66 steps along the 36 results', () => {
  assert.equal(M.applyDm('D66', 36, 1), 41);
  assert.equal(M.applyDm('D66', 11, -1), 11);
  assert.equal(M.applyDm('D66', 65, 5), 66);
  assert.equal(M.applyDm('2D6', 7, -2), 5);
});

test('the committed template is exactly what the model builds', () => {
  assert.deepEqual(json('../tools/alien-worlds/alien-worlds-template.json'), M.blankTemplate());
});

test('the blank template has one row per result and loads as no tables at all', () => {
  const t = M.blankTemplate();
  for (const [id, m] of Object.entries(M.META)) assert.equal(t.tables[id].rows.length, M.diceValues(m.dice).length, id);
  const p = M.readPack(t);
  assert.deepEqual(Object.keys(p.tables), []);
  assert.deepEqual(p.warnings, []);
});

test('reading a pack refuses the wrong format and drops bad rows with a warning', () => {
  assert.throws(() => M.readPack({ format: 'something/1' }));
  const p = M.readPack({ format: M.FORMAT, tables: {
    'world.size': { dice: '2D6', rows: [{ lo: 2, hi: 6, n: 'A' }, { lo: 9, hi: 8, n: 'bad' }, { lo: 7, hi: 12, n: 'B', mod: { 'world.atmosphere': 'x', 'world.temperature': -1 } }] },
    'colony.hook': { dice: 'D9', rows: [{ lo: 1, hi: 9, n: 'x' }] }
  } });
  assert.equal(p.tables['world.size'].rows.length, 2);
  assert.deepEqual(p.tables['world.size'].rows[1].mod, { 'world.temperature': -1 });
  assert.ok(!p.tables['colony.hook']);
  assert.ok(p.warnings.some(w => /row 2/.test(w)));
  assert.ok(p.warnings.some(w => /D9/.test(w)));
});

test('gaps are reported and fall to the nearest row below', () => {
  const p = M.readPack({ format: M.FORMAT, tables: { 'world.size': { dice: '2D6', rows: [{ lo: 2, hi: 4, n: 'Low' }, { lo: 8, hi: 12, n: 'High' }] } } });
  assert.ok(p.warnings.some(w => /no row for 5, 6, 7/.test(w)));
  assert.equal(M.lookup(p.tables['world.size'], 6).row.n, 'Low');
  assert.equal(M.lookup(p.tables['world.size'], 1).row.n, 'Low');
  assert.equal(M.lookup(p.tables['world.size'], 15).row.n, 'High');
});

test('without a pack every step reports the modified roll and where to look', () => {
  const run = M.runSurvey({}, M.blankSurvey(), fixed(3, 4, 2, 5, 6, 1));
  for (const s of run.world.steps) {
    assert.equal(s.supplied, false);
    assert.equal(s.name, '');
    const d = M.describeStep(s);
    assert.match(d.result, new RegExp(`^${s.value} on ${s.label}$`));
    assert.match(d.desc, /Core rulebook ch\. 12/);
  }
  assert.ok(run.colony);
  assert.equal(run.colony.hooks.length, 1);
});

test('the star moves the counts and the world; a frozen world rolls ice terrain', () => {
  const sv = M.blankSurvey();
  sv.state.system.raw = { star: 1, 'count.gas': 1, 'count.terrestrial': 2, 'count.ice': 1, 'count.belt': 1, 'pos.main': 1 };
  sv.state.world.raw = { 'world.size': 7, 'world.atmosphere': 7, 'world.temperature': 6, 'world.geosphere': 7, 'world.terrain': 5 };
  const run = M.runSurvey(T, sv, fixed(1));
  assert.equal(run.system.star.name, 'Sample star 1');
  assert.equal(run.system.counts['count.gas'].value, 2, 'D6 1, −1 base, +2 from the star');
  assert.equal(run.system.counts['count.belt'].value, 0, 'never below zero');
  assert.equal(run.system.giants.length, 2);
  const temp = run.world.steps.find(s => s.asked === 'world.temperature');
  assert.equal(temp.dm, -3);
  assert.equal(temp.value, 3);
  assert.equal(temp.name, 'Sample frozen');
  const terrain = run.world.steps.find(s => s.asked === 'world.terrain');
  assert.equal(terrain.table, 'world.terrainIce');
  assert.equal(terrain.dice, '2D6');
  assert.equal(terrain.name, 'Sample ice terrain 5');
});

test('a colony row sets how many factions and orbitals, and modifies the hook', () => {
  const sv = M.blankSurvey();
  sv.state.colony.raw = { 'colony.size': 11, 'colony.hook.0': 36 };
  const run = M.runSurvey(T, sv, fixed(2));
  assert.equal(run.colony.size.name, 'Sample big');
  assert.equal(run.colony.size.desc, 'An invented note.');
  assert.equal(run.colony.factions.steps.length, 3);
  assert.equal(run.colony.orbital.steps.length, 2);
  assert.equal(run.colony.hooks[0].value, 41);
  assert.equal(run.colony.hooks[0].name, 'Sample hook high');
});

test('rerolling one step keeps the others; picking forces a row', () => {
  const sv = M.blankSurvey();
  const a = M.runSurvey(T, sv);
  const before = { ...sv.state.world.raw };
  M.reroll(sv.state.world, 'world.size');
  assert.ok(!('world.size' in sv.state.world.raw));
  M.runSurvey(T, sv);
  for (const k of Object.keys(before)) if (k !== 'world.size') assert.equal(sv.state.world.raw[k], before[k], k);
  M.pick(sv.state.world, 'world.size', 0);
  const b = M.runSurvey(T, sv);
  const size = b.world.steps.find(s => s.asked === 'world.size');
  assert.equal(size.picked, true);
  assert.equal(size.name, 'Sample size 2');
  M.pick(sv.state.world, 'world.size', null);
  assert.equal(M.runSurvey(T, sv).world.steps[0].picked, false);
  assert.ok(a);
});

test('the same state gives the same survey', () => {
  const sv = M.blankSurvey();
  const a = M.runSurvey(T, sv);
  const b = M.runSurvey(T, JSON.parse(JSON.stringify(sv)));
  assert.equal(M.toMarkdown(sv, a), M.toMarkdown(sv, b));
});

test('the arrangement places every body once and the main world among the rocky ones', () => {
  const sv = M.blankSurvey();
  sv.state.system.raw = { star: 3, 'count.gas': 3, 'count.terrestrial': 2, 'count.ice': 2, 'count.belt': 5, 'pos.main': 6 };
  const run = M.runSurvey(T, sv);
  const kinds = run.bodies.map(b => b.kind);
  assert.equal(kinds.filter(k => k === 'main').length, 1);
  assert.equal(kinds.filter(k => k === 'gas').length, 2);
  assert.equal(kinds.filter(k => k === 'belt').length, 2);
  assert.ok(kinds.indexOf('main') <= 2);
  assert.deepEqual(run.bodies.map(b => b.roman).slice(0, 4), ['I', 'II', 'III', 'IV']);
});

test('saved surveys round-trip and refuse junk', () => {
  const sv = M.blankSurvey();
  sv.name = 'Test'; sv.hooks = 3; sv.colony = false;
  M.runSurvey(T, sv);
  const back = M.readSurvey(JSON.parse(JSON.stringify(sv)));
  assert.deepEqual(back, sv);
  assert.equal(M.readSurvey({ format: 'x' }), null);
  const odd = M.readSurvey({ format: M.SAVE_FORMAT, hooks: 99, state: { world: { raw: { 'world.size': 'seven', __proto__: 1 } } } });
  assert.equal(odd.hooks, 6, 'clamped to the most the form allows');
  assert.deepEqual(odd.state.world.raw, {});
});

test('the gazetteer reads and writes as Markdown', () => {
  assert.equal(SAMPLE.gazetteer.length, 1);
  const p = SAMPLE.gazetteer[0];
  assert.equal(p.id, 'sample-world');
  const md = M.placeMarkdown(p);
  assert.match(md, /^# Sample World/);
  assert.match(md, /\| Population \| 12 \|/);
  assert.match(md, /## Rumour control/);
});

/* Transcription checks: they read the real pack in the private alien-rpg repository, so they skip without it. */
const DATA = process.env.ALIEN_DATA || fileURLToPath(new URL('../../alien-rpg/Tools Data', import.meta.url));
const REAL = `${DATA}/alien-worlds-data.private.json`;
const have = existsSync(REAL);

test('the private pack loads cleanly', { skip: !have && 'private data not present' }, () => {
  const p = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.ok(p.gazetteer.length >= 26, 'core rulebook ch. 10 has 26 places');
  const acheron = p.gazetteer.find(x => /LV-426/.test(x.name));
  assert.ok(acheron && acheron.stats.population && acheron.rumour);
  for (const x of p.gazetteer) assert.ok(x.territory, `${x.name} has a territory`);
  for (const [id, t] of Object.entries(p.tables)) assert.ok(M.META[id], `${id} is a table the page rolls`);
});
