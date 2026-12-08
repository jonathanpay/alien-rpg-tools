/* model.js — the Colony Cycle tool's colony, dice and End of Cycle, with no DOM and no storage.
 *
 * A colony campaign in the Building Better Worlds style (appendix, pp.279–287): a colony with six attributes, a
 * command team, and initiatives, played six months at a time. Each Cycle ends with four phases:
 *
 *   1. Colony incidents: a D66, one more for each hazard on the planet, keeping the highest.
 *   2. The command team does its job: each officer rolls their key skill for their attribute.
 *   3. Grow or decline: the new total sets the development level; an attribute at zero ends the colony.
 *   4. Colony initiatives: policies, installations and projects for the Cycle to come.
 *
 * As with Survey, the page owns the machinery — the phases, the officers and their skills, the dice, what a
 * success does — and a data pack owns the words: the development levels, the incidents and the initiatives,
 * transcribed from your own book into the private alien-rpg repository and imported in the browser. Without one,
 * the cycle still runs; the incident is reported as a number and the page to read it on.
 */

export const FORMAT = "alien-colony-data/1";
export const SAVE_FORMAT = "alien-colony/1";
export const BACKUP_FORMAT = "alien-colony-backup/1";

const BBW = "Building Better Worlds appendix";
export const REFS = {
  attributes: `${BBW}, p.279`, development: `${BBW}, p.280`, initiatives: `${BBW}, pp.280–284`,
  team: `${BBW}, p.285`, cycle: `${BBW}, pp.286–287`, incidents: `${BBW}, p.286`, grow: `${BBW}, p.287`
};

export const ATTRS = ["economy", "potential", "productivity", "maintenance", "science", "spirit"];
export const ATTR_LABELS = { economy: "Economy", potential: "Potential", productivity: "Productivity", maintenance: "Maintenance", science: "Science", spirit: "Spirit" };

/* The command team in order of authority, each with the attribute they answer for and their key skill. The
 * Supervisor answers for all of them. */
export const ROLES = [
  { id: "supervisor", label: "Colonial Supervisor", attr: null,           skill: "Command" },
  { id: "director",   label: "Corporate Director",  attr: "economy",      skill: "Manipulation" },
  { id: "marshal",    label: "Civil Marshal",       attr: "spirit",       skill: "Command" },
  { id: "prospector", label: "Prospector General",  attr: "potential",    skill: "Observation" },
  { id: "steward",    label: "Union Steward",       attr: "productivity", skill: "Heavy Machinery" },
  { id: "engineer",   label: "Chief Engineer",      attr: "maintenance",  skill: "Comtech" },
  { id: "science",    label: "Science Advisor",     attr: "science",      skill: "Observation" }
];
export const ROLE = Object.fromEntries(ROLES.map(r => [r.id, r]));

export const TYPES = { policy: "Policy", installation: "Installation", project: "Project" };
/* How many Cycles an initiative runs once commissioned at the end of one. Installations are permanent. */
export const RUNS = { policy: 2, installation: Infinity, project: 1 };
export const MAX_ASSIST = 3;
export const LIMITS = { text: 200, desc: 2000, initiatives: 200, colonies: 100, log: 200 };

/* ---------- dice ---------- */

export const D66_VALUES = [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 61, 62, 63, 64, 65, 66];
const d6 = rng => 1 + Math.floor(rng() * 6);
export const rollD66 = rng => d6(rng) * 10 + d6(rng);

/* ---------- packs ---------- */

const str = (v, n = LIMITS.text) => (typeof v === "string" ? v : v == null ? "" : String(v)).trim().slice(0, n);
const int = v => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? parseInt(v, 10) : null);
const SAFE_KEY = k => typeof k === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(k) && !["__proto__", "constructor", "prototype"].includes(k);
const clone = o => JSON.parse(JSON.stringify(o));

/* Attribute modifiers, as { "attr.economy": 1 }. */
function readMods(m) {
  const out = {};
  for (const [k, v] of Object.entries(m || {})) {
    const a = String(k).replace(/^attr\./, "");
    if (ATTRS.includes(a) && int(v) != null) out[a] = int(v);
  }
  return out;
}

export function blankTemplate() {
  return {
    format: FORMAT,
    name: "My ALIEN colony tables",
    note: "Fill in n (the result as your book names it) and d (a longer note) from your own book. "
      + "colony.development is looked up by the attribute total: set lo and hi to the totals each level covers, and policies, builds (installations and projects together) and projects (the least number of projects among those builds) to the initiatives it allows. "
      + "colony.incident is a D66 table: give each row its attribute changes as mod, e.g. {\"attr.spirit\": -1}, all to change every attribute, and staff (\"ill\" or \"killed\") where an officer falls. "
      + "initiatives is a list: id, type (policy, installation or project), attr (the attribute it belongs to), n, d, effect (the rule in words), mod (attribute changes), and for installations role (a bonus die to an officer's roll, e.g. {\"director\": 1}), random (points to random attributes every Cycle), reroll (one incident reroll) or push (one officer's roll may be pushed). "
      + "hazards lists the Survey results that add an incident roll: {\"table\": \"bbw.world.radiation\", \"names\": [\"…\"]}, with \"settled\": true for a regional terrain that counts only where the colony stands.",
    tables: {
      "colony.development": { dice: "total", ref: REFS.development, rows: Array.from({ length: 6 }, () => ({ lo: null, hi: null, n: "", policies: null, builds: null, projects: null })) },
      "colony.incident": { dice: "D66", ref: REFS.incidents, rows: D66_VALUES.map(v => ({ lo: v, hi: v, n: "" })) }
    },
    initiatives: [],
    hazards: []
  };
}

const supplied = t => !!(t && Array.isArray(t.rows) && t.rows.some(r => r && typeof r.n === "string" && r.n.trim()));

export function readPack(x) {
  if (!x || typeof x !== "object" || x.format !== FORMAT) throw new Error(`Not an ${FORMAT} file.`);
  const warnings = [];
  const tables = x.tables || {};
  let development = null, incident = null;

  if (supplied(tables["colony.development"])) {
    const rows = [];
    for (const [i, r] of tables["colony.development"].rows.entries()) {
      const lo = int(r && r.lo), hi = int(r && r.hi);
      if (lo == null || hi == null || hi < lo) { if (r && r.n) warnings.push(`Development level row ${i + 1}: lo and hi must be whole numbers, lo first. Skipped.`); continue; }
      rows.push({ lo, hi, n: str(r.n), d: str(r.d, LIMITS.desc), policies: Math.max(0, int(r.policies) || 0), builds: Math.max(0, int(r.builds) || 0), projects: Math.max(0, int(r.projects) || 0) });
    }
    rows.sort((a, b) => a.lo - b.lo);
    if (rows.length) development = { rows, ref: str(tables["colony.development"].ref) || REFS.development };
  }

  if (supplied(tables["colony.incident"])) {
    const rows = [];
    for (const [i, r] of tables["colony.incident"].rows.entries()) {
      const lo = int(r && r.lo), hi = int(r && r.hi);
      if (lo == null || hi == null || hi < lo) { warnings.push(`Incident row ${i + 1}: lo and hi must be whole numbers, lo first. Skipped.`); continue; }
      const row = { lo, hi, n: str(r.n, LIMITS.desc), d: str(r.d, LIMITS.desc), mod: readMods(r.mod), all: int(r.all) || 0 };
      if (r.staff === "ill" || r.staff === "killed") row.staff = r.staff;
      rows.push(row);
    }
    rows.sort((a, b) => a.lo - b.lo);
    const gaps = D66_VALUES.filter(v => !rows.some(r => v >= r.lo && v <= r.hi));
    if (gaps.length) warnings.push(`Incidents: no row for ${gaps.slice(0, 6).join(", ")}${gaps.length > 6 ? "…" : ""}.`);
    if (rows.length) incident = { rows, ref: str(tables["colony.incident"].ref) || REFS.incidents };
  }

  const initiatives = {};
  for (const [i, it] of (Array.isArray(x.initiatives) ? x.initiatives : []).slice(0, LIMITS.initiatives).entries()) {
    const id = it && SAFE_KEY(it.id) ? it.id : null;
    const name = str(it && it.n);
    if (!id || !name) { warnings.push(`Initiative ${i + 1} needs an id and a name. Skipped.`); continue; }
    if (!TYPES[it.type]) { warnings.push(`${name}: type must be policy, installation or project. Skipped.`); continue; }
    if (!ATTRS.includes(it.attr)) { warnings.push(`${name}: attr must be one of the six attributes. Skipped.`); continue; }
    if (initiatives[id]) { warnings.push(`${name}: the id "${id}" is used twice; the second was skipped.`); continue; }
    const role = {};
    for (const [k, v] of Object.entries(it.role || {})) if (ROLE[k] && int(v)) role[k] = int(v);
    initiatives[id] = {
      id, type: it.type, attr: it.attr, n: name, d: str(it.d, LIMITS.desc), effect: str(it.effect, LIMITS.desc),
      mod: readMods(it.mod), role, random: Math.max(0, Math.min(6, int(it.random) || 0)), reroll: it.reroll === true, push: it.push === true
    };
  }

  const hazards = [];
  for (const h of Array.isArray(x.hazards) ? x.hazards : []) {
    if (!h || !SAFE_KEY(h.table) || !Array.isArray(h.names)) continue;
    hazards.push({ table: h.table, names: h.names.map(n => str(n)).filter(Boolean), settled: h.settled === true });
  }

  return { name: str(x.name) || "Unnamed pack", development, incident, initiatives, hazards, warnings };
}

export const EMPTY = { name: "", development: null, incident: null, initiatives: {}, hazards: [], warnings: [] };

/* ---------- the colony ---------- */

export function blankColony() {
  return {
    format: SAVE_FORMAT, id: "co-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: "", world: "", sponsors: "", mission: "", region: "", notes: "",
    cycle: 1, status: "active", hazards: 0,
    attrs: Object.fromEntries(ATTRS.map(a => [a, 2])),
    team: ROLES.map(r => ({ role: r.id, name: "", pc: false, pool: 4 })),
    initiatives: [],
    log: [],
    pending: null,
    saved: ""
  };
}

export function readColony(x) {
  if (!x || typeof x !== "object" || x.format !== SAVE_FORMAT) return null;
  const c = blankColony();
  c.id = SAFE_KEY(x.id) ? x.id : c.id;
  for (const k of ["name", "world", "sponsors", "mission", "region"]) c[k] = str(x[k]);
  c.notes = str(x.notes, 8000);
  c.saved = str(x.saved, 40);
  c.cycle = Math.max(1, Math.min(999, int(x.cycle) || 1));
  c.status = x.status === "failed" ? "failed" : "active";
  c.hazards = Math.max(0, Math.min(9, int(x.hazards) || 0));
  for (const a of ATTRS) { const v = int(x.attrs && x.attrs[a]); if (v != null) c.attrs[a] = Math.max(-9, Math.min(99, v)); }
  const team = Array.isArray(x.team) ? x.team : [];
  c.team = ROLES.map(r => {
    const t = team.find(y => y && y.role === r.id) || {};
    return { role: r.id, name: str(t.name), pc: t.pc === true, pool: Math.max(0, Math.min(20, int(t.pool) ?? 4)) };
  });
  c.initiatives = (Array.isArray(x.initiatives) ? x.initiatives : []).filter(i => i && SAFE_KEY(i.id) && TYPES[i.type]).slice(0, LIMITS.initiatives).map(i => ({
    id: i.id, type: i.type, from: Math.max(0, int(i.from) || 0), until: i.until === null || i.until === "forever" ? null : Math.max(0, int(i.until) || 0)
  }));
  c.log = (Array.isArray(x.log) ? x.log : []).slice(-LIMITS.log).map(readEntry).filter(Boolean);
  c.pending = x.pending ? readPending(x.pending) : null;
  return c;
}

function readEntry(e) {
  if (!e || typeof e !== "object") return null;
  const attrs = o => Object.fromEntries(ATTRS.map(a => [a, int(o && o[a]) ?? 0]));
  return {
    cycle: int(e.cycle) || 0, before: attrs(e.before), after: attrs(e.after),
    levelBefore: str(e.levelBefore), levelAfter: str(e.levelAfter), failed: e.failed === true,
    lines: (Array.isArray(e.lines) ? e.lines : []).slice(0, 60).map(l => str(l, 400)), notes: str(e.notes, 4000)
  };
}

function readPending(p) {
  const out = blankPending();
  for (const [k, v] of Object.entries((p && p.raw) || {})) if (SAFE_KEY(k) && (Number.isInteger(v) || (Array.isArray(v) && v.length <= 40 && v.every(Number.isInteger)))) out.raw[k] = v;
  for (const [k, v] of Object.entries((p && p.manual) || {})) if (ROLE[k] && Number.isInteger(v) && v >= 0) out.manual[k] = v;
  for (const [k, v] of Object.entries((p && p.assist) || {})) if (ROLE[k] && Number.isInteger(v)) out.assist[k] = Math.max(0, Math.min(MAX_ASSIST, v));
  out.pushed = ROLE[p && p.pushed] ? p.pushed : null;
  out.rerolled = p && p.rerolled === true;
  out.picks = (Array.isArray(p && p.picks) ? p.picks : []).filter(SAFE_KEY).slice(0, 12);
  out.notes = str(p && p.notes, 4000);
  return out;
}

export const blankPending = () => ({ raw: {}, manual: {}, assist: {}, pushed: null, rerolled: false, picks: [], notes: "" });

export const total = attrs => ATTRS.reduce((t, a) => t + (attrs[a] || 0), 0);

export function levelOf(P, attrs) {
  const t = total(attrs);
  const rows = P.development ? P.development.rows : [];
  let hit = null, index = -1;
  rows.forEach((r, i) => { if (t >= r.lo && t <= r.hi) { hit = r; index = i; } });
  if (!hit && rows.length) { if (t < rows[0].lo) { hit = rows[0]; index = 0; } else { index = rows.length - 1; hit = rows[index]; } }
  return { total: t, row: hit, index, name: hit ? hit.n : "" };
}

/* The initiatives running through a given Cycle. */
export const running = (colony, cycle) => colony.initiatives.filter(i => i.from <= cycle && (i.until === null || i.until >= cycle));

/* What the development level allows, against what's running in a Cycle (plus any picks that would start in it). */
export function allowance(P, colony, attrs, cycle, picks = []) {
  const lv = levelOf(P, attrs).row;
  const live = running(colony, cycle).map(i => i.type);
  const picked = picks.map(id => P.initiatives[id] && P.initiatives[id].type).filter(Boolean);
  const all = [...live, ...picked];
  const count = t => all.filter(x => x === t).length;
  return {
    known: !!lv,
    policies: { have: count("policy"), may: lv ? lv.policies : null },
    builds: { have: count("installation") + count("project"), may: lv ? lv.builds : null },
    projects: { have: count("project"), least: lv ? lv.projects : null }
  };
}

/* One-off cost of commissioning: an installation costs a point of its own attribute, a project a point of Economy. */
export function cost(it) {
  if (it.type === "installation") return { [it.attr]: -1 };
  if (it.type === "project") return { economy: -1 };
  return {};
}

const addTo = (attrs, mod, sign = 1) => { for (const [a, v] of Object.entries(mod || {})) attrs[a] = (attrs[a] || 0) + v * sign; return attrs; };

/* Commission an initiative now (at founding, or when the GM allows): its cost and its changes apply at once, and
 * it runs through this Cycle and the ones after it the type allows. */
export function commission(P, colony, id) {
  const it = P.initiatives[id];
  if (!it) return colony;
  addTo(colony.attrs, cost(it));
  addTo(colony.attrs, it.mod);
  colony.initiatives.push({ id, type: it.type, from: colony.cycle, until: RUNS[it.type] === Infinity ? null : colony.cycle + RUNS[it.type] - 1 });
  return colony;
}

export function retire(colony, index) {
  colony.initiatives.splice(index, 1);
  return colony;
}

/* Installations in place, from the pack. */
const installed = (P, colony, cycle) => running(colony, cycle).map(i => P.initiatives[i.id]).filter(it => it && it.type === "installation");

/* ---------- the End of Cycle ---------- */

/* Works out the End of Cycle from the colony and the pending state: the dice it has rolled (rolled now if not yet,
 * and kept), any successes typed in by hand, assistance, a pushed roll, a rerolled incident, and the initiatives
 * picked for the Cycle to come. Running it again gives the same result, so rerolling one line keeps the rest. */
export function endCycle(P, colony, pending, rng = Math.random) {
  const raw = pending.raw;
  const die = (key, roll) => { if (raw[key] == null) raw[key] = roll(); return raw[key]; };
  const pool = (key, n) => {
    const have = Array.isArray(raw[key]) ? raw[key] : [];
    while (have.length < n) have.push(d6(rng));
    raw[key] = have.slice(0, n);
    return raw[key];
  };
  const C = colony.cycle;
  const attrs = clone(colony.attrs);
  const before = clone(colony.attrs);
  const lines = [];
  const gear = installed(P, colony, C);

  /* Phase 1. */
  const rolls = [];
  for (let i = 0; i <= colony.hazards; i++) rolls.push(die(`incident.${i}`, () => rollD66(rng)));
  let keptAt = rolls.indexOf(Math.max(...rolls));
  const canReroll = gear.some(g => g.reroll);
  let reroll = null;
  if (canReroll && pending.rerolled) {
    reroll = die("incident.reroll", () => rollD66(rng));
    const after = rolls.slice(); after[keptAt] = reroll;
    keptAt = after.indexOf(Math.max(...after));
    rolls.splice(0, rolls.length, ...after);
  }
  const kept = rolls[keptAt];
  const row = P.incident ? P.incident.rows.find(r => kept >= r.lo && kept <= r.hi) || null : null;
  const incidentDelta = {};
  if (row) {
    addTo(incidentDelta, row.mod);
    if (row.all) for (const a of ATTRS) incidentDelta[a] = (incidentDelta[a] || 0) + row.all;
    addTo(attrs, incidentDelta);
  }
  const incident = { rolls, kept, keptAt, reroll, canReroll, row, delta: incidentDelta, ref: P.incident ? P.incident.ref : REFS.incidents };
  lines.push(row ? `Incident (${kept}): ${row.n}${row.d ? ` — ${row.d}` : ""}` : `Incident: ${kept} — look it up, ${REFS.incidents}.`);

  /* Phase 2. */
  const canPush = gear.some(g => g.push);
  const team = colony.team.map(t => {
    const role = ROLE[t.role];
    /* An officer with no dice of their own holds an empty post: no roll, no change. */
    if (!t.pool) {
      lines.push(`${role.label}: the post is empty.`);
      return { role: t.role, label: role.label, name: t.name || role.label, vacant: true, pool: 0, bonus: 0, assist: 0, size: 0, dice: [], pushedDice: null, rolled: 0, manual: null, successes: 0, delta: {}, picks: [] };
    }
    const bonus = gear.reduce((n, g) => n + (g.role[t.role] || 0), 0);
    const assist = pending.assist[t.role] || 0;
    const size = Math.max(0, t.pool + bonus + assist);
    let dice = pool(`team.${t.role}`, size);
    let pushedDice = null;
    if (canPush && pending.pushed === t.role) {
      const again = pool(`push.${t.role}`, dice.filter(v => v !== 6).length);
      let k = 0;
      pushedDice = dice.map(v => v === 6 ? 6 : again[k++]);
    }
    const rolled = (pushedDice || dice).filter(v => v === 6).length;
    const manual = Number.isInteger(pending.manual[t.role]) ? pending.manual[t.role] : null;
    const successes = manual != null ? manual : rolled;
    const delta = {};
    let picks = [];
    if (role.attr) {
      if (successes === 0) delta[role.attr] = -1;
      else if (successes >= 2) delta[role.attr] = 1;
    } else if (successes === 0 || successes >= 2) {
      picks = [die(`super.${C}.0`, () => d6(rng)), die(`super.${C}.1`, () => d6(rng))].map(v => ATTRS[v - 1]);
      for (const a of picks) delta[a] = (delta[a] || 0) + (successes === 0 ? -1 : 1);
    }
    addTo(attrs, delta);
    const name = t.name || role.label;
    const change = Object.entries(delta).map(([a, v]) => `${ATTR_LABELS[a]} ${v > 0 ? "+" : "−"}${Math.abs(v)}`).join(", ") || "no change";
    lines.push(`${role.label}${t.name ? ` (${t.name})` : ""}: ${successes} success${successes === 1 ? "" : "es"} — ${change}.`);
    return { role: t.role, label: role.label, name, pool: t.pool, bonus, assist, size, dice, pushedDice, rolled, manual, successes, delta, picks };
  });

  /* Installations that pay out every Cycle. */
  const recurring = [];
  gear.forEach((g, gi) => {
    for (let k = 0; k < g.random; k++) {
      const a = ATTRS[die(`random.${g.id}.${gi}.${k}`, () => d6(rng)) - 1];
      attrs[a] += 1;
      recurring.push({ id: g.id, n: g.n, attr: a });
      lines.push(`${g.n}: ${ATTR_LABELS[a]} +1.`);
    }
  });

  /* Phase 3. */
  const lvBefore = levelOf(P, before), lvAfter = levelOf(P, attrs);
  const failed = ATTRS.some(a => attrs[a] <= 0);
  const grew = lvAfter.index > lvBefore.index, declined = lvAfter.index < lvBefore.index;
  if (lvAfter.row) lines.push(`Development: ${lvAfter.name} (total ${lvAfter.total})${grew ? ", up from " + lvBefore.name : declined ? ", down from " + lvBefore.name : ""}.`);
  if (failed) lines.push(`The colony fails: ${ATTRS.filter(a => attrs[a] <= 0).map(a => ATTR_LABELS[a]).join(", ")} at zero.`);

  /* Phase 4: picks start next Cycle. Their cost and changes apply now. */
  const picks = failed ? [] : pending.picks.filter(id => P.initiatives[id]).map(id => P.initiatives[id]);
  const preInit = clone(attrs);
  for (const it of picks) { addTo(attrs, cost(it)); addTo(attrs, it.mod); lines.push(`Commissioned ${TYPES[it.type].toLowerCase()}: ${it.n}.`); }
  const allow = allowance(P, colony, preInit, C + 1, pending.picks);

  return { cycle: C, before, after: attrs, preInit, incident, team, canPush, recurring, levelBefore: lvBefore, levelAfter: lvAfter, grew, declined, failed, picks, allow, lines };
}

/* Close the Cycle: the colony takes the result, the picks start, and the log keeps what happened. */
export function closeCycle(P, colony, rng = Math.random) {
  const pending = colony.pending || blankPending();
  const r = endCycle(P, colony, pending, rng);
  colony.attrs = r.after;
  for (const it of r.picks) colony.initiatives.push({ id: it.id, type: it.type, from: r.cycle + 1, until: RUNS[it.type] === Infinity ? null : r.cycle + RUNS[it.type] });
  colony.log.push({ cycle: r.cycle, before: r.before, after: r.after, levelBefore: r.levelBefore.name, levelAfter: r.levelAfter.name, failed: r.failed, lines: r.lines, notes: pending.notes });
  if (colony.log.length > LIMITS.log) colony.log = colony.log.slice(-LIMITS.log);
  colony.pending = null;
  if (r.failed) colony.status = "failed";
  else colony.cycle += 1;
  return r;
}

/* Forget some dice so they roll again. */
export function rerollKey(pending, key) {
  delete pending.raw[key];
  return pending;
}

/* ---------- from a Survey ---------- */

/* A colony from a Building Better Worlds survey (alien-worlds model and pack): its names, mission, sponsors,
 * settled region, starting attributes, and hazards counted from the pack's list. */
export function fromSurvey(P, sv, run) {
  const c = blankColony();
  c.name = sv.world ? `${sv.world} colony` : sv.name ? `${sv.name} colony` : "";
  c.world = [sv.world, sv.name].filter(Boolean).join(", ");
  if (run.colony) {
    c.mission = run.colony.mission.name || "";
    c.sponsors = run.colony.sponsorList.map(s => s.name).filter(Boolean).join(", ");
    c.region = run.world.regions[run.colony.region] ? run.world.regions[run.colony.region].name : "";
    for (const a of run.colony.attrs) c.attrs[a.name] = a.value;
  }
  c.hazards = countHazards(P, run).length;
  c.notes = sv.notes || "";
  return c;
}

export function countHazards(P, run) {
  const found = [];
  const steps = [...run.world.steps];
  const settled = run.colony && run.world.regions[run.colony.region];
  for (const h of P.hazards) {
    if (h.settled) { if (settled && h.table === settled.terrain.table && h.names.includes(settled.terrain.name)) found.push(settled.terrain.name); continue; }
    for (const s of steps) if (s.table === h.table && h.names.includes(s.name)) found.push(s.name);
  }
  return found;
}

/* ---------- text ---------- */

export function toMarkdown(P, colony) {
  const L = [`# ${colony.name || "Unnamed colony"}`, ""];
  const lv = levelOf(P, colony.attrs);
  const facts = [["World", colony.world], ["Sponsors", colony.sponsors], ["Mission", colony.mission], ["Region", colony.region],
    ["Cycle", String(colony.cycle)], ["Development level", lv.name ? `${lv.name} (total ${lv.total})` : `total ${lv.total}`], ["Status", colony.status === "failed" ? "Failed" : ""]];
  for (const [k, v] of facts) if (v) L.push(`- **${k}:** ${v}`);
  L.push("", "## Attributes", "", ATTRS.map(a => `${ATTR_LABELS[a]} ${colony.attrs[a]}`).join(" · "), "", "## Command team", "");
  for (const t of colony.team) L.push(`- **${ROLE[t.role].label}:** ${t.name || "—"}${t.pc ? " (PC)" : ""}`);
  const live = running(colony, colony.cycle);
  if (live.length) {
    L.push("", "## Initiatives", "");
    for (const i of live) { const it = P.initiatives[i.id]; L.push(`- ${TYPES[i.type]}: ${it ? it.n : i.id}${i.until === null ? "" : ` (to Cycle ${i.until})`}`); }
  }
  if (colony.log.length) {
    L.push("", "## Log", "");
    for (const e of colony.log) { L.push(`### Cycle ${e.cycle}`, "", ...e.lines.map(l => `- ${l}`)); if (e.notes) L.push("", e.notes); L.push(""); }
  }
  if (colony.notes) L.push("## Notes", "", colony.notes);
  return L.join("\n").trim() + "\n";
}
