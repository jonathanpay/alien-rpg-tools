/* app.js — the Mission Briefing page. The rules are in model.js; this file draws the briefing and keeps it. */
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
    else if (k === "checked") e.checked = !!v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  kids.flat().forEach(c => c != null && c !== false && e.append(c));
  return e;
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const KEY = { data: "alien-mission-data", briefings: "alien-mission-briefings", current: "alien-mission-current", tab: "alien-mission-tab" };
/* Survey's storage, read to set a briefing on a surveyed world. Same site, same browser. */
const SURVEY = { data: "alien-worlds-data", saved: "alien-worlds-saved", current: "alien-worlds-current" };

/* ---------- the pack ---------- */
let RAW = store.get(KEY.data, null), P = M.EMPTY, PACK_ERROR = "";
if (RAW) { try { P = M.readPack(RAW); } catch (e) { PACK_ERROR = e.message; } }
const HAVE = P !== M.EMPTY;

/* ---------- briefings ---------- */
let BRIEFINGS = store.get(KEY.briefings, []).map(M.readBriefing).filter(Boolean);
let B = BRIEFINGS.find(b => b.id === store.get(KEY.current, "")) || BRIEFINGS[0] || null;
if (!B) { B = M.blankBriefing(); BRIEFINGS.push(B); }
let RUN = null;
const persist = () => {
  B.saved = new Date().toISOString();
  if (!BRIEFINGS.includes(B)) BRIEFINGS.unshift(B);
  store.set(KEY.briefings, BRIEFINGS.slice(0, M.LIMITS.briefings));
  store.set(KEY.current, B.id);
};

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
  catch { download("briefing.md", text, "text/markdown"); status(sel, "This browser wouldn't copy, so it was downloaded instead."); }
}
const armed = (label, fn) => h("button", { class: "mini", type: "button", text: label, onclick: e => {
  if (e.target.dataset.armed !== "1") { e.target.dataset.armed = "1"; e.target.textContent = `${label} — sure?`; return; }
  fn();
} });

function redraw() { RUN = M.runBriefing(P, B); persist(); drawSide(); drawBriefing(); drawDebrief(); }

/* ---------- side panel: which briefing ---------- */

function newBriefing() {
  const prev = B;
  B = M.blankBriefing();
  /* The squad carries over from one mission to the next; who's spending XP doesn't. */
  B.roster = prev.roster.map(m => ({ ...m, xp: false }));
  BRIEFINGS.unshift(B);
  redraw(); show("briefing");
}

function drawSide() {
  const side = $("#side"); side.replaceChildren();
  const sel = h("select", { "aria-label": "Briefing", onchange: e => { B = BRIEFINGS.find(b => b.id === e.target.value) || B; redraw(); } },
    BRIEFINGS.map(b => h("option", { value: b.id, text: `${b.name || "Unnamed operation"}${b.site ? " · " + b.site.name : ""}` })));
  sel.value = B.id;
  side.append(h("div", { class: "card stack" },
    h("h2", { text: "Briefings" }),
    h("label", { class: "field" }, h("span", { text: "Open" }), sel),
    h("div", { class: "row" },
      h("button", { class: "btn primary", type: "button", text: "New briefing", onclick: newBriefing }),
      h("button", { class: "btn", type: "button", text: "Roll it all again", onclick: () => { M.rerollAll(B); redraw(); status("#side-status", "Rolled again. The site, the squad and the notes stay."); } })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Copy as Markdown", onclick: () => copy(M.toMarkdown(P, B, RUN), "#side-status") }),
      h("button", { class: "btn quiet", type: "button", text: "Print", onclick: () => window.print() })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Export a backup", onclick: () => download(`alien-briefings-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ format: M.BACKUP_FORMAT, saved: new Date().toISOString(), briefings: BRIEFINGS }, null, 1)) }),
      h("button", { class: "btn quiet", type: "button", text: "Restore a backup", onclick: () => readFile(text => {
        try {
          const x = JSON.parse(text);
          if (x.format !== M.BACKUP_FORMAT) throw 0;
          const ids = new Set(BRIEFINGS.map(b => b.id));
          const incoming = (x.briefings || []).map(M.readBriefing).filter(b => b && !ids.has(b.id));
          BRIEFINGS.push(...incoming); redraw(); status("#side-status", `${incoming.length} briefing${incoming.length === 1 ? "" : "s"} restored.`);
        } catch { status("#side-status", "That isn't a Mission Briefing backup."); }
      }) })),
    armed("Delete this briefing", () => { BRIEFINGS = BRIEFINGS.filter(b => b !== B); B = BRIEFINGS[0] || M.blankBriefing(); redraw(); }),
    h("p", { class: "status", id: "side-status", role: "status" }),
    h("p", { class: "note", text: "Everything saves in this browser as you go. Export a backup to keep it safe or move it to another device." })));
}

/* ---------- one rolled line ---------- */

function readout(l, rerollLabel = "Reroll") {
  const ctl = h("div", { class: "ctl noprint" });
  if (l.rows) {
    const sel = h("select", { "aria-label": `Pick the ${l.label.toLowerCase()}`, onchange: e => { M.setPick(B, l.key, e.target.value === "" ? null : parseInt(e.target.value, 10)); redraw(); } },
      h("option", { value: "", text: "As rolled" }),
      l.rows.map((r, i) => {
        /* Rows that share a name (the job's sixteen rows have four) are told apart by what else they carry. */
        const twin = l.rows.some((o, j) => j !== i && o.n === r.n);
        const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
        const more = twin ? [r.d && r.d.replace(/[.]$/, ""), r.pay && `UA$${r.pay}k`,
          r.complications != null && plural(r.complications, "complication"), r.rewards != null && plural(r.rewards, "reward")].filter(Boolean) : [];
        return h("option", { value: String(i), text: `${r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`} ${r.n}${more.length ? " — " + more.join(" · ") : ""}` });
      }));
    sel.value = l.picked == null ? "" : String(l.picked);
    ctl.append(sel);
  }
  ctl.append(h("button", { class: "mini", type: "button", text: rerollLabel, "aria-label": `${rerollLabel} the ${l.label.toLowerCase()}`, onclick: () => { M.reroll(B, l.key); redraw(); } }));
  const val = h("div", { class: "val" });
  if (l.row) {
    val.append(h("b", { text: l.row.n }), h("span", { class: "roll", text: l.picked != null ? "picked" : `${l.dice} ${l.raw}` }));
    if (l.row.d) val.append(h("span", { class: "d", text: l.row.d }));
    if (l.row.text) val.append(h("details", { class: "writeup" }, h("summary", { text: "Read the write-up" }), h("p", { text: l.row.text })));
  } else {
    val.append(h("span", { class: "lookup", text: `${l.dice} ${l.raw}` }), h("span", { class: "d", text: `Look it up: ${l.ref}.` }));
  }
  return h("div", { class: "line" }, h("div", { class: "tag", text: l.label }), val, ctl);
}

/* ---------- briefing ---------- */

async function surveys() {
  let SM;
  try { SM = await import("../alien-worlds/model.js"); } catch { return { error: "Survey isn't beside this page, so there's no surveyed world to pick." }; }
  let ST = {};
  try { const raw = store.get(SURVEY.data, null); if (raw) ST = SM.readPack(raw).tables; } catch {}
  const list = [store.get(SURVEY.current, null), ...store.get(SURVEY.saved, [])].map(SM.readSurvey).filter(Boolean);
  const seen = new Set();
  return { SM, ST, list: list.filter(s => !seen.has(s.id) && seen.add(s.id)) };
}

async function pickSite() {
  const box = $("#site-pick"); box.replaceChildren();
  const got = await surveys();
  if (got.error) { box.append(h("p", { class: "small", text: got.error })); return; }
  if (!got.list.length) { box.append(h("p", { class: "small", text: "No survey in this browser. Roll a world in Survey, then come back." })); return; }
  const sel = h("select", { "aria-label": "Survey" }, got.list.map(s => h("option", { value: s.id, text: `${s.name || "Unnamed system"}${s.world ? " · " + s.world : ""}${s.saved ? "" : " (current)"}` })));
  box.append(h("div", { class: "row" },
    h("label", { class: "field" }, h("span", { text: "Survey" }), sel),
    h("button", { class: "btn", type: "button", text: "Use this world", onclick: () => {
      const sv = got.list.find(s => s.id === sel.value);
      const run = got.SM.runSurvey(got.ST, JSON.parse(JSON.stringify(sv)));
      B.site = M.siteFromSurvey(sv, run, got.SM.describeStep);
      redraw(); status("#brief-status", `The site is ${B.site.name}.`);
    } })),
    Object.keys(got.ST).length ? null : h("p", { class: "note", text: "Survey has no data file loaded here, so only the world's name comes across." }));
}

function drawBriefing() {
  const root = $("#briefing"); root.replaceChildren();
  const name = h("input", { type: "text", value: B.name, "aria-label": "Operation name", onchange: e => { B.name = e.target.value.slice(0, 200); redraw(); } });
  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "USCMC · Mission briefing" }),
    h("div", { class: "row title-row" },
      h("h2", { class: "print-only", text: B.name }),
      h("label", { class: "field noprint" }, h("span", { text: "Operation" }), name),
      h("button", { class: "mini noprint", type: "button", text: "Another name", onclick: () => { B.name = M.operationName(Math.random); redraw(); } }))));

  /* Site */
  const site = h("div", { class: "card" }, h("h2", { text: "Site" }));
  if (B.site) {
    site.append(h("p", {}, h("b", { text: B.site.name })));
    if (B.site.lines.length) site.append(h("table", { class: "stats" }, h("tbody", {}, B.site.lines.map(([k, v]) => h("tr", {}, h("th", { text: k }), h("td", { text: v }))))));
  } else site.append(h("p", { class: "small muted", text: "No site yet. Take one from a world rolled in Survey, or name it here." }));
  const typed = h("input", { type: "text", placeholder: "A place you've made up or one from the books", "aria-label": "Site name" });
  site.append(h("div", { class: "row noprint" },
    h("button", { class: "btn", type: "button", text: "From a survey", onclick: pickSite }),
    h("label", { class: "field" }, h("span", { text: "Or name it" }), typed),
    h("button", { class: "btn quiet", type: "button", text: "Set", onclick: () => { const v = typed.value.trim(); if (!v) return; B.site = { name: v.slice(0, 200), from: "", lines: [] }; redraw(); } }),
    B.site ? h("button", { class: "mini", type: "button", text: "Clear the site", onclick: () => { B.site = null; redraw(); } }) : null),
    h("div", { id: "site-pick" }));
  root.append(site);

  /* The mission */
  const lines = h("div", { class: "readout" });
  const job = RUN.lines[0];
  for (const l of RUN.lines) {
    lines.append(readout(l));
    if (l === job && RUN.pay) lines.append(h("div", { class: "line" }, h("div", { class: "tag", text: "Pay" }),
      h("div", { class: "val" }, h("b", { text: `${RUN.pay.total},000 UA$` }), h("span", { class: "roll", text: `${RUN.pay.formula}: ${RUN.pay.dice.length ? `${RUN.pay.base ? RUN.pay.base + " + " : ""}${RUN.pay.dice.join(" + ")}` : RUN.pay.base}` }),
        h("span", { class: "d", text: "In thousands of UA dollars, before the reward." })),
      h("div", { class: "ctl noprint" }, h("button", { class: "mini", type: "button", text: "Reroll", "aria-label": "Reroll the pay", onclick: () => { for (const k of Object.keys(B.raw)) if (k.startsWith("pay.")) delete B.raw[k]; redraw(); } }))));
  }
  if (!RUN.count) lines.append(h("div", { class: "line" }, h("div", { class: "tag", text: "Complications" }), h("div", { class: "val" }, h("span", { class: "muted", text: "None" })), h("div", {})));
  if (!RUN.rewards) lines.append(h("div", { class: "line" }, h("div", { class: "tag", text: "Reward" }), h("div", { class: "val" }, h("span", { class: "muted", text: "None beyond the pay" })), h("div", {})));
  const opts = h("div", { class: "row noprint opts" });
  if (!RUN.countFromJob) {
    const cs = h("select", { "aria-label": "How many complications", onchange: e => { B.complications = parseInt(e.target.value, 10); redraw(); } },
      [0, 1, 2, 3].map(n => h("option", { value: String(n), text: String(n) })));
    cs.value = String(B.complications);
    opts.append(h("label", { class: "field narrow" }, h("span", { text: "Complications" }), cs));
  }
  opts.append(h("label", { class: "check" }, h("input", { type: "checkbox", checked: B.twist, onchange: e => { B.twist = e.target.checked; redraw(); } }), "Add a plot twist"));
  root.append(h("div", { class: "card" },
    h("h2", { text: "The mission" }),
    opts,
    lines,
    RUN.countFromJob ? h("p", { class: "note noprint", text: `The job sets the number of complications (${RUN.count})${RUN.rewardsFromJob ? ` and of reward rolls (${RUN.rewards})` : ""}.` })
      : h("p", { class: "note noprint", text: P.tables["mission.job"] ? "This job row doesn't say how many complications; choose above." : `With no job table in your data file, choose how many complications (the job sets it in the book: ${M.TABLES["mission.job"].ref}).` }),
    h("p", { class: "status", id: "brief-status", role: "status" })));

  root.append(h("div", { class: "card" }, h("h2", { text: "Notes" }),
    h("textarea", { "aria-label": "Notes", rows: "5", value: B.notes, placeholder: "Enemy strength, the drop, the dust-off, what Command isn't saying…", onchange: e => { B.notes = e.target.value.slice(0, 8000); persist(); } })));
}

/* ---------- debrief ---------- */

function drawDebrief() {
  const side = $("#debrief-side"), root = $("#debrief");
  side.replaceChildren(); root.replaceChildren();
  const roster = h("div", { class: "card stack" }, h("h2", { text: "The squad" }));
  if (B.roster.length) {
    roster.append(h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, h("th", { text: "Marine" }), h("th", { text: "Spending XP" }), h("th", {}))),
      h("tbody", {}, B.roster.map(m => h("tr", {},
        h("td", {}, h("input", { type: "text", value: m.name, "aria-label": "Marine's name", onchange: e => { m.name = e.target.value.slice(0, 80); redraw(); } })),
        h("td", {}, h("input", { type: "checkbox", checked: m.xp, "aria-label": `${m.name || "This Marine"} is spending XP`, onchange: e => { m.xp = e.target.checked; redraw(); } })),
        h("td", {}, h("button", { class: "mini", type: "button", text: "Remove", onclick: () => { B.roster = B.roster.filter(x => x !== m); delete B.debrief.raw[`personal.${m.id}`]; redraw(); } })))))));
  } else roster.append(h("p", { class: "small muted", text: "No Marines listed. Add the player characters to roll their downtime one by one." }));
  roster.append(h("div", { class: "row" },
    h("button", { class: "btn", type: "button", text: "Add a Marine", disabled: B.roster.length >= M.LIMITS.roster, onclick: () => { M.addMarine(B); redraw(); } })),
    h("p", { class: "note", text: `Marines not spending XP share one squad event; each one spending XP rolls their own (${M.TABLES["downtime.squad"].ref}). A new briefing keeps the squad.` }));
  side.append(roster);

  const db = RUN.debrief;
  const card = h("div", { class: "card" }, h("h2", { text: "Downtime" }));
  const lines = h("div", { class: "readout" });
  if (db.squad) {
    if (db.squadMembers.length) db.squad.label = "Squad";
    lines.append(readout(db.squad));
    if (db.squadMembers.length) lines.lastChild.querySelector(".val").append(h("span", { class: "d", text: `Taking part: ${db.squadMembers.map(m => m.name || "unnamed").join(", ")}.` }));
  }
  for (const p of db.personal) { p.label = p.member.name || "Unnamed Marine"; lines.append(readout(p)); }
  card.append(lines,
    h("div", { class: "row noprint" }, h("button", { class: "btn quiet", type: "button", text: "Roll downtime again", onclick: () => { M.rerollDebrief(B); redraw(); } })));
  root.append(card);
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
  if (HAVE) {
    card.append(h("p", { class: "small" }, h("b", { text: P.name })));
    card.append(h("div", { class: "row" },
      h("button", { class: "btn", type: "button", text: "Replace it", onclick: load }),
      armed("Remove it", () => { store.del(KEY.data); location.reload(); })));
  } else {
    card.append(h("p", { class: "small", text: PACK_ERROR ? `The stored file couldn't be read: ${PACK_ERROR}` : "None loaded. Every line still rolls, and shows the number and the page to read it on." }));
    card.append(h("button", { class: "btn primary", type: "button", text: "Load a data file", onclick: load }));
  }
  card.append(st);
  side.append(card, h("div", { class: "card stack" }, h("h2", { text: "Start one" }),
    h("p", { class: "small", text: "The blank template has the tables' ids and room for their rows, and no words. Fill it in from your own books." }),
    h("a", { class: "btn", href: "./alien-mission-template.json", download: "alien-mission-template.json", text: "Download the blank template" })));
  if (P.warnings.length) main.append(h("div", { class: "warn" }, h("b", { text: "The file loaded, with these notes:" }), h("ul", {}, P.warnings.slice(0, 40).map(w => h("li", { text: w })))));
  main.append(h("div", { class: "card" }, h("h2", { text: "Tables" }),
    h("table", { class: "tablelist" },
      h("thead", {}, h("tr", {}, h("th", { text: "Table" }), h("th", { text: "Dice" }), h("th", { text: "Rows" }), h("th", { text: "Where to read it" }))),
      h("tbody", {}, Object.entries(M.TABLES).map(([id, t]) => {
        const got = P.tables[id];
        return h("tr", {}, h("td", { text: t.label }), h("td", { text: t.dice }), h("td", { class: got ? "ok" : "miss", text: got ? String(got.rows.length) : "—" }), h("td", { text: got ? got.source : t.ref }));
      })))));
  main.append(h("div", { class: "card prose" },
    h("h2", { text: "How the file works" }),
    h("p", { class: "small", text: `A JSON file with format "${M.FORMAT}", the same idea as Survey's and Colony Cycle's: the page owns the dice, which tables to roll and how many; the file owns the words.` }),
    h("pre", { class: "code", text: `"tables": {\n  "mission.job":  { "dice": "D66", "rows": [ { "lo": 11, "hi": 23, "n": "…", "d": "…", "complications": 1, "pay": "20+D6" } ] },\n  "mission.type": { "dice": "D66", "rows": [ { "lo": 11, "hi": 13, "n": "…", "d": "…", "text": "…" } ] },\n  "downtime.squad": { "dice": "2D6", "rows": [ { "lo": 2, "hi": 2, "n": "…" } ] }\n}` }),
    h("p", { class: "small", text: "Every table is optional. One the file leaves out, or leaves without named rows, rolls anyway and shows the number to look up." })));
}

/* ---------- tabs ---------- */

const TABS = ["briefing", "debrief", "data"];
function show(tab) {
  if (!TABS.includes(tab)) tab = "briefing";
  for (const t of TABS) { $(`#tab-${t}`).setAttribute("aria-selected", String(t === tab)); $(`#view-${t}`).hidden = t !== tab; }
  store.set(KEY.tab, tab);
}
TABS.forEach(t => $(`#tab-${t}`).addEventListener("click", () => show(t)));
$("#go-data").addEventListener("click", () => show("data"));
$("#nodata").hidden = HAVE;

redraw();
drawData();
show(store.get(KEY.tab, "briefing"));
