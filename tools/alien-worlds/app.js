/* app.js — the Survey page. Everything it rolls and looks up is in model.js; this file draws it and keeps it. */
import * as M from "./model.js";

const $ = s => document.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  kids.flat().forEach(c => c != null && c !== false && e.append(c));
  return e;
};
/* The transcriptions mark titles with *asterisks*: show those as italics, and never as HTML. */
const inline = text => String(text).split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).filter(Boolean).map(part =>
  /^\*\*.+\*\*$/.test(part) ? h("b", { text: part.slice(2, -2) }) : /^\*.+\*$/.test(part) ? h("i", { text: part.slice(1, -1) }) : part);
const paras = text => String(text).split(/\n+/).filter(Boolean).map(t => h("p", {}, inline(t)));
const NS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const KEY = { data: "alien-worlds-data", current: "alien-worlds-current", saved: "alien-worlds-saved", tab: "alien-worlds-tab", place: "alien-worlds-place" };

/* ---------- the pack ---------- */
let RAW = store.get(KEY.data, null), PACK = null, PACK_ERROR = "";
if (RAW) { try { PACK = M.readPack(RAW); } catch (e) { PACK_ERROR = e.message; } }
const T = PACK ? PACK.tables : {};
const GAZ = PACK ? PACK.gazetteer : [];

/* ---------- the current survey ---------- */
let SV = M.readSurvey(store.get(KEY.current, null)) || M.blankSurvey();
let RUN = null;
const persist = () => store.set(KEY.current, SV);

function status(sel, text) { const el = $(sel); if (!el) return; el.textContent = text; clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ""; }, 4000); }
function download(name, text, type = "application/json") {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function readFile(fn) {
  const i = h("input", { type: "file", accept: ".json,application/json" });
  i.addEventListener("change", () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => fn(String(r.result)); r.readAsText(f); });
  i.click();
}
async function copy(text, sel) {
  try { await navigator.clipboard.writeText(text); status(sel, "Copied."); }
  catch { download("survey.md", text, "text/markdown"); status(sel, "This browser wouldn't copy, so it was downloaded instead."); }
}

/* ---------- survey view ---------- */

function rerun() { RUN = M.runSurvey(T, SV); persist(); drawSurvey(); }

function stepLine(part, label, s) {
  const d = M.describeStep(s);
  const val = h("div", { class: "val" },
    s.name ? h("b", { text: d.result }) : h("span", { class: "lookup", text: d.result }),
    h("span", { class: "roll" }, s.picked ? "picked" : `${s.dice} ${s.raw}`, !s.picked && s.dm ? h("span", { class: "dm", text: ` ${s.dm > 0 ? "+" : "−"}${Math.abs(s.dm)} → ${s.value}` }) : null),
    s.table !== s.asked ? h("span", { class: "chip", text: `via ${s.label}` }) : null,
    d.desc ? h("span", { class: "d", text: d.desc }) : null);
  const ctl = h("div", { class: "ctl" });
  const table = T[s.table];
  if (table) {
    const sel = h("select", { "aria-label": `Pick ${label}`, onchange: e => { M.pick(SV.state[part], s.key, e.target.value === "" ? null : e.target.value); rerun(); } },
      h("option", { value: "", text: "Rolled" }),
      table.rows.map((r, i) => h("option", { value: String(i), text: `${r.lo === r.hi ? r.lo : r.lo + "–" + r.hi} ${r.n || "(blank)"}` })));
    sel.value = s.picked ? String(s.index) : "";
    ctl.append(sel);
  }
  ctl.append(h("button", { class: "mini", type: "button", text: "Reroll", "aria-label": `Reroll ${label}`, onclick: () => { M.reroll(SV.state[part], s.key); rerun(); } }));
  return h("div", { class: "line" }, h("div", { class: "tag", text: label }), val, ctl);
}

function countBox(key, c) {
  return h("div", { class: "count" },
    h("div", {}, h("b", { text: String(c.value) }), h("span", { text: c.label }), h("span", { text: `${c.dice}${c.dm ? (c.dm > 0 ? " +" : " −") + Math.abs(c.dm) : ""} · ${c.raw}` })),
    h("button", { class: "mini", type: "button", text: "↻", title: `Reroll ${c.label.toLowerCase()}`, "aria-label": `Reroll ${c.label.toLowerCase()}`, onclick: () => { M.reroll(SV.state.system, key); rerun(); } }));
}

function chart(run) {
  const bodies = run.bodies;
  const W = 960, H = 150, x0 = 90, step = Math.min(110, (W - x0 - 40) / Math.max(1, bodies.length));
  const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": `The system out from its star: ${bodies.map(b => b.kind === "main" ? "the main world" : b.kind).join(", ")}.` });
  sv("circle", { cx: 0, cy: H / 2, r: 70, class: "glow" }, svg);
  sv("circle", { cx: 0, cy: H / 2, r: 46, class: "star" }, svg);
  const star = run.system.star;
  const t = sv("text", { x: 52, y: 20 }, svg); t.textContent = star.name || `Star · ${star.value}`;
  bodies.forEach((b, i) => {
    const x = x0 + step * (i + 0.5), y = H / 2;
    sv("path", { d: `M ${x} 24 Q ${x + 14} ${y} ${x} ${H - 24}`, class: "orbit" }, svg);
    if (b.kind === "belt") sv("path", { d: `M ${x} 30 Q ${x + 12} ${y} ${x} ${H - 30}`, class: "belt" }, svg);
    else {
      const r = b.kind === "gas" ? 17 : b.kind === "ice" ? 7 : b.kind === "main" ? 9 : 7;
      sv("circle", { cx: x + 7, cy: y, r, class: `body ${b.kind}` }, svg);
    }
    const lbl = sv("text", { x: x + 7, y: H - 6, "text-anchor": "middle", class: b.kind === "main" ? "lbl-main" : "" }, svg);
    lbl.textContent = b.kind === "main" ? (SV.world || "Main") : b.roman;
  });
  return svg;
}

function drawSurvey() {
  const root = $("#survey"); root.replaceChildren();
  const run = RUN, sys = run.system;
  const title = SV.name || "Unnamed system";

  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "System chart" }),
    h("h2", { text: title }),
    chart(run),
    h("p", { class: "note", text: "Bodies in order out from the star. The order is this page's sketch — the core generator doesn't place them — so move them as your story needs." })));

  const kinds = { gas: "Gas giant", belt: "Asteroid belt" };
  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "Star system" }),
    h("div", { class: "readout" }, stepLine("system", "Star", sys.star)),
    h("div", { class: "counts" }, Object.entries(sys.counts).map(([k, c]) => countBox(k, c))),
    sys.giants.length || sys.belts.length ? h("div", { class: "readout" },
      sys.giants.map((s, i) => stepLine("system", `${kinds.gas} ${i + 1}`, s)),
      sys.belts.map((s, i) => stepLine("system", `${kinds.belt} ${i + 1}`, s))) : null));

  const w = run.world.steps, by = Object.fromEntries(w.map(s => [s.asked, s]));
  const nm = s => s.name || `${s.value} (${s.label})`;
  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "Main world" }),
    h("h2", { text: SV.world || "Main world" }),
    h("div", { class: "summary" },
      h("div", {}, h("span", { text: "Classification" }), h("b", { text: by["world.terrain"].table === "world.terrainIce" ? "Ice planet" : "Terrestrial" })),
      h("div", {}, h("span", { text: "Climate" }), h("b", { text: `${nm(by["world.atmosphere"])} · ${nm(by["world.temperature"])}` })),
      h("div", {}, h("span", { text: "Terrain" }), h("b", { text: nm(by["world.terrain"]) }))),
    h("div", { class: "readout" }, w.map(s => stepLine("world", s.label, s)))));

  if (run.colony) {
    const c = run.colony;
    root.append(h("div", { class: "card" },
      h("div", { class: "eyebrow", text: "Colony" }),
      h("h2", { text: SV.world ? `Colony on ${SV.world}` : "Colony" }),
      h("div", { class: "readout" },
        stepLine("colony", "Size", c.size),
        stepLine("colony", "Mission", c.mission),
        c.orbital.steps.map((s, i) => stepLine("colony", `Orbital ${i + 1}`, s)),
        c.factions.steps.map((s, i) => stepLine("colony", `Faction ${i + 1}`, s)),
        stepLine("colony", "Allegiance", c.allegiance),
        c.hooks.map((s, i) => stepLine("colony", c.hooks.length > 1 ? `Hook ${i + 1}` : "Scenario hook", s))),
      h("div", { class: "row noprint", style: "margin-top:8px" },
        h("span", { class: "small muted", text: `Orbital components: ${c.orbital.expr === "0" ? "none unless the colony size row says so" : c.orbital.expr}. Factions: ${c.factions.expr}.` }),
        h("button", { class: "mini", type: "button", text: "Reroll how many factions", onclick: () => { M.reroll(SV.state.colony, "n:colony.faction"); rerun(); } }),
        h("button", { class: "mini", type: "button", text: "Reroll how many orbitals", onclick: () => { M.reroll(SV.state.colony, "n:colony.orbital"); rerun(); } }))));
  }
  if (SV.notes) root.append(h("div", { class: "card prose" }, h("div", { class: "eyebrow", text: "Notes" }), paras(SV.notes)));
}

function bindSurveyForm() {
  const f = { name: $("#sv-name"), world: $("#sv-world"), colony: $("#sv-colony"), hooks: $("#sv-hooks"), notes: $("#sv-notes") };
  const fill = () => { f.name.value = SV.name; f.world.value = SV.world; f.colony.checked = SV.colony; f.hooks.value = SV.hooks; f.notes.value = SV.notes; };
  fill();
  f.name.addEventListener("input", () => { SV.name = f.name.value.slice(0, 120); persist(); drawSurvey(); });
  f.world.addEventListener("input", () => { SV.world = f.world.value.slice(0, 120); persist(); drawSurvey(); });
  f.colony.addEventListener("change", () => { SV.colony = f.colony.checked; rerun(); });
  f.hooks.addEventListener("change", () => { SV.hooks = Math.max(0, Math.min(6, parseInt(f.hooks.value, 10) || 0)); f.hooks.value = SV.hooks; rerun(); });
  f.notes.addEventListener("input", () => { SV.notes = f.notes.value.slice(0, 8000); persist(); drawSurvey(); });
  $("#sv-designate").addEventListener("click", () => { SV.name = M.designation(); f.name.value = SV.name; persist(); drawSurvey(); });
  $("#sv-new").addEventListener("click", () => {
    const keep = { colony: SV.colony, hooks: SV.hooks };
    SV = Object.assign(M.blankSurvey(), keep); fill(); rerun(); status("#sv-status", "New survey rolled.");
  });
  $("#sv-save").addEventListener("click", () => {
    const list = store.get(KEY.saved, []).filter(x => x && x.id !== SV.id);
    SV.saved = new Date().toISOString();
    list.unshift(JSON.parse(JSON.stringify(SV)));
    if (!store.set(KEY.saved, list.slice(0, M.LIMITS.saves))) { status("#sv-status", "This browser couldn't store it."); return; }
    persist(); drawSaved(); status("#sv-status", `Saved ${SV.name || "the survey"}.`);
  });
  $("#sv-md").addEventListener("click", () => copy(M.toMarkdown(SV, RUN), "#sv-status"));
  $("#sv-print").addEventListener("click", () => window.print());
  return fill;
}

/* ---------- gazetteer ---------- */

let PLACE = store.get(KEY.place, "");
function drawGazetteer() {
  const terrs = [...new Set(GAZ.map(p => p.territory).filter(Boolean))];
  const sel = $("#gz-terr");
  if (!sel.options.length) sel.append(h("option", { value: "", text: "All territories" }), terrs.map(t => h("option", { value: t, text: t })));
  const q = $("#gz-q").value.trim().toLowerCase(), terr = sel.value;
  const order = terrs.reduce((o, t, i) => (o[t] = i, o), {});
  const hits = GAZ.filter(p => (!terr || p.territory === terr) && (!q || [p.name, p.system, p.sector, p.territory, ...Object.values(p.stats)].join(" ").toLowerCase().includes(q)))
    .map((p, i) => [p, i]).sort((a, b) => (order[a[0].territory] ?? 99) - (order[b[0].territory] ?? 99) || a[1] - b[1]).map(x => x[0]);
  $("#gz-count").textContent = GAZ.length ? `${hits.length} of ${GAZ.length} places.` : "";
  const list = $("#gz-list"); list.replaceChildren();
  let last = "";
  for (const p of hits) {
    if (p.territory !== last) { list.append(h("li", { class: "terr", text: p.territory || "Elsewhere" })); last = p.territory; }
    list.append(h("li", {}, h("button", { type: "button", "aria-current": p.id === PLACE ? "true" : "false", onclick: () => { PLACE = p.id; store.set(KEY.place, PLACE); drawGazetteer(); } },
      p.name, h("small", { text: [p.system, p.sector].filter(Boolean).join(" · ") || p.stats.classification || "" }))));
  }
  const detail = $("#gz-detail"); detail.replaceChildren();
  if (!GAZ.length) {
    detail.append(h("div", { class: "card" }, h("h2", { text: "No gazetteer loaded" }),
      h("p", { class: "small", text: "The gazetteer comes from your data file's gazetteer list: the charted systems and their stat blocks, transcribed from your own books. The page carries none of them." }),
      h("button", { class: "btn", type: "button", text: "Go to the Data tab", onclick: () => show("data") })));
    return;
  }
  const p = GAZ.find(x => x.id === PLACE) || hits[0] || GAZ[0];
  if (!p) return;
  const keys = M.PLACE_STATS.filter(k => p.stats[k]);
  detail.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: [p.territory, p.sector, p.system].filter(Boolean).join(" · ") }),
    h("h2", { text: p.name }),
    h("div", { class: "prose" }, paras(p.text)),
    keys.length ? h("table", { class: "stats" }, h("tbody", {}, keys.map(k => h("tr", {}, h("th", { scope: "row", text: M.PLACE_STAT_LABELS[k] }), h("td", { text: p.stats[k] }))))) : null,
    p.rumour ? h("details", { class: "rumour" }, h("summary", { text: "Rumour control — for the Game Mother" }), h("div", { class: "prose" }, paras(p.rumour))) : null,
    p.source ? h("p", { class: "note", text: `Source: ${p.source}` }) : null,
    h("div", { class: "row noprint", style: "margin-top:10px" },
      h("button", { class: "btn quiet", type: "button", text: "Copy as Markdown", onclick: () => copy(M.placeMarkdown(p), "#gz-status") }),
      h("button", { class: "btn quiet", type: "button", text: "Survey a system like it", title: "Start a new survey named after this place", onclick: () => {
        SV = Object.assign(M.blankSurvey(), { colony: SV.colony, hooks: SV.hooks, name: p.system || p.name, world: p.system ? p.name : "", notes: `Modelled on ${p.name} (${p.source}).` });
        fillForm(); rerun(); show("survey");
      } })),
    h("p", { class: "status", id: "gz-status", role: "status" })));
}

/* ---------- saved ---------- */

function drawSaved() {
  const list = store.get(KEY.saved, []).map(M.readSurvey).filter(Boolean);
  $("#saved-count").textContent = list.length ? `${list.length} saved.` : "Nothing saved yet.";
  const root = $("#saved"); root.replaceChildren();
  for (const x of list) {
    const run = M.runSurvey(T, JSON.parse(JSON.stringify(x)));
    const world = run.world.steps.map(s => s.name || "").filter(Boolean).slice(0, 3).join(" · ");
    root.append(h("div", { class: "entry" },
      h("h3", { text: x.name || "Unnamed system" }),
      h("div", { class: "small muted", text: [x.world, world, x.saved ? `saved ${x.saved.slice(0, 10)}` : ""].filter(Boolean).join(" — ") }),
      h("div", { class: "row", style: "margin-top:8px" },
        h("button", { class: "mini", type: "button", text: "Open", onclick: () => { SV = x; fillForm(); rerun(); show("survey"); } }),
        h("button", { class: "mini", type: "button", text: "Copy as Markdown", onclick: () => copy(M.toMarkdown(x, run), "#saved-status") }),
        h("button", { class: "mini", type: "button", text: "Delete", onclick: e => {
          if (e.target.dataset.armed !== "1") { e.target.dataset.armed = "1"; e.target.textContent = "Delete — sure?"; return; }
          store.set(KEY.saved, store.get(KEY.saved, []).filter(y => y && y.id !== x.id)); drawSaved();
        } }))));
  }
}

function bindSaved() {
  $("#saved-export").addEventListener("click", () => download(`alien-survey-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ format: M.BACKUP_FORMAT, saved: new Date().toISOString(), surveys: store.get(KEY.saved, []), current: SV }, null, 1)));
  $("#saved-import").addEventListener("click", () => readFile(text => {
    try {
      const x = JSON.parse(text);
      if (x.format !== M.BACKUP_FORMAT) throw 0;
      const have = store.get(KEY.saved, []), ids = new Set(have.map(y => y && y.id));
      const incoming = (x.surveys || []).map(M.readSurvey).filter(y => y && !ids.has(y.id));
      store.set(KEY.saved, [...have, ...incoming].slice(0, M.LIMITS.saves));
      drawSaved(); status("#saved-status", `${incoming.length} survey${incoming.length === 1 ? "" : "s"} restored.`);
    } catch { status("#saved-status", "That isn't a Survey backup."); }
  }));
}

/* ---------- data ---------- */

function drawData() {
  const side = $("#data-side"), main = $("#data-main");
  side.replaceChildren(); main.replaceChildren();
  const st = h("p", { class: "status", role: "status" });
  const load = () => readFile(text => {
    try { const x = JSON.parse(text); M.readPack(x); if (!store.set(KEY.data, x)) throw new Error("This browser couldn't store it."); location.reload(); }
    catch (e) { st.textContent = e && e.message ? e.message : "That file couldn't be read."; }
  });
  const card = h("div", { class: "card stack" }, h("h2", { text: "Your data file" }));
  if (PACK) {
    const n = Object.keys(T).length;
    card.append(h("p", { class: "small" }, h("b", { text: PACK.name }), ` — ${n} of ${Object.keys(M.META).length} tables filled, ${GAZ.length} places in the gazetteer.`));
    card.append(h("div", { class: "row" },
      h("button", { class: "btn", type: "button", text: "Replace it", onclick: load }),
      h("button", { class: "btn quiet", type: "button", text: "Remove it", onclick: e => {
        if (e.target.dataset.armed !== "1") { e.target.dataset.armed = "1"; e.target.textContent = "Remove — sure?"; return; }
        store.del(KEY.data); location.reload();
      } })));
  } else {
    card.append(h("p", { class: "small", text: PACK_ERROR ? `The stored file couldn't be read: ${PACK_ERROR}` : "None loaded. Every generator still runs, showing the modified roll and where to look it up." }));
    card.append(h("button", { class: "btn primary", type: "button", text: "Load a data file", onclick: load }));
  }
  card.append(st);
  side.append(card, h("div", { class: "card stack" }, h("h2", { text: "Start one" }),
    h("p", { class: "small", text: "The blank template has every table's id, dice and one row per result, and no words. Fill it in from your own books, a table at a time — a blank table is ignored." }),
    h("a", { class: "btn", href: "./alien-worlds-template.json", download: "alien-worlds-template.json", text: "Download the blank template" })));

  if (PACK && PACK.warnings.length) main.append(h("div", { class: "warn" }, h("b", { text: "The file loaded, with these notes:" }), h("ul", {}, PACK.warnings.slice(0, 40).map(w => h("li", { text: w })))));

  const rows = Object.entries(M.META).map(([id, m]) => {
    const t = T[id];
    const filled = t ? t.rows.filter(r => r.n).length : 0;
    return h("tr", {},
      h("td", {}, h("b", { text: m.label }), h("br"), h("code", { text: id })),
      h("td", { text: t ? t.dice : m.dice }),
      h("td", { class: t ? "ok" : "miss", text: t ? `${filled} of ${t.rows.length} rows` : "not supplied" }),
      h("td", { class: "small" }, m.ref, m.provisional ? h("span", {}, " ", h("span", { class: "chip hot", text: "check dice", title: "The transcriptions don't confirm this table's dice. Set them to match your book." })) : null));
  });
  main.append(h("div", { class: "card" },
    h("h2", { text: "Tables" }),
    h("table", { class: "tablelist" }, h("thead", {}, h("tr", {}, ["Table", "Dice", "Your file", "Look it up"].map(t => h("th", { text: t })))), h("tbody", {}, rows)),
    h("h3", { text: "Base counts the page rolls" }),
    h("p", { class: "small", text: Object.values(M.COUNTS).map(c => `${c.label} ${c.dice}${c.plus ? (c.plus > 0 ? "+" : "") + c.plus : ""}`).join(" · ") + ". The star type's row moves them with a mod on count.gas, count.terrestrial, count.ice or count.belt." })));

  main.append(h("div", { class: "card prose" },
    h("h2", { text: "How the file works" }),
    h("p", { class: "small", text: `A JSON file with format "${M.FORMAT}". Each table has dice and rows; each row has lo and hi (the results it covers), n (the result as your book names it) and, if you like, d (a note shown under it). Rows can also carry machinery the page acts on:` }),
    h("pre", { class: "code", text: `{ "lo": 2, "hi": 3, "n": "…", "mod": { "world.atmosphere": -2 } }\n{ "lo": 2, "hi": 4, "n": "…", "use": { "world.terrain": "world.terrainIce" } }\n{ "lo": 7, "hi": 9, "n": "…", "rolls": { "colony.faction": "D3", "colony.orbital": "1" } }` }),
    h("p", { class: "small", text: "mod adds to later rolls on the named tables (or to a body count). use rolls a different table in place of one — how a frozen world gets ice terrain. rolls sets how many times a colony table is rolled. Modifiers on a D66 table step along its 36 results, so 36 plus one is 41." }),
    h("p", { class: "small", text: "The gazetteer is a list of places, each with name, territory, sector, system, text, rumour, source and stats (location, affiliation, classification, climate, temperature, terrain, colonies, population, resources)." })));
}

/* ---------- tabs ---------- */

const TABS = ["survey", "gazetteer", "saved", "data"];
function show(tab) {
  if (!TABS.includes(tab)) tab = "survey";
  for (const t of TABS) { $(`#tab-${t}`).setAttribute("aria-selected", String(t === tab)); $(`#view-${t}`).hidden = t !== tab; }
  store.set(KEY.tab, tab);
}
TABS.forEach(t => $(`#tab-${t}`).addEventListener("click", () => show(t)));
$("#go-data").addEventListener("click", () => show("data"));
$("#nodata").hidden = !!PACK;
$("#gz-q").addEventListener("input", drawGazetteer);
$("#gz-terr").addEventListener("change", drawGazetteer);

const fillForm = bindSurveyForm();
bindSaved();
rerun();
drawGazetteer();
drawSaved();
drawData();
show(store.get(KEY.tab, "survey"));
