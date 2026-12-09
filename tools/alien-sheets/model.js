/* model.js — ALIEN Sheets: field layouts, the sheets' arithmetic, validation, and bringing in what the other
 * tools made. No DOM, no network.
 *
 * The page carries layout and arithmetic only: the four attributes and twelve skills, the four conditions and
 * consumables, the ship's stat line and crew posts, the colony's six Building Better Worlds attributes, and the
 * sums the core rulebook gives — Health from Strength, carrying from Strength, how much food and water weigh, how
 * long a jump takes. No rules text, careers, talents, gear or creatures ship with it. What a sheet says is typed
 * in, or comes across from Marine Builder, Survey or Colony Cycle in the same browser.
 */
export const TYPES = { character: "Character", npc: "NPCs", ship: "Ship", colony: "Colony", creature: "Creature" };
export const FORMAT = "alien-sheets-backup/1";
export const LIMITS = { sheets: 500, rows: 100, entries: 100, text: 20000 };

const f = (key, label = key, kind = "text") => [key, label, kind];

/* ---------- the core rules' attributes and skills ---------- */

export const ATTRS = [["strength", "Strength"], ["agility", "Agility"], ["wits", "Wits"], ["empathy", "Empathy"]];
export const SKILLS = {
  strength: [["heavyMachinery", "Heavy Machinery"], ["stamina", "Stamina"], ["closeCombat", "Close Combat"]],
  agility: [["mobility", "Mobility"], ["piloting", "Piloting"], ["rangedCombat", "Ranged Combat"]],
  wits: [["observation", "Observation"], ["survival", "Survival"], ["comtech", "Comtech"]],
  empathy: [["command", "Command"], ["manipulation", "Manipulation"], ["medicalAid", "Medical Aid"]]
};
export const SKILL_LIST = Object.values(SKILLS).flat();
export const KINDS = ["Human", "Synthetic"];
/* Attributes run 1–5; a synthetic's two raised attributes can reach 8. Skills run 0–5. */
export const RANGE = { attr: [1, 5], synthAttr: [1, 8], skill: [0, 5] };

export const CONDITIONS = [["starving", "Starving"], ["dehydrated", "Dehydrated"], ["exhausted", "Exhausted"], ["freezing", "Freezing"]];
export const CONSUMABLES = [["air", "Air"], ["food", "Food"], ["water", "Water"], ["power", "Power"]];

/* Item sizes and the slots they take. A named item with no size isn't counted, and the sheet says how many there are. */
export const SIZES = { Regular: 1, Light: 0.5, "Tiny (¼)": 0.25, Tiny: 0, Heavy: 2, "Heavy (3)": 3, "Heavy (4)": 4 };
const SIZE_NAMES = Object.keys(SIZES);

/* ---------- field layouts ---------- */

export const characterIdentity = [f("name", "Name"), f("career", "Career"), f("kind", "Human or synthetic", KINDS), f("post", "Rank or post"),
  f("buddy", "Buddy"), f("rival", "Rival"), f("signature", "Signature item"), f("appearance", "Appearance", "area"), f("agenda", "Personal agenda", "area")];
export const characterState = [f("health", "Health now", "number"), f("healthBonus", "Health from talents", "number"), f("stress", "Stress level", "number"),
  f("rads", "Rads", "number"), f("radsPermanent", "Of them permanent", "number")];
export const armourFields = [f("armour", "Armour"), f("armourRating", "Armour rating", "number"), f("armourSize", "Size", SIZE_NAMES)];
export const progressFields = [f("xp", "Experience points", "number"), f("storyPoints", "Story points", "number"), f("cash", "Cash")];
export const characterTables = {
  talents: { title: "Talents", cols: [f("name", "Talent"), f("notes", "Notes")], rows: 4, list: "talents" },
  weapons: { title: "Weapons", cols: [f("name", "Weapon"), f("bonus", "Bonus"), f("damage", "Damage"), f("range", "Range"), f("size", "Size", SIZE_NAMES), f("notes", "Notes")], rows: 3, list: "gear" },
  gear: { title: "Gear", cols: [f("item", "Item"), f("size", "Size", SIZE_NAMES), f("qty", "Qty", "number"), f("notes", "Notes")], rows: 10, list: "gear" },
  injuries: { title: "Critical injuries", cols: [f("injury", "Injury"), f("effect", "Effect"), f("healing", "Healing time"), f("healed", "Healed", "check")], rows: 3 }
};

export const npcFields = [f("name", "Name"), f("role", "Role"), f("kind", "Human or synthetic", KINDS),
  ...ATTRS.map(([k, l]) => f(k, l, "number")), f("healthMax", "Health", "number"), f("health", "Health now", "number"),
  f("skills", "Skills", "area"), f("talents", "Talents", "area"), f("gear", "Gear", "area"), f("notes", "Notes", "area")];

export const shipIdentity = [f("name", "Name"), f("model", "Class and model"), f("maker", "Manufacturer"), f("owner", "Owner or operator"),
  f("homePort", "Home port"), f("registry", "Registry or transponder ID")];
export const shipStats = [f("length", "Length"), f("crewSize", "Crew"), f("ftl", "FTL rating", "number"), f("sig", "Signature", "number"),
  f("thrusters", "Thrusters", "number"), f("hull", "Hull", "number"), f("armourRating", "Armour rating", "number"), f("cost", "Cost")];
export const shipState = [f("hullDamage", "Hull damage", "number"), f("disabled", "Disabled", "check"), f("silent", "Running silent", "check"),
  f("sensorsDown", "Sensors down (−1 signature)", "check"), f("enginesDown", "Engines down (−2 signature)", "check")];
export const SHIP_POSTS = ["Captain", "Pilot", "Sensor operator", "Gunner", "Engineer"];
export const shipTables = {
  crew: { title: "Crew", cols: [f("post", "Post"), f("name", "Name"), f("notes", "Notes")], rows: 5 },
  armaments: { title: "Armaments", cols: [f("name", "Armament"), f("bonus", "Bonus"), f("damage", "Damage"), f("range", "Range"), f("notes", "Notes")], rows: 3 },
  modules: { title: "Modules", cols: [f("name", "Module"), f("notes", "Notes")], rows: 6 },
  damage: { title: "Component damage", cols: [f("component", "Component"), f("effect", "Effect"), f("repair", "Repair with"), f("fixed", "Repaired", "check")], rows: 3 },
  cargo: { title: "Cargo and vehicles", cols: [f("item", "Item"), f("qty", "Qty", "number"), f("notes", "Notes")], rows: 5 }
};

export const colonyIdentity = [f("name", "Colony"), f("world", "World"), f("system", "System"), f("location", "Sector or territory"),
  f("allegiance", "Allegiance"), f("sponsors", "Sponsors"), f("population", "Size or population"), f("mission", "Mission"),
  f("development", "Development level"), f("region", "Settled region")];
export const COLONY_ATTRS = [["economy", "Economy"], ["potential", "Potential"], ["productivity", "Productivity"], ["maintenance", "Maintenance"], ["science", "Science"], ["spirit", "Spirit"]];
export const colonyTables = {
  people: { title: "Who runs it", cols: [f("post", "Post"), f("name", "Name"), f("notes", "Notes")], rows: 6 },
  factions: { title: "Factions", cols: [f("name", "Faction"), f("wants", "Wants"), f("notes", "Notes")], rows: 3 },
  places: { title: "Places", cols: [f("name", "Place"), f("notes", "Notes")], rows: 5 }
};

export const creatureIdentity = [f("name", "Name"), f("species", "Species or stage"), f("speed", "Speed", "number"), f("healthMax", "Health", "number"),
  f("health", "Health now", "number"), f("armourRating", "Armour rating", "number"), f("skills", "Skills", "area"), f("abilities", "Special abilities", "area")];
export const creatureTables = {
  attacks: { title: "Signature attacks (D6)", cols: [f("roll", "D6"), f("name", "Attack"), f("effect", "Effect")], rows: 6 }
};

export const TABLE_SETS = { character: characterTables, ship: shipTables, colony: colonyTables, creature: creatureTables };

export const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : "s-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export function newSheet(type) {
  const values = {};
  if (type === "character") values.kind = "Human";
  const tables = {};
  for (const [k, t] of Object.entries(TABLE_SETS[type] || {})) tables[k] = Array.from({ length: t.rows }, () => ({}));
  if (type === "ship") tables.crew = SHIP_POSTS.map(post => ({ post }));
  if (type === "creature") tables.attacks = tables.attacks.map((_, i) => ({ roll: String(i + 1) }));
  const entries = type === "npc" ? Array.from({ length: 3 }, () => ({})) : [];
  return { id: uid(), type, values, tables, entries, updated: new Date().toISOString() };
}

/* ---------- arithmetic ---------- */

export const num = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const synthetic = v => String(v.kind || "").toLowerCase() === "synthetic";

export function rangeWarning(kind, value, values = {}) {
  const n = num(value);
  if (n == null) return "";
  const [lo, hi] = kind === "attr" ? (synthetic(values) ? RANGE.synthAttr : RANGE.attr) : RANGE.skill;
  if (n < lo || n > hi) return kind === "attr" ? `Attributes run ${lo}–${hi}${synthetic(values) ? " for a synthetic" : ""}.` : `Skills run ${lo}–${hi}.`;
  return "";
}

/* How many slots food or water take: 1–4 is one item, 5–8 two, and one more for every four beyond. */
export const supplyWeight = n => { const v = Math.trunc(num(n) ?? 0); return v <= 0 ? 0 : Math.ceil(v / 4); };
export const sizeWeight = size => (Object.hasOwn(SIZES, size) ? SIZES[size] : null);

/* A character's derived numbers. Health is Strength plus whatever talents add; the carry limit is twice Strength,
 * over-encumbered up to four times. Weapons, armour, gear and food and water count; tiny things and the signature
 * item don't. */
export function character(values, tables = {}) {
  const str = num(values.strength);
  const healthMax = str == null ? null : str + (num(values.healthBonus) ?? 0);
  const rows = (k, name) => (tables[k] || []).filter(r => String(r[name] || "").trim());
  let load = 0, unsized = 0;
  const add = (size, qty = 1) => { const w = sizeWeight(size); if (w == null) unsized++; else load += w * qty; };
  for (const r of rows("gear", "item")) add(r.size, Math.max(0, num(r.qty) ?? 1));
  for (const r of rows("weapons", "name")) add(r.size);
  if (String(values.armour || "").trim()) add(values.armourSize);
  load += supplyWeight(values.food) + supplyWeight(values.water);
  const carry = str == null ? null : str * 2, carryMax = str == null ? null : str * 4;
  const state = carry == null ? "" : load > carryMax ? "too much" : load > carry ? "over-encumbered" : "";
  const stressless = synthetic(values);
  return { healthMax, load, unsized, carry, carryMax, state, stressless, broken: healthMax != null && num(values.health) != null && num(values.health) <= 0 };
}

export function ship(values) {
  const hull = num(values.hull), dmg = num(values.hullDamage) ?? 0;
  let sig = num(values.sig);
  if (sig != null) sig -= (values.sensorsDown ? 1 : 0) + (values.enginesDown ? 2 : 0);
  const ftl = num(values.ftl), parsecs = num(values.parsecs);
  return { hullLeft: hull == null ? null : Math.max(0, hull - dmg), disabled: !!values.disabled || (hull != null && dmg >= hull), sig, days: ftl == null || parsecs == null ? null : ftl * parsecs };
}

export const colonyTotal = values => COLONY_ATTRS.reduce((t, [k]) => t + (num(values[k]) ?? 0), 0);

/* ---------- validation ---------- */

const scalar = x => typeof x === "string" || typeof x === "boolean" || (typeof x === "number" && Number.isFinite(x));
const KEY = /^[a-zA-Z][a-zA-Z0-9]*$/;
const BAD = ["constructor", "prototype", "__proto__"];
const record = x => x && typeof x === "object" && !Array.isArray(x) && Object.entries(x).every(([k, v]) => KEY.test(k) && !BAD.includes(k) && scalar(v) && (typeof v !== "string" || v.length <= LIMITS.text));

export function validateArchive(x) {
  if (!x || x.format !== FORMAT || !Array.isArray(x.sheets) || !x.sheets.length || x.sheets.length > LIMITS.sheets) throw Error("Choose an ALIEN Sheets backup or exported sheet.");
  return x.sheets.map(s => {
    if (!s || !Object.hasOwn(TYPES, s.type) || !record(s.values) || !s.tables || typeof s.tables !== "object" || Array.isArray(s.tables)
      || !Array.isArray(s.entries) || s.entries.length > LIMITS.entries || !s.entries.every(record)) throw Error("The backup contains a sheet this page can't read.");
    for (const [k, rows] of Object.entries(s.tables)) if (!KEY.test(k) || BAD.includes(k) || !Array.isArray(rows) || rows.length > LIMITS.rows || !rows.every(record)) throw Error("The backup contains a table this page can't read.");
    return { ...newSheet(s.type), values: structuredClone(s.values), tables: structuredClone(s.tables), entries: structuredClone(s.entries) };
  });
}

/* ---------- from the other tools ---------- */

const text = (x, n = 600) => (typeof x === "string" ? x.slice(0, n) : x == null ? "" : String(x).slice(0, n));

/* A Character sheet from a Marine Builder Marine. `built` is Marine Builder's sheet(P, squad, m) for it, so field
 * events, talents and kit are already applied. Buddy and rival are names, not ids. */
export function fromMarine(m, built, squad) {
  const s = newSheet("character"), v = s.values;
  const nameOf = id => { const x = (squad.marines || []).find(y => y.id === id); return x ? x.name || "" : ""; };
  Object.assign(v, {
    name: text(m.name, 200), career: text(`Colonial Marine · ${built.mos && built.mos.n ? built.mos.n : "specialty to choose"}`, 200), kind: "Human",
    post: text([built.rank && built.rank.n, m.commander ? "squad leader" : ""].filter(Boolean).join(", "), 200),
    buddy: nameOf(m.buddy), rival: nameOf(m.rival), signature: text(built.signature, 200),
    appearance: text(m.appearance), agenda: text(m.agenda),
    health: built.health, healthBonus: built.health - built.attrs.strength, stress: 0,
    cash: m.cash == null ? "" : `$${m.cash}`, notes: text([...(built.notes || []), m.notes].filter(Boolean).join("\n"), 4000),
    from: text(`Marine Builder · ${squad.name || "squad"}`, 200)
  });
  for (const [k] of ATTRS) v[k] = built.attrs[k];
  for (const [k] of SKILL_LIST) v[k] = built.skills[k] ?? 0;
  s.tables.talents = (built.talents.length ? built.talents : [""]).map(t => ({ name: text(t, 200) }));
  s.tables.gear = built.gear.slice(0, LIMITS.rows).map(g => ({ item: text(g, 200), qty: 1 }));
  while (s.tables.gear.length < 6) s.tables.gear.push({});
  return s;
}

/* A Colony sheet from a Survey. `run` is Survey's runSurvey result and `describe` its describeStep; only the results
 * its data file names come across, the rest stays blank to fill in. */
export function fromSurvey(sv, run, describe) {
  const s = newSheet("colony"), v = s.values;
  const named = st => (st && st.name ? describe(st).result : "");
  v.name = text(sv.world ? `${sv.world} colony` : "", 200);
  v.world = text(sv.world, 200); v.system = text(sv.name, 200);
  v.from = text(`Survey · ${sv.name || sv.world || "unnamed system"}`, 200);
  const lines = [];
  const stars = run.system ? (Array.isArray(run.system.stars) && run.system.stars.length ? run.system.stars : run.system.star ? [run.system.star] : []) : [];
  stars.forEach((st, i) => { const r = named(st); if (r) lines.push(`${stars.length > 1 ? `Star ${i + 1}` : "Star"}: ${r}`); });
  for (const st of run.world.steps || []) { const r = named(st); if (r) lines.push(`${st.label}: ${r}`); }
  v.worldNotes = text(lines.join("\n"), 4000);
  const c = run.colony;
  if (c) {
    v.allegiance = text(named(c.allegiance), 200);
    v.population = text(named(c.size), 200);
    v.mission = text(named(c.mission), 200);
    if (c.development && c.development.name) v.development = text(c.development.name, 200);
    if (c.sponsorList) v.sponsors = text(c.sponsorList.map(x => x.name).filter(Boolean).join(", "), 300);
    if (run.world.regions && c.region != null && run.world.regions[c.region]) v.region = text(run.world.regions[c.region].name, 200);
    if (Array.isArray(c.attrs)) for (const a of c.attrs) if (COLONY_ATTRS.some(([k]) => k === a.name) && Number.isInteger(a.value)) v[a.name] = a.value;
    const factions = c.factions ? c.factions.steps.map(named).filter(Boolean) : [];
    if (factions.length) s.tables.factions = factions.map(n => ({ name: text(n, 300) }));
    const orbital = c.orbital ? c.orbital.steps.map(named).filter(Boolean) : [];
    v.orbital = text(orbital.join("\n"), 4000);
    v.hooks = text((c.hooks || []).map(named).filter(Boolean).join("\n"), 4000);
  }
  return s;
}

/* A Colony sheet from a Colony Cycle colony. `roles` is Colony Cycle's ROLES, for the posts' names; `level` its
 * development level's name, if its data file is loaded. */
export function fromColonyCycle(c, roles, level = "") {
  const s = newSheet("colony"), v = s.values;
  Object.assign(v, { name: text(c.name, 200), world: text(c.world, 200), sponsors: text(c.sponsors, 300), mission: text(c.mission, 200),
    region: text(c.region, 200), development: text(level, 200), notes: text(c.notes, 8000), from: text(`Colony Cycle · Cycle ${c.cycle}`, 200) });
  for (const [k] of COLONY_ATTRS) if (Number.isInteger(c.attrs && c.attrs[k])) v[k] = c.attrs[k];
  const label = id => (roles.find(r => r.id === id) || {}).label || id;
  s.tables.people = (c.team || []).map(t => ({ post: text(label(t.role), 200), name: text(t.name, 200), notes: t.pc ? "PC" : "" }));
  return s;
}
