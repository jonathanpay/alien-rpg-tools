/* model.js — the Marine builder's squads, Marines and rules, with no DOM and no storage.
 *
 * Builds Colonial Marine player characters the Colonial Marines Operations Manual's way (ch.4, Making Marines), on
 * the core rulebook's (ch.2): a Military Occupational Specialty, 14 attribute points, 10 skill points, a talent,
 * field events, a rank, the personal details, and starting gear.
 *
 * As with the other ALIEN tools, the page owns the machinery — the attributes and skills, the point limits, which
 * event tables a Marine rolls on, what a +1 or a talent does to the sheet — and a data pack owns the words: the
 * specialties, the talents, the field events, the ranks and the gear, transcribed from your own books into the
 * private alien-rpg repository and imported in the browser. Without one, you can still build a Marine on a
 * specialty you describe yourself, and field events show as numbers to look up.
 */

export const FORMAT = "alien-marine-data/1";
export const SAVE_FORMAT = "alien-marine-squad/1";
export const BACKUP_FORMAT = "alien-marine-backup/1";
export const LIMITS = { text: 200, desc: 4000, squads: 100, marines: 12 };
export const REFS = {
  making: "Colonial Marines Operations Manual, ch.4",
  core: "ALIEN core rulebook, ch.2",
  events: "Colonial Marines Operations Manual, ch.4 (Field Events)"
};

/* The four attributes and twelve skills of the core rules, each skill under its attribute. */
export const ATTRS = ["strength", "agility", "wits", "empathy"];
export const ATTR_LABELS = { strength: "Strength", agility: "Agility", wits: "Wits", empathy: "Empathy" };
export const SKILLS = {
  strength: ["heavyMachinery", "stamina", "closeCombat"],
  agility: ["mobility", "piloting", "rangedCombat"],
  wits: ["observation", "survival", "comtech"],
  empathy: ["command", "manipulation", "medicalAid"]
};
export const SKILL_IDS = Object.values(SKILLS).flat();
export const SKILL_LABELS = {
  heavyMachinery: "Heavy Machinery", stamina: "Stamina", closeCombat: "Close Combat",
  mobility: "Mobility", piloting: "Piloting", rangedCombat: "Ranged Combat",
  observation: "Observation", survival: "Survival", comtech: "Comtech",
  command: "Command", manipulation: "Manipulation", medicalAid: "Medical Aid"
};
export const SKILL_ATTR = Object.fromEntries(Object.entries(SKILLS).flatMap(([a, ss]) => ss.map(s => [s, a])));

/* The point-buy, as the manual sets it. */
export const RULES = {
  attrPoints: 14, attrMin: 2, attrMax: 4, keyMax: 5,
  skillPoints: 10, skillMax: 3, mosSkillMax: 4,
  /* Every Marine puts at least one point in these, and in their specialty's skills. */
  required: ["closeCombat", "stamina", "rangedCombat", "mobility"],
  /* A field event can't raise anything above this; roll again instead. */
  eventCap: 5
};
export const EVENT_TABLES = { A: "Enlisted", B: "NCO", C: "Pilots and crew chiefs" };

/* ---------- dice ---------- */

export const D66_VALUES = [11, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25, 26, 31, 32, 33, 34, 35, 36, 41, 42, 43, 44, 45, 46, 51, 52, 53, 54, 55, 56, 61, 62, 63, 64, 65, 66];
export const d6 = rng => 1 + Math.floor(rng() * 6);
export const rollD66 = rng => d6(rng) * 10 + d6(rng);

/* Cash as the career gives it: "D6x100", "2D6x100". */
export function parseCash(s) {
  const m = /^\s*(\d*)\s*D6\s*[x×*]\s*(\d+)\s*$/i.exec(String(s || ""));
  if (!m) return null;
  const dice = m[1] ? +m[1] : 1;
  return dice >= 1 && dice <= 6 ? { dice, times: +m[2] } : null;
}

/* ---------- packs ---------- */

const str = (v, n = LIMITS.text) => (typeof v === "string" ? v : v == null ? "" : String(v)).trim().slice(0, n);
const int = v => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? parseInt(v, 10) : null);
const SAFE_ID = k => typeof k === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(k) && !["__proto__", "constructor", "prototype"].includes(k);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const strList = (a, n = 60) => (Array.isArray(a) ? a : []).map(x => str(x)).filter(Boolean).slice(0, n);

/* What a row or a talent does to the sheet: { "skill.command": 1 } or { "attr.empathy": 1 }. */
function readMod(m) {
  const out = {};
  for (const [k, v] of Object.entries(m || {})) {
    const [kind, id] = String(k).split(".");
    if (((kind === "skill" && SKILL_IDS.includes(id)) || (kind === "attr" && ATTRS.includes(id))) && int(v) != null) out[`${kind}.${id}`] = Math.max(-3, Math.min(3, int(v)));
  }
  return Object.keys(out).length ? out : null;
}

export function blankTemplate() {
  const blankRow = () => ({ lo: 0, hi: 0, n: "", d: "" });
  return {
    format: FORMAT,
    name: "My Colonial Marines tables",
    note: "Fill in the words from your own books. mos: id, n, d, key (an attribute id), skills (two skill ids), talents (names), gear (items), events (A or C). "
      + "talents: name → { d, effect: { health: 2 } or { carry: 2 } }. events A, B and C are D66 tables: rows carry lo, hi, n, d, and what they give: mod ({\"skill.command\": 1}), talent, item, signature. "
      + "ranks: { n, d, nco, officer }. gear: basic, listA, listB, nco, officer, pilot. agendas and signatures are suggestions; cash is a roll such as \"D6x100\". "
      + "Attribute ids: strength, agility, wits, empathy. Skill ids: " + SKILL_IDS.join(", ") + ".",
    mos: Array.from({ length: 10 }, () => ({ id: "", n: "", d: "", key: "", skills: [], talents: [], gear: [], events: "A" })),
    talents: {},
    officerTalents: [],
    events: Object.fromEntries(Object.keys(EVENT_TABLES).map(t => [t, { dice: "D66", rows: Array.from({ length: 11 }, blankRow) }])),
    ranks: [],
    gear: { basic: [], listA: [], listB: [], nco: [], officer: [], pilot: [] },
    agendas: [], signatures: [], cash: ""
  };
}

export function readPack(x) {
  if (!x || typeof x !== "object" || x.format !== FORMAT) throw new Error(`Not a Marine builder data file (format "${FORMAT}").`);
  const warnings = [];
  const talents = {};
  for (const [name, t] of Object.entries(x.talents || {})) {
    const n = str(name, 80);
    if (!n || ["__proto__", "constructor", "prototype"].includes(n)) continue;
    const effect = {};
    if (t && t.effect) { const hp = int(t.effect.health), c = int(t.effect.carry); if (hp) effect.health = Math.max(-5, Math.min(5, hp)); if (c && c > 0) effect.carry = Math.min(4, c); }
    talents[n] = { d: str(t && t.d, LIMITS.desc), career: str(t && t.career), effect };
  }
  const mos = [];
  for (const m of Array.isArray(x.mos) ? x.mos : []) {
    const n = str(m && m.n);
    if (!n) continue;
    const id = SAFE_ID(m.id) ? m.id : n.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    const key = ATTRS.includes(m.key) ? m.key : null;
    const skills = (Array.isArray(m.skills) ? m.skills : []).filter(s => SKILL_IDS.includes(s)).slice(0, 3);
    if (!key) warnings.push(`${n}: no key attribute the page knows.`);
    if (skills.length !== (Array.isArray(m.skills) ? m.skills.length : 0)) warnings.push(`${n}: a skill the page doesn't know was left out.`);
    if (mos.some(o => o.id === id)) { warnings.push(`${n}: id "${id}" twice; left out.`); continue; }
    mos.push({ id, n, d: str(m.d, LIMITS.desc), key, skills, talents: strList(m.talents, 12), gear: strList(m.gear, 20), events: m.events === "C" ? "C" : "A" });
  }
  const events = {};
  for (const t of Object.keys(EVENT_TABLES)) {
    const tb = x.events && x.events[t];
    const rows = [];
    for (const r of tb && Array.isArray(tb.rows) ? tb.rows : []) {
      const lo = int(r && r.lo), hi = int(r && r.hi), n = str(r && r.n);
      if (!n) continue;
      if (!D66_VALUES.includes(lo) || !D66_VALUES.includes(hi) || hi < lo) { warnings.push(`events ${t}: "${n}" has a range a D66 can't roll; left out.`); continue; }
      rows.push({ lo, hi, n, d: str(r.d, LIMITS.desc), mod: readMod(r.mod), talent: str(r.talent, 80), item: str(r.item), signature: str(r.signature), note: str(r.note) });
    }
    if (!rows.length) continue;
    const gaps = D66_VALUES.filter(v => !rows.some(r => v >= r.lo && v <= r.hi));
    if (gaps.length) warnings.push(`events ${t}: no row for ${gaps.slice(0, 8).join(", ")}${gaps.length > 8 ? "…" : ""}.`);
    events[t] = { rows, source: str(tb.source) || `${REFS.events}, table ${t}` };
  }
  const ranks = (Array.isArray(x.ranks) ? x.ranks : []).map(r => r && str(r.n) ? { n: str(r.n), d: str(r.d), nco: r.nco === true, officer: r.officer === true } : null).filter(Boolean).slice(0, 40);
  const g = x.gear || {};
  const gear = Object.fromEntries(["basic", "listA", "listB", "nco", "officer", "pilot"].map(k => [k, strList(g[k], 40)]));
  const cash = parseCash(x.cash) ? str(x.cash, 20) : "";
  return { name: str(x.name) || "Marine tables", mos, talents, officerTalents: strList(x.officerTalents, 12), events, ranks, gear, agendas: strList(x.agendas, 30), signatures: strList(x.signatures, 30), cash, warnings };
}

export const EMPTY = { name: "", mos: [], talents: {}, officerTalents: [], events: {}, ranks: [], gear: { basic: [], listA: [], listB: [], nco: [], officer: [], pilot: [] }, agendas: [], signatures: [], cash: "", warnings: [] };

/* A talent's base name, without the weapon a Weapon Specialist names: "Weapon Specialist (M5 RPG)". */
export const talentBase = t => String(t || "").replace(/\s*\(.*\)$/, "");
export const talentText = (P, t) => { const x = P.talents[talentBase(t)]; return x ? x.d : ""; };

/* ---------- Marines and squads ---------- */

export function blankMarine() {
  return {
    id: uid().slice(0, 10), name: "", mos: "", custom: { name: "", key: "strength", skills: ["rangedCombat", "stamina"] },
    commander: false, rank: "",
    attrs: { strength: 4, agility: 4, wits: 3, empathy: 3 },
    skills: Object.fromEntries(SKILL_IDS.map(s => [s, 0])),
    talent: "", events: {}, appearance: "", agenda: "", buddy: "", rival: "", signature: "",
    kit: "mos", bonusA: "", bonusB: "", cash: null, notes: ""
  };
}

export function blankSquad(name = "") {
  return { format: SAVE_FORMAT, id: uid(), name: str(name) || "New squad", saved: "", marines: [] };
}

function readMarine(m) {
  if (!m || typeof m !== "object") return null;
  const b = blankMarine();
  b.id = SAFE_ID(m.id) ? m.id : b.id;
  for (const k of ["name", "rank", "appearance", "agenda", "buddy", "rival", "signature", "talent", "bonusA", "bonusB"]) b[k] = str(m[k], k === "agenda" || k === "appearance" ? 600 : LIMITS.text);
  b.notes = str(m.notes, 4000);
  b.mos = SAFE_ID(m.mos) ? m.mos : "";
  if (m.custom) b.custom = { name: str(m.custom.name), key: ATTRS.includes(m.custom.key) ? m.custom.key : "strength", skills: (Array.isArray(m.custom.skills) ? m.custom.skills : []).filter(s => SKILL_IDS.includes(s)).slice(0, 2) };
  b.commander = m.commander === true;
  for (const a of ATTRS) { const v = int(m.attrs && m.attrs[a]); if (v != null) b.attrs[a] = Math.max(1, Math.min(8, v)); }
  for (const s of SKILL_IDS) { const v = int(m.skills && m.skills[s]); if (v != null) b.skills[s] = Math.max(0, Math.min(5, v)); }
  for (const t of Object.keys(EVENT_TABLES)) { const e = m.events && m.events[t]; if (e && D66_VALUES.includes(e.raw)) b.events[t] = { raw: e.raw, pick: Number.isInteger(e.pick) && e.pick >= 0 ? e.pick : null }; }
  b.kit = ["mos", "nco", "officer", "pilot"].includes(m.kit) ? m.kit : "mos";
  const c = int(m.cash); b.cash = c != null && c >= 0 && c <= 1000000 ? c : null;
  return b;
}

export function readSquad(x) {
  if (!x || typeof x !== "object" || x.format !== SAVE_FORMAT) return null;
  const s = blankSquad(x.name);
  s.id = SAFE_ID(x.id) ? x.id : s.id;
  s.saved = str(x.saved, 40);
  const seen = new Set();
  s.marines = (Array.isArray(x.marines) ? x.marines : []).map(readMarine).filter(m => m && !seen.has(m.id) && seen.add(m.id)).slice(0, LIMITS.marines);
  const ids = new Set(s.marines.map(m => m.id));
  for (const m of s.marines) { if (!ids.has(m.buddy) || m.buddy === m.id) m.buddy = ""; if (!ids.has(m.rival) || m.rival === m.id) m.rival = ""; }
  return s;
}

export function addMarine(squad) {
  if (squad.marines.length >= LIMITS.marines) return null;
  const m = blankMarine();
  squad.marines.push(m);
  return m;
}

export function removeMarine(squad, id) {
  squad.marines = squad.marines.filter(m => m.id !== id);
  for (const m of squad.marines) { if (m.buddy === id) m.buddy = ""; if (m.rival === id) m.rival = ""; }
}

/* Only one unit commander in a squad. */
export function setCommander(squad, id) {
  for (const m of squad.marines) m.commander = m.id === id ? !m.commander : false;
}

/* ---------- reading a Marine ---------- */

/* The specialty: from the pack, or the one the player describes when there's no pack or they choose their own. */
export function specialty(P, m) {
  const hit = P.mos.find(x => x.id === m.mos);
  if (hit) return { ...hit, custom: false };
  return { id: "", n: m.custom.name || "Own specialty", d: "", key: m.custom.key, skills: m.custom.skills, talents: [], gear: [], events: "A", custom: true };
}

export const rankOf = (P, m) => P.ranks.find(r => r.n === m.rank) || null;
/* An NCO rolls table B as well: the unit commander, or anyone at an NCO rank. */
export const isNco = (P, m) => m.commander || !!(rankOf(P, m) && rankOf(P, m).nco);

/* Which field event tables this Marine rolls on. */
export function eventTables(P, m) {
  const mos = specialty(P, m);
  if (mos.events === "C") return ["C"];
  return isNco(P, m) ? ["A", "B"] : ["A"];
}

/* Talents this Marine may start with: their specialty's, and the Officer career's for an NCO. */
export function talentChoices(P, m) {
  const mos = specialty(P, m);
  const out = mos.talents.map(t => ({ name: t, from: mos.n }));
  if (isNco(P, m)) for (const t of P.officerTalents) if (!out.some(o => o.name === t)) out.push({ name: t, from: "Officer (NCO)" });
  return out;
}

export function rollEvent(m, table, rng = Math.random) { m.events[table] = { raw: rollD66(rng), pick: null }; }
export function pickEvent(m, table, index) { if (!m.events[table]) m.events[table] = { raw: 11, pick: null }; m.events[table].pick = index == null ? null : index; }

/* A Marine's field events, each with its row, what it does, and whether it breaks a rule: a result someone else in
 * the squad has, or one that would lift a score past 5. Both mean roll again. */
export function events(P, squad, m) {
  const out = [];
  for (const t of eventTables(P, m)) {
    const e = m.events[t];
    const tb = P.events[t];
    if (!e) { out.push({ table: t, label: EVENT_TABLES[t], raw: null, row: null, ref: tb ? tb.source : `${REFS.events}, table ${t}` }); continue; }
    const rows = tb ? tb.rows : null;
    const row = rows ? (e.pick != null && rows[e.pick] ? rows[e.pick] : rows.find(r => e.raw >= r.lo && e.raw <= r.hi) || null) : null;
    out.push({ table: t, label: EVENT_TABLES[t], raw: e.raw, picked: e.pick != null, row, rows, ref: tb ? tb.source : `${REFS.events}, table ${t}`, duplicate: [], over: false });
  }
  /* Duplicates: the same row of the same table on another Marine in the squad. */
  for (const ev of out) {
    if (!ev.row) continue;
    for (const o of squad.marines) {
      if (o.id === m.id) continue;
      const oe = o.events[ev.table];
      if (!oe || !P.events[ev.table]) continue;
      const rows = P.events[ev.table].rows;
      const orow = oe.pick != null && rows[oe.pick] ? rows[oe.pick] : rows.find(r => oe.raw >= r.lo && oe.raw <= r.hi);
      if (orow === ev.row) ev.duplicate.push(o.name || "another Marine");
    }
  }
  return out;
}

/* Base scores plus what the field events add, and everything the sheet derives from them. */
export function sheet(P, squad, m) {
  const mos = specialty(P, m);
  const evs = events(P, squad, m);
  const attrs = { ...m.attrs }, skills = { ...m.skills };
  const talents = m.talent ? [m.talent] : [];
  const items = [], signatures = [], notes = [];
  for (const ev of evs) {
    if (!ev.row) continue;
    const r = ev.row;
    if (r.mod) {
      for (const [k, v] of Object.entries(r.mod)) {
        const [kind, id] = k.split(".");
        const base = kind === "attr" ? attrs[id] : skills[id];
        if (base + v > RULES.eventCap) { ev.over = true; continue; }
        if (kind === "attr") attrs[id] += v; else skills[id] += v;
      }
    }
    if (r.talent && !talents.includes(r.talent)) talents.push(r.talent);
    if (r.item) items.push(r.item);
    if (r.signature) signatures.push(r.signature);
    if (r.note) notes.push(r.note);
  }
  let health = attrs.strength, carry = 1;
  for (const t of talents) { const fx = (P.talents[talentBase(t)] || {}).effect || {}; if (fx.health) health += fx.health; if (fx.carry) carry *= fx.carry; }
  const kitList = m.kit === "mos" ? mos.gear : P.gear[m.kit] || [];
  const gear = [...P.gear.basic, ...kitList, ...[m.bonusA, m.bonusB].filter(Boolean), ...items];
  return {
    mos, events: evs, attrs, skills, talents, gear, items, notes,
    signature: m.signature || signatures[0] || "",
    eventSignatures: signatures,
    health, stress: 0, carry: attrs.strength * 2 * carry, carryMax: attrs.strength * 4 * carry,
    rank: rankOf(P, m), nco: isNco(P, m)
  };
}

/* Everything that breaks the build rules, in words. An empty list is a legal Marine. */
export function problems(P, squad, m) {
  const out = [];
  const mos = specialty(P, m);
  if (!m.mos && !mos.custom) out.push("Choose a specialty.");
  if (mos.custom && mos.skills.length !== 2) out.push("Your own specialty needs two skills.");
  const at = ATTRS.reduce((t, a) => t + m.attrs[a], 0);
  if (at !== RULES.attrPoints) out.push(`Attributes add up to ${at}; they should add up to ${RULES.attrPoints}.`);
  for (const a of ATTRS) {
    const max = a === mos.key ? RULES.keyMax : RULES.attrMax;
    if (m.attrs[a] < RULES.attrMin) out.push(`${ATTR_LABELS[a]} is below ${RULES.attrMin}.`);
    if (m.attrs[a] > max) out.push(`${ATTR_LABELS[a]} is above ${max}${a === mos.key ? "" : ` (only the key attribute, ${ATTR_LABELS[mos.key] || "?"}, can reach ${RULES.keyMax})`}.`);
  }
  const sk = SKILL_IDS.reduce((t, s) => t + m.skills[s], 0);
  if (sk !== RULES.skillPoints) out.push(`Skills add up to ${sk}; they should add up to ${RULES.skillPoints}.`);
  for (const s of new Set([...RULES.required, ...mos.skills])) if (m.skills[s] < 1) out.push(`${SKILL_LABELS[s]} needs at least 1.`);
  for (const s of SKILL_IDS) {
    const max = mos.skills.includes(s) ? RULES.mosSkillMax : RULES.skillMax;
    if (m.skills[s] > max) out.push(`${SKILL_LABELS[s]} is above ${max}${mos.skills.includes(s) ? "" : ` (only specialty skills can reach ${RULES.mosSkillMax})`}.`);
  }
  if (!m.talent) out.push("Choose a talent.");
  else if (!mos.custom && !talentChoices(P, m).some(t => t.name === m.talent)) out.push(`${m.talent} isn't one of this specialty's talents.`);
  for (const ev of events(P, squad, m)) {
    if (ev.raw == null) out.push(`Roll on field event table ${ev.table}.`);
    if (ev.duplicate && ev.duplicate.length) out.push(`Field event ${ev.table}: ${ev.duplicate.join(", ")} has it too. Roll again.`);
  }
  for (const ev of sheet(P, squad, m).events) if (ev.over) out.push(`Field event ${ev.table} would lift a score past ${RULES.eventCap}. Roll again.`);
  const leaders = squad.marines.filter(x => x.commander);
  if (leaders.length > 1 && m.commander) out.push("More than one unit commander in this squad.");
  if (m.buddy && m.buddy === m.rival) out.push("Your Buddy and your Rival are the same Marine.");
  return out;
}

/* ---------- a whole random Marine ---------- */

/* Deals points one at a time to random places that can take them. */
function deal(points, ids, cur, max, rng) {
  let left = points, guard = 1000;
  while (left > 0 && guard--) {
    const open = ids.filter(i => cur[i] < max(i));
    if (!open.length) break;
    cur[open[Math.floor(rng() * open.length)]]++;
    left--;
  }
  return cur;
}

export function randomise(P, squad, m, rng = Math.random) {
  if (P.mos.length) m.mos = P.mos[Math.floor(rng() * P.mos.length)].id;
  const mos = specialty(P, m);
  /* The key attribute leans high, as players tend to build it. Without one, nothing passes 4. */
  const key = mos.key || ATTRS[Math.floor(rng() * 4)];
  m.attrs = Object.fromEntries(ATTRS.map(a => [a, RULES.attrMin]));
  m.attrs[key] = 4;
  deal(RULES.attrPoints - ATTRS.reduce((t, a) => t + m.attrs[a], 0), ATTRS, m.attrs, a => a === mos.key ? RULES.keyMax : RULES.attrMax, rng);
  m.skills = Object.fromEntries(SKILL_IDS.map(s => [s, 0]));
  for (const s of new Set([...RULES.required, ...mos.skills])) m.skills[s] = 1;
  const weighted = [...mos.skills, ...mos.skills, ...RULES.required, ...SKILL_IDS];
  let left = RULES.skillPoints - SKILL_IDS.reduce((t, s) => t + m.skills[s], 0), guard = 1000;
  while (left > 0 && guard--) {
    const s = weighted[Math.floor(rng() * weighted.length)];
    if (m.skills[s] < (mos.skills.includes(s) ? RULES.mosSkillMax : RULES.skillMax)) { m.skills[s]++; left--; }
  }
  const choices = talentChoices(P, m);
  m.talent = choices.length ? choices[Math.floor(rng() * choices.length)].name : m.talent;
  if (P.ranks.length) { const low = P.ranks.filter(r => isNco(P, m) ? r.nco : !r.nco && !r.officer); if (low.length) m.rank = low[Math.min(low.length - 1, Math.floor(rng() * Math.min(2, low.length)))].n; }
  m.events = {};
  for (const t of eventTables(P, m)) {
    for (let i = 0; i < 20; i++) {
      rollEvent(m, t, rng);
      const ev = sheet(P, squad, m).events.find(e => e.table === t);
      if (!ev || !ev.row || (!ev.duplicate.length && !ev.over)) break;
    }
  }
  if (P.gear.listA.length) m.bonusA = P.gear.listA[Math.floor(rng() * P.gear.listA.length)];
  if (P.gear.listB.length) m.bonusB = P.gear.listB[Math.floor(rng() * P.gear.listB.length)];
  if (P.agendas.length && !m.agenda) m.agenda = P.agendas[Math.floor(rng() * P.agendas.length)];
  rollCash(P, m, rng);
  return m;
}

export function rollCash(P, m, rng = Math.random) {
  const c = parseCash(P.cash);
  if (!c) { m.cash = null; return null; }
  let t = 0; for (let i = 0; i < c.dice; i++) t += d6(rng);
  m.cash = t * c.times;
  return m.cash;
}

/* ---------- text ---------- */

export function toMarkdown(P, squad, m) {
  const s = sheet(P, squad, m);
  const name = id => (squad.marines.find(x => x.id === id) || {}).name || "";
  const L = [`# ${s.rank ? s.rank.n + " " : m.rank ? m.rank + " " : ""}${m.name || "Unnamed Marine"}`, ""];
  L.push(`- **Specialty:** ${s.mos.n}${m.commander ? " · unit commander" : ""}`);
  if (m.appearance) L.push(`- **Appearance:** ${m.appearance}`);
  L.push("", "## Attributes and skills", "");
  for (const a of ATTRS) L.push(`- **${ATTR_LABELS[a]} ${s.attrs[a]}:** ${SKILLS[a].map(k => `${SKILL_LABELS[k]} ${s.skills[k]}`).join(", ")}`);
  L.push("", `- **Health:** ${s.health} · **Stress:** ${s.stress} · **Carries:** ${s.carry} items (${s.carryMax} over-encumbered)`);
  L.push("", "## Talents", "");
  for (const t of s.talents) { const d = talentText(P, t); L.push(`- **${t}**${d ? ` — ${d}` : ""}`); }
  const evs = s.events.filter(e => e.raw != null);
  if (evs.length) {
    L.push("", "## Field events", "");
    for (const e of evs) L.push(`- **${e.label}:** ${e.row ? e.row.d || e.row.n : `D66 ${e.raw} — see ${e.ref}`}`);
    for (const n of s.notes) L.push(`- ${n}`);
  }
  L.push("", "## Personal", "");
  if (m.agenda) L.push(`- **Personal Agenda:** ${m.agenda}`);
  if (m.buddy) L.push(`- **Buddy:** ${name(m.buddy)}`);
  if (m.rival) L.push(`- **Rival:** ${name(m.rival)}`);
  if (s.signature) L.push(`- **Signature item:** ${s.signature}`);
  if (m.cash != null) L.push(`- **Cash:** $${m.cash}`);
  if (s.gear.length) { L.push("", "## Gear", ""); for (const g of s.gear) L.push(`- ${g}`); }
  if (m.notes) L.push("", "## Notes", "", m.notes);
  return L.join("\n") + "\n";
}

export function squadMarkdown(P, squad) {
  return [`# ${squad.name || "Unnamed squad"}`, "", ...squad.marines.map(m => toMarkdown(P, squad, m).replace(/^# /, "## ").replace(/\n## /g, "\n### "))].join("\n");
}
