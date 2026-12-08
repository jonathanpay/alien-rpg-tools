/* app.js — the Colony Cycle page. The rules are in model.js; this file draws the colony and keeps it. */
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
const KEY = { data: "alien-colony-data", colonies: "alien-colony-colonies", current: "alien-colony-current", tab: "alien-colony-tab" };
/* Survey's storage, read to found a colony from a survey. Same site, same browser. */
const SURVEY = { data: "alien-worlds-data", saved: "alien-worlds-saved", current: "alien-worlds-current" };

/* ---------- the pack ---------- */
let RAW = store.get(KEY.data, null), P = M.EMPTY, PACK_ERROR = "";
if (RAW) { try { P = M.readPack(RAW); } catch (e) { PACK_ERROR = e.message; } }
const HAVE = P !== M.EMPTY;

/* ---------- colonies ---------- */
let COLONIES = store.get(KEY.colonies, []).map(M.readColony).filter(Boolean);
let CO = COLONIES.find(c => c.id === store.get(KEY.current, "")) || COLONIES[0] || null;
if (!CO) { CO = M.blankColony(); CO.name = "New colony"; COLONIES.push(CO); }
const persist = () => {
  CO.saved = new Date().toISOString();
  if (!COLONIES.includes(CO)) COLONIES.unshift(CO);
  store.set(KEY.colonies, COLONIES.slice(0, M.LIMITS.colonies));
  store.set(KEY.current, CO.id);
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
  catch { download("colony.md", text, "text/markdown"); status(sel, "This browser wouldn't copy, so it was downloaded instead."); }
}
/* A delete that asks twice, on the button itself. */
const armed = (label, fn) => h("button", { class: "mini", type: "button", text: label, onclick: e => {
  if (e.target.dataset.armed !== "1") { e.target.dataset.armed = "1"; e.target.textContent = `${label} — sure?`; return; }
  fn();
} });
const signed = v => v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "±0";
const changes = mod => Object.entries(mod || {}).filter(([, v]) => v).map(([a, v]) => `${M.ATTR_LABELS[a]} ${signed(v)}`).join(", ");

function redraw() { persist(); drawSide(); drawColony(); drawCycle(); drawInitiatives(); drawLog(); }

/* ---------- side panel: which colony ---------- */

function drawSide() {
  const side = $("#side"); side.replaceChildren();
  const sel = h("select", { "aria-label": "Colony", onchange: e => { CO = COLONIES.find(c => c.id === e.target.value) || CO; redraw(); } },
    COLONIES.map(c => h("option", { value: c.id, text: `${c.name || "Unnamed colony"} · Cycle ${c.cycle}${c.status === "failed" ? " · failed" : ""}` })));
  sel.value = CO.id;
  side.append(h("div", { class: "card stack" },
    h("h2", { text: "Colonies" }),
    h("label", { class: "field" }, h("span", { text: "Open" }), sel),
    h("div", { class: "row" },
      h("button", { class: "btn primary", type: "button", text: "New colony", onclick: () => { CO = M.blankColony(); CO.name = "New colony"; COLONIES.unshift(CO); redraw(); show("colony"); } }),
      h("button", { class: "btn", type: "button", text: "From a survey", onclick: fromSurvey })),
    h("div", { id: "survey-pick" }),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Copy as Markdown", onclick: () => copy(M.toMarkdown(P, CO), "#side-status") }),
      h("button", { class: "btn quiet", type: "button", text: "Print", onclick: () => window.print() })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Export a backup", onclick: () => download(`alien-colonies-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ format: M.BACKUP_FORMAT, saved: new Date().toISOString(), colonies: COLONIES }, null, 1)) }),
      h("button", { class: "btn quiet", type: "button", text: "Restore a backup", onclick: () => readFile(text => {
        try {
          const x = JSON.parse(text);
          if (x.format !== M.BACKUP_FORMAT) throw 0;
          const ids = new Set(COLONIES.map(c => c.id));
          const incoming = (x.colonies || []).map(M.readColony).filter(c => c && !ids.has(c.id));
          COLONIES.push(...incoming); redraw(); status("#side-status", `${incoming.length} colon${incoming.length === 1 ? "y" : "ies"} restored.`);
        } catch { status("#side-status", "That isn't a Colony Cycle backup."); }
      }) })),
    armed("Delete this colony", () => { COLONIES = COLONIES.filter(c => c !== CO); CO = COLONIES[0] || Object.assign(M.blankColony(), { name: "New colony" }); redraw(); }),
    h("p", { class: "status", id: "side-status", role: "status" }),
    h("p", { class: "note", text: "Everything saves in this browser as you go. Export a backup to keep it safe or move it to another device." })));
}

/* Found a colony from a Building Better Worlds survey saved in Survey. */
async function fromSurvey() {
  const box = $("#survey-pick"); box.replaceChildren();
  let SM;
  try { SM = await import("../alien-worlds/model.js"); }
  catch { box.append(h("p", { class: "small", text: "Survey isn't beside this page, so there's nothing to found a colony from." })); return; }
  let ST = {};
  try { const d = store.get(SURVEY.data, null); if (d) ST = SM.readPack(d).tables; } catch {}
  const list = [store.get(SURVEY.current, null), ...store.get(SURVEY.saved, [])].map(SM.readSurvey).filter(s => s && s.rules === "bbw" && s.colony);
  const seen = new Set(), surveys = list.filter(s => !seen.has(s.id) && seen.add(s.id));
  if (!surveys.length) { box.append(h("p", { class: "small", text: "No Building Better Worlds survey with a colony in this browser. Roll one in Survey with the Building Better Worlds rules, then come back." })); return; }
  const sel = h("select", { "aria-label": "Survey" }, surveys.map(s => h("option", { value: s.id, text: `${s.name || "Unnamed system"}${s.world ? " · " + s.world : ""}${s.saved ? "" : " (current)"}` })));
  box.append(h("div", { class: "stack" },
    h("label", { class: "field" }, h("span", { text: "Survey" }), sel),
    h("button", { class: "mini", type: "button", text: "Found the colony", onclick: () => {
      const sv = surveys.find(s => s.id === sel.value);
      const run = SM.runSurvey(ST, JSON.parse(JSON.stringify(sv)));
      CO = M.fromSurvey(P, sv, run);
      const haz = HAVE ? M.countHazards(P, run) : [];
      if (haz.length) CO.notes = [CO.notes, `Hazards: ${haz.join(", ")}.`].filter(Boolean).join("\n\n");
      COLONIES.unshift(CO); box.replaceChildren(); redraw(); show("colony");
      status("#side-status", `Founded from the survey${haz.length ? `, with ${haz.length} hazard${haz.length === 1 ? "" : "s"}` : ""}.`);
    } }),
    Object.keys(ST).length ? null : h("p", { class: "note", text: "Survey has no data file loaded here, so the mission, sponsors and hazards come across blank; the attributes still do." })));
}

/* ---------- colony view ---------- */

function attrBox(a, value, delta) {
  return h("div", { class: `attr${value <= 1 ? " low" : ""}` },
    h("div", { class: "k", text: M.ATTR_LABELS[a] }),
    h("div", { class: "v" },
      h("button", { class: "mini noprint", type: "button", text: "−", "aria-label": `Lower ${M.ATTR_LABELS[a]}`, onclick: () => { CO.attrs[a] -= 1; redraw(); } }),
      h("b", { text: String(value) }),
      delta ? h("span", { class: "delta", text: signed(delta) }) : null,
      h("button", { class: "mini noprint", type: "button", text: "+", "aria-label": `Raise ${M.ATTR_LABELS[a]}`, onclick: () => { CO.attrs[a] += 1; redraw(); } })));
}

function levelLine(attrs) {
  const lv = M.levelOf(P, attrs);
  if (!lv.row) return h("p", { class: "small" }, h("b", { text: `Total ${lv.total}` }), ` — development level: look it up, ${M.REFS.development}.`);
  return h("p", { class: "small" }, h("b", { text: lv.name }), ` · total ${lv.total}${lv.row.d ? ` · ${lv.row.d}` : ""}`);
}

function field(label, key, opts = {}) {
  const input = opts.area
    ? h("textarea", { value: CO[key], placeholder: opts.placeholder || "", oninput: e => { CO[key] = e.target.value.slice(0, 8000); persist(); } })
    : h("input", { type: "text", value: CO[key], placeholder: opts.placeholder || "", oninput: e => { CO[key] = e.target.value.slice(0, 200); persist(); if (key === "name") drawSide(); } });
  return h("label", { class: "field" }, h("span", { text: label }), input);
}

function drawColony() {
  const root = $("#colony"); root.replaceChildren();
  if (CO.status === "failed") root.append(h("div", { class: "bad" }, h("b", { text: "This colony has failed. " }), "An attribute reached zero at the end of a Cycle; it disbands over the next. Its record stays here."));

  root.append(h("div", { class: "card stack" },
    h("div", { class: "eyebrow", text: `Cycle ${CO.cycle}` }),
    h("div", { class: "row" }, field("Colony", "name", { placeholder: "Aljanna" }), field("World", "world", { placeholder: "KG-348 III" })),
    h("div", { class: "row" }, field("Sponsors", "sponsors"), field("Primary mission", "mission"), field("Settled region", "region")),
    h("div", { class: "row" },
      h("label", { class: "field", style: "flex:0 0 12em" }, h("span", { text: "Hazards" }),
        h("input", { type: "number", min: "0", max: "9", value: CO.hazards, onchange: e => { CO.hazards = Math.max(0, Math.min(9, parseInt(e.target.value, 10) || 0)); redraw(); } })),
      h("p", { class: "note", style: "flex:1 1 20em", text: `One more incident roll at each End of Cycle for each hazard on the planet, keeping the highest (${M.REFS.cycle}). A colony founded from a survey counts them from your data file.` })),
    field("Notes", "notes", { area: true, placeholder: "Who's really in charge, what the Company wants, what's out past the perimeter." })));

  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "Attributes" }),
    h("div", { class: "attrs" }, M.ATTRS.map(a => attrBox(a, CO.attrs[a]))),
    levelLine(CO.attrs),
    h("p", { class: "note", text: `Each starts at D3+1, moved by the mission and the settled region (${M.REFS.attributes}). Change them by hand here; the End of Cycle changes them for you.` })));

  const pcBox = t => h("input", { type: "checkbox", checked: t.pc, "aria-label": `${M.ROLE[t.role].label} is a player character`, onchange: e => { t.pc = e.target.checked; persist(); } });
  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "Command team" }),
    h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, ["Post", "Answers for", "Key skill", "Name", "PC", "Dice"].map(t => h("th", { scope: "col", text: t })))),
      h("tbody", {}, CO.team.map(t => {
        const r = M.ROLE[t.role];
        return h("tr", {},
          h("th", { scope: "row", text: r.label }),
          h("td", { text: r.attr ? M.ATTR_LABELS[r.attr] : "Everything" }),
          h("td", { text: r.skill }),
          h("td", {}, h("input", { type: "text", value: t.name, "aria-label": `${r.label}'s name`, oninput: e => { t.name = e.target.value.slice(0, 80); persist(); } })),
          h("td", {}, pcBox(t)),
          h("td", {}, h("input", { type: "number", min: "0", max: "20", value: t.pool, "aria-label": `${r.label}'s dice`, onchange: e => { t.pool = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)); redraw(); } })));
      }))),
    h("p", { class: "note", text: `Dice is the officer's base dice for their key skill: attribute plus skill (${M.REFS.team}). Installations and assistance add to it at the End of Cycle. Zero leaves the post empty: no roll, no change.` })));

  const live = M.running(CO, CO.cycle);
  root.append(h("div", { class: "card" },
    h("div", { class: "eyebrow", text: "Running initiatives" }),
    allowanceLine(M.allowance(P, CO, CO.attrs, CO.cycle)),
    live.length ? h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, ["Initiative", "Type", "Effect", "Runs", ""].map(t => h("th", { scope: "col", text: t })))),
      h("tbody", {}, live.map(i => {
        const it = P.initiatives[i.id];
        return h("tr", {},
          h("th", { scope: "row", text: it ? it.n : i.id }),
          h("td", { text: M.TYPES[i.type] }),
          h("td", { class: "small", text: it ? it.effect : "Not in your data file." }),
          h("td", { class: "small", text: i.until === null ? "Permanent" : i.until === CO.cycle ? "This Cycle" : `To Cycle ${i.until}` }),
          h("td", {}, armed("Remove", () => { M.retire(CO, CO.initiatives.indexOf(i)); redraw(); })));
      }))) : h("p", { class: "small muted", text: "None. Commission them from the Initiatives tab when the colony is founded, and at each End of Cycle." })));
}

function allowanceLine(al, picksNote = "") {
  if (!al.known) return h("p", { class: "small muted", text: `What the development level allows: ${M.REFS.development}.` });
  const item = (label, have, may, over) => h("span", { class: over ? "over" : "" }, `${label} ${have} of ${may}`);
  return h("div", { class: "allow" },
    item("Policies", al.policies.have, al.policies.may, al.policies.have > al.policies.may),
    item("Installations and projects", al.builds.have, al.builds.may, al.builds.have > al.builds.may),
    al.projects.least ? h("span", { class: al.projects.have < al.projects.least ? "over" : "" }, `Projects ${al.projects.have}, at least ${al.projects.least}`) : null,
    picksNote ? h("span", { class: "muted", text: picksNote }) : null);
}

/* ---------- End of Cycle ---------- */

const pips = (dice, pushed) => h("span", { class: "dice" }, (pushed || dice).map((v, i) => h("span", { class: `die${v === 6 ? " six" : ""}${pushed && dice[i] !== 6 ? " pushed" : ""}`, text: String(v), "aria-label": `${v}` })));

function drawCycle() {
  const side = $("#cycle-side"), root = $("#cycle");
  side.replaceChildren(); root.replaceChildren();
  side.append(h("div", { class: "card stack" },
    h("h2", { text: `Cycle ${CO.cycle}` }),
    h("p", { class: "small", text: "Six months of game time: two or three scenarios, then the End of Cycle. Roll it here when the stories are done." }),
    h("p", { class: "note", text: `The four phases: ${M.REFS.cycle}. Every roll is kept until you close the Cycle, so you can reroll one line, type in dice rolled at the table, or come back to it later.` })));

  if (CO.status === "failed") { root.append(h("div", { class: "bad", text: "This colony has failed. There are no more Cycles to run." })); return; }
  if (!CO.pending) {
    root.append(h("div", { class: "card stack" },
      h("h2", { text: `End of Cycle ${CO.cycle}` }),
      h("p", { class: "small", text: `${CO.name || "The colony"} has ${CO.hazards} hazard${CO.hazards === 1 ? "" : "s"}, so the incident takes ${CO.hazards + 1} roll${CO.hazards ? "s, keeping the highest" : ""}. The command team rolls next, then the colony grows or declines, then you choose its initiatives.` }),
      h("div", { class: "row" }, h("button", { class: "btn primary", type: "button", text: "Begin the End of Cycle", onclick: () => { CO.pending = M.blankPending(); redraw(); } }))));
    return;
  }

  const pend = CO.pending;
  const r = M.endCycle(P, CO, pend);
  persist();
  const rerun = () => redraw();

  /* Phase 1 */
  const inc = r.incident;
  root.append(h("div", { class: "card phase" },
    h("h2", { text: "Colony incidents" }),
    h("p", { class: "small" }, "Rolled ", h("span", { class: "dice" }, inc.rolls.map((v, i) => h("span", { class: `die${i === inc.keptAt ? " six" : ""}`, style: "width:auto;padding:0 4px", text: String(v) }))),
      inc.rolls.length > 1 ? " — keeping the highest." : "", inc.reroll != null ? " (One rerolled by Installation Hardening.)" : ""),
    inc.row ? h("div", { class: "stack" }, h("p", {}, h("b", { text: inc.row.n })), inc.row.d ? h("p", { class: "small", text: inc.row.d }) : null)
      : h("p", { class: "small" }, h("span", { class: "lookup", text: `${inc.kept} on the incident table` }), ` — look it up, ${inc.ref}.`),
    Object.keys(inc.delta).length && !(inc.row && inc.row.d) ? h("p", { class: "change", text: changes(inc.delta) }) : null,
    inc.row && inc.row.staff ? h("p", { class: "warn", text: inc.row.staff === "killed" ? "One of the NPCs in the command team is killed. Choose who, and fill the post on the Colony tab." : "One of the NPCs in the command team falls ill. Choose who." }) : null,
    h("div", { class: "row noprint", style: "margin-top:8px" },
      h("button", { class: "mini", type: "button", text: "Reroll the incident", onclick: () => { for (const k of Object.keys(pend.raw)) if (k.startsWith("incident.")) delete pend.raw[k]; pend.rerolled = false; rerun(); } }),
      inc.canReroll && !pend.rerolled ? h("button", { class: "mini", type: "button", text: "Use Installation Hardening", title: "Reroll the kept incident once", onclick: () => { pend.rerolled = true; rerun(); } }) : null)));

  /* Phase 2 */
  root.append(h("div", { class: "card phase" },
    h("h2", { text: "The command team does its job" }),
    h("table", { class: "grid" },
      h("thead", {}, h("tr", {}, ["Officer", "Dice", "Assist", "Rolled", "Successes", "Result", ""].map(t => h("th", { scope: "col", text: t })))),
      h("tbody", {}, r.team.map(t => {
        const manual = h("input", { type: "number", min: "0", max: "20", placeholder: String(t.rolled), value: t.manual == null ? "" : t.manual, "aria-label": `${t.label}'s successes, if rolled at the table`,
          onchange: e => { const v = e.target.value === "" ? null : Math.max(0, parseInt(e.target.value, 10) || 0); if (v == null) delete pend.manual[t.role]; else pend.manual[t.role] = v; rerun(); } });
        const assist = h("select", { "aria-label": `Assistance for ${t.label}`, onchange: e => { pend.assist[t.role] = Number(e.target.value); rerun(); } },
          [0, 1, 2, 3].map(n => h("option", { value: String(n), text: n ? `+${n}` : "—" })));
        assist.value = String(t.assist);
        if (t.vacant) return h("tr", {}, h("th", { scope: "row", text: t.label }), h("td", { colspan: "6", class: "small muted", text: "Empty post: give the officer dice on the Colony tab." }));
        return h("tr", {},
          h("th", { scope: "row" }, t.label, t.name !== t.label ? h("div", { class: "small muted", text: t.name }) : null),
          h("td", { class: "small", text: `${t.pool}${t.bonus ? ` +${t.bonus} installed` : ""}${t.assist ? ` +${t.assist} assist` : ""} = ${t.size}` }),
          h("td", {}, assist),
          h("td", {}, pips(t.dice, t.pushedDice)),
          h("td", {}, manual),
          h("td", { class: "change" }, h("span", { class: Object.values(t.delta).some(v => v < 0) ? "down" : Object.values(t.delta).some(v => v > 0) ? "up" : "", text: changes(t.delta) || "No change" })),
          h("td", { class: "noprint" },
            h("button", { class: "mini", type: "button", text: "↻", title: "Reroll", "aria-label": `Reroll ${t.label}`, onclick: () => { delete pend.raw[`team.${t.role}`]; delete pend.raw[`push.${t.role}`]; delete pend.raw[`super.${CO.cycle}.0`]; delete pend.raw[`super.${CO.cycle}.1`]; if (pend.pushed === t.role) pend.pushed = null; rerun(); } }),
            r.canPush && !pend.pushed && t.rolled < 2 ? h("button", { class: "mini", type: "button", text: "Push", title: "A.I. Upgrades: push one officer's roll", onclick: () => { pend.pushed = t.role; rerun(); } }) : null));
      }))),
    h("p", { class: "note", text: "Six is a success. None: the attribute drops by one. One: no change. Two or more: it rises by one. The Supervisor moves two random attributes instead, down on none and up on two or more. These rolls can't be pushed unless an installation says so; assistance from colony workers adds up to three dice." }),
    r.recurring.length ? h("p", { class: "change" }, "Installations: ", r.recurring.map(x => `${x.n} → ${M.ATTR_LABELS[x.attr]} +1`).join("; "), ".") : null));

  /* Phase 3 */
  root.append(h("div", { class: "card phase" },
    h("h2", { text: "Grow or decline" }),
    h("div", { class: "attrs" }, M.ATTRS.map(a => {
      const d = r.preInit[a] - r.before[a];
      return h("div", { class: `attr${r.preInit[a] <= 0 ? " low" : ""}` }, h("div", { class: "k", text: M.ATTR_LABELS[a] }),
        h("div", { class: "v" }, h("b", { text: String(r.preInit[a]) }), d ? h("span", { class: "delta", text: `${signed(d)} from ${r.before[a]}` }) : null));
    })),
    r.levelAfter.row ? h("p", { class: "small" }, h("b", { text: r.levelAfter.name }), ` · total ${r.levelAfter.total}`,
      r.grew ? h("span", { class: "up", text: ` — grows from ${r.levelBefore.name}. More initiatives, a breakthrough in the mission, and a reward for each PC (${M.REFS.grow}).` }) : null,
      r.declined ? h("span", { class: "down", text: ` — falls from ${r.levelBefore.name}. Fewer initiatives, a setback in the mission, and the players lose something (${M.REFS.grow}).` }) : null)
      : h("p", { class: "small", text: `Total ${r.levelAfter.total}: look up the level, ${M.REFS.development}.` }),
    r.failed ? h("div", { class: "bad", text: "An attribute is at zero: the colony fails, and disbands over the next Cycle. Close the Cycle to record it." }) : null));

  /* Phase 4 */
  const ids = Object.keys(P.initiatives);
  const busy = new Set(M.running(CO, CO.cycle + 1).map(i => i.id));
  const choose = h("select", { "aria-label": "Add an initiative" }, h("option", { value: "", text: ids.length ? "Choose an initiative…" : "No initiatives in your data file" }),
    ["policy", "installation", "project"].map(type => h("optgroup", { label: `${M.TYPES[type]}s` },
      ids.filter(id => P.initiatives[id].type === type && !busy.has(id) && !pend.picks.includes(id)).map(id => h("option", { value: id, text: `${P.initiatives[id].n} (${M.ATTR_LABELS[P.initiatives[id].attr]})` })))));
  root.append(h("div", { class: "card phase" },
    h("h2", { text: "Colony initiatives" }),
    r.failed ? h("p", { class: "small muted", text: "A failed colony starts no initiatives." }) : h("div", { class: "stack" },
      allowanceLine(r.allow, "for the Cycle to come"),
      h("div", { class: "pick-list" }, r.picks.map(it => h("div", { class: "line" },
        h("div", { class: "tag", text: M.TYPES[it.type] }),
        h("div", { class: "val" }, h("b", { text: it.n }), h("span", { class: "d", text: [changes(M.cost(it)) && `Cost: ${changes(M.cost(it))}`, it.effect].filter(Boolean).join(" · ") })),
        h("div", { class: "ctl" }, h("button", { class: "mini", type: "button", text: "Remove", onclick: () => { pend.picks = pend.picks.filter(x => x !== it.id); rerun(); } }))))),
      h("div", { class: "row noprint" }, choose, h("button", { class: "mini", type: "button", text: "Add", onclick: () => { if (choose.value) { pend.picks.push(choose.value); rerun(); } } })),
      h("p", { class: "note", text: `Policies run two Cycles, projects one, installations for good. An installation costs a point of its own attribute and a project a point of Economy; their changes apply when you close the Cycle (${M.REFS.initiatives}).` })),
    h("label", { class: "field", style: "margin-top:10px" }, h("span", { text: "Notes for the log" }),
      h("textarea", { value: pend.notes, placeholder: "What happened this Cycle, in the story.", oninput: e => { pend.notes = e.target.value.slice(0, 4000); persist(); } }))));

  root.append(h("div", { class: "card stack" },
    h("h2", { text: "After the Cycle" }),
    h("div", { class: "attrs" }, M.ATTRS.map(a => {
      const d = r.after[a] - r.before[a];
      return h("div", { class: `attr${r.after[a] <= 0 ? " low" : ""}` }, h("div", { class: "k", text: M.ATTR_LABELS[a] }),
        h("div", { class: "v" }, h("b", { text: String(r.after[a]) }), d ? h("span", { class: "delta", text: signed(d) }) : null));
    })),
    levelLine(r.after),
    h("div", { class: "row noprint" },
      armed(r.failed ? `Close Cycle ${CO.cycle}: the colony fails` : `Close Cycle ${CO.cycle}`, () => { M.closeCycle(P, CO); redraw(); show(CO.status === "failed" ? "colony" : "log"); }),
      armed("Abandon this End of Cycle", () => { CO.pending = null; redraw(); }))));
}

/* ---------- initiatives catalogue ---------- */

function drawInitiatives() {
  const root = $("#initiatives"); root.replaceChildren();
  const all = Object.values(P.initiatives);
  if (!all.length) {
    root.append(h("div", { class: "card" }, h("h2", { text: "No initiatives loaded" }),
      h("p", { class: "small", text: `The policies, installations and projects come from your data file (${M.REFS.initiatives}). The page carries none of them.` }),
      h("button", { class: "btn", type: "button", text: "Go to the Data tab", onclick: () => show("data") })));
    return;
  }
  const type = $("#in-type").value, q = $("#in-q").value.trim().toLowerCase();
  const live = M.running(CO, CO.cycle);
  const on = new Set(live.map(i => i.id));
  const hits = all.filter(it => (!type || (type === "running" ? on.has(it.id) : it.type === type)) && (!q || [it.n, it.d, it.effect].join(" ").toLowerCase().includes(q)));
  for (const a of M.ATTRS) {
    const group = hits.filter(it => it.attr === a);
    if (!group.length) continue;
    root.append(h("div", { class: "card" },
      h("div", { class: "eyebrow", text: M.ATTR_LABELS[a] }),
      h("div", { class: "catalogue" }, group.map(it => h("div", { class: `init${on.has(it.id) ? " on" : ""}` },
        h("div", { class: "meta", text: `${M.TYPES[it.type]}${changes(M.cost(it)) ? ` · costs ${changes(M.cost(it))}` : ""}${on.has(it.id) ? " · running" : ""}` }),
        h("h3", { text: it.n }),
        it.d ? h("p", { text: it.d }) : null,
        h("p", { class: "eff", text: it.effect }),
        h("div", { class: "row noprint" },
          on.has(it.id) ? null : h("button", { class: "mini", type: "button", text: "Commission now", onclick: () => { M.commission(P, CO, it.id); redraw(); status("#in-status", `${it.n} commissioned.`); } })))))));
  }
}

/* ---------- log ---------- */

function drawLog() {
  const root = $("#log"); root.replaceChildren();
  if (!CO.log.length) { root.append(h("div", { class: "card" }, h("p", { class: "small muted", text: "No Cycles closed yet." }))); return; }
  const card = h("div", { class: "card" });
  for (const e of CO.log.slice().reverse()) {
    card.append(h("div", { class: "log-entry" },
      h("h3", { text: `Cycle ${e.cycle}${e.failed ? " · the colony failed" : ""}` }),
      h("p", { class: "small muted", text: `${e.levelBefore || "?"} → ${e.levelAfter || "?"} · ${M.ATTRS.map(a => `${M.ATTR_LABELS[a]} ${e.before[a]}→${e.after[a]}`).join(" · ")}` }),
      h("ul", { class: "small" }, e.lines.map(l => h("li", { text: l }))),
      e.notes ? h("p", { class: "small", text: e.notes }) : null));
  }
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
    card.append(h("p", { class: "small" }, h("b", { text: P.name }), ` — ${P.development ? P.development.rows.length : 0} development levels, ${P.incident ? P.incident.rows.length : 0} incident rows, ${Object.keys(P.initiatives).length} initiatives, ${P.hazards.length} hazard lists.`));
    card.append(h("div", { class: "row" },
      h("button", { class: "btn", type: "button", text: "Replace it", onclick: load }),
      armed("Remove it", () => { store.del(KEY.data); location.reload(); })));
  } else {
    card.append(h("p", { class: "small", text: PACK_ERROR ? `The stored file couldn't be read: ${PACK_ERROR}` : "None loaded. The cycle still runs: incidents show as numbers to look up, and the development level and initiatives need the file." }));
    card.append(h("button", { class: "btn primary", type: "button", text: "Load a data file", onclick: load }));
  }
  card.append(st);
  side.append(card, h("div", { class: "card stack" }, h("h2", { text: "Start one" }),
    h("p", { class: "small", text: "The blank template has the tables' ids and rows, and no words. Fill it in from your own book." }),
    h("a", { class: "btn", href: "./alien-colony-template.json", download: "alien-colony-template.json", text: "Download the blank template" })));
  if (P.warnings.length) main.append(h("div", { class: "warn" }, h("b", { text: "The file loaded, with these notes:" }), h("ul", {}, P.warnings.slice(0, 40).map(w => h("li", { text: w })))));
  main.append(h("div", { class: "card prose" },
    h("h2", { text: "How the file works" }),
    h("p", { class: "small", text: `A JSON file with format "${M.FORMAT}", the same idea as Survey's: the page owns the phases, the officers and the dice; the file owns the words.` }),
    h("pre", { class: "code", text: `"tables": {\n  "colony.development": { "dice": "total", "rows": [ { "lo": 6, "hi": 30, "n": "…", "policies": 1, "builds": 1, "projects": 0 } ] },\n  "colony.incident": { "dice": "D66", "rows": [ { "lo": 12, "hi": 12, "n": "…", "d": "…", "mod": { "attr.maintenance": 2 } } ] }\n},\n"initiatives": [ { "id": "…", "type": "installation", "attr": "economy", "n": "…", "effect": "…", "role": { "director": 1 } } ],\n"hazards": [ { "table": "bbw.world.climate", "names": ["…"] } ]` }),
    h("p", { class: "small", text: "Incident rows can also carry all (a change to every attribute) and staff (\"ill\" or \"killed\"). Installations can carry role (bonus dice for an officer's End of Cycle roll), random (points to random attributes every Cycle), reroll (one incident reroll) and push (one officer's roll may be pushed). Hazards name the Survey results that add an incident roll; settled: true limits a regional terrain to where the colony stands." })));
}

/* ---------- tabs ---------- */

const TABS = ["colony", "cycle", "initiatives", "log", "data"];
function show(tab) {
  if (!TABS.includes(tab)) tab = "colony";
  for (const t of TABS) { $(`#tab-${t}`).setAttribute("aria-selected", String(t === tab)); $(`#view-${t}`).hidden = t !== tab; }
  store.set(KEY.tab, tab);
}
TABS.forEach(t => $(`#tab-${t}`).addEventListener("click", () => show(t)));
$("#go-data").addEventListener("click", () => show("data"));
$("#nodata").hidden = HAVE;
$("#in-type").addEventListener("change", drawInitiatives);
$("#in-q").addEventListener("input", drawInitiatives);
$("#log-md").addEventListener("click", () => copy(M.toMarkdown(P, CO), "#log-status"));

redraw();
drawData();
show(store.get(KEY.tab, "colony"));
