/* model.js — the Survey tool's dice, tables and generators, with no DOM and no storage.
 *
 * The page owns the machinery: which tables exist, the order they are rolled in, their dice, and the base counts
 * of a system's bodies. A data pack owns the words: what each result is called, its note, and the modifiers a
 * result passes down the chain. The pack is transcribed from your own books, kept in the private alien-rpg
 * repository, and imported in the browser. Without one, every generator still runs and reports the modified
 * roll and the table to read it from.
 *
 * Page references are the ones the transcriptions give: star types p.330, the main world pp.331–337, the colony
 * pp.337–339 and the star system generator p.340. Where the books' structure is known from them, it is used. Where it
 * is not — a table's dice, or whether its results span ranges — the default is one row per possible result and
 * the table is marked provisional. A pack may override a table's dice and merge rows, so nothing here has to be
 * right for the tool to end up right.
 */

export const FORMAT = "alien-worlds-data/1";
export const SAVE_FORMAT = "alien-worlds-survey/1";
export const BACKUP_FORMAT = "alien-worlds-backup/1";

const CORE = "Core rulebook ch. 12";

/* Every table the generators roll, in the order they are rolled. `ref` is where to look it up. */
export const META = {
  "star.type":          { label: "Star type",             dice: "D6",  section: "system", ref: `${CORE}, p.330` },
  "system.gasGiant":    { label: "Gas giant features",    dice: "D6",  section: "system", ref: `${CORE}, p.340`, provisional: true },
  "system.belt":        { label: "Asteroid belt features", dice: "D6", section: "system", ref: `${CORE}, p.340`, provisional: true },
  "world.size":         { label: "Size",                  dice: "2D6", section: "world",  ref: `${CORE}, pp.331–337` },
  "world.atmosphere":   { label: "Atmosphere",            dice: "2D6", section: "world",  ref: `${CORE}, pp.331–337` },
  "world.temperature":  { label: "Temperature",           dice: "2D6", section: "world",  ref: `${CORE}, pp.331–337` },
  "world.geosphere":    { label: "Geosphere",             dice: "2D6", section: "world",  ref: `${CORE}, pp.331–337` },
  "world.terrain":      { label: "Terrain",               dice: "D66", section: "world",  ref: `${CORE}, pp.331–337` },
  "world.terrainIce":   { label: "Ice planet terrain",    dice: "2D6", section: "world",  ref: `${CORE}, pp.331–337` },
  "colony.size":        { label: "Colony size",           dice: "2D6", section: "colony", ref: `${CORE}, pp.337–339`, provisional: true },
  "colony.mission":     { label: "Colony mission",        dice: "D66", section: "colony", ref: `${CORE}, pp.337–339` },
  "colony.orbital":     { label: "Orbital component",     dice: "D6",  section: "colony", ref: `${CORE}, pp.337–339`, provisional: true },
  "colony.faction":     { label: "Colony faction",        dice: "D66", section: "colony", ref: `${CORE}, pp.337–339` },
  "colony.allegiance":  { label: "Colony allegiance",     dice: "D6",  section: "colony", ref: `${CORE}, pp.337–339`, provisional: true },
  "colony.hook":        { label: "Scenario hook",         dice: "D66", section: "colony", ref: `${CORE}, pp.337–339` }
};

export const SECTIONS = { system: "Star system", world: "Main world", colony: "Colony" };

/* The system's other bodies: base rolls from the star system generator (ch. 12, p.340). The star type's row
 * can move each one with a `mod` on its count key. */
export const COUNTS = {
  "count.gas":         { label: "Gas giants",          dice: "D6", plus: -1 },
  "count.terrestrial": { label: "Terrestrial planets", dice: "D6", plus: 0 },
  "count.ice":         { label: "Ice planets",         dice: "D6", plus: 1 },
  "count.belt":        { label: "Asteroid belts",      dice: "D6", plus: -3 }
};

/* How many times a colony table is rolled when no row says otherwise. A row's `rolls` overrides these. */
export const DEFAULT_ROLLS = { "colony.orbital": "0", "colony.faction": "1", "colony.hook": "1" };

export const LIMITS = { text: 200, desc: 2000, rows: 64, gazetteer: 400, saves: 300 };

/* ---------- dice ---------- */

/* "D6", "2D6", "D66", "D3", "D6-1", "2D6+2", "3", "0". Returns null for anything else. */
export function parseDice(expr) {
  const s = String(expr == null ? "" : expr).replace(/\s+/g, "").toUpperCase();
  if (/^-?\d+$/.test(s)) return { n: 0, sides: 0, d66: false, plus: parseInt(s, 10) };
  const m = s.match(/^(\d*)D(66|\d+)([+-]\d+)?$/);
  if (!m) return null;
  const n = m[1] ? parseInt(m[1], 10) : 1;
  const plus = m[3] ? parseInt(m[3], 10) : 0;
  if (m[2] === "66") return n === 1 ? { n: 1, sides: 6, d66: true, plus } : null;
  const sides = parseInt(m[2], 10);
  if (n < 1 || n > 10 || ![2, 3, 4, 6, 8, 10, 12, 20, 100].includes(sides)) return null;
  return { n, sides, d66: false, plus };
}

export const D66_VALUES = [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 61, 62, 63, 64, 65, 66];

/* The raw roll, before `plus`. */
export function rollRaw(expr, rng = Math.random) {
  const d = parseDice(expr);
  if (!d) throw new Error(`Not a dice expression: ${expr}`);
  const die = s => 1 + Math.floor(rng() * s);
  if (d.d66) return die(6) * 10 + die(6);
  let t = 0;
  for (let i = 0; i < d.n; i++) t += die(d.sides);
  return t;
}

export function diceRange(expr) {
  const d = parseDice(expr);
  if (!d) return null;
  if (d.d66) return [11 + d.plus, 66 + d.plus];
  return [d.n + d.plus, d.n * d.sides + d.plus];
}

/* Every result a table's dice can show, in order. */
export function diceValues(expr) {
  const d = parseDice(expr);
  if (!d) return [];
  if (d.d66) return D66_VALUES.slice();
  const [lo, hi] = diceRange(expr);
  const out = [];
  for (let v = lo; v <= hi; v++) out.push(v);
  return out;
}

/* A modifier on a D66 table steps along the 36 results rather than adding to the number, so 36 + 1 is 41. */
export function applyDm(dice, raw, dm) {
  const d = parseDice(dice);
  if (d && d.d66) {
    const i = D66_VALUES.indexOf(raw);
    const j = Math.max(0, Math.min(35, (i < 0 ? 0 : i) + dm));
    return D66_VALUES[j];
  }
  return raw + dm;
}

/* ---------- packs ---------- */

const str = (v, n = LIMITS.text) => (typeof v === "string" ? v : v == null ? "" : String(v)).trim().slice(0, n);
const int = v => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? parseInt(v, 10) : null);
const SAFE_KEY = k => typeof k === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(k) && !["__proto__", "constructor", "prototype"].includes(k);
const clone = o => JSON.parse(JSON.stringify(o));

export function blankRows(dice) {
  return diceValues(dice).map(v => ({ lo: v, hi: v, n: "" }));
}

/* The empty skeleton committed as alien-worlds-template.json: ids, dice and one row per result, and no words. */
export function blankTemplate() {
  const tables = {};
  for (const [id, m] of Object.entries(META)) {
    tables[id] = { dice: m.dice, ref: m.ref, ...(m.provisional ? { provisional: true } : {}), rows: blankRows(m.dice) };
  }
  return {
    format: FORMAT,
    name: "My ALIEN tables",
    note: "Fill in n (the result as your book names it) for each row, and d for a longer note if you want one. "
      + "Rows are one per result, so a result the book gives a range to is typed into each row of that range, or the rows are merged by setting lo and hi. "
      + "A table marked provisional has dice the page could not confirm from the transcriptions: change its dice and rows to match your book. "
      + "Optional machinery on any row: mod (modifiers passed to later tables, e.g. {\"world.atmosphere\": -1} or {\"count.gas\": 1}), "
      + "use (roll another table in place of one, e.g. {\"world.terrain\": \"world.terrainIce\"}), and rolls (how many times a colony table is rolled, e.g. {\"colony.faction\": \"D3\"}). "
      + "A table whose results are all blank is ignored, so you can do one table at a time.",
    tables,
    gazetteer: []
  };
}

export const supplied = t => !!(t && Array.isArray(t.rows) && t.rows.some(r => r && typeof r.n === "string" && r.n.trim()));

/* Reads a pack, keeping what is usable and saying what it dropped. Never throws on content, only on the format. */
export function readPack(x) {
  if (!x || typeof x !== "object" || x.format !== FORMAT) throw new Error(`Not an ${FORMAT} file.`);
  const warnings = [], tables = {};
  for (const [id, t] of Object.entries(x.tables || {})) {
    if (!SAFE_KEY(id)) { warnings.push(`Skipped a table with an unusable id.`); continue; }
    if (!supplied(t)) continue;
    const label = META[id] ? META[id].label : id;
    const dice = str(t.dice || (META[id] && META[id].dice));
    if (!parseDice(dice)) { warnings.push(`${label}: "${dice}" is not dice the page can roll, so the table was skipped.`); continue; }
    const rows = [];
    for (const [i, r] of (t.rows || []).slice(0, LIMITS.rows).entries()) {
      const lo = int(r && r.lo), hi = int(r && r.hi);
      if (lo == null || hi == null || hi < lo) { warnings.push(`${label} row ${i + 1}: lo and hi must be whole numbers, lo first. Skipped.`); continue; }
      const row = { lo, hi, n: str(r.n), d: str(r.d, LIMITS.desc) };
      const mod = {};
      for (const [k, v] of Object.entries((r && r.mod) || {})) if (SAFE_KEY(k) && int(v) != null) mod[k] = int(v);
      if (Object.keys(mod).length) row.mod = mod;
      const use = {};
      for (const [k, v] of Object.entries((r && r.use) || {})) if (SAFE_KEY(k) && SAFE_KEY(v)) use[k] = v;
      if (Object.keys(use).length) row.use = use;
      const rolls = {};
      for (const [k, v] of Object.entries((r && r.rolls) || {})) if (SAFE_KEY(k) && parseDice(v)) rolls[k] = str(v, 12);
      if (Object.keys(rolls).length) row.rolls = rolls;
      rows.push(row);
    }
    rows.sort((a, b) => a.lo - b.lo);
    if (!rows.length) continue;
    const gaps = coverage(dice, rows);
    if (gaps.length) warnings.push(`${label}: no row for ${gaps.slice(0, 6).join(", ")}${gaps.length > 6 ? "…" : ""}. Those results fall to the nearest row.`);
    const blank = rows.filter(r => !r.n).length;
    if (blank) warnings.push(`${label}: ${blank} row${blank === 1 ? "" : "s"} still blank.`);
    tables[id] = { dice, rows, ref: str(t.ref) || (META[id] ? META[id].ref : "") };
  }
  for (const t of Object.values(tables)) for (const r of t.rows) for (const target of Object.values(r.use || {})) {
    if (!META[target] && !tables[target]) { warnings.push(`A row sends rolls to "${target}", which isn't a table here.`); delete r.use; break; }
  }
  const gazetteer = Array.isArray(x.gazetteer) ? x.gazetteer.slice(0, LIMITS.gazetteer).map(readPlace).filter(Boolean) : [];
  return { name: str(x.name) || "Unnamed pack", tables, gazetteer, warnings };
}

/* The results a table's dice can show that no row covers. Results past either end are not gaps. */
export function coverage(dice, rows) {
  const covered = v => rows.some(r => v >= r.lo && v <= r.hi);
  return diceValues(dice).filter(v => !covered(v));
}

export const PLACE_STATS = ["location", "affiliation", "classification", "climate", "temperature", "terrain", "colonies", "population", "resources"];
export const PLACE_STAT_LABELS = { location: "Location", affiliation: "Affiliation", classification: "Classification", climate: "Climate", temperature: "Mean temperature", terrain: "Terrain", colonies: "Colonies", population: "Population", resources: "Key resources" };

function readPlace(p) {
  if (!p || typeof p !== "object") return null;
  const name = str(p.name);
  if (!name) return null;
  const stats = {};
  for (const k of PLACE_STATS) if (p.stats && p.stats[k]) stats[k] = str(p.stats[k], 400);
  return {
    id: str(p.id, 60) || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name, territory: str(p.territory), sector: str(p.sector), system: str(p.system),
    text: str(p.text, 4000), rumour: str(p.rumour, 4000), source: str(p.source), stats
  };
}

/* ---------- lookups ---------- */

/* The row a value lands on. Past either end it takes the end row; in a gap, the nearest row below. */
export function lookup(table, value) {
  if (!table || !table.rows.length) return null;
  const rows = table.rows;
  let i = rows.findIndex(r => value >= r.lo && value <= r.hi);
  if (i < 0) {
    if (value < rows[0].lo) i = 0;
    else { i = 0; rows.forEach((r, j) => { if (r.lo <= value) i = j; }); }
  }
  return { row: rows[i], index: i };
}

/* What a final value is clamped to: the rows' span if the table is supplied, else the dice's own. */
function span(table, dice) {
  if (table && table.rows.length) return [Math.min(...table.rows.map(r => r.lo)), Math.max(...table.rows.map(r => r.hi))];
  return diceRange(dice);
}

/* ---------- generators ---------- */

/* A generator's state is the raw dice it has rolled and any results picked by hand, each under a step key. Running
 * it again with the same state gives the same survey, so rerolling one line keeps every other line's dice and
 * only reworks the modifiers below it. */
export const blankState = () => ({ raw: {}, pick: {} });

function chain(T, state, rng) {
  const ctx = { mods: {}, use: {}, rolls: {} };
  const die = (key, dice) => {
    if (!Number.isInteger(state.raw[key])) state.raw[key] = rollRaw(dice, rng);
    return state.raw[key];
  };
  const absorb = row => {
    if (!row) return;
    for (const [k, v] of Object.entries(row.mod || {})) ctx.mods[k] = (ctx.mods[k] || 0) + v;
    Object.assign(ctx.use, row.use || {});
    Object.assign(ctx.rolls, row.rolls || {});
  };
  /* One roll on one table. `key` names the step, `id` the table it was asked for. */
  const step = (key, id) => {
    const target = ctx.use[id] || id;
    const table = T[target] || null;
    const m = META[target] || { label: target, ref: "" };
    const dice = table ? table.dice : (m.dice || "D6");
    const raw = die(key, dice);
    const dm = (ctx.mods[target] || 0) + (target !== id ? ctx.mods[id] || 0 : 0);
    let value = applyDm(dice, raw, dm);
    const [lo, hi] = span(table, dice);
    if (!parseDice(dice).d66) value = Math.max(lo, Math.min(hi, value));
    let hit = table ? lookup(table, value) : null, picked = false;
    const p = state.pick[key];
    if (table && Number.isInteger(p) && table.rows[p]) { hit = { row: table.rows[p], index: p }; value = table.rows[p].lo; picked = true; }
    const row = hit ? hit.row : null;
    absorb(row);
    return {
      key, table: target, asked: id, label: m.label, dice, raw, dm, value, picked,
      supplied: !!table, index: hit ? hit.index : null,
      name: row && row.n ? row.n : "", desc: row && row.d ? row.d : "",
      ref: (table && table.ref) || m.ref || ""
    };
  };
  const count = (key, expr) => {
    const d = parseDice(expr);
    if (!d) return 0;
    if (!d.n && !d.d66) return Math.max(0, d.plus);
    return Math.max(0, die(key, expr.replace(/[+-]\d+$/, "")) + d.plus);
  };
  return { ctx, step, count, die, absorb };
}

/* Star, the system's other bodies and their features. Returns the steps and the star's modifiers, which the main
 * world inherits. */
export function rollSystem(T, state, rng = Math.random) {
  const c = chain(T, state, rng);
  const star = c.step("star", "star.type");
  const counts = {};
  for (const [k, def] of Object.entries(COUNTS)) {
    const raw = c.die(k, def.dice);
    const dm = c.ctx.mods[k] || 0;
    counts[k] = { label: def.label, dice: def.dice + (def.plus ? (def.plus > 0 ? "+" : "") + def.plus : ""), raw, dm, value: Math.max(0, raw + def.plus + dm) };
  }
  const giants = [], belts = [];
  for (let i = 0; i < counts["count.gas"].value; i++) giants.push(c.step(`gas.${i}`, "system.gasGiant"));
  for (let i = 0; i < counts["count.belt"].value; i++) belts.push(c.step(`belt.${i}`, "system.belt"));
  const pos = c.die("pos.main", "D6");
  return { star, counts, giants, belts, pos, carry: clone(c.ctx) };
}

export const WORLD_ORDER = ["world.size", "world.atmosphere", "world.temperature", "world.geosphere", "world.terrain"];

export function rollWorld(T, state, rng = Math.random, carry = null) {
  const c = chain(T, state, rng);
  if (carry) Object.assign(c.ctx, clone(carry));
  const steps = WORLD_ORDER.map(id => c.step(id, id));
  return { steps, carry: clone(c.ctx) };
}

export function rollColony(T, state, rng = Math.random, carry = null, opt = {}) {
  const c = chain(T, state, rng);
  if (carry) Object.assign(c.ctx, clone(carry));
  const size = c.step("colony.size", "colony.size");
  const mission = c.step("colony.mission", "colony.mission");
  const many = (id, fallback) => {
    const expr = c.ctx.rolls[id] || fallback;
    const n = Math.min(12, c.count(`n:${id}`, expr));
    const out = [];
    for (let i = 0; i < n; i++) out.push(c.step(`${id}.${i}`, id));
    return { expr, steps: out };
  };
  const orbital = many("colony.orbital", DEFAULT_ROLLS["colony.orbital"]);
  const factions = many("colony.faction", DEFAULT_ROLLS["colony.faction"]);
  const allegiance = c.step("colony.allegiance", "colony.allegiance");
  const hookCount = Number.isInteger(opt.hooks) ? Math.max(0, Math.min(6, opt.hooks)) : 1;
  const hooks = [];
  for (let i = 0; i < hookCount; i++) hooks.push(c.step(`colony.hook.${i}`, "colony.hook"));
  return { size, mission, orbital, factions, allegiance, hooks, carry: clone(c.ctx) };
}

/* Forget one step's dice (and its pick) so the next run rolls it afresh. A count key rerolls how many. */
export function reroll(state, key) {
  delete state.raw[key];
  delete state.pick[key];
  return state;
}

export function pick(state, key, index) {
  if (index == null || index === "") delete state.pick[key];
  else state.pick[key] = Number(index);
  return state;
}

/* ---------- the whole survey ---------- */

/* A survey is one system, its main world and, optionally, a colony on it. Each part keeps its own state, and the
 * star's modifiers flow into the world and the world's into the colony. */
export function blankSurvey() {
  return {
    format: SAVE_FORMAT, id: "sv-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: "", world: "", notes: "", colony: true, hooks: 1,
    state: { system: blankState(), world: blankState(), colony: blankState() },
    saved: ""
  };
}

export function runSurvey(T, sv, rng = Math.random) {
  const system = rollSystem(T, sv.state.system, rng);
  const world = rollWorld(T, sv.state.world, rng, system.carry);
  const colony = sv.colony ? rollColony(T, sv.state.colony, rng, world.carry, { hooks: sv.hooks }) : null;
  return { system, world, colony, bodies: arrange(system) };
}

/* The page's own sketch of the system in order out from the star — not a rule from the book, which doesn't place
 * bodies in the core generator. Rocky worlds inside, then belts, then giants, then ice; the main world sits among
 * the rocky ones at a place its own die picks. */
export function arrange(system) {
  const n = k => system.counts[k].value;
  const rocky = Array.from({ length: n("count.terrestrial") }, () => ({ kind: "terrestrial" }));
  const at = Math.min(rocky.length, (system.pos - 1) % (rocky.length + 1));
  rocky.splice(at, 0, { kind: "main" });
  const belts = system.belts.map(s => ({ kind: "belt", step: s }));
  const giants = system.giants.map(s => ({ kind: "gas", step: s }));
  const ice = Array.from({ length: n("count.ice") }, () => ({ kind: "ice" }));
  const out = [...rocky];
  if (belts.length) out.push(belts[0]);
  out.push(...giants);
  out.push(...belts.slice(1), ...ice);
  return out.map((b, i) => ({ ...b, order: i + 1, roman: roman(i + 1) }));
}

export function roman(n) {
  const map = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of map) while (n >= v) { s += r; n -= v; }
  return s;
}

/* A catalogue designation in the style of charted space: letters, a dash and a number. */
const PREFIXES = ["LV", "KG", "GJ", "DP", "JPG", "POL", "AG", "KJ", "TX", "HD", "RX", "MT"];
export function designation(rng = Math.random) {
  return `${PREFIXES[Math.floor(rng() * PREFIXES.length)]}-${100 + Math.floor(rng() * 900)}`;
}

/* ---------- text ---------- */

export function describeStep(s) {
  const roll = `${s.dice} ${s.raw}${s.dm ? (s.dm > 0 ? " +" : " −") + Math.abs(s.dm) + " = " + s.value : ""}`;
  if (s.name) return { result: s.name, desc: s.desc, roll: s.picked ? "picked" : roll };
  return { result: `${s.value} on ${s.label}`, desc: s.ref ? `Look it up: ${s.ref}.` : "", roll: s.picked ? "picked" : roll };
}

export function toMarkdown(sv, run) {
  const L = [];
  const line = (label, s) => { const d = describeStep(s); L.push(`- **${label}:** ${d.result}${d.desc && s.name ? ` — ${d.desc}` : ""} _(${d.roll})_`); };
  const title = sv.name || "Unnamed system";
  L.push(`# ${title}`, "");
  L.push("## Star system", "");
  line("Star", run.system.star);
  for (const c of Object.values(run.system.counts)) L.push(`- **${c.label}:** ${c.value}`);
  run.system.giants.forEach((s, i) => line(`Gas giant ${i + 1}`, s));
  run.system.belts.forEach((s, i) => line(`Asteroid belt ${i + 1}`, s));
  L.push("", `## Main world${sv.world ? `: ${sv.world}` : ""}`, "");
  run.world.steps.forEach(s => line(s.label, s));
  if (run.colony) {
    const c = run.colony;
    L.push("", "## Colony", "");
    line("Size", c.size); line("Mission", c.mission);
    c.orbital.steps.forEach((s, i) => line(`Orbital component ${i + 1}`, s));
    c.factions.steps.forEach((s, i) => line(`Faction ${i + 1}`, s));
    line("Allegiance", c.allegiance);
    c.hooks.forEach((s, i) => line(`Scenario hook ${i + 1}`, s));
  }
  if (sv.notes) L.push("", "## Notes", "", sv.notes);
  return L.join("\n") + "\n";
}

export function placeMarkdown(p) {
  const L = [`# ${p.name}`, ""];
  const where = [p.territory, p.sector, p.system].filter(Boolean).join(" · ");
  if (where) L.push(`_${where}_`, "");
  if (p.text) L.push(p.text, "");
  const keys = PLACE_STATS.filter(k => p.stats[k]);
  if (keys.length) { L.push("| | |", "|---|---|"); keys.forEach(k => L.push(`| ${PLACE_STAT_LABELS[k]} | ${p.stats[k]} |`)); L.push(""); }
  if (p.rumour) L.push("## Rumour control", "", p.rumour, "");
  if (p.source) L.push(`_Source: ${p.source}_`);
  return L.join("\n").trim() + "\n";
}

/* ---------- saved surveys ---------- */

export function readSurvey(x) {
  if (!x || typeof x !== "object" || x.format !== SAVE_FORMAT) return null;
  const sv = blankSurvey();
  sv.id = SAFE_KEY(x.id) ? x.id : sv.id;
  sv.name = str(x.name); sv.world = str(x.world); sv.notes = str(x.notes, 8000);
  sv.colony = x.colony !== false;
  sv.hooks = Number.isInteger(x.hooks) ? Math.max(0, Math.min(6, x.hooks)) : 1;
  sv.saved = str(x.saved, 40);
  for (const part of ["system", "world", "colony"]) {
    const s = x.state && x.state[part];
    if (!s) continue;
    for (const [k, v] of Object.entries(s.raw || {})) if (SAFE_KEY(k) && Number.isInteger(v)) sv.state[part].raw[k] = v;
    for (const [k, v] of Object.entries(s.pick || {})) if (SAFE_KEY(k) && Number.isInteger(v) && v >= 0) sv.state[part].pick[k] = v;
  }
  return sv;
}
