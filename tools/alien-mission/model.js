/* model.js — the Mission Briefing tool's briefings, dice and debrief, with no DOM and no storage.
 *
 * A Colonial Marines mission built the core rulebook's way (Campaign Play, pp.341–350): a job that sets how hard,
 * how far and how many complications; a mission type; an objective; the complications themselves; a reward; and,
 * if you want one, a plot twist. After it, the debrief: downtime for the squad and for each Marine spending XP
 * (Colonial Marines Operations Manual, ch.6).
 *
 * As with Survey and Colony Cycle, the page owns the machinery — which tables to roll, how many, the pay dice, who
 * rolls for downtime — and a data pack owns the words, transcribed from your own books into the private alien-rpg
 * repository and imported in the browser. Without one, every line still rolls, and shows the number and the page
 * to read it on. A table the pack leaves empty is treated the same way.
 */

export const FORMAT = "alien-mission-data/1";
export const SAVE_FORMAT = "alien-mission/1";
export const BACKUP_FORMAT = "alien-mission-backup/1";
export const LIMITS = { text: 200, desc: 4000, briefings: 200, roster: 12, complications: 3, rewards: 3, site: 30 };

const CRB = "ALIEN core rulebook";
const CMOM = "Colonial Marines Operations Manual";

/* Every table the page rolls on: its dice, where to read it, and what it's for. */
export const TABLES = {
  "mission.job":          { dice: "D66", label: "Job",           ref: `${CRB}, p.341` },
  "mission.type":         { dice: "D66", label: "Mission",       ref: `${CRB}, p.345; ${CMOM}, ch.6` },
  "mission.objective":    { dice: "D66", label: "Objective",     ref: `${CRB}, p.346` },
  "mission.complication": { dice: "D66", label: "Complication",  ref: `${CRB}, p.347` },
  "mission.reward":       { dice: "D66", label: "Reward",        ref: `${CRB}, p.344` },
  "mission.twist":        { dice: "D66", label: "Plot twist",    ref: `${CRB}, p.350` },
  "downtime.squad":       { dice: "2D6", label: "Squad downtime",    ref: `${CMOM}, ch.6` },
  "downtime.personal":    { dice: "D6",  label: "Personal downtime", ref: `${CMOM}, ch.6` }
};
export const BRIEFING_ORDER = ["mission.job", "mission.type", "mission.objective", "mission.complication", "mission.reward", "mission.twist"];

/* ---------- dice ---------- */

export const D66_VALUES = [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 61, 62, 63, 64, 65, 66];
export const d6 = rng => 1 + Math.floor(rng() * 6);
export const rollD66 = rng => d6(rng) * 10 + d6(rng);
const VALUES = { D66: D66_VALUES, "2D6": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], D6: [1, 2, 3, 4, 5, 6] };
export const rollDice = (dice, rng) => dice === "D66" ? rollD66(rng) : dice === "2D6" ? d6(rng) + d6(rng) : d6(rng);
const validRoll = (dice, v) => Number.isInteger(v) && VALUES[dice].includes(v);

/* Pay as the job table gives it, in thousands of UA dollars: "20+D6", "50+5D6", "3D6", "40". */
export function parsePay(s) {
  const t = String(s || "").replace(/\s+/g, "").toUpperCase();
  let m;
  if ((m = /^(\d+)$/.exec(t))) return { base: +m[1], dice: 0 };
  if ((m = /^(?:(\d+)\+)?(\d*)D6$/.exec(t))) {
    const dice = m[2] ? +m[2] : 1;
    return dice >= 1 && dice <= 10 ? { base: m[1] ? +m[1] : 0, dice } : null;
  }
  return null;
}

/* ---------- packs ---------- */

const str = (v, n = LIMITS.text) => (typeof v === "string" ? v : v == null ? "" : String(v)).trim().slice(0, n);
const int = v => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? parseInt(v, 10) : null);
const SAFE_KEY = k => typeof k === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(k) && !["__proto__", "constructor", "prototype"].includes(k);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* Row counts for the blank template: how many rows each table has in print, so the skeleton has room for them. */
const TEMPLATE_ROWS = { "mission.job": 16, "mission.type": 14, "mission.objective": 12, "mission.complication": 14, "mission.reward": 6, "mission.twist": 9, "downtime.squad": 9, "downtime.personal": 6 };

export function blankTemplate() {
  const tables = {};
  for (const [id, t] of Object.entries(TABLES)) {
    const row = id === "mission.job" ? { lo: 0, hi: 0, n: "", d: "", complications: 0, pay: "", rewards: 1 } : id === "mission.type" ? { lo: 0, hi: 0, n: "", d: "", text: "" } : { lo: 0, hi: 0, n: "", d: "" };
    tables[id] = { dice: t.dice, source: t.ref, rows: Array.from({ length: TEMPLATE_ROWS[id] }, () => ({ ...row })) };
  }
  return {
    format: FORMAT,
    name: "My ALIEN mission tables",
    note: "Fill in n (the result as your book names it) and d (a line more) from your own books, with lo and hi the range of the roll each row covers. "
      + "mission.type rows can carry text, the longer write-up. mission.job rows carry complications (how many to roll, 0–3) and pay (the base reward in thousands of UA dollars, e.g. \"20+D6\") and rewards (how many times to roll on the reward table, 0–3). "
      + "A table left with no named rows is skipped: the page shows the roll and the page to read it on.",
    tables
  };
}

/* Reads a pack, keeping what it can and noting what it can't. Throws only when the file isn't a pack at all. */
export function readPack(x) {
  if (!x || typeof x !== "object" || x.format !== FORMAT) throw new Error(`Not a Mission Briefing data file (format "${FORMAT}").`);
  const warnings = [];
  const tables = {};
  for (const [id, def] of Object.entries(TABLES)) {
    const t = x.tables && x.tables[id];
    if (!t) continue;
    const rows = [];
    for (const r of Array.isArray(t.rows) ? t.rows : []) {
      const lo = int(r && r.lo), hi = int(r && r.hi), n = str(r && r.n);
      if (!n) continue;
      if (!validRoll(def.dice, lo) || !validRoll(def.dice, hi) || hi < lo) { warnings.push(`${id}: "${n}" has a range (${r.lo}–${r.hi}) a ${def.dice} can't roll; left out.`); continue; }
      const row = { lo, hi, n, d: str(r.d, LIMITS.desc) };
      if (id === "mission.type") row.text = str(r.text, LIMITS.desc);
      if (id === "mission.job") {
        const c = int(r.complications);
        row.complications = c == null ? null : Math.max(0, Math.min(LIMITS.complications, c));
        row.pay = parsePay(r.pay) ? str(r.pay, 20) : "";
        if (r.pay && !row.pay) warnings.push(`${id}: "${n}" has pay "${r.pay}" the page can't roll.`);
        const w = int(r.rewards);
        row.rewards = w == null ? null : Math.max(0, Math.min(LIMITS.rewards, w));
      }
      rows.push(row);
    }
    if (!rows.length) continue;
    const gaps = VALUES[def.dice].filter(v => !rows.some(r => v >= r.lo && v <= r.hi));
    if (gaps.length) warnings.push(`${id}: no row for ${gaps.slice(0, 8).join(", ")}${gaps.length > 8 ? "…" : ""}.`);
    tables[id] = { dice: def.dice, source: str(t.source) || def.ref, rows };
  }
  return { name: str(x.name) || "Mission tables", tables, warnings };
}

export const EMPTY = { name: "", tables: {}, warnings: [] };

/* The row a roll lands on, or null. */
export const lookup = (P, id, v) => { const t = P.tables[id]; return t ? t.rows.find(r => v >= r.lo && v <= r.hi) || null : null; };

/* ---------- briefings ---------- */

/* An operation name of the page's own: two words from lists that aren't the books'. */
const OP_A = ["Iron", "Black", "Silent", "Cold", "Red", "Hollow", "Broken", "Long", "Grey", "Burning", "Deep", "Pale", "Bitter", "Quiet", "Crimson", "Dead", "Hard", "High", "Last", "Lone", "Night", "Salt", "Sharp", "Steel", "Stone", "Storm", "Thin", "White", "Wild", "Dark"];
const OP_B = ["Anvil", "Lantern", "Harvest", "Sparrow", "Meridian", "Gate", "Furnace", "Tide", "Ladder", "Orchard", "Kestrel", "Bastion", "Hammer", "Compass", "Cradle", "Ember", "Glacier", "Harbour", "Lattice", "Marrow", "Needle", "Quarry", "Rampart", "Sentinel", "Talon", "Vigil", "Watchtower", "Whisper", "Window", "Furrow"];
export const operationName = rng => `Operation ${OP_A[Math.floor(rng() * OP_A.length)]} ${OP_B[Math.floor(rng() * OP_B.length)]}`;

export function blankBriefing(rng = Math.random) {
  return {
    format: SAVE_FORMAT, id: uid(), name: operationName(rng), saved: "", notes: "",
    site: null, twist: false, complications: 1,
    raw: {}, pick: {}, roster: [], debrief: { raw: {}, pick: {} }
  };
}

const ROLL_KEY = /^(mission\.(job|type|objective|reward|twist)|mission\.complication\.[0-2]|mission\.reward\.[1-2]|pay\.\d|squad|personal\.[A-Za-z0-9_-]{1,20})$/;

export function readBriefing(x) {
  if (!x || typeof x !== "object" || x.format !== SAVE_FORMAT) return null;
  const b = blankBriefing();
  b.id = SAFE_KEY(x.id) ? x.id : b.id;
  b.name = str(x.name); b.notes = str(x.notes, 8000); b.saved = str(x.saved, 40);
  b.twist = x.twist === true;
  b.complications = Number.isInteger(x.complications) ? Math.max(0, Math.min(LIMITS.complications, x.complications)) : 1;
  if (x.site && typeof x.site === "object") {
    b.site = { name: str(x.site.name), from: str(x.site.from),
      lines: (Array.isArray(x.site.lines) ? x.site.lines : []).slice(0, LIMITS.site).map(l => Array.isArray(l) ? [str(l[0], 60), str(l[1], 400)] : null).filter(l => l && l[0]) };
  }
  const nums = (src, dst) => { for (const [k, v] of Object.entries(src || {})) if (ROLL_KEY.test(k) && Number.isInteger(v)) dst[k] = v; };
  nums(x.raw, b.raw); nums(x.pick, b.pick);
  if (x.debrief) { nums(x.debrief.raw, b.debrief.raw); nums(x.debrief.pick, b.debrief.pick); }
  b.roster = (Array.isArray(x.roster) ? x.roster : []).slice(0, LIMITS.roster)
    .map(m => m && typeof m === "object" ? { id: /^[A-Za-z0-9_-]{1,20}$/.test(m.id) ? m.id : uid().slice(0, 8), name: str(m.name, 80), xp: m.xp === true } : null).filter(Boolean);
  return b;
}

/* One line of a briefing: rolled (or kept) and looked up. A pick is a row chosen by hand and stands in for the
 * roll. Rolls the page doesn't have yet are made here and kept on the briefing, so a briefing reads the same every
 * time it's opened. */
function line(P, state, key, id, rng) {
  const def = TABLES[id];
  if (!validRoll(def.dice, state.raw[key])) state.raw[key] = rollDice(def.dice, rng);
  const raw = state.raw[key];
  const t = P.tables[id];
  const picked = t && Number.isInteger(state.pick[key]) && t.rows[state.pick[key]] ? state.pick[key] : null;
  const row = picked != null ? t.rows[picked] : lookup(P, id, raw);
  return { key, id, label: def.label, dice: def.dice, raw, picked, row, rows: t ? t.rows : null, ref: t ? t.source : def.ref };
}

/* Runs a briefing: every line, the pay, and the debrief. Mutates only the briefing's kept rolls. */
export function runBriefing(P, b, rng = Math.random) {
  const job = line(P, b, "mission.job", "mission.job", rng);
  const fromJob = job.row && job.row.complications != null;
  const count = fromJob ? job.row.complications : b.complications;
  const lines = [job, line(P, b, "mission.type", "mission.type", rng), line(P, b, "mission.objective", "mission.objective", rng)];
  const complications = [];
  for (let i = 0; i < count; i++) { const l = line(P, b, `mission.complication.${i}`, "mission.complication", rng); l.label = count > 1 ? `Complication ${i + 1}` : "Complication"; complications.push(l); }
  lines.push(...complications);
  /* The job row says how many reward rolls the job brings, beyond the pay; without one, a single roll. */
  const rewardsFromJob = !!(job.row && job.row.rewards != null);
  const rewards = rewardsFromJob ? job.row.rewards : 1;
  for (let i = 0; i < rewards; i++) {
    const l = line(P, b, i ? `mission.reward.${i}` : "mission.reward", "mission.reward", rng);
    if (rewards > 1) l.label = `Reward ${i + 1}`;
    lines.push(l);
  }
  let pay = null;
  const spec = job.row && parsePay(job.row.pay);
  if (spec) {
    const dice = [];
    for (let i = 0; i < spec.dice; i++) { const k = `pay.${i}`; if (!validRoll("D6", b.raw[k])) b.raw[k] = d6(rng); dice.push(b.raw[k]); }
    pay = { formula: job.row.pay, base: spec.base, dice, total: spec.base + dice.reduce((a, v) => a + v, 0) };
  }
  if (b.twist) lines.push(line(P, b, "mission.twist", "mission.twist", rng));
  return { lines, count, countFromJob: fromJob, rewards, rewardsFromJob, pay, debrief: runDebrief(P, b, rng) };
}

/* Downtime after the mission. Every Marine not spending XP takes part in one squad event (2D6); each Marine
 * spending XP rolls their own (D6). With no roster, the squad event is rolled anyway. */
export function runDebrief(P, b, rng = Math.random) {
  const st = b.debrief;
  const squadMembers = b.roster.filter(m => !m.xp);
  const squad = (!b.roster.length || squadMembers.length) ? line(P, st, "squad", "downtime.squad", rng) : null;
  const personal = b.roster.filter(m => m.xp).map(m => ({ member: m, ...line(P, st, `personal.${m.id}`, "downtime.personal", rng) }));
  return { squad, squadMembers, personal };
}

/* Forget a roll (and a pick) so the next run rolls it again. The job takes its pay dice with it. */
export function reroll(b, key) {
  const st = key === "squad" || key.startsWith("personal.") ? b.debrief : b;
  delete st.raw[key]; delete st.pick[key];
  if (key === "mission.job") for (const k of Object.keys(b.raw)) if (k.startsWith("pay.")) delete b.raw[k];
}

export function setPick(b, key, index) {
  const st = key === "squad" || key.startsWith("personal.") ? b.debrief : b;
  if (index == null || index === "") delete st.pick[key]; else st.pick[key] = index;
  if (key === "mission.job") for (const k of Object.keys(b.raw)) if (k.startsWith("pay.")) delete b.raw[k];
}

/* Roll the whole briefing again: everything but the site, the roster and the notes. */
export function rerollAll(b) { b.raw = {}; b.pick = {}; }
export function rerollDebrief(b) { b.debrief = { raw: {}, pick: {} }; }

export function addMarine(b, name = "") {
  if (b.roster.length >= LIMITS.roster) return null;
  const m = { id: uid().slice(0, 8), name: str(name, 80), xp: false };
  b.roster.push(m); return m;
}

/* A briefing's site from a Survey world: the system and world names, and the results worth reading out, copied in so
 * the briefing keeps them when the survey changes. `run` is Survey's runSurvey result and `describe` its describeStep. */
export function siteFromSurvey(sv, run, describe) {
  const name = [sv.world, sv.name].filter(Boolean).join(", ") || "Unnamed world";
  const lines = [];
  /* Only results the survey's data file names: a bare roll means nothing read out in a briefing. */
  const add = (label, s) => { if (!s || !s.name || lines.length >= LIMITS.site) return; const d = describe(s); lines.push([str(label, 60), str(d.result, 400)]); };
  if (run.system && run.system.star) add("Star", run.system.star);
  for (const s of run.world.steps) add(s.label, s);
  const c = run.colony;
  if (c && run.world.regions && run.world.regions[c.region]) {
    const r = run.world.regions[c.region];
    lines.push(["Colony region", str(r.terrain && r.terrain.name ? `${r.name}: ${describe(r.terrain).result}` : r.name, 400)]);
  }
  if (c) {
    if (c.sponsorList) { const names = c.sponsorList.map(s => s.name).filter(Boolean); if (names.length) lines.push(["Colony sponsors", str(names.join(", "), 400)]); }
    add("Colony size", c.size); add("Colony mission", c.mission);
    if (c.development && c.development.name) lines.push(["Colony development", str(c.development.name, 400)]);
    if (c.factions) c.factions.steps.forEach((s, i) => add(c.factions.steps.length > 1 ? `Faction ${i + 1}` : "Faction", s));
    add("Allegiance", c.allegiance);
  }
  return { name, from: sv.id, lines };
}

/* ---------- text ---------- */

const show = l => l.row ? l.row.n : `${l.dice} ${l.raw} — see ${l.ref}`;

export function toMarkdown(P, b, run) {
  const L = [`# ${b.name || "Unnamed operation"}`, ""];
  if (b.site) {
    L.push(`## Site: ${b.site.name}`, "");
    for (const [k, v] of b.site.lines) L.push(`- **${k}:** ${v}`);
    L.push("");
  }
  L.push("## Briefing", "");
  for (const l of run.lines) {
    L.push(`- **${l.label}:** ${show(l)}${l.row && l.row.d ? ` — ${l.row.d}` : ""}`);
    if (l.id === "mission.type" && l.row && l.row.text) L.push("", `  ${l.row.text}`, "");
  }
  if (!run.count) L.push("- **Complications:** none");
  if (!run.rewards) L.push("- **Reward:** none beyond the pay");
  if (run.pay) L.push(`- **Pay:** ${run.pay.total},000 UA$ (${run.pay.formula}: ${[run.pay.base, ...run.pay.dice].filter((v, i) => i || v).join(" + ")})`);
  const db = run.debrief;
  if (db.squad || db.personal.length) {
    L.push("", "## Debrief", "");
    if (db.squad) L.push(`- **Squad downtime${db.squadMembers.length ? ` (${db.squadMembers.map(m => m.name || "unnamed").join(", ")})` : ""}:** ${show(db.squad)}${db.squad.row && db.squad.row.d ? ` ${db.squad.row.d}` : ""}`);
    for (const p of db.personal) L.push(`- **${p.member.name || "Unnamed Marine"} (spending XP):** ${show(p)}${p.row && p.row.d ? ` ${p.row.d}` : ""}`);
  }
  if (b.notes) L.push("", "## Notes", "", b.notes);
  return L.join("\n") + "\n";
}
