import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/alien-marine/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

/* A die that returns the faces given, in order, then repeats the last. */
function fixed(...faces) {
  let i = 0;
  return () => (faces[Math.min(i++, faces.length - 1)] - 1) / 6 + 0.0001;
}

/* An invented pack: the machinery is the page's, the words are made up. */
const RAW = {
  format: M.FORMAT, name: 'Invented Marines',
  mos: [
    { id: 'grunt', n: 'Grunt', d: 'Walks a lot.', key: 'agility', skills: ['survival', 'mobility'], talents: ['Steady', 'Sturdy', 'Gun Nut (Big Gun)'], gear: ['Rifle', 'Torch'] },
    { id: 'flyer', n: 'Flyer', d: 'Flies a lot.', key: 'strength', skills: ['piloting', 'heavyMachinery'], talents: ['Steady'], gear: ['Flight suit'], events: 'C' },
    { id: 'odd', n: 'Odd', key: 'luck', skills: ['juggling', 'comtech'] }
  ],
  talents: { Steady: { d: 'Hands do not shake.' }, Sturdy: { d: 'Two more Health.', effect: { health: 2 } }, 'Gun Nut': { d: 'Loves one gun.' }, Bossy: { d: 'Gives orders.' }, Mule: { d: 'Carries a lot.', effect: { carry: 2 } } },
  officerTalents: ['Bossy'],
  events: {
    A: { rows: [
      { lo: 11, hi: 26, n: 'Learnt to lead', mod: { 'skill.command': 1 } },
      { lo: 31, hi: 46, n: 'Got tough', talent: 'Sturdy', item: 'A medal' },
      { lo: 51, hi: 66, n: 'Kept a bullet', signature: 'The bullet' }
    ] },
    B: { rows: [{ lo: 11, hi: 36, n: 'Wise', mod: { 'attr.empathy': 1 } }, { lo: 41, hi: 66, n: 'Packs light', talent: 'Mule' }] },
    C: { rows: [{ lo: 11, hi: 66, n: 'Flew through it', mod: { 'skill.piloting': 1 } }] }
  },
  ranks: [{ n: 'Private', d: 'Team member' }, { n: 'Corporal', d: 'Squad leader', nco: true }, { n: 'Captain', d: 'Company', officer: true }],
  gear: { basic: ['Boots', 'Helmet'], listA: ['Knife', 'Rope'], listB: ['Pistol'], nco: ['Binoculars'], officer: ['Tablet'], pilot: [] },
  agendas: ['Get home.'], signatures: ['A photo.'], cash: 'D6x100'
};
const P = M.readPack(RAW);

/* A legal grunt: 14 attribute points, 10 skill points, the right minimums. */
function grunt(squad, name = 'Vasquez') {
  const m = M.addMarine(squad);
  Object.assign(m, { name, mos: 'grunt', talent: 'Steady' });
  m.attrs = { strength: 3, agility: 5, wits: 3, empathy: 3 };
  Object.assign(m.skills, { closeCombat: 1, stamina: 1, rangedCombat: 3, mobility: 2, survival: 2, command: 1 });
  m.events.A = { raw: 55, pick: null };
  return m;
}

test('a specialty with no key attribute caps every attribute at 4', () => {
  const sq = M.blankSquad();
  for (let seed = 1; seed <= 20; seed++) {
    const m = M.addMarine(sq); m.mos = 'odd';
    const Q = M.readPack({ ...RAW, mos: [RAW.mos[2]] });
    M.randomise(Q, sq, m, lcg(seed));
    assert.ok(Object.values(m.attrs).every(v => v <= 4), JSON.stringify(m.attrs));
    M.removeMarine(sq, m.id);
  }
});

test('readPack keeps the machinery and notes what it drops', () => {
  assert.equal(P.mos.length, 3);
  const odd = P.mos.find(m => m.id === 'odd');
  assert.equal(odd.key, null);
  assert.deepEqual(odd.skills, ['comtech']);
  assert.ok(P.warnings.some(w => w.includes('Odd: no key attribute')));
  assert.ok(P.warnings.some(w => w.includes("Odd: a skill the page doesn't know")));
  assert.equal(P.talents.Sturdy.effect.health, 2);
  assert.equal(P.events.A.rows[0].mod['skill.command'], 1);
  assert.equal(P.mos[1].events, 'C');
  assert.equal(P.cash, 'D6x100');
  assert.throws(() => M.readPack({ format: 'nope' }));
  const gappy = M.readPack({ format: M.FORMAT, events: { A: { rows: [{ lo: 11, hi: 12, n: 'x' }, { lo: 7, hi: 9, n: 'bad' }] } } });
  assert.ok(gappy.warnings.some(w => w.startsWith('events A: no row for 13')));
  assert.ok(gappy.warnings.some(w => w.includes('"bad"')));
});

test('a legal Marine has no problems, and each rule breaks on its own', () => {
  const sq = M.blankSquad('Test');
  const m = grunt(sq);
  assert.deepEqual(M.problems(P, sq, m), []);
  const broke = (fn, re) => { const c = M.readSquad(JSON.parse(JSON.stringify(sq))); fn(c.marines[0]); assert.ok(M.problems(P, c, c.marines[0]).some(p => re.test(p)), re); };
  broke(x => { x.attrs.wits = 4; }, /add up to 15; they should add up to 14/);
  broke(x => { x.attrs.agility = 4; x.attrs.strength = 4; x.attrs.wits = 3; x.attrs.empathy = 3; x.attrs.strength = 5; x.attrs.agility = 3; }, /Strength is above 4 \(only the key attribute, Agility/);
  broke(x => { x.attrs.empathy = 1; x.attrs.agility = 5; x.attrs.wits = 5; }, /Empathy is below 2/);
  broke(x => { x.skills.stamina = 0; x.skills.command = 2; }, /Stamina needs at least 1/);
  broke(x => { x.skills.survival = 0; x.skills.command = 2; }, /Survival needs at least 1/);
  broke(x => { x.skills.rangedCombat = 4; x.skills.command = 0; }, /Ranged Combat is above 3/);
  const four = M.readSquad(JSON.parse(JSON.stringify(sq))).marines[0];
  Object.assign(four.skills, { mobility: 4, survival: 1, command: 0 });
  assert.deepEqual(M.problems(P, sq, four), [], 'a specialty skill may reach 4');
  broke(x => { x.talent = 'Bossy'; }, /Bossy isn't one of this specialty's talents/);
  broke(x => { x.events = {}; }, /Roll on field event table A/);
});

test('NCOs roll table B and may take an Officer talent; crew roll table C instead', () => {
  const sq = M.blankSquad();
  const m = grunt(sq);
  assert.deepEqual(M.eventTables(P, m), ['A']);
  m.rank = 'Corporal';
  assert.ok(M.isNco(P, m));
  assert.deepEqual(M.eventTables(P, m), ['A', 'B']);
  assert.ok(M.talentChoices(P, m).some(t => t.name === 'Bossy' && t.from === 'Officer (NCO)'));
  m.rank = 'Private';
  M.setCommander(sq, m.id);
  assert.ok(m.commander && M.isNco(P, m));
  m.mos = 'flyer';
  assert.deepEqual(M.eventTables(P, m), ['C']);
});

test('field events change the sheet: skills, attributes, talents, Health, carrying, items and the signature', () => {
  const sq = M.blankSquad();
  const m = grunt(sq);
  m.events.A = { raw: 12, pick: null };
  let s = M.sheet(P, sq, m);
  assert.equal(s.skills.command, 2);
  assert.equal(m.skills.command, 1, 'the base score is untouched');
  m.events.A = { raw: 33, pick: null };
  s = M.sheet(P, sq, m);
  assert.deepEqual(s.talents, ['Steady', 'Sturdy']);
  assert.equal(s.health, 3 + 2);
  assert.ok(s.gear.includes('A medal'));
  assert.deepEqual(s.gear.slice(0, 4), ['Boots', 'Helmet', 'Rifle', 'Torch']);
  m.events.A = { raw: 61, pick: null };
  s = M.sheet(P, sq, m);
  assert.equal(s.signature, 'The bullet');
  m.signature = 'My own lighter';
  assert.equal(M.sheet(P, sq, m).signature, 'My own lighter');
  M.setCommander(sq, m.id);
  m.events.B = { raw: 50, pick: null };
  s = M.sheet(P, sq, m);
  assert.equal(s.carry, 3 * 2 * 2);
  assert.equal(s.carryMax, 3 * 4 * 2);
  m.kit = 'nco';
  assert.ok(M.sheet(P, sq, m).gear.includes('Binoculars'));
  assert.ok(!M.sheet(P, sq, m).gear.includes('Rifle'));
});

test('an event that would lift a score past 5, or that a squadmate has, must be rolled again', () => {
  const sq = M.blankSquad();
  const a = grunt(sq, 'Hicks'), b = grunt(sq, 'Hudson');
  a.events.A = { raw: 55, pick: null };
  b.events.A = { raw: 61, pick: null };
  assert.ok(M.problems(P, sq, b).some(p => /Hicks has it too/.test(p)));
  b.events.A = { raw: 12, pick: null };
  assert.ok(!M.problems(P, sq, b).some(p => /has it too/.test(p)));
  b.skills.command = 5;
  const s = M.sheet(P, sq, b);
  assert.equal(s.skills.command, 5, 'the +1 is not applied');
  assert.ok(s.events[0].over);
  assert.ok(M.problems(P, sq, b).some(p => /past 5/.test(p)));
  /* A pick stands in for the roll. */
  M.pickEvent(b, 'A', 1);
  assert.equal(M.sheet(P, sq, b).events[0].row.n, 'Got tough');
});

test('one commander, and Buddy and Rival tidy up after a Marine leaves', () => {
  const sq = M.blankSquad();
  const a = grunt(sq, 'A'), b = grunt(sq, 'B');
  M.setCommander(sq, a.id); M.setCommander(sq, b.id);
  assert.deepEqual(sq.marines.map(m => m.commander), [false, true]);
  M.setCommander(sq, b.id);
  assert.deepEqual(sq.marines.map(m => m.commander), [false, false]);
  a.buddy = b.id; a.rival = b.id;
  assert.ok(M.problems(P, sq, a).some(p => /Buddy and your Rival are the same/.test(p)));
  M.removeMarine(sq, b.id);
  assert.equal(a.buddy, ''); assert.equal(a.rival, '');
  for (let i = 0; i < 20; i++) M.addMarine(sq);
  assert.equal(sq.marines.length, M.LIMITS.marines);
});

function lcg(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

test('a random Marine is always legal', () => {
  /* Without the half-made "Odd" specialty, which has no talents to pick. */
  const Q = M.readPack({ ...RAW, mos: RAW.mos.slice(0, 2) });
  for (let seed = 1; seed <= 60; seed++) {
    const rng = lcg(seed);
    const sq = M.blankSquad();
    for (let i = 0; i < 4; i++) M.randomise(Q, sq, M.addMarine(sq), rng);
    for (const m of sq.marines) {
      /* Three rows on table A can't keep four Marines apart, so duplicates are allowed here. */
      const probs = M.problems(Q, sq, m).filter(p => !/has it too/.test(p));
      assert.deepEqual(probs, [], `seed ${seed}: ${probs.join('; ')}`);
      assert.ok(m.cash >= 100 && m.cash <= 600 && m.cash % 100 === 0);
    }
  }
});

test('without a pack you build on your own specialty and events roll as numbers', () => {
  const sq = M.blankSquad();
  const m = M.addMarine(sq);
  m.custom = { name: 'Rifleman', key: 'agility', skills: ['survival', 'mobility'] };
  m.attrs = { strength: 3, agility: 5, wits: 3, empathy: 3 };
  Object.assign(m.skills, { closeCombat: 1, stamina: 1, rangedCombat: 3, mobility: 2, survival: 2, command: 1 });
  m.talent = 'Anything I like';
  M.rollEvent(m, 'A', fixed(3, 4));
  assert.equal(m.events.A.raw, 34);
  const s = M.sheet(M.EMPTY, sq, m);
  assert.equal(s.mos.n, 'Rifleman');
  assert.equal(s.events[0].row, null);
  assert.match(s.events[0].ref, /Operations Manual, ch\.4/);
  assert.deepEqual(M.problems(M.EMPTY, sq, m), []);
  M.randomise(M.EMPTY, sq, m, lcg(7));
  assert.equal(m.cash, null);
  assert.deepEqual(M.problems(M.EMPTY, sq, m).filter(p => !/talent/.test(p)), []);
});

test('squads round-trip and refuse junk', () => {
  const sq = M.blankSquad('Bravo');
  const a = grunt(sq), b = grunt(sq, 'Drake');
  a.buddy = b.id; a.cash = 300; a.commander = true;
  const back = M.readSquad(JSON.parse(JSON.stringify(sq)));
  assert.deepEqual(back, sq);
  const junk = M.readSquad({ format: M.SAVE_FORMAT, name: 'X', marines: [null, { id: '../x', attrs: { strength: 99, __proto__: 1 }, skills: { stamina: -4 }, events: { A: { raw: 7 }, B: { raw: 22, pick: -1 } }, buddy: 'nobody', kit: 'tank', cash: 'lots' }] });
  const m = junk.marines[0];
  assert.notEqual(m.id, '../x');
  assert.equal(m.attrs.strength, 8);
  assert.equal(m.skills.stamina, 0);
  assert.deepEqual(m.events, { B: { raw: 22, pick: null } });
  assert.equal(m.buddy, '');
  assert.equal(m.kit, 'mos');
  assert.equal(m.cash, null);
  assert.equal(M.readSquad({ format: 'nope' }), null);
});

test('the Markdown carries the sheet', () => {
  const sq = M.blankSquad('Bravo');
  const m = grunt(sq);
  m.rank = 'Private'; m.agenda = 'Get home.'; m.cash = 200;
  m.events.A = { raw: 33, pick: null };
  const md = M.toMarkdown(P, sq, m);
  assert.match(md, /^# Private Vasquez/);
  assert.match(md, /- \*\*Specialty:\*\* Grunt/);
  assert.match(md, /- \*\*Agility 5:\*\* Mobility 2, Piloting 0, Ranged Combat 3/);
  assert.match(md, /- \*\*Health:\*\* 5/);
  assert.match(md, /- \*\*Sturdy\*\* — Two more Health\./);
  assert.match(md, /- \*\*Cash:\*\* \$200/);
  assert.match(md, /- A medal/);
  assert.match(M.squadMarkdown(P, sq), /^# Bravo\n\n## Private Vasquez/);
});

test('cash parses the career forms', () => {
  assert.deepEqual(M.parseCash('D6x100'), { dice: 1, times: 100 });
  assert.deepEqual(M.parseCash('2D6×100'), { dice: 2, times: 100 });
  assert.equal(M.parseCash('lots'), null);
});

test('the template is the blank skeleton, and loads as nothing', () => {
  const t = json('../tools/alien-marine/alien-marine-template.json');
  assert.deepEqual(t, M.blankTemplate());
  const p = M.readPack(t);
  assert.equal(p.mos.length, 0);
  assert.deepEqual(p.events, {});
  assert.deepEqual(p.warnings, []);
});

/* Against the real pack in the private alien-rpg repository; skipped without it. */
const DATA = process.env.ALIEN_DATA || fileURLToPath(new URL('../../alien-rpg/Tools Data', import.meta.url));
const REAL = `${DATA}/alien-marine-data.private.json`;

test('the private Marine pack loads cleanly and builds legal random squads', { skip: !existsSync(REAL) && 'private data not present' }, () => {
  const R = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.deepEqual(R.warnings, []);
  assert.equal(R.mos.length, 10);
  for (const m of R.mos) {
    assert.ok(m.key && m.skills.length === 2 && m.gear.length, m.n);
    for (const t of m.talents) assert.ok(M.talentText(R, t), `${m.n}: ${t}`);
  }
  for (const t of ['A', 'B', 'C']) for (const v of M.D66_VALUES) assert.ok(R.events[t].rows.some(r => v >= r.lo && v <= r.hi), `${t} ${v}`);
  assert.ok(R.ranks.some(r => r.nco) && R.ranks.some(r => r.officer));
  for (let i = 0; i < 30; i++) {
    const sq = M.blankSquad();
    for (let j = 0; j < 4; j++) M.randomise(R, sq, M.addMarine(sq));
    M.setCommander(sq, sq.marines[0].id);
    M.randomise(R, sq, sq.marines[0]);
    for (const m of sq.marines) {
      assert.deepEqual(M.problems(R, sq, m), [], `${M.specialty(R, m).n}: ${M.problems(R, sq, m).join('; ')}`);
      assert.ok(M.toMarkdown(R, sq, m).length > 200);
    }
  }
});
