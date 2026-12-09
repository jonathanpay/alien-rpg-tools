import * as M from "./model.js";

const $ = s => document.querySelector(s);
const KEY = "alien-sheets-v1", DATAKEY = "alien-sheets-data";
/* Other tools' storage, only ever read. */
const OTHER = {
  marineData: "alien-marine-data", squads: "alien-marine-squads",
  surveyData: "alien-worlds-data", surveyCurrent: "alien-worlds-current", surveySaved: "alien-worlds-saved",
  colonyData: "alien-colony-data", colonies: "alien-colony-colonies"
};
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...children.flat().filter(x => x != null));
  return n;
};
const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };

let sheets = [], active, type = "character", startupError = "", loadFailed = false, saveWarning = "";
/* The data file made from your own book, if one is loaded here. */
let DATA = null, DATA_ERROR = "";
try { const raw = read(DATAKEY); if (raw) DATA = M.readData(raw); } catch (e) { DATA_ERROR = e.message; }

/* ---------- the saved sheets ---------- */
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "null");
  if (saved) {
    const checked = M.validateArchive({ format: M.FORMAT, sheets: saved.sheets });
    sheets = checked.map((s, i) => ({ ...s, id: typeof saved.sheets[i].id === "string" ? saved.sheets[i].id : s.id }));
    active = saved.active;
    if (saved.type && Object.hasOwn(M.TYPES, saved.type)) type = saved.type;
  }
} catch {
  startupError = "The saved sheets couldn't be read. Export what's open before reloading; the browser's copy has been left as it was.";
  loadFailed = true;
}
if (!sheets.length) sheets = [M.newSheet("character")];
if (!sheets.some(s => s.id === active)) active = (sheets.find(s => s.type === type) || sheets[0]).id;
const current = () => sheets.find(s => s.id === active);
const SINGULAR = { character: "character", npc: "cast", ship: "ship", colony: "colony", creature: "creature" };
const title = s => s.values.name || `Unnamed ${SINGULAR[s.type]}`;

function status(s) { $("#save-status").textContent = [s, saveWarning].filter(Boolean).join(" "); }
function persist() {
  if (loadFailed) { status(startupError); return; }
  try { localStorage.setItem(KEY, JSON.stringify({ sheets, active, type })); saveWarning = ""; status("Saved in this browser."); }
  catch { saveWarning = "Not saved: this browser's storage is unavailable or full. Export a backup now."; status(""); }
}
function touch() { current().updated = new Date().toISOString(); persist(); updateLibrary(); }
function updateLibrary() {
  const l = $("#library");
  l.replaceChildren(...sheets.filter(s => s.type === type).map(s => el("option", { value: s.id, text: title(s) })));
  l.value = active;
}
function switchType(t) {
  type = t;
  let s = sheets.find(x => x.type === t);
  if (!s) { s = M.newSheet(t); sheets.push(s); }
  active = s.id; persist(); render();
}
function addSheet(s, message) {
  if (sheets.length >= M.LIMITS.sheets) return status(`At most ${M.LIMITS.sheets} sheets. Delete one first.`);
  sheets.push(s); active = s.id; type = s.type; persist(); render(); status(message);
}

/* ---------- controls ---------- */
const mark = on => (on ? "☒" : "☐");
function grow(t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
function control(obj, field, scope = "sheet", opts = {}) {
  const [key, label, kind] = field, choices = Array.isArray(kind) ? kind : null;
  const input = choices ? el("select") : kind === "area" ? el("textarea", { rows: 2 }) : el("input", { type: kind === "number" ? "number" : kind === "check" ? "checkbox" : "text" });
  input.id = `${scope}-${key}`; input.setAttribute("aria-label", label);
  if (kind === "number") input.step = "any";
  if (opts.list) input.setAttribute("list", opts.list);
  if (choices) input.append(el("option", { value: "", text: "—" }), ...choices.map(v => el("option", { value: v, text: v })));
  if (kind === "check") input.checked = !!obj[key]; else input.value = obj[key] ?? "";
  const shown = () => (kind === "check" ? mark(obj[key]) : String(obj[key] ?? ""));
  const mirror = el("span", { class: "print-value", text: shown() });
  const warn = el("span", { class: "fieldwarn noprint", role: "status" });
  const check = () => { if (opts.range) warn.textContent = M.rangeWarning(opts.range, obj[key], opts.values || obj); };
  input.addEventListener(choices || kind === "check" ? "change" : "input", () => {
    obj[key] = kind === "check" ? input.checked : kind === "number" && input.value !== "" && Number.isFinite(Number(input.value)) ? Number(input.value) : input.value;
    mirror.textContent = shown();
    if (kind === "area") grow(input);
    check(); touch(); updateDerived();
    if (key === "name" && scope === "sheet") $("#sheet-heading").textContent = title(current());
    if (opts.redraw) render();
  });
  check();
  return el("label", { class: "field" + (kind === "area" ? " long" : "") + (kind === "check" ? " checkfield" : "") + (opts.cls ? " " + opts.cls : "") },
    el("span", { text: label }), input, mirror, opts.range ? warn : null);
}
function section(heading, fields, obj, o = {}) {
  const { wide, scope = "sheet", opts = () => ({}), cls = "" } = o;
  return el("section", { class: "section" + (wide ? " wide" : "") + (cls ? " " + cls : "") }, heading ? el("h3", { text: heading }) : null,
    el("div", { class: "fields" }, fields.map(fd => control(obj, fd, scope, opts(fd)))));
}

/* A table of rows; each row a plain record, each column a field. */
function table(key, def) {
  const s = current();
  if (!s.tables[key]) s.tables[key] = Array.from({ length: def.rows }, () => ({}));
  const rows = s.tables[key];
  const listFor = col => (def.list && col === def.cols[0][0] ? "dl-" + def.list : null);
  const tb = el("tbody");
  const draw = () => tb.replaceChildren(...rows.map((row, i) => {
    const tr = el("tr");
    for (const col of def.cols) {
      const c = control(row, col, `${key}-${i}`, { list: listFor(col[0]) });
      if (col === def.cols[0] && DATA) c.querySelector("input").addEventListener("change", () => { if (M.fillRow(key, row, DATA)) { touch(); draw(); updateDerived(); } });
      tr.append(el("td", { class: col[2] === "check" ? "c" : null }, c.querySelector("input,textarea,select"), c.querySelector(".print-value")));
    }
    tr.append(el("td", { class: "noprint" }, el("button", { class: "mini", type: "button", text: "×", "aria-label": `Remove ${def.title.toLowerCase()} row ${i + 1}`,
      onclick: () => { rows.splice(i, 1); touch(); draw(); updateDerived(); } })));
    return tr;
  }));
  draw();
  return el("section", { class: "section wide table-section" }, el("h3", { text: def.title }),
    el("div", { class: "table-scroll" }, el("table", { class: "grid" }, el("thead", {}, el("tr", {}, def.cols.map(c => el("th", { scope: "col", text: c[1] })), el("th", { class: "noprint" }))), tb)),
    el("button", { class: "mini noprint addrow", type: "button", text: "Add row", onclick: () => { if (rows.length >= M.LIMITS.rows) return status(`At most ${M.LIMITS.rows} rows.`); rows.push({}); touch(); draw(); } }));
}

/* Derived readouts redraw from their own functions whenever any field changes. */
const derivers = [];
function derived(fn) { const n = el("div", { class: "derived" }); derivers.push([n, fn]); return n; }
function updateDerived() { for (const [n, fn] of derivers) n.replaceChildren(...fn().filter(Boolean)); }
const stat = (label, value, hot = false) => el("span", { class: hot ? "hot" : null }, `${label} `, el("b", { text: value == null || value === "" ? "—" : String(value) }));

/* ---------- the sheet types ---------- */

function characterSheet(grid) {
  const s = current(), v = s.values;
  const synth = () => String(v.kind || "").toLowerCase() === "synthetic";
  const ident = section("Character", M.characterIdentity, v, { wide: true, opts: fd => (fd[0] === "kind" ? { redraw: true } : fd[0] === "career" ? { list: "dl-careers" } : {}) });
  ident.querySelector("#sheet-career").addEventListener("change", () => { if (DATA) render(); });
  const cn = M.careerNote(DATA, v.career);
  if (cn) {
    const box = el("div", { class: "career-note noprint" }, el("p", { class: "note", text: cn.lines.join(" · ") }));
    const pick = (label, list) => (list.length ? el("details", {}, el("summary", { text: label }), el("ul", {}, list.map(x => el("li", { text: x })))) : null);
    box.append(...[pick("Personal agendas to choose from", cn.career.agendas), pick("Signature items to choose from", cn.career.signatures), cn.career.names ? pick("Typical names", [cn.career.names]) : null].filter(Boolean));
    ident.append(box);
  }
  grid.append(ident);
  if (v.from) grid.append(el("p", { class: "note wide noprint", text: `Brought in from ${v.from}. It's a copy: changes here stay here.` }));
  const attrs = el("section", { class: "section wide" }, el("h3", { text: "Attributes and skills" }),
    el("div", { class: "attrgrid" }, M.ATTRS.map(([a, label]) => el("div", { class: "attrbox" },
      control(v, [a, label, "number"], "sheet", { range: "attr", values: v, cls: "attrfield" + (cn && cn.career.key === a ? " key" : "") }),
      el("div", { class: "skills" }, M.SKILLS[a].map(([k, l]) => control(v, [k, l, "number"], "sheet", { range: "skill", values: v, cls: "skillfield" + (cn && cn.career.skills.includes(k) ? " key" : "") })))))));
  if (cn) attrs.append(el("p", { class: "note noprint", text: "Marked: the career's key attribute, which can start at 5, and its key skills, which can start at 3." }));
  if (synth()) attrs.append(el("p", { class: "note", text: "A synthetic's two raised attributes can reach 8. Synthetics don't push rolls, have no stress level and never panic." }));
  grid.append(attrs);
  const st = section("Condition", M.characterState.filter(fd => !(synth() && fd[0] === "stress")), v);
  st.append(derived(() => { const d = M.character(v, s.tables); return [stat("Health", d.healthMax), d.broken ? el("span", { class: "hot", text: "Broken" }) : null]; }));
  grid.append(st,
    el("section", { class: "section" }, el("h3", { text: "Conditions" }), el("div", { class: "fields" }, M.CONDITIONS.map(([k, l]) => control(v, [k, l, "check"])))),
    section("Consumables", M.CONSUMABLES.map(([k, l]) => [k, l, "number"]), v),
    armour(v),
    table("weapons", M.characterTables.weapons), table("gear", M.characterTables.gear));
  const load = el("section", { class: "section wide encumbrance" }, derived(() => {
    const d = M.character(v, s.tables);
    return [stat("Carrying", d.load), stat("Limit", d.carry), stat("Most", d.carryMax), d.unsized ? el("span", { text: `${d.unsized} item${d.unsized === 1 ? "" : "s"} with no size, not counted` }) : null, d.state ? el("span", { class: "hot", text: d.state === "too much" ? "More than can be carried" : "Over-encumbered: a MOBILITY roll to run or crawl in combat" }) : null];
  }), el("p", { class: "note noprint", text: "Give each item a size to count it. Food and water count by their supply: 1–4 is one item, 5–8 two, one more for every four beyond. The signature item doesn't count." }));
  grid.append(load, table("talents", M.characterTables.talents), table("injuries", M.characterTables.injuries),
    section("Progress", M.progressFields, v), section("Notes", [["notes", "Notes", "area"]], v, { wide: true }));
}

function armour(v) {
  const sec = section("Armour", M.armourFields, v, { opts: fd => (fd[0] === "armour" ? { list: "dl-armour" } : {}) });
  sec.querySelector("#sheet-armour").addEventListener("change", () => { if (M.fillRow("armour", v, DATA)) { touch(); render(); } });
  return sec;
}

function npcSheet(grid) {
  const s = current();
  grid.append(section("Cast", [["name", "Cast name"], ["notes", "Notes", "area"]], s.values, { wide: true }));
  s.entries.forEach((obj, i) => {
    const sec = section(`NPC ${String(i + 1).padStart(2, "0")}`, M.npcFields, obj, { scope: `entry${i}`, cls: "repeat-card",
      opts: fd => (M.ATTRS.some(a => a[0] === fd[0]) ? { range: "attr", values: obj } : fd[0] === "role" ? { list: "dl-careers" } : {}) });
    sec.append(derived(() => { const n = M.num(obj.strength); return [stat("Health from Strength", n)]; }),
      el("button", { class: "mini noprint", type: "button", text: "Remove NPC", onclick: () => { s.entries.splice(i, 1); touch(); render(); } }));
    grid.append(sec);
  });
  grid.append(el("button", { class: "btn noprint wide", type: "button", text: "Add NPC", onclick: () => { if (s.entries.length >= M.LIMITS.entries) return status(`At most ${M.LIMITS.entries} NPCs on a sheet.`); s.entries.push({}); touch(); render(); } }));
}

function shipSheet(grid) {
  const s = current(), v = s.values;
  const stats = section("Stats", M.shipStats, v, { wide: true });
  const now = section("Now", M.shipState, v, { wide: true });
  now.append(derived(() => { const d = M.ship(v); return [stat("Hull left", d.hullLeft, d.disabled), stat("Signature now", d.sig == null ? null : (d.sig > 0 ? "+" : "") + d.sig), d.disabled ? el("span", { class: "hot", text: "Disabled" }) : null]; }));
  const jump = section("A jump", [["parsecs", "Parsecs", "number"]], v);
  jump.append(derived(() => [stat("Days in hypersleep", M.ship(v).days)]), el("p", { class: "note noprint", text: "Days are parsecs times the FTL rating." }));
  grid.append(section("Ship", M.shipIdentity, v, { wide: true }), stats, now, jump,
    table("crew", M.shipTables.crew), table("armaments", M.shipTables.armaments), table("modules", M.shipTables.modules),
    table("damage", M.shipTables.damage), table("cargo", M.shipTables.cargo), section("Notes", [["notes", "Notes", "area"]], v, { wide: true }));
}

function colonySheet(grid) {
  const s = current(), v = s.values;
  grid.append(section("Colony", M.colonyIdentity, v, { wide: true }));
  if (v.from) grid.append(el("p", { class: "note wide noprint", text: `Brought in from ${v.from}. It's a copy: changes here stay here, and the other tool keeps its own.` }));
  const attrs = section("Colony attributes", M.COLONY_ATTRS.map(([k, l]) => [k, l, "number"]), v, { wide: true });
  attrs.append(derived(() => [stat("Total", M.colonyTotal(v))]), el("p", { class: "note noprint", text: "For a Building Better Worlds colony. Leave blank otherwise." }));
  grid.append(section("The world", [["worldNotes", "Star, size, atmosphere, climate, terrain", "area"]], v, { wide: true }), attrs,
    table("people", M.colonyTables.people), table("factions", M.colonyTables.factions),
    section("In orbit", [["orbital", "Orbital components", "area"]], v), section("Trouble", [["hooks", "Scenario hooks", "area"]], v),
    table("places", M.colonyTables.places), section("Notes", [["notes", "Notes", "area"]], v, { wide: true }));
}

function creatureSheet(grid) {
  const s = current(), v = s.values;
  grid.append(section("Creature", M.creatureIdentity, v, { wide: true }), table("attacks", M.creatureTables.attacks),
    section("Critical injuries and notes", [["notes", "Notes", "area"]], v, { wide: true }));
}

/* ---------- bringing in from the other tools ---------- */

async function sibling(path) { try { return await import(path); } catch { return null; } }

async function drawBringIn() {
  const box = $("#bring"); box.replaceChildren(el("h2", { text: "Bring in" }));
  const add = (...n) => box.append(...n.filter(Boolean));
  if (type === "character") {
    const MM = await sibling("../alien-marine/model.js");
    if (!MM) return add(el("p", { class: "small", text: "Marine Builder isn't beside this page, so there's no Marine to bring in." }));
    let P = MM.EMPTY; try { const raw = read(OTHER.marineData); if (raw) P = MM.readPack(raw); } catch { /* no pack: specialties show as their own names */ }
    const squads = (read(OTHER.squads) || []).map(MM.readSquad).filter(Boolean).filter(q => q.marines.length);
    if (!squads.length) return add(el("p", { class: "small", text: "No Marines in this browser yet. Build a squad in Marine Builder and it shows up here." }));
    const sel = el("select", { "aria-label": "Marine" }, squads.map(q => el("optgroup", { label: q.name }, q.marines.map(m => el("option", { value: `${q.id}|${m.id}`, text: m.name || "Unnamed Marine" })))));
    add(el("label", { class: "field" }, el("span", { text: "A Marine from Marine Builder" }), sel),
      el("button", { class: "btn", type: "button", text: "New sheet from this Marine", onclick: () => {
        const [qid, mid] = sel.value.split("|"), q = squads.find(x => x.id === qid), m = q && q.marines.find(x => x.id === mid);
        if (!m) return status("That Marine is no longer there.");
        addSheet(M.fromMarine(m, MM.sheet(P, q, m), q), `${m.name || "The Marine"} is on a new sheet.`);
      } }),
      el("p", { class: "note", text: "Copies the Marine with field events, talent and kit applied. Gear comes across without sizes: set them to count what the Marine carries." }));
    return;
  }
  if (type === "colony") {
    const SM = await sibling("../alien-worlds/model.js"), CM = await sibling("../alien-colony/model.js");
    if (SM) {
      let T = {}; try { const raw = read(OTHER.surveyData); if (raw) T = SM.readPack(raw).tables; } catch { /* no pack: names only */ }
      const seen = new Set();
      const list = [read(OTHER.surveyCurrent), ...(read(OTHER.surveySaved) || [])].map(x => SM.readSurvey(x)).filter(Boolean).filter(x => !seen.has(x.id) && seen.add(x.id));
      if (list.length) {
        const sel = el("select", { "aria-label": "Survey" }, list.map(x => el("option", { value: x.id, text: `${x.name || "Unnamed system"}${x.world ? " · " + x.world : ""}${x.saved ? "" : " (current)"}` })));
        add(el("label", { class: "field" }, el("span", { text: "A world from Survey" }), sel),
          el("button", { class: "btn", type: "button", text: "New sheet from this survey", onclick: () => {
            const sv = list.find(x => x.id === sel.value); if (!sv) return;
            const run = SM.runSurvey(T, structuredClone(sv));
            addSheet(M.fromSurvey(sv, run, SM.describeStep), `${sv.world || sv.name || "The survey"} is on a new colony sheet.`);
          } }),
          Object.keys(T).length ? null : el("p", { class: "note", text: "Survey has no data file loaded here, so only the names come across." }));
      } else add(el("p", { class: "small", text: "No survey in this browser. Roll a world in Survey and it shows up here." }));
    } else add(el("p", { class: "small", text: "Survey isn't beside this page." }));
    if (CM) {
      let CP = null; try { const raw = read(OTHER.colonyData); if (raw) CP = CM.readPack(raw); } catch { /* no pack: no level name */ }
      const cols = (read(OTHER.colonies) || []).map(x => CM.readColony(x)).filter(Boolean);
      if (cols.length) {
        const sel = el("select", { "aria-label": "Colony" }, cols.map(c => el("option", { value: c.id, text: `${c.name || "Unnamed colony"} · Cycle ${c.cycle}` })));
        add(el("label", { class: "field" }, el("span", { text: "A colony from Colony Cycle" }), sel),
          el("button", { class: "btn", type: "button", text: "New sheet from this colony", onclick: () => {
            const c = cols.find(x => x.id === sel.value); if (!c) return;
            const level = CP ? CM.levelOf(CP, c.attrs).name : "";
            addSheet(M.fromColonyCycle(c, CM.ROLES, level), `${c.name || "The colony"} is on a new sheet.`);
          } }));
      } else add(el("p", { class: "small", text: "No colony in Colony Cycle in this browser." }));
    }
    return;
  }
  add(el("p", { class: "small", text: type === "ship" ? "Nothing to bring in for ships yet: fill in the stat line from your book." : type === "creature" ? "Nothing to bring in for creatures: fill in the stat block from your book." : "NPCs are filled in by hand." }));
}

/* Suggestions for names: this page's data file first, then Marine Builder's if it's loaded in this browser. */
async function fillLists() {
  const mk = (id, items) => { let d = document.getElementById(id); if (!d) { d = el("datalist", { id }); document.body.append(d); } d.replaceChildren(...[...new Set(items)].filter(Boolean).slice(0, 1500).map(x => el("option", { value: x }))); };
  const kind = k => (DATA ? DATA.gear.filter(g => g.kind === k).map(g => g.n) : []);
  mk("dl-careers", DATA ? DATA.careers.map(c => c.n) : []);
  mk("dl-weapons", kind("weapon")); mk("dl-armour", kind("armour"));
  let talents = DATA ? DATA.talents.map(t => t.n) : [], gear = DATA ? DATA.gear.map(g => g.n) : [];
  const raw = read(OTHER.marineData);
  if (raw) {
    const MM = await sibling("../alien-marine/model.js");
    try { const P = MM.readPack(raw); talents = [...talents, ...Object.keys(P.talents)]; gear = [...gear, ...Object.values(P.gear).flat().filter(x => typeof x === "string")]; } catch { /* unreadable: no suggestions */ }
  }
  mk("dl-talents", talents); mk("dl-gear", gear);
}

/* ---------- the data file ---------- */
function drawData() {
  const box = $("#data");
  const summary = DATA
    ? `${DATA.name}: ${DATA.careers.length} careers, ${DATA.talents.length} talents, ${DATA.gear.length} pieces of gear. Kept in this browser only.`
    : DATA_ERROR ? `The data file stored here couldn't be read: ${DATA_ERROR}` : "No data file loaded. Every sheet works without one; careers, talents and gear are typed in.";
  box.replaceChildren(...[el("h2", { text: "Data file" }), el("p", { class: "small", text: summary }),
    DATA && DATA.warnings.length ? el("details", { class: "small" }, el("summary", { text: `${DATA.warnings.length} things to check` }), el("ul", {}, DATA.warnings.slice(0, 30).map(w => el("li", { text: w })))) : null,
    el("div", { class: "row actions" },
      el("button", { class: "btn", type: "button", text: DATA ? "Replace" : "Load a data file", onclick: () => readFile(x => {
        const next = M.readData(x);
        try { localStorage.setItem(DATAKEY, JSON.stringify(x)); } catch { throw Error("This browser couldn't store it."); }
        DATA = next; DATA_ERROR = ""; render(); fillLists(); status("Data file loaded in this browser. Nothing was uploaded.");
      }) }),
      DATA || DATA_ERROR ? el("button", { class: "btn quiet", type: "button", text: "Remove", onclick: () => { try { localStorage.removeItem(DATAKEY); } catch { /* storage blocked */ } DATA = null; DATA_ERROR = ""; render(); fillLists(); status("Data file removed from this browser."); } }) : null),
    el("p", { class: "note" }, "Careers, talents and gear from your own core rulebook, in a JSON file you keep yourself. With one, the career shows its key attribute, skills, talents and gear, and picking a talent, weapon, armour or item fills in its row. ",
      el("a", { href: "./alien-sheets-data-template.json", download: "alien-sheets-data-template.json", text: "Download the blank template" }), ".")].filter(Boolean));
}

/* ---------- render ---------- */
function render() {
  const s = current(); type = s.type; derivers.length = 0;
  $("#types").replaceChildren(...Object.entries(M.TYPES).map(([t, name]) => el("button", { class: "tab", type: "button", role: "tab", "aria-selected": String(t === type), text: name, onclick: () => switchType(t) })));
  updateLibrary();
  const grid = el("div", { class: "sheet-grid" }), ed = $("#editor");
  ed.dataset.sheetType = type;
  ed.replaceChildren(el("div", { class: "sheet-title" }, el("div", {}, el("div", { class: "eyebrow", text: `ALIEN · ${M.TYPES[type] === "NPCs" ? "Cast of characters" : M.TYPES[type]} sheet` }), el("h2", { id: "sheet-heading", text: title(s) }))), grid);
  ({ character: characterSheet, npc: npcSheet, ship: shipSheet, colony: colonySheet, creature: creatureSheet })[type](grid);
  updateDerived(); drawBringIn(); drawData();
  requestAnimationFrame(() => document.querySelectorAll("#editor textarea").forEach(grow));
}

/* ---------- files ---------- */
function download(name, x) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: "application/json" })), a = el("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const backup = list => ({ format: M.FORMAT, saved: new Date().toISOString(), sheets: list });
const slug = s => title(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sheet";
function readFile(callback) {
  const input = $("#file"); input.value = "";
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    if (file.size > 5 * 1024 * 1024) return status("Choose a JSON file smaller than 5 MB.");
    try { callback(JSON.parse(await file.text())); } catch (e) { status(e.message || "Couldn't read that file."); }
  };
  input.click();
}
$("#new").onclick = () => addSheet(M.newSheet(type), "A new sheet.");
$("#duplicate").onclick = () => { const s = structuredClone(current()); s.id = M.uid(); s.values.name = title(current()) + " (copy)"; addSheet(s, "Copied."); };
$("#library").onchange = e => { active = e.target.value; persist(); render(); };
$("#export").onclick = () => download(`alien-${current().type}-${slug(current())}.json`, backup([current()]));
$("#backup").onclick = () => download("alien-sheets-backup.json", backup(sheets));
$("#restore").onclick = () => readFile(x => {
  const imported = M.validateArchive(x);
  if (sheets.length + imported.length > M.LIMITS.sheets) throw Error(`At most ${M.LIMITS.sheets} sheets in this browser.`);
  sheets.push(...imported); active = imported[0].id; type = imported[0].type; persist(); render();
  status(`Imported ${imported.length} sheet${imported.length === 1 ? "" : "s"}. The ones already here are kept.`);
});
$("#delete").onclick = () => $("#confirm").showModal();
$("#confirm").addEventListener("close", () => {
  if ($("#confirm").returnValue !== "delete") return;
  sheets = sheets.filter(s => s.id !== active);
  let next = sheets.find(s => s.type === type);
  if (!next) { next = M.newSheet(type); sheets.push(next); }
  active = next.id; persist(); render();
});
$("#print").onclick = () => { document.querySelectorAll("#editor textarea").forEach(grow); window.print(); };

render(); fillLists();
if (startupError) status(startupError); else persist();
