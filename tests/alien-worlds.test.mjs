import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/alien-worlds/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SAMPLE = M.readPack(json('./fixtures/alien-worlds.sample.json'));
const T = SAMPLE.tables;

/* The core rules: a new survey defaults to Building Better Worlds. */
const core = () => Object.assign(M.blankSurvey(), { rules: 'core' });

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
  for (const [id, m] of Object.entries(M.META)) assert.equal(t.tables[id].rows.length, m.dice === 'total' ? m.slots : M.tableValues(id).length, id);
  assert.equal(t.tables['bbw.region.terrain'].rows.at(-1).lo, 76, 'terrain modifiers reach past 66');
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
  const run = M.runSurvey({}, core(), fixed(3, 4, 2, 5, 6, 1));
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
  const sv = core();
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
  const sv = core();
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
  const sv = core();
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
  const sv = core();
  const a = M.runSurvey(T, sv);
  const b = M.runSurvey(T, JSON.parse(JSON.stringify(sv)));
  assert.equal(M.toMarkdown(sv, a), M.toMarkdown(sv, b));
});

test('the arrangement places every body once and the main world among the rocky ones', () => {
  const sv = core();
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
  const sv = core();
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

/* ---------- Building Better Worlds ---------- */

/* An invented BBW pack: the machinery is real, the words are not the book's. */
const r = (lo, hi, n, x = {}) => ({ lo, hi, n, ...x });
const BBW_PACK = M.readPack({ format: M.FORMAT, tables: {
  'bbw.star.count': { dice: '2D6', rows: [r(2, 9, 'One', { rolls: { 'bbw.star.type': '1' } }), r(10, 12, 'Two', { rolls: { 'bbw.star.type': '2' } })] },
  'bbw.star.type': { dice: '2D6', rows: [r(2, 6, 'Plain'), r(7, 12, 'Shrinker', { mod: { 'count.gas': -9, 'count.terrestrial': -9 } })] },
  'bbw.world.position': { dice: '2D6', rows: [r(2, 5, 'Moonlet', { at: 'moon', mod: { 'bbw.world.size': -4 } }), r(6, 12, 'Second', { at: '2' })] },
  'bbw.world.size': { dice: '2D6', rows: [r(2, 2, 'Pebble', { mod: { 'bbw.world.atmosphere': -99 } }), r(3, 12, 'Rock')] },
  'bbw.world.atmosphere': { dice: '2D6', rows: [r(2, 3, 'Vacuum', { mod: { 'bbw.region.terrain': -4 } }), r(4, 12, 'Air')] },
  'bbw.world.day': { dice: '2D6', rows: [r(2, 12, 'Spin', { then: '3D6*2', unit: 'hours' })] },
  'bbw.world.feature': { dice: '2D6', rows: [r(2, 4, 'Lush', { mod: { 'bbw.region.terrain': 1 } }), r(5, 11, 'Rings'), r(12, 12, 'Twice', { rolls: { 'bbw.world.feature': '2' } })] },
  'bbw.region.terrain': { dice: 'D66', rows: [r(11, 13, 'Dust', { mod: { 'bbw.region.resource': -2 } }), r(14, 66, 'Plain'), r(71, 76, 'Beasts', { mod: { 'bbw.region.resource': 2 } })] },
  'bbw.region.resource': { dice: 'D66', rows: [r(11, 26, 'Thin', { mod: { 'attr.potential': -1 } }), r(31, 46, 'Fair'), r(51, 66, 'Rich', { mod: { 'attr.potential': 2 } })] },
  'bbw.colony.sponsors': { dice: '2D6', rows: [r(2, 12, 'Pair', { rolls: { 'bbw.colony.sponsor': '2' } })] },
  'bbw.colony.sponsor': { dice: '2D6', rows: [r(2, 12, 'Someone')] },
  'bbw.colony.mission': { dice: 'D66', rows: [r(11, 66, 'Dig', { mod: { 'attr.economy': 1, 'attr.spirit': -9 } })] },
  'bbw.colony.development': { dice: 'total', rows: [r(6, 20, 'Small'), r(21, 999, 'Large')] }
} });
const B = BBW_PACK.tables;

test('the invented BBW pack loads without warnings, keeping then, unit and at', () => {
  assert.deepEqual(BBW_PACK.warnings.filter(w => !/no row for/.test(w)), []);
  assert.equal(B['bbw.world.day'].rows[0].then, '3D6*2');
  assert.equal(B['bbw.world.position'].rows[0].at, 'moon');
  assert.equal(B['bbw.colony.development'].dice, 'total');
});

test('follow-up rolls multiply dice and read D666 as digits', () => {
  assert.deepEqual(M.parseFormula('2D6×2D6'), ['2D6', '2D6']);
  assert.equal(M.parseFormula('D7'), null);
  assert.equal(M.rollFormula('3D6*2', fixed(1, 2, 3)), 12);
  assert.equal(M.rollFormula('D666', fixed(4, 1, 6)), 416);
  assert.equal(M.rollFormula('D3', fixed(6)), 3);
});

test('tens-die modifiers move a D66 by ten, and each region keeps its terrain to itself', () => {
  const sv = Object.assign(M.blankSurvey(), { rules: 'bbw' });
  const w = sv.state.world.raw;
  Object.assign(w, { 'bbw.world.position': 8, 'bbw.world.size': 7, 'bbw.world.atmosphere': 7, 'bbw.world.feature.0': 3 });
  for (let i = 0; i < 7; i++) { w[`bbw.region.${i}.terrain`] = i === 0 ? 66 : 34; w[`bbw.region.${i}.resource`] = 34; }
  const run = M.runSurvey(B, sv);
  const [north, ...rest] = run.world.regions;
  assert.equal(north.terrain.value, 76, 'lush moves the tens die: 66 becomes 76');
  assert.equal(north.terrain.name, 'Beasts');
  assert.equal(north.resource.value, 54); assert.equal(north.resource.name, 'Rich');
  for (const x of rest) { assert.equal(x.terrain.value, 44); assert.equal(x.resource.value, 34, 'the north pole\'s beasts don\'t move the others'); }
});

test('a forced result clamps to the first row, and roll twice rolls twice more', () => {
  const sv = Object.assign(M.blankSurvey(), { rules: 'bbw' });
  Object.assign(sv.state.world.raw, { 'bbw.world.position': 3, 'bbw.world.size': 5, 'bbw.world.atmosphere': 12, 'bbw.world.feature.0': 12, 'bbw.world.feature.1': 7, 'bbw.world.feature.2': 3 });
  const run = M.runSurvey(B, sv);
  const by = Object.fromEntries(run.world.steps.map(s => [s.key, s]));
  assert.equal(by['bbw.world.size'].name, 'Pebble', 'the moon position takes 4 off the size');
  assert.equal(by['bbw.world.atmosphere'].name, 'Vacuum');
  assert.ok(M.forced(by['bbw.world.atmosphere']));
  assert.match(M.describeStep(by['bbw.world.atmosphere']).roll, /set by an earlier result/);
  assert.deepEqual(run.world.features.map(f => f.name), ['Twice', 'Rings', 'Lush']);
  assert.equal(run.bodies.filter(b => b.host).length, 1, 'a moon gets a host giant even when none were rolled');
  assert.ok(!run.bodies.some(b => b.kind === 'main'));
});

test('only the orbited star moves the composition, and no giants means more belts', () => {
  const sv = Object.assign(M.blankSurvey(), { rules: 'bbw' });
  Object.assign(sv.state.system.raw, { 'bbw.stars': 11, 'bbw.star.0': 3, 'bbw.star.1': 9, 'bbw.orbits': 1, 'bbw.count.gas': 4, 'bbw.count.terrestrial': 4, 'bbw.count.belt': 4 });
  let run = M.runSurvey(B, sv);
  assert.equal(run.system.stars.length, 2);
  assert.equal(run.system.star.name, 'Plain');
  assert.equal(run.system.counts['count.gas'].value, 3);
  assert.equal(run.system.counts['count.belt'].value, 1);
  sv.state.system.raw['bbw.orbits'] = 2;
  run = M.runSurvey(B, sv);
  assert.equal(run.system.star.name, 'Shrinker');
  assert.equal(run.system.counts['count.gas'].value, 0);
  assert.equal(run.system.counts['count.belt'].value, 3, 'D6−3 plus 2 for no gas giants');
});

test('the colony starts at D3+1, moved by mission and settled region, and finds its level by total', () => {
  const sv = Object.assign(M.blankSurvey(), { rules: 'bbw' });
  for (let i = 0; i < 7; i++) sv.state.world.raw[`bbw.region.${i}.resource`] = i === 4 ? 55 : 21;
  for (let i = 0; i < 7; i++) sv.state.world.raw[`bbw.region.${i}.terrain`] = 34;
  sv.state.world.raw['bbw.world.feature.0'] = 7;
  Object.assign(sv.state.world.raw, { 'bbw.world.position': 8, 'bbw.world.size': 7, 'bbw.world.atmosphere': 7 });
  for (const a of M.ATTRS) sv.state.colony.raw[`attr.${a}`] = 2;
  let run = M.runSurvey(B, sv);
  const c = run.colony;
  assert.equal(c.sponsorList.length, 2);
  assert.equal(c.region, 4, 'the best resources by default');
  const v = Object.fromEntries(c.attrs.map(a => [a.name, a.value]));
  assert.deepEqual(v, { economy: 4, potential: 5, productivity: 3, maintenance: 3, science: 3, spirit: 1 });
  assert.equal(c.development.total, 19); assert.equal(c.development.name, 'Small');
  sv.region = 0;
  run = M.runSurvey(B, sv);
  assert.equal(run.colony.attrs.find(a => a.name === 'potential').value, 2, 'a thin region takes one off');
  const md = M.toMarkdown(sv, run);
  assert.match(md, /\| North Pole \| Plain \| Thin \|/);
  assert.match(md, /\*\*Development level:\*\* Small/);
});

test('old saves read as core rules; BBW saves keep their rules and region', () => {
  assert.equal(M.readSurvey({ format: M.SAVE_FORMAT }).rules, 'core');
  assert.equal(M.blankSurvey().rules, 'bbw');
  const back = M.readSurvey({ format: M.SAVE_FORMAT, rules: 'bbw', region: 3 });
  assert.equal(back.rules, 'bbw'); assert.equal(back.region, 3);
  assert.equal(M.readSurvey({ format: M.SAVE_FORMAT, rules: 'bbw', region: 9 }).region, null);
});

test('rerolling a step forgets its follow-up roll too', () => {
  const sv = Object.assign(M.blankSurvey(), { rules: 'bbw' });
  M.runSurvey(B, sv);
  assert.ok(Number.isInteger(sv.state.world.raw['bbw.world.day:then']));
  M.reroll(sv.state.world, 'bbw.world.day');
  assert.ok(!('bbw.world.day:then' in sv.state.world.raw));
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

test('the private pack has every Building Better Worlds table, fully covered', { skip: !have && 'private data not present' }, () => {
  const p = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.deepEqual(p.warnings, []);
  for (const [id, m] of Object.entries(M.META)) if (m.rules === 'bbw') assert.ok(p.tables[id], `${id} is filled`);
  for (let i = 0; i < 500; i++) {
    const run = M.runSurvey(p.tables, M.blankSurvey());
    for (const s of [...run.system.stars, ...run.world.steps, run.world.personality, ...run.world.regions.flatMap(x => [x.terrain, x.resource]), run.colony.mission])
      assert.ok(s.name, `${s.key} landed on ${s.value} with no result`);
    assert.ok(run.colony.development.name);
  }
});

test('the private pack has the core rulebook tables it can, fully covered', { skip: !have && 'private data not present' }, () => {
  const p = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  const core = ['star.type', 'system.gasGiant', 'system.belt', 'world.size', 'world.atmosphere', 'colony.allegiance', 'colony.hook'];
  for (const id of core) {
    const t = p.tables[id];
    assert.ok(t, `${id} is filled`);
    assert.equal(t.dice, M.META[id].dice, `${id} rolls ${M.META[id].dice}`);
    for (const v of M.tableValues(id, t.dice)) assert.ok(M.lookup(t, v).row && M.lookup(t, v).row.n, `${id} has a row for ${v}`);
  }
  assert.deepEqual(p.tables['star.type'].rows.find(r => r.n === 'White Dwarf').mod, { 'count.gas': -4, 'count.terrestrial': -3, 'count.belt': -2 });
  const tally = { gas: 0, belt: 0, allegiance: 0, hook: 0 };
  for (let i = 0; i < 500; i++) {
    const sv = M.blankSurvey(); sv.rules = 'core';
    const run = M.runSurvey(p.tables, sv);
    assert.ok(run.system.star.name, 'a star type');
    for (const g of run.system.giants) { assert.ok(g.name); tally.gas++; }
    for (const b of run.system.belts) { assert.ok(b.name); tally.belt++; }
    if (run.colony.allegiance && run.colony.allegiance.name) tally.allegiance++;
    if (run.colony.hooks && run.colony.hooks.some(h => h.name)) tally.hook++;
  }
  assert.ok(tally.gas > 0 && tally.belt > 0, 'giants and belts get features');
  assert.equal(tally.allegiance, 500, 'every colony has an allegiance');
  assert.equal(tally.hook, 500, 'every colony has a hook');
});
