import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/alien-colony/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

/* A die that returns the faces given, in order, then repeats the last. */
function fixed(...faces) {
  let i = 0;
  return () => (faces[Math.min(i++, faces.length - 1)] - 1) / 6 + 0.0001;
}

/* An invented pack: the machinery is the page's, the words are made up. */
const PACK = M.readPack({ format: M.FORMAT, name: 'Invented colony tables', tables: {
  'colony.development': { dice: 'total', rows: [
    { lo: 6, hi: 15, n: 'Seed', policies: 1, builds: 1 },
    { lo: 16, hi: 30, n: 'Sprout', policies: 2, builds: 2, projects: 1 },
    { lo: 31, hi: 999, n: 'Tree', policies: 3, builds: 3, projects: 1 }
  ] },
  'colony.incident': { dice: 'D66', rows: [
    { lo: 11, hi: 11, n: 'Golden age', all: 1 },
    { lo: 12, hi: 46, n: 'Quiet' },
    { lo: 51, hi: 63, n: 'Grumbles', mod: { 'attr.spirit': -1 } },
    { lo: 64, hi: 65, n: 'Leak', mod: { 'attr.maintenance': -2, 'attr.economy': -1 } },
    { lo: 66, hi: 66, n: 'Disaster', all: -1, staff: 'killed' }
  ] }
}, initiatives: [
  { id: 'cheap-power', type: 'policy', attr: 'economy', n: 'Cheap power', effect: '+1 Economy', mod: { 'attr.economy': 1, 'attr.spirit': -1 } },
  { id: 'big-dig', type: 'project', attr: 'potential', n: 'Big dig', effect: '+2 Potential', mod: { 'attr.potential': 2 } },
  { id: 'abacus', type: 'installation', attr: 'economy', n: 'Abacus', effect: 'A die for the director', role: { director: 1 } },
  { id: 'bazaar', type: 'installation', attr: 'economy', n: 'Bazaar', effect: 'A random point', random: 1 },
  { id: 'brace', type: 'installation', attr: 'maintenance', n: 'Brace', effect: 'Reroll an incident', reroll: true },
  { id: 'thinker', type: 'installation', attr: 'economy', n: 'Thinker', effect: 'Push a roll', push: true },
  { id: 'big-dig', type: 'project', attr: 'potential', n: 'Twice' },
  { id: 'oops', type: 'party', attr: 'economy', n: 'Oops' },
  { id: 'nope', type: 'policy', attr: 'luck', n: 'Nope' }
], hazards: [{ table: 'bbw.world.climate', names: ['Scorching'] }, { table: 'bbw.region.terrain', names: ['Quaking'], settled: true }] });

const colony = (attrs = {}) => {
  const c = M.blankColony();
  Object.assign(c.attrs, { economy: 3, potential: 3, productivity: 3, maintenance: 3, science: 3, spirit: 3 }, attrs);
  for (const t of c.team) t.pool = 0;
  return c;
};

test('the committed template is exactly what the model builds, and loads as nothing', () => {
  assert.deepEqual(json('../tools/alien-colony/alien-colony-template.json'), M.blankTemplate());
  const p = M.readPack(M.blankTemplate());
  assert.equal(p.development, null); assert.equal(p.incident, null);
  assert.deepEqual(p.initiatives, {}); assert.deepEqual(p.warnings, []);
});

test('reading a pack keeps the machinery and drops what it cannot use, with warnings', () => {
  assert.throws(() => M.readPack({ format: 'alien-worlds-data/1' }));
  assert.deepEqual(Object.keys(PACK.initiatives).sort(), ['abacus', 'bazaar', 'big-dig', 'brace', 'cheap-power', 'thinker']);
  assert.deepEqual(PACK.initiatives['cheap-power'].mod, { economy: 1, spirit: -1 });
  assert.deepEqual(PACK.initiatives.abacus.role, { director: 1 });
  assert.equal(PACK.initiatives.bazaar.random, 1);
  assert.ok(PACK.initiatives.brace.reroll && PACK.initiatives.thinker.push);
  assert.equal(PACK.initiatives['big-dig'].n, 'Big dig', 'the first of a duplicated id wins');
  assert.equal(PACK.warnings.length, 3);
  assert.equal(PACK.incident.rows.at(-1).staff, 'killed');
  assert.equal(PACK.development.rows[1].projects, 1);
});

test('the development level comes from the total, clamped to the table', () => {
  assert.equal(M.levelOf(PACK, colony().attrs).name, 'Sprout');
  assert.equal(M.levelOf(PACK, colony({ economy: -20 }).attrs).name, 'Seed');
  assert.equal(M.levelOf(PACK, colony({ economy: 90 }).attrs).name, 'Tree');
  assert.equal(M.levelOf(M.EMPTY, colony().attrs).row, null);
});

test('commissioning pays the cost, applies the changes and runs for the type\'s length', () => {
  const c = colony();
  M.commission(PACK, c, 'cheap-power');
  M.commission(PACK, c, 'big-dig');
  M.commission(PACK, c, 'abacus');
  assert.deepEqual(c.attrs, { economy: 2, potential: 5, productivity: 3, maintenance: 3, science: 3, spirit: 2 }, 'policy free and +1 Economy; project −1 Economy; installation −1 its own attribute, Economy');
  assert.deepEqual(c.initiatives.map(i => [i.id, i.from, i.until]), [['cheap-power', 1, 2], ['big-dig', 1, 1], ['abacus', 1, null]]);
  assert.deepEqual(M.running(c, 2).map(i => i.id), ['cheap-power', 'abacus']);
  const al = M.allowance(PACK, c, c.attrs, 1);
  assert.deepEqual([al.policies.have, al.builds.have, al.projects.have], [1, 2, 1]);
});

test('phase 1 rolls once more per hazard and keeps the highest', () => {
  const c = colony(); c.hazards = 2;
  const pend = M.blankPending();
  const r = M.endCycle(PACK, c, pend, fixed(2, 1, 6, 4, 3, 3));
  assert.deepEqual(r.incident.rolls, [21, 64, 33]);
  assert.equal(r.incident.kept, 64);
  assert.equal(r.incident.row.n, 'Leak');
  assert.deepEqual(r.incident.delta, { maintenance: -2, economy: -1 });
  assert.equal(r.preInit.maintenance, 1);
});

test('phase 2: none loses a point, one holds, two gain; the Supervisor moves two random attributes', () => {
  const c = colony();
  const team = Object.fromEntries(c.team.map(t => [t.role, t]));
  team.director.pool = 2; team.marshal.pool = 2; team.engineer.pool = 2; team.supervisor.pool = 2;
  const pend = M.blankPending();
  pend.raw['incident.0'] = 33;
  pend.raw['team.supervisor'] = [6, 6];
  pend.raw['team.director'] = [1, 2];
  pend.raw['team.marshal'] = [6, 3];
  pend.raw['team.engineer'] = [6, 6];
  pend.raw[`super.1.0`] = 5; pend.raw[`super.1.1`] = 5;
  const r = M.endCycle(PACK, c, pend);
  const by = Object.fromEntries(r.team.map(t => [t.role, t]));
  assert.deepEqual(by.director.delta, { economy: -1 });
  assert.deepEqual(by.marshal.delta, {});
  assert.deepEqual(by.engineer.delta, { maintenance: 1 });
  assert.deepEqual(by.supervisor.delta, { science: 2 }, 'both random points landed on the fifth attribute');
  assert.deepEqual(r.after, { economy: 2, potential: 3, productivity: 3, maintenance: 4, science: 5, spirit: 3 });
  pend.manual.director = 2;
  assert.deepEqual(Object.fromEntries(M.endCycle(PACK, c, pend).team.map(t => [t.role, t.delta])).director, { economy: 1 }, 'successes typed in by hand win');
});

test('installations add dice, push a roll, reroll an incident and pay out every Cycle', () => {
  const c = colony();
  c.team.find(t => t.role === 'director').pool = 1;
  for (const id of ['abacus', 'bazaar', 'brace', 'thinker']) M.commission(PACK, c, id);
  const pend = M.blankPending();
  pend.raw['incident.0'] = 66;
  pend.raw['team.director'] = [6, 2];
  pend.raw['random.bazaar.1.0'] = 2;
  let r = M.endCycle(PACK, c, pend, fixed(1, 1));
  const dir = r.team.find(t => t.role === 'director');
  assert.equal(dir.size, 2, 'one die of its own and one from the installation');
  assert.equal(dir.successes, 1);
  assert.deepEqual(r.recurring.map(x => x.attr), ['potential']);
  assert.ok(r.incident.canReroll && r.canPush);
  pend.pushed = 'director';
  pend.raw['push.director'] = [6];
  pend.rerolled = true;
  pend.raw['incident.reroll'] = 23;
  r = M.endCycle(PACK, c, pend);
  assert.deepEqual(r.team.find(t => t.role === 'director').pushedDice, [6, 6]);
  assert.equal(r.team.find(t => t.role === 'director').successes, 2);
  assert.equal(r.incident.kept, 23, 'the disaster was rerolled away');
});

test('closing a Cycle starts the picks next Cycle, logs it and moves on; the same dice give the same result', () => {
  const c = colony();
  c.pending = M.blankPending();
  c.pending.raw['incident.0'] = 11;
  c.pending.picks = ['cheap-power', 'big-dig'];
  const preview = M.endCycle(PACK, c, JSON.parse(JSON.stringify(c.pending)));
  const r = M.closeCycle(PACK, c);
  assert.deepEqual(r.after, preview.after);
  assert.deepEqual(c.attrs, { economy: 4, potential: 6, productivity: 4, maintenance: 4, science: 4, spirit: 3 }, 'golden age, then −1 Economy for the project, +1 Economy −1 Spirit for the policy, +2 Potential');
  assert.equal(c.cycle, 2);
  assert.equal(c.pending, null);
  assert.deepEqual(c.initiatives.map(i => [i.id, i.from, i.until]), [['cheap-power', 2, 3], ['big-dig', 2, 2]]);
  assert.equal(c.log.length, 1);
  assert.match(c.log[0].lines[0], /Golden age/);
  assert.equal(c.log[0].levelAfter, 'Sprout');
});

test('an attribute at zero fails the colony, which starts nothing and stops', () => {
  const c = colony({ spirit: 1 });
  c.pending = M.blankPending();
  c.pending.raw['incident.0'] = 55;
  c.pending.picks = ['cheap-power'];
  const r = M.closeCycle(PACK, c);
  assert.ok(r.failed);
  assert.deepEqual(r.picks, []);
  assert.equal(c.status, 'failed');
  assert.equal(c.cycle, 1);
});

test('an officer with no dice holds an empty post and changes nothing', () => {
  const r = M.endCycle(PACK, colony(), M.blankPending(), fixed(3, 3));
  assert.ok(r.team.every(t => t.vacant));
  assert.deepEqual(r.after, colony().attrs);
});

test('without a pack the cycle still runs and says where to look', () => {
  const c = colony();
  const r = M.endCycle(M.EMPTY, c, M.blankPending(), fixed(3, 4));
  assert.equal(r.incident.row, null);
  assert.match(r.lines[0], /look it up/);
});

test('saved colonies round-trip and refuse junk', () => {
  const c = colony();
  M.commission(PACK, c, 'abacus');
  c.pending = M.blankPending();
  M.endCycle(PACK, c, c.pending, fixed(2, 2));
  const back = M.readColony(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(back, c);
  assert.equal(M.readColony({ format: 'x' }), null);
  const odd = M.readColony({ format: M.SAVE_FORMAT, hazards: 50, team: [{ role: 'director', pool: 99 }], initiatives: [{ id: '__proto__', type: 'policy' }], pending: { raw: { a: 'x', ok: 3 }, manual: { king: 2 } } });
  assert.equal(odd.hazards, 9);
  assert.equal(odd.team.find(t => t.role === 'director').pool, 20);
  assert.deepEqual(odd.initiatives, []);
  assert.deepEqual(odd.pending.raw, { ok: 3 });
  assert.deepEqual(odd.pending.manual, {});
});

/* Against the real packs in the private alien-rpg repository; skipped without them. */
const DATA = process.env.ALIEN_DATA || fileURLToPath(new URL('../../alien-rpg/Tools Data', import.meta.url));
const REAL = `${DATA}/alien-colony-data.private.json`;
const WORLDS = `${DATA}/alien-worlds-data.private.json`;
const have = existsSync(REAL) && existsSync(WORLDS);

test('the private colony pack loads cleanly and plays fifty Cycles', { skip: !have && 'private data not present' }, async () => {
  const P = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.deepEqual(P.warnings, []);
  assert.equal(Object.keys(P.initiatives).length, 72);
  assert.equal(P.development.rows.length, 6);
  for (const v of M.D66_VALUES) assert.ok(P.incident.rows.some(r => v >= r.lo && v <= r.hi), `incident ${v}`);

  const SM = await import('../tools/alien-worlds/model.js');
  const W = SM.readPack(JSON.parse(readFileSync(WORLDS, 'utf8'))).tables;
  const sv = SM.blankSurvey();
  const run = SM.runSurvey(W, sv);
  const c = M.fromSurvey(P, sv, run);
  assert.equal(c.mission, run.colony.mission.name);
  for (const a of run.colony.attrs) assert.equal(c.attrs[a.name], a.value);
  assert.ok(c.hazards >= 0 && c.hazards <= 4);

  const ids = Object.keys(P.initiatives);
  for (let i = 0; i < 50 && c.status === 'active'; i++) {
    c.pending = M.blankPending();
    c.pending.picks = [ids[i % ids.length]];
    const r = M.closeCycle(P, c);
    assert.ok(r.incident.row, `incident ${r.incident.kept} has a row`);
    assert.ok(r.levelAfter.row);
  }
  assert.ok(c.log.length >= 1);
});
