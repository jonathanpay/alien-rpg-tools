import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

/* The books' contents must never be committed here, and never published.
 *
 * The tools are built so that the page owns the machinery — dice, table ids, the
 * order things are rolled in, base counts — and a data file owns the words. That
 * data file is transcribed from Jonathan's own rulebooks, lives in the private
 * alien-rpg repository under Tools Data, and is imported in the browser.
 *
 * This guard is the Coriolis tools' one, carried over with the lesson already
 * learnt there: a narrower guard that only knew some formats let a book-derived
 * file sit in a public repository because nothing looked at it. List every
 * book-derived format here. Add to BOOK_FORMATS when a tool gains a data file.
 */
const root = new URL('..', import.meta.url).pathname;

const BOOK_FORMATS = [
  'alien-worlds-data',
  'alien-colony-data',
  'alien-mission-data',
  'alien-marine-data',
  'alien-sheets-data',
];

/* A file whose name says it is invented, or is a worked example. Both are written
 * by hand and carry nothing from a book, so a book format in them is fine. */
const isExempt = f => {
  const name = f.split('/').pop();
  return name === 'sample.json' || name.endsWith('.sample.json');
};

/* A `*-template.json` is the empty skeleton people fill in from their own books:
 * table ids, dice and one row per result, and no words. It has to declare a real
 * format so the tool accepts it, so it cannot simply be refused for that — but it
 * is checked rather than trusted. Being named a template is not enough; every row
 * must be blank, and its gazetteer empty.
 *
 * TEMPLATE_MACHINERY is where a table whose text is the page's own arithmetic,
 * rather than anything printed, would be allowed through, with a predicate for
 * the shape its rows must match so prose cannot hide in one. None needs it yet. */
const TEMPLATE_MACHINERY = {};

const isTemplate = f => f.split('/').pop().endsWith('-template.json');

/* Returns the rows that carry text they should not. */
function templateLeaks(parsed) {
  const leaks = [];
  for (const [id, table] of Object.entries(parsed.tables || {})) {
    const allowed = TEMPLATE_MACHINERY[id];
    for (const [i, row] of (table.rows || []).entries()) {
      const text = ['n', 'd', 'text', 'pay'].map(k => (typeof row[k] === 'string' ? row[k].trim() : '')).filter(Boolean);
      if (!text.length) continue;
      if (allowed && allowed(row)) continue;
      leaks.push(`${id} row ${i + 1}: ${JSON.stringify(text.join(' / ')).slice(0, 70)}`);
    }
  }
  for (const list of ['gazetteer', 'initiatives', 'hazards', 'ranks', 'agendas', 'signatures', 'officerTalents', 'careers'])
    if (Array.isArray(parsed[list]) && parsed[list].length) leaks.push(`${list}: ${parsed[list].length} entries`);
  /* The Marine builder's shape: specialties, talents, field events and gear lists. */
  if (parsed.talents && typeof parsed.talents === 'object' && Object.keys(parsed.talents).length) leaks.push(`talents: ${Object.keys(parsed.talents).length} entries`);
  for (const [i, m] of (Array.isArray(parsed.mos) ? parsed.mos : []).entries()) {
    const text = [m.n, m.d].filter(v => typeof v === 'string' && v.trim());
    if (text.length || (m.talents || []).length || (m.gear || []).length) leaks.push(`mos ${i + 1}: has words`);
  }
  for (const [t, tb] of Object.entries(parsed.events || {}))
    for (const [i, row] of (tb.rows || []).entries())
      if (['n', 'd', 'talent', 'item', 'signature', 'note'].some(k => typeof row[k] === 'string' && row[k].trim())) leaks.push(`events ${t} row ${i + 1}: has words`);
  /* Sheets keeps its gear as one list of objects. */
  if (Array.isArray(parsed.gear) && parsed.gear.length) leaks.push(`gear: ${parsed.gear.length} items`);
  else for (const [k, list] of Object.entries(parsed.gear || {}))
    if (Array.isArray(list) && list.length) leaks.push(`gear.${k}: ${list.length} items`);
  return leaks;
}

function trackedJson(dir) {
  try {
    return execFileSync('git', ['ls-files', '-z', '--', dir], { cwd: root, encoding: 'utf8' })
      .split('\0').filter(f => f.endsWith('.json'));
  } catch {
    const out = [];
    const walk = d => {
      for (const n of readdirSync(join(root, d))) {
        const p = join(d, n);
        statSync(join(root, p)).isDirectory() ? walk(p) : n.endsWith('.json') && out.push(p);
      }
    };
    walk(dir);
    return out;
  }
}

function declaredFormat(path) {
  let text;
  try { text = readFileSync(join(root, path), 'utf8'); } catch { return null; }
  try {
    const x = JSON.parse(text);
    if (x && typeof x === 'object' && typeof x.format === 'string') return x.format;
  } catch { /* fall through to the text check */ }
  const m = text.match(/"format"\s*:\s*"([^"]+)"/);
  return m ? m[1] : null;
}

test('no tracked file declares a book-derived data format', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (isExempt(f) || isTemplate(f)) continue;
      const format = declaredFormat(f);
      if (format && BOOK_FORMATS.some(p => format.startsWith(p + '/'))) offenders.push(`${f} (${format})`);
    }
  }
  assert.deepEqual(offenders, [], `Rulebook data must not be committed. Move it to the private alien-rpg repository and import it in the browser: ${offenders.join(', ')}`);
});

test('every committed template is actually blank', () => {
  const templates = ['tools', 'tests'].flatMap(d => trackedJson(d)).filter(isTemplate);
  assert.ok(templates.length, 'expected at least one *-template.json; has it been renamed?');
  for (const f of templates) {
    const parsed = JSON.parse(readFileSync(join(root, f), 'utf8'));
    const leaks = templateLeaks(parsed);
    assert.deepEqual(leaks, [],
      `${f} is meant to be an empty skeleton, but these rows carry text. Blank them, or add the table to `
      + `TEMPLATE_MACHINERY if the text really is the page's own arithmetic:\n  ${leaks.join('\n  ')}`);
  }
});

test('no tracked file is named as private data', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) if (f.includes('.private.')) offenders.push(f);
  }
  assert.deepEqual(offenders, [], `Private data must not be committed: ${offenders.join(', ')}`);
});

test('.gitignore keeps private data files out of the repo', () => {
  const lines = readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map(l => l.trim());
  assert.ok(lines.includes('*.private.json'), '.gitignore must ignore *.private.json');
  assert.ok(lines.includes('/private/'), '.gitignore must ignore /private/');
});

test('the sample packs say they are invented', () => {
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (!isExempt(f)) continue;
      const text = readFileSync(join(root, f), 'utf8');
      assert.match(text, /invented|sample|example|placeholder/i, `${f}: a sample should say in the file that it is made up`);
    }
  }
});

test('a Sheets template with careers, talents or gear in it is caught', () => {
  assert.ok(templateLeaks({ careers: [{ n: 'x' }] }).length);
  assert.ok(templateLeaks({ talents: [{ n: 'x' }] }).length);
  assert.ok(templateLeaks({ gear: [{ n: 'x' }] }).length);
  assert.deepEqual(templateLeaks({ careers: [], talents: [], gear: [] }), []);
});
