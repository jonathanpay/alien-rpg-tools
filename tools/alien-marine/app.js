/* app.js — the Marine builder page. The rules are in model.js; this file draws the squad and keeps it. */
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
const KEY = { data: "alien-marine-data", squads: "alien-marine-squads", current: "alien-marine-current", marine: "alien-marine-marine", tab: "alien-marine-tab" };
/* Mission Briefing's storage, to hand it the squad. Same site, same browser. */
const MISSION = { briefings: "alien-mission-briefings", current: "alien-mission-current" };

/* ---------- the pack ---------- */
let RAW = store.get(KEY.data, null), P = M.EMPTY, PACK_ERROR = "";
if (RAW) { try { P = M.readPack(RAW); } catch (e) { PACK_ERROR = e.message; } }
const HAVE = P !== M.EMPTY;

/* ---------- squads ---------- */
let SQUADS = store.get(KEY.squads, []).map(M.readSquad).filter(Boolean);
let SQ = SQUADS.find(s => s.id === store.get(KEY.current, "")) || SQUADS[0] || null;
if (!SQ) { SQ = M.blankSquad("First squad"); SQUADS.push(SQ); }
let MA = SQ.marines.find(m => m.id === store.get(KEY.marine, "")) || SQ.marines[0] || null;
const persist = () => {
  SQ.saved = new Date().toISOString();
  if (!SQUADS.includes(SQ)) SQUADS.unshift(SQ);
  store.set(KEY.squads, SQUADS.slice(0, M.LIMITS.squads));
  store.set(KEY.current, SQ.id);
  store.set(KEY.marine, MA ? MA.id : "");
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
  catch { download("marines.md", text, "text/markdown"); status(sel, "This browser wouldn't copy, so it was downloaded instead."); }
}
const armed = (label, fn) => h("button", { class: "mini", type: "button", text: label, onclick: e => {
  if (e.target.dataset.armed !== "1") { e.target.dataset.armed = "1"; e.target.textContent = `${label} — sure?`; return; }
  fn();
} });
const nameOf = m => m.name || "Unnamed Marine";

function redraw() { persist(); drawSide(); drawBuilder(); drawSheets(); }

/* ---------- side panel: squad and Marines ---------- */

function newMarine(random) {
  const m = M.addMarine(SQ);
  if (!m) { status("#side-status", `A squad holds up to ${M.LIMITS.marines} Marines.`); return; }
  if (random) M.randomise(P, SQ, m);
  MA = m; redraw(); show("build");
}

function toMission() {
  const list = store.get(MISSION.briefings, null);
  const cur = store.get(MISSION.current, "");
  const b = Array.isArray(list) ? list.find(x => x && x.id === cur) || list[0] : null;
  if (!b) { status("#side-status", "No briefing in Mission Briefing yet. Open it once, then come back."); return; }
  const keep = new Map((b.roster || []).map(r => [r.name, r]));
  b.roster = SQ.marines.slice(0, 12).map(m => ({ id: m.id.slice(0, 20), name: [M.rankOf(P, m) ? M.rankOf(P, m).n : m.rank, m.name].filter(Boolean).join(" ").slice(0, 80) || "Unnamed Marine", xp: keep.has(m.name) ? keep.get(m.name).xp === true : false }));
  if (store.set(MISSION.briefings, list)) status("#side-status", `${b.roster.length} Marine${b.roster.length === 1 ? "" : "s"} sent to ${b.name || "the open briefing"}'s debrief.`);
}

function drawSide() {
  const side = $("#side"); side.replaceChildren();
  const sel = h("select", { "aria-label": "Squad", onchange: e => { SQ = SQUADS.find(s => s.id === e.target.value) || SQ; MA = SQ.marines[0] || null; redraw(); } },
    SQUADS.map(s => h("option", { value: s.id, text: `${s.name || "Unnamed squad"} · ${s.marines.length}` })));
  sel.value = SQ.id;
  const list = h("ul", { class: "places marines" }, SQ.marines.map(m => {
    const s = M.sheet(P, SQ, m), bad = M.problems(P, SQ, m).length;
    return h("li", {}, h("button", { type: "button", "aria-current": String(m === MA), onclick: () => { MA = m; redraw(); show("build"); } },
      `${m.commander ? "★ " : ""}${nameOf(m)}`, h("small", { text: `${s.mos.n}${bad ? ` · ${bad} to fix` : " · ready"}` })));
  }));
  side.append(h("div", { class: "card stack" },
    h("h2", { text: "Squad" }),
    h("label", { class: "field" }, h("span", { text: "Open" }), sel),
    h("label", { class: "field" }, h("span", { text: "Name" }), h("input", { type: "text", value: SQ.name, onchange: e => { SQ.name = e.target.value.slice(0, 200); redraw(); } })),
    SQ.marines.length ? list : h("p", { class: "small muted", text: "No Marines yet." }),
    h("div", { class: "row" },
      h("button", { class: "btn primary", type: "button", text: "Add a Marine", onclick: () => newMarine(false) }),
      h("button", { class: "btn", type: "button", text: "Random Marine", onclick: () => newMarine(true) })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "New squad", onclick: () => { SQ = M.blankSquad("New squad"); SQUADS.unshift(SQ); MA = null; redraw(); } }),
      h("button", { class: "btn quiet", type: "button", text: "To Mission Briefing", onclick: toMission })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Copy as Markdown", onclick: () => copy(M.squadMarkdown(P, SQ), "#side-status") }),
      h("button", { class: "btn quiet", type: "button", text: "Print sheets", onclick: () => { show("sheets"); window.print(); } })),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Export a backup", onclick: () => download(`alien-marines-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ format: M.BACKUP_FORMAT, saved: new Date().toISOString(), squads: SQUADS }, null, 1)) }),
      h("button", { class: "btn quiet", type: "button", text: "Restore a backup", onclick: () => readFile(text => {
        try {
          const x = JSON.parse(text);
          if (x.format !== M.BACKUP_FORMAT) throw 0;
          const ids = new Set(SQUADS.map(s => s.id));
          const incoming = (x.squads || []).map(M.readSquad).filter(s => s && !ids.has(s.id));
          SQUADS.push(...incoming); redraw(); status("#side-status", `${incoming.length} squad${incoming.length === 1 ? "" : "s"} restored.`);
        } catch { status("#side-status", "That isn't a Marine builder backup."); }
      }) })),
    armed("Delete this squad", () => { SQUADS = SQUADS.filter(s => s !== SQ); SQ = SQUADS[0] || M.blankSquad("First squad"); MA = SQ.marines[0] || null; redraw(); }),
    h("p", { class: "status", id: "side-status", role: "status" }),
    h("p", { class: "note", text: "Everything saves in this browser as you go. To Mission Briefing puts this squad in the open briefing's debrief." })));
}

/* ---------- builder ---------- */

const stepper = (value, min, max, label, onset, cls = "") => {
  const set = v => { v = Math.max(min, Math.min(max, v)); if (v !== value) onset(v); };
  return h("div", { class: `stepper ${cls}` },
    h("button", { class: "mini", type: "button", text: "−", "aria-label": `Lower ${label}`, disabled: value <= min, onclick: () => set(value - 1) }),
    h("b", { "aria-label": `${label} ${value}`, text: String(value) }),
    h("button", { class: "mini", type: "button", text: "+", "aria-label": `Raise ${label}`, disabled: value >= max, onclick: () => set(value + 1) }));
};

function drawBuilder() {
  const root = $("#build"); root.replaceChildren();
  if (!MA) {
    root.append(h("div", { class: "card" }, h("h2", { text: "No Marine open" }),
      h("p", { class: "small", text: "Add a Marine to build one step by step, or roll a random one and adjust it." }),
      h("div", { class: "row" },
        h("button", { class: "btn primary", type: "button", text: "Add a Marine", onclick: () => newMarine(false) }),
        h("button", { class: "btn", type: "button", text: "Random Marine", onclick: () => newMarine(true) }))));
    return;
  }
  const m = MA, s = M.sheet(P, SQ, m), mos = s.mos, probs = M.problems(P, SQ, m);
  const up = fn => e => { fn(e); redraw(); };

  root.append(probs.length
    ? h("div", { class: "warn" }, h("b", { text: "Still to do:" }), h("ul", {}, probs.map(p => h("li", { text: p }))))
    : h("div", { class: "okbox", text: "This Marine is built to the rules." }));

  /* 1. Who */
  const mosSel = h("select", { "aria-label": "Specialty", onchange: up(e => { m.mos = e.target.value; m.talent = ""; m.events = {}; }) },
    h("option", { value: "", text: HAVE && P.mos.length ? "Your own specialty…" : "Your own specialty" }),
    P.mos.map(x => h("option", { value: x.id, text: x.n })));
  mosSel.value = P.mos.some(x => x.id === m.mos) ? m.mos : "";
  const rankField = P.ranks.length
    ? h("select", { "aria-label": "Rank", onchange: up(e => { m.rank = e.target.value; }) }, h("option", { value: "", text: "—" }),
        h("optgroup", { label: "Enlisted" }, P.ranks.filter(r => !r.officer).map(r => h("option", { value: r.n, text: `${r.n} · ${r.d}` }))),
        h("optgroup", { label: "Officers" }, P.ranks.filter(r => r.officer).map(r => h("option", { value: r.n, text: `${r.n} · ${r.d}` }))))
    : h("input", { type: "text", value: m.rank, placeholder: "Private, PFC, Corporal…", onchange: up(e => { m.rank = e.target.value.slice(0, 80); }) });
  if (P.ranks.length) rankField.value = m.rank;
  const who = h("div", { class: "card" }, h("h2", { text: "1 · Marine and specialty" }),
    h("div", { class: "row" },
      h("label", { class: "field" }, h("span", { text: "Name" }), h("input", { type: "text", value: m.name, onchange: up(e => { m.name = e.target.value.slice(0, 200); }) })),
      h("label", { class: "field" }, h("span", { text: "Specialty (MOS)" }), mosSel),
      h("label", { class: "field" }, h("span", { text: "Rank" }), rankField)),
    h("label", { class: "check" }, h("input", { type: "checkbox", checked: m.commander, onchange: up(() => M.setCommander(SQ, m.id)) }), "Unit commander (one per squad; rolls field event table B too, and may take an Officer talent)"));
  if (!mos.custom) {
    who.append(h("p", { class: "small", text: mos.d }),
      h("p", { class: "chips" }, h("span", { class: "chip hot", text: `Key: ${M.ATTR_LABELS[mos.key] || "?"}` }), mos.skills.map(k => h("span", { class: "chip", text: M.SKILL_LABELS[k] }))));
  } else {
    const skillSel = i => { const sel = h("select", { "aria-label": `Specialty skill ${i + 1}`, onchange: up(e => { m.custom.skills[i] = e.target.value; m.custom.skills = [...new Set(m.custom.skills.filter(Boolean))]; }) },
      h("option", { value: "", text: "—" }), M.SKILL_IDS.map(k => h("option", { value: k, text: M.SKILL_LABELS[k] }))); sel.value = m.custom.skills[i] || ""; return sel; };
    const keySel = h("select", { "aria-label": "Key attribute", onchange: up(e => { m.custom.key = e.target.value; }) }, M.ATTRS.map(a => h("option", { value: a, text: M.ATTR_LABELS[a] })));
    keySel.value = m.custom.key;
    who.append(h("div", { class: "row" },
      h("label", { class: "field" }, h("span", { text: "Specialty name" }), h("input", { type: "text", value: m.custom.name, placeholder: "Rifleman, comtech, smartgunner…", onchange: up(e => { m.custom.name = e.target.value.slice(0, 80); }) })),
      h("label", { class: "field" }, h("span", { text: "Key attribute" }), keySel),
      h("label", { class: "field" }, h("span", { text: "Skill" }), skillSel(0)),
      h("label", { class: "field" }, h("span", { text: "Skill" }), skillSel(1))),
      h("p", { class: "note", text: HAVE ? "Your own specialty: name it and give it a key attribute and two skills." : `With no data file, describe the specialty from your book (${M.REFS.making}): its key attribute and two skills.` }));
  }
  root.append(who);

  /* 2. Attributes */
  const aTotal = M.ATTRS.reduce((t, a) => t + m.attrs[a], 0);
  root.append(h("div", { class: "card" }, h("h2", { text: "2 · Attributes" }),
    h("p", { class: `tally${aTotal === M.RULES.attrPoints ? "" : " over"}`, text: `${aTotal} of ${M.RULES.attrPoints} points · ${M.RULES.attrMin} to ${M.RULES.attrMax} each, up to ${M.RULES.keyMax} for the key attribute` }),
    h("div", { class: "attrs" }, M.ATTRS.map(a => h("div", { class: `attr${a === mos.key ? " key" : ""}` },
      h("div", { class: "k", text: `${M.ATTR_LABELS[a]}${a === mos.key ? " · key" : ""}` },),
      stepper(m.attrs[a], M.RULES.attrMin, a === mos.key ? M.RULES.keyMax : M.RULES.attrMax, M.ATTR_LABELS[a], v => { m.attrs[a] = v; redraw(); }),
      s.attrs[a] !== m.attrs[a] ? h("div", { class: "delta", text: `${s.attrs[a]} with field events` }) : null)))));

  /* 3. Skills */
  const sTotal = M.SKILL_IDS.reduce((t, k) => t + m.skills[k], 0);
  const need = new Set([...M.RULES.required, ...mos.skills]);
  root.append(h("div", { class: "card" }, h("h2", { text: "3 · Skills" }),
    h("p", { class: `tally${sTotal === M.RULES.skillPoints ? "" : " over"}`, text: `${sTotal} of ${M.RULES.skillPoints} points · at least 1 in the marked skills · up to ${M.RULES.mosSkillMax} in specialty skills, ${M.RULES.skillMax} in the rest` }),
    h("div", { class: "skillgrid" }, M.ATTRS.map(a => h("div", { class: "skillcol" },
      h("div", { class: "eyebrow", text: `${M.ATTR_LABELS[a]} ${s.attrs[a]}` }),
      M.SKILLS[a].map(k => h("div", { class: `skill${mos.skills.includes(k) ? " mos" : ""}` },
        h("span", { text: `${M.SKILL_LABELS[k]}${need.has(k) ? " *" : ""}` }),
        stepper(m.skills[k], 0, mos.skills.includes(k) ? M.RULES.mosSkillMax : M.RULES.skillMax, M.SKILL_LABELS[k], v => { m.skills[k] = v; redraw(); }),
        s.skills[k] !== m.skills[k] ? h("span", { class: "delta", text: `→ ${s.skills[k]}` }) : null))))),
    h("p", { class: "note", text: "* needs at least 1. Highlighted: your specialty's skills." })));

  /* 4. Talent */
  const choices = M.talentChoices(P, m);
  const talentCard = h("div", { class: "card" }, h("h2", { text: "4 · Talent" }));
  if (choices.length) {
    talentCard.append(h("div", { class: "pick-list" }, choices.map(c => h("label", { class: `talent${m.talent === c.name ? " on" : ""}` },
      h("input", { type: "radio", name: "talent", checked: m.talent === c.name, onchange: up(() => { m.talent = c.name; }) }),
      h("span", {}, h("b", { text: c.name }), h("span", { class: "meta", text: c.from }), h("span", { class: "d", text: M.talentText(P, c.name) }))))));
  } else {
    talentCard.append(h("label", { class: "field" }, h("span", { text: "Talent" }), h("input", { type: "text", value: m.talent, placeholder: "One of your specialty's talents", onchange: up(e => { m.talent = e.target.value.slice(0, 80); }) })));
  }
  root.append(talentCard);

  /* 5. Field events */
  const evCard = h("div", { class: "card" }, h("h2", { text: "5 · Field events" }));
  const lines = h("div", { class: "readout" });
  for (const ev of s.events) {
    const ctl = h("div", { class: "ctl noprint" });
    if (ev.rows) {
      const sel = h("select", { "aria-label": `Pick event ${ev.table}`, onchange: up(e => { M.pickEvent(m, ev.table, e.target.value === "" ? null : parseInt(e.target.value, 10)); }) },
        h("option", { value: "", text: "As rolled" }), ev.rows.map((r, i) => h("option", { value: String(i), text: `${r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`} ${r.n}` })));
      sel.value = m.events[ev.table] && m.events[ev.table].pick != null ? String(m.events[ev.table].pick) : "";
      if (ev.raw != null) ctl.append(sel);
    }
    ctl.append(h("button", { class: "mini", type: "button", text: ev.raw == null ? "Roll" : "Reroll", onclick: up(() => M.rollEvent(m, ev.table)) }));
    const val = h("div", { class: "val" });
    if (ev.raw == null) val.append(h("span", { class: "muted", text: "Not rolled yet." }));
    else if (ev.row) {
      const gives = [ev.row.mod ? Object.entries(ev.row.mod).map(([k, v]) => `${k.startsWith("attr") ? M.ATTR_LABELS[k.split(".")[1]] : M.SKILL_LABELS[k.split(".")[1]]} +${v}`).join(", ") : "",
        ev.row.talent ? `Talent: ${ev.row.talent}` : "", ev.row.item ? `Item: ${ev.row.item}` : "", ev.row.signature ? `Signature item: ${ev.row.signature}` : "", ev.row.note || ""].filter(Boolean);
      val.append(h("span", { class: "d plain", text: ev.row.d || ev.row.n }), h("span", { class: "roll", text: ev.picked ? "picked" : `D66 ${ev.raw}` }));
      if (gives.length) val.append(h("span", { class: "gives", text: gives.join(" · ") }));
      if (ev.duplicate.length) val.append(h("span", { class: "flag", text: `${ev.duplicate.join(", ")} rolled this too. Roll again.` }));
      if (ev.over) val.append(h("span", { class: "flag", text: `This would lift a score past ${M.RULES.eventCap}. Roll again.` }));
    } else val.append(h("span", { class: "lookup", text: `D66 ${ev.raw}` }), h("span", { class: "d", text: `Look it up: ${ev.ref}.` }));
    lines.append(h("div", { class: "line" }, h("div", { class: "tag", text: `${ev.table} · ${ev.label}` }), val, ctl));
  }
  evCard.append(lines, h("p", { class: "note", text: "Enlisted Marines roll on table A; NCOs roll on B as well; crew chiefs roll on C instead. Roll again if someone else in the squad has the same event, or if it would lift a score past 5." }));
  root.append(evCard);

  /* 6. Personal */
  const others = SQ.marines.filter(o => o !== m);
  const pickMarine = (key, label) => { const sel = h("select", { "aria-label": label, onchange: up(e => { m[key] = e.target.value; }) }, h("option", { value: "", text: "—" }), others.map(o => h("option", { value: o.id, text: nameOf(o) }))); sel.value = m[key]; return sel; };
  const dl = (id, items) => h("datalist", { id }, items.map(v => h("option", { value: v })));
  root.append(h("div", { class: "card" }, h("h2", { text: "6 · Personal" }),
    h("div", { class: "row" },
      h("label", { class: "field" }, h("span", { text: "Buddy" }), pickMarine("buddy", "Buddy")),
      h("label", { class: "field" }, h("span", { text: "Rival" }), pickMarine("rival", "Rival"))),
    h("label", { class: "field" }, h("span", { text: "Appearance" }), h("input", { type: "text", value: m.appearance, onchange: up(e => { m.appearance = e.target.value.slice(0, 600); }) })),
    h("label", { class: "field" }, h("span", { text: "Personal Agenda" }), h("input", { type: "text", list: "dl-agenda", value: m.agenda, placeholder: P.agendas.length ? "Choose a suggestion or write your own" : "", onchange: up(e => { m.agenda = e.target.value.slice(0, 600); }) }), dl("dl-agenda", P.agendas)),
    h("label", { class: "field" }, h("span", { text: "Signature item" }), h("input", { type: "text", list: "dl-sig", value: m.signature, placeholder: s.eventSignatures[0] || "", onchange: up(e => { m.signature = e.target.value.slice(0, 200); }) }), dl("dl-sig", [...s.eventSignatures, ...P.signatures])),
    s.eventSignatures.length ? h("p", { class: "note", text: `Your field event gives you a signature item: ${s.eventSignatures.join("; ")}. It's used unless you write another.` }) : null));

  /* 7. Gear */
  const gearSel = (list, key, label) => { const sel = h("select", { "aria-label": label, onchange: up(e => { m[key] = e.target.value; }) }, h("option", { value: "", text: "—" }), list.map(v => h("option", { value: v, text: v }))); sel.value = m[key]; return sel; };
  const kitSel = h("select", { "aria-label": "Specialty kit", onchange: up(e => { m.kit = e.target.value; }) },
    h("option", { value: "mos", text: `${mos.n}${mos.gear.length ? "" : " (none listed)"}` }),
    P.gear.nco.length ? h("option", { value: "nco", text: "Sergeant or Staff NCO" }) : null,
    P.gear.officer.length ? h("option", { value: "officer", text: "Officer" }) : null,
    P.gear.pilot.length ? h("option", { value: "pilot", text: "Pilot" }) : null);
  kitSel.value = m.kit;
  const gearCard = h("div", { class: "card" }, h("h2", { text: "7 · Gear" }));
  if (P.gear.basic.length || P.gear.listA.length) {
    gearCard.append(h("div", { class: "row" },
      h("label", { class: "field" }, h("span", { text: "Specialty kit" }), kitSel),
      h("label", { class: "field" }, h("span", { text: "Bonus, list A" }), gearSel(P.gear.listA, "bonusA", "Bonus gear from list A")),
      h("label", { class: "field" }, h("span", { text: "Bonus, list B" }), gearSel(P.gear.listB, "bonusB", "Bonus gear from list B"))));
  } else {
    gearCard.append(h("div", { class: "row" },
      h("label", { class: "field" }, h("span", { text: "Bonus item" }), h("input", { type: "text", value: m.bonusA, onchange: up(e => { m.bonusA = e.target.value.slice(0, 200); }) })),
      h("label", { class: "field" }, h("span", { text: "Bonus item" }), h("input", { type: "text", value: m.bonusB, onchange: up(e => { m.bonusB = e.target.value.slice(0, 200); }) }))),
      h("p", { class: "note", text: `Basic and specialty gear come from your data file, or write them in the notes (${M.REFS.making}, Starting Gear).` }));
  }
  if (s.gear.length) gearCard.append(h("ul", { class: "gearlist" }, s.gear.map(g => h("li", { text: g }))));
  gearCard.append(h("div", { class: "row" },
    h("span", { class: "small", text: m.cash == null ? "Cash: not rolled." : `Cash: $${m.cash}` }),
    P.cash ? h("button", { class: "mini", type: "button", text: m.cash == null ? `Roll ${P.cash}` : "Reroll", onclick: up(() => M.rollCash(P, m)) }) : null));
  root.append(gearCard);

  root.append(h("div", { class: "card" }, h("h2", { text: "Notes" }),
    h("textarea", { "aria-label": "Notes", rows: "4", value: m.notes, onchange: e => { m.notes = e.target.value.slice(0, 4000); persist(); } }),
    h("div", { class: "row" },
      h("button", { class: "btn quiet", type: "button", text: "Randomise the rest", onclick: () => { M.randomise(P, SQ, m); redraw(); } }),
      h("button", { class: "btn quiet", type: "button", text: "Copy as Markdown", onclick: () => copy(M.toMarkdown(P, SQ, m), "#build-status") }),
      armed("Remove this Marine", () => { M.removeMarine(SQ, m.id); MA = SQ.marines[0] || null; redraw(); })),
    h("p", { class: "status", id: "build-status", role: "status" })));
}

/* ---------- sheets ---------- */

function drawSheets() {
  const root = $("#sheets"); root.replaceChildren();
  if (!SQ.marines.length) { root.append(h("div", { class: "card" }, h("p", { class: "small muted", text: "No Marines in this squad yet." }))); return; }
  root.append(h("h2", { class: "print-only squad-title", text: SQ.name }));
  for (const m of SQ.marines) {
    const s = M.sheet(P, SQ, m);
    const who = id => (SQ.marines.find(x => x.id === id) || {}).name || "—";
    root.append(h("article", { class: "card sheet" },
      h("div", { class: "eyebrow", text: `USCMC · ${s.mos.n}${m.commander ? " · unit commander" : ""}` }),
      h("h2", { text: `${s.rank ? s.rank.n : m.rank || ""} ${nameOf(m)}`.trim() }),
      h("div", { class: "sheet-grid" },
        M.ATTRS.map(a => h("div", { class: "sheet-attr" },
          h("div", { class: "k" }, h("span", { text: M.ATTR_LABELS[a] }), h("b", { text: String(s.attrs[a]) })),
          h("ul", {}, M.SKILLS[a].map(k => h("li", {}, h("span", { text: M.SKILL_LABELS[k] }), h("b", { text: String(s.skills[k]) }))))))),
      h("div", { class: "summary" },
        h("div", {}, h("span", { text: "Health" }), String(s.health)),
        h("div", {}, h("span", { text: "Stress" }), String(s.stress)),
        h("div", {}, h("span", { text: "Carries" }), `${s.carry} items (${s.carryMax} max)`),
        h("div", {}, h("span", { text: "Buddy" }), who(m.buddy)),
        h("div", {}, h("span", { text: "Rival" }), who(m.rival)),
        h("div", {}, h("span", { text: "Cash" }), m.cash == null ? "—" : `$${m.cash}`)),
      h("h3", { text: "Talents" }),
      h("ul", { class: "small" }, s.talents.map(t => h("li", {}, h("b", { text: t }), M.talentText(P, t) ? ` — ${M.talentText(P, t)}` : ""))),
      s.events.some(e => e.raw != null) ? [h("h3", { text: "Field events" }), h("ul", { class: "small" }, s.events.filter(e => e.raw != null).map(e => h("li", { text: e.row ? e.row.d || e.row.n : `D66 ${e.raw} (${e.ref})` })))] : null,
      h("h3", { text: "Personal" }),
      h("ul", { class: "small" },
        m.appearance ? h("li", {}, h("b", { text: "Appearance: " }), m.appearance) : null,
        m.agenda ? h("li", {}, h("b", { text: "Personal Agenda: " }), m.agenda) : null,
        s.signature ? h("li", {}, h("b", { text: "Signature item: " }), s.signature) : null),
      s.gear.length ? [h("h3", { text: "Gear" }), h("p", { class: "small", text: s.gear.join(" · ") })] : null,
      m.notes ? [h("h3", { text: "Notes" }), h("p", { class: "small", text: m.notes })] : null));
  }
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
    card.append(h("p", { class: "small" }, h("b", { text: P.name }), ` — ${P.mos.length} specialties, ${Object.keys(P.talents).length} talents, ${Object.values(P.events).reduce((t, e) => t + e.rows.length, 0)} field events, ${P.ranks.length} ranks.`));
    card.append(h("div", { class: "row" },
      h("button", { class: "btn", type: "button", text: "Replace it", onclick: load }),
      armed("Remove it", () => { store.del(KEY.data); location.reload(); })));
  } else {
    card.append(h("p", { class: "small", text: PACK_ERROR ? `The stored file couldn't be read: ${PACK_ERROR}` : "None loaded. You can still build a Marine on a specialty you describe, and field events roll as numbers to look up." }));
    card.append(h("button", { class: "btn primary", type: "button", text: "Load a data file", onclick: load }));
  }
  card.append(st);
  side.append(card, h("div", { class: "card stack" }, h("h2", { text: "Start one" }),
    h("p", { class: "small", text: "The blank template has the shape and no words. Fill it in from your own books." }),
    h("a", { class: "btn", href: "./alien-marine-template.json", download: "alien-marine-template.json", text: "Download the blank template" })));
  if (P.warnings.length) main.append(h("div", { class: "warn" }, h("b", { text: "The file loaded, with these notes:" }), h("ul", {}, P.warnings.slice(0, 40).map(w => h("li", { text: w })))));
  main.append(h("div", { class: "card prose" },
    h("h2", { text: "How the file works" }),
    h("p", { class: "small", text: `A JSON file with format "${M.FORMAT}". The page owns the attributes and skills, the point limits, which event tables a Marine rolls on and what a +1 or a talent does; the file owns the specialties, talents, field events, ranks and gear.` }),
    h("pre", { class: "code", text: `"mos": [ { "id": "rifleman", "n": "…", "d": "…", "key": "agility", "skills": ["survival", "mobility"], "talents": ["…"], "gear": ["…"], "events": "A" } ],\n"talents": { "…": { "d": "…", "effect": { "health": 2 } } },\n"events": { "A": { "rows": [ { "lo": 11, "hi": 13, "n": "…", "d": "…", "mod": { "skill.command": 1 }, "talent": "…", "item": "…" } ] } },\n"ranks": [ { "n": "…", "d": "…", "nco": true } ],\n"gear": { "basic": [], "listA": [], "listB": [], "nco": [], "officer": [], "pilot": [] }` })));
}

/* ---------- tabs ---------- */

const TABS = ["build", "sheets", "data"];
function show(tab) {
  if (!TABS.includes(tab)) tab = "build";
  for (const t of TABS) { $(`#tab-${t}`).setAttribute("aria-selected", String(t === tab)); $(`#view-${t}`).hidden = t !== tab; }
  store.set(KEY.tab, tab);
}
TABS.forEach(t => $(`#tab-${t}`).addEventListener("click", () => show(t)));
$("#go-data").addEventListener("click", () => show("data"));
$("#nodata").hidden = HAVE;

redraw();
drawData();
show(store.get(KEY.tab, "build"));
