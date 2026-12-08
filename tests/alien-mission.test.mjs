import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from '../tools/alien-mission/model.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

/* A die that returns the faces given, in order, then repeats the last. */
function fixed(...faces) {
  let i = 0;
  return () => (faces[Math.min(i++, faces.length - 1)] - 1) / 6 + 0.0001;
}

/* An invented pack: the machinery is the page's, the words are made up. */
const RAW = { format: M.FORMAT, name: 'Invented mission tables', tables: {
  'mission.job': { dice: 'D66', rows: [
    { lo: 11, hi: 36, n: 'Easy', complications: 0, pay: '10+D6' },
    { lo: 41, hi: 56, n: 'Middling', complications: 2, pay: '20+2D6' },
    { lo: 61, hi: 64, n: 'Grim', complications: 3, pay: '50', rewards: 2 },
    { lo: 65, hi: 66, n: 'Thankless', complications: 1, pay: '5+D6', rewards: 0 }
  ] },
  'mission.type': { dice: 'D66', rows: [
    { lo: 11, hi: 36, n: 'Stroll', d: 'Walk about.', text: 'A long write-up about walking.' },
    { lo: 41, hi: 66, n: 'Sprint', d: 'Run about.' }
  ] },
  'mission.complication': { dice: 'D66', rows: [{ lo: 11, hi: 66, n: 'Rain' }] },
  'mission.twist': { dice: 'D66', rows: [{ lo: 11, hi: 66, n: 'Surprise' }] },
  'downtime.squad': { dice: '2D6', rows: [{ lo: 2, hi: 6, n: 'Cards.' }, { lo: 7, hi: 12, n: 'Drinks.', d: 'Trouble.' }] },
  'downtime.personal': { dice: 'D6', rows: [{ lo: 1, hi: 3, n: 'Study.' }, { lo: 4, hi: 6, n: 'Letters.' }] }
} };
const PACK = M.readPack(RAW);

test('readPack keeps good rows and notes the rest', () => {
  assert.deepEqual(PACK.warnings, []);
  assert.equal(PACK.tables['mission.job'].rows[1].complications, 2);
  assert.equal(PACK.tables['mission.type'].rows[0].text, 'A long write-up about walking.');
  const P = M.readPack({ format: M.FORMAT, tables: {
    'mission.type': { rows: [{ lo: 11, hi: 13, n: 'Short' }, { lo: 7, hi: 8, n: 'Wrong dice' }, { lo: 14, hi: 66 }] },
    'mission.job': { rows: [{ lo: 11, hi: 66, n: 'Odd pay', pay: 'lots', complications: 9 }] },
    'downtime.squad': { rows: [{ lo: 1, hi: 12, n: 'Too low' }] }
  } });
  assert.equal(P.tables['mission.type'].rows.length, 1);
  assert.ok(P.warnings.some(w => w.includes('Wrong dice')));
  assert.ok(P.warnings.some(w => w.startsWith('mission.type: no row for 14')));
  assert.equal(P.tables['mission.job'].rows[0].pay, '');
  assert.equal(P.tables['mission.job'].rows[0].complications, 3);
  assert.ok(!P.tables['downtime.squad'], 'a table with no usable rows is left out');
  assert.throws(() => M.readPack({ format: 'something-else' }));
});

test('parsePay reads the forms the job table uses', () => {
  assert.deepEqual(M.parsePay('20+D6'), { base: 20, dice: 1 });
  assert.deepEqual(M.parsePay('50+5D6'), { base: 50, dice: 5 });
  assert.deepEqual(M.parsePay('3D6'), { base: 0, dice: 3 });
  assert.deepEqual(M.parsePay('40'), { base: 40, dice: 0 });
  assert.equal(M.parsePay('lots'), null);
  assert.equal(M.parsePay(''), null);
});

test('the job sets the complications and the pay', () => {
  const b = M.blankBriefing(fixed(1));
  b.raw['mission.job'] = 44;
  const r = M.runBriefing(PACK, b, fixed(3, 5, 2, 2, 2, 2, 2, 2, 2, 2));
  assert.equal(r.lines[0].row.n, 'Middling');
  assert.equal(r.count, 2);
  assert.ok(r.countFromJob);
  assert.deepEqual(r.lines.map(l => l.label), ['Job', 'Mission', 'Objective', 'Complication 1', 'Complication 2', 'Reward']);
  assert.equal(r.pay.dice.length, 2);
  assert.equal(r.pay.total, 20 + r.pay.dice[0] + r.pay.dice[1]);
  /* Rolls are kept: a second run reads the same. */
  const again = M.runBriefing(PACK, b, fixed(6));
  assert.deepEqual(again.lines.map(l => l.raw), r.lines.map(l => l.raw));
  assert.equal(again.pay.total, r.pay.total);
});

test('the job sets how many times to roll for a reward: none, or several', () => {
  const b = M.blankBriefing(fixed(1));
  b.raw['mission.job'] = 62;
  let r = M.runBriefing(PACK, b, fixed(2));
  assert.equal(r.rewards, 2);
  assert.ok(r.rewardsFromJob);
  assert.deepEqual(r.lines.filter(l => l.id === 'mission.reward').map(l => [l.key, l.label]), [['mission.reward', 'Reward 1'], ['mission.reward.1', 'Reward 2']]);
  b.raw['mission.job'] = 66;
  r = M.runBriefing(PACK, b, fixed(2));
  assert.equal(r.rewards, 0);
  assert.equal(r.lines.filter(l => l.id === 'mission.reward').length, 0);
  assert.match(M.toMarkdown(PACK, b, r), /- \*\*Reward:\*\* none beyond the pay/);
  /* A job row that doesn't say, or no job table, still rolls once. */
  b.raw['mission.job'] = 44;
  assert.equal(M.runBriefing(PACK, b, fixed(2)).rewards, 1);
  assert.equal(M.runBriefing(M.EMPTY, M.blankBriefing(fixed(1)), fixed(2)).rewards, 1);
  /* The extra reward rolls survive a save. */
  b.raw['mission.reward.1'] = 33;
  assert.equal(M.readBriefing(JSON.parse(JSON.stringify(b))).raw['mission.reward.1'], 33);
});

test('without a job table the briefing chooses how many complications, and lines without a table show the page', () => {
  const P = M.readPack({ format: M.FORMAT, tables: { 'mission.type': RAW.tables['mission.type'] } });
  const b = M.blankBriefing();
  b.complications = 3; b.twist = true;
  const r = M.runBriefing(P, b, fixed(2, 3));
  assert.equal(r.count, 3);
  assert.ok(!r.countFromJob);
  assert.equal(r.pay, null);
  const job = r.lines[0];
  assert.equal(job.row, null);
  assert.match(job.ref, /core rulebook, p\.341/);
  assert.equal(r.lines.at(-1).label, 'Plot twist');
  const empty = M.runBriefing(M.EMPTY, M.blankBriefing(), fixed(4));
  assert.ok(empty.lines.every(l => l.row === null && M.D66_VALUES.includes(l.raw)));
});

test('picks stand in for the roll, and rerolls forget both', () => {
  const b = M.blankBriefing();
  b.raw['mission.type'] = 12;
  M.setPick(b, 'mission.type', 1);
  let r = M.runBriefing(PACK, b, fixed(1));
  assert.equal(r.lines[1].row.n, 'Sprint');
  assert.equal(r.lines[1].picked, 1);
  M.reroll(b, 'mission.type');
  assert.equal(b.raw['mission.type'], undefined);
  assert.equal(b.pick['mission.type'], undefined);
  r = M.runBriefing(PACK, b, fixed(6, 6));
  assert.equal(r.lines[1].raw, 66);
  /* A new job forgets its pay dice. */
  b.raw['mission.job'] = 45; M.runBriefing(PACK, b, fixed(3));
  assert.ok('pay.0' in b.raw);
  M.reroll(b, 'mission.job');
  assert.ok(!Object.keys(b.raw).some(k => k.startsWith('pay.')));
});

test('downtime: one squad event for those not spending XP, a personal roll for each who is', () => {
  const b = M.blankBriefing();
  let r = M.runBriefing(PACK, b, fixed(3, 4));
  assert.ok(r.debrief.squad, 'with no roster the squad still rolls');
  assert.equal(r.debrief.personal.length, 0);
  const a = M.addMarine(b, 'Vasquez'), c = M.addMarine(b, 'Hicks');
  c.xp = true;
  b.debrief.raw.squad = 7;
  r = M.runBriefing(PACK, b, fixed(5));
  assert.equal(r.debrief.squad.row.n, 'Drinks.');
  assert.deepEqual(r.debrief.squadMembers.map(m => m.name), ['Vasquez']);
  assert.equal(r.debrief.personal.length, 1);
  assert.equal(r.debrief.personal[0].member.name, 'Hicks');
  assert.equal(r.debrief.personal[0].row.n, 'Letters.');
  a.xp = true;
  r = M.runBriefing(PACK, b, fixed(1));
  assert.equal(r.debrief.squad, null, 'everyone studying: no squad event');
  M.reroll(b, `personal.${c.id}`);
  assert.equal(b.debrief.raw[`personal.${c.id}`], undefined);
  for (let i = 0; i < 20; i++) M.addMarine(b);
  assert.equal(b.roster.length, M.LIMITS.roster);
});

test('readBriefing round-trips and refuses junk', () => {
  const b = M.blankBriefing();
  b.site = { name: 'Rock', from: 'x', lines: [['Atmosphere', 'Thin']] };
  b.twist = true; b.complications = 2; b.notes = 'Bring flamers.';
  M.addMarine(b, 'Drake').xp = true;
  M.runBriefing(PACK, b, fixed(2));
  const back = M.readBriefing(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(back, b);
  const junk = M.readBriefing({ format: M.SAVE_FORMAT, raw: { '__proto__': 1, 'mission.type': 'x', 'mission.job': 23, 'evil': 4 }, complications: 9, roster: [null, { id: '../x', name: 'Ok' }] });
  assert.deepEqual(junk.raw, { 'mission.job': 23 });
  assert.equal(junk.complications, 3);
  assert.equal(junk.roster.length, 1);
  assert.notEqual(junk.roster[0].id, '../x');
  assert.equal(M.readBriefing({ format: 'nope' }), null);
});

test('the Markdown has the site, the mission, the pay and the debrief', () => {
  const b = M.blankBriefing();
  b.name = 'Operation Test';
  b.site = { name: 'Rock', from: '', lines: [['Atmosphere', 'Thin']] };
  b.raw['mission.job'] = 44; b.raw['mission.type'] = 12;
  M.addMarine(b, 'Apone');
  const md = M.toMarkdown(PACK, b, M.runBriefing(PACK, b, fixed(2)));
  assert.match(md, /^# Operation Test/);
  assert.match(md, /- \*\*Atmosphere:\*\* Thin/);
  assert.match(md, /- \*\*Mission:\*\* Stroll — Walk about\./);
  assert.match(md, /A long write-up about walking\./);
  assert.match(md, /- \*\*Pay:\*\* \d+,000 UA\$ \(20\+2D6: 20 \+ \d \+ \d\)/);
  assert.match(md, /- \*\*Objective:\*\* D66 \d\d — see ALIEN core rulebook, p\.346/);
  assert.match(md, /Squad downtime \(Apone\)/);
});

test('operation names are the page\'s own two words', () => {
  assert.match(M.operationName(fixed(1)), /^Operation \w+ \w+$/);
  assert.equal(M.operationName(fixed(1)), M.operationName(fixed(1)));
});

test('the template is the blank skeleton, and loads', () => {
  const t = json('../tools/alien-mission/alien-mission-template.json');
  assert.deepEqual(t, M.blankTemplate());
  for (const tb of Object.values(t.tables)) for (const r of tb.rows) assert.ok(!r.n && !r.d && !r.text && !r.pay);
  const P = M.readPack(t);
  assert.deepEqual(P.tables, {});
});

test('a site from a survey keeps only named results', async () => {
  const describe = s => ({ result: s.name });
  const sv = { id: 'sv1', name: 'Tau Ceti', world: 'Hope' };
  const run = { system: { star: { name: 'Yellow star' } }, world: { steps: [{ label: 'Size', name: 'Small' }, { label: 'Atmosphere', name: '' }], regions: [{ name: 'Equator', terrain: { name: 'Dunes' } }] },
    colony: { region: 0, sponsorList: [{ name: 'A Corp' }, { name: '' }], mission: { name: 'Mining' }, development: { name: 'Start-up' } } };
  const site = M.siteFromSurvey(sv, run, describe);
  assert.equal(site.name, 'Hope, Tau Ceti');
  assert.deepEqual(site.lines, [['Star', 'Yellow star'], ['Size', 'Small'], ['Colony region', 'Equator: Dunes'], ['Colony sponsors', 'A Corp'], ['Colony mission', 'Mining'], ['Colony development', 'Start-up']]);
});

/* Against the real packs in the private alien-rpg repository; skipped without them. */
const DATA = process.env.ALIEN_DATA || fileURLToPath(new URL('../../alien-rpg/Tools Data', import.meta.url));
const REAL = `${DATA}/alien-mission-data.private.json`;
const WORLDS = `${DATA}/alien-worlds-data.private.json`;
const have = existsSync(REAL) && existsSync(WORLDS);

test('the private mission pack loads cleanly and briefs a mission on a surveyed world', { skip: !have && 'private data not present' }, async () => {
  const P = M.readPack(JSON.parse(readFileSync(REAL, 'utf8')));
  assert.deepEqual(P.warnings, []);
  assert.equal(P.tables['mission.type'].rows.length, 14);
  for (const r of P.tables['mission.type'].rows) assert.ok(r.d && r.text.length > 200, r.n);
  assert.equal(P.tables['mission.job'].rows.length, 16);
  for (const r of P.tables['mission.job'].rows) assert.ok(M.parsePay(r.pay) && r.complications != null && r.rewards != null, `job ${r.lo}`);
  for (const id of ['mission.job', 'mission.type', 'mission.objective', 'mission.complication', 'mission.reward', 'mission.twist']) for (const v of M.D66_VALUES) assert.ok(M.lookup(P, id, v), `${id} ${v}`);
  for (let v = 2; v <= 12; v++) assert.ok(M.lookup(P, 'downtime.squad', v), `squad ${v}`);
  for (let v = 1; v <= 6; v++) assert.ok(M.lookup(P, 'downtime.personal', v), `personal ${v}`);

  const SM = await import('../tools/alien-worlds/model.js');
  const W = SM.readPack(JSON.parse(readFileSync(WORLDS, 'utf8'))).tables;
  const sv = SM.blankSurvey();
  const b = M.blankBriefing();
  b.site = M.siteFromSurvey(sv, SM.runSurvey(W, sv), SM.describeStep);
  assert.ok(b.site.lines.length >= 8);
  b.twist = true;
  M.addMarine(b, 'One'); M.addMarine(b, 'Two').xp = true;
  for (let i = 0; i < 50; i++) {
    M.rerollAll(b); M.rerollDebrief(b);
    const r = M.runBriefing(P, b);
    for (const l of r.lines) assert.ok(l.row, `${l.label} ${l.raw}`);
    assert.equal(r.lines.filter(l => l.id === 'mission.complication').length, r.lines[0].row.complications);
    assert.equal(r.lines.filter(l => l.id === 'mission.reward').length, r.lines[0].row.rewards);
    assert.ok(r.pay && r.pay.total >= 20);
    assert.ok(r.lines.find(l => l.id === 'mission.twist').row);
    assert.ok(r.debrief.squad.row && r.debrief.personal[0].row);
    assert.ok(M.toMarkdown(P, b, r).includes(b.site.name));
  }
});
