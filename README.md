# ALIEN tools

Browser-based prep tools for *ALIEN: The Roleplaying Game*. Unofficial and unaffiliated — bring your own books. Everything runs in the browser, and what you save stays in it.

Built on the same pattern as `jonathanpay/coriolis-tools`: the page owns the machinery, a private data file owns the words.

## The tools

| Path | What it does |
|---|---|
| `tools/alien-worlds/` | Survey. Rolls a star system, its main world and the colony on it, line by line, with every modifier carried down the chain. Keeps a gazetteer of charted space. Saves surveys, copies them as Markdown, prints. |

### Survey

Four tabs.

- **Survey.** The star, the counts of gas giants, terrestrial planets, ice planets and asteroid belts, the features of each giant and belt, the main world (size, atmosphere, temperature, geosphere, terrain) and the colony (size, mission, orbital components, factions, allegiance, scenario hooks). Reroll any line and the rest keep their dice; the modifiers below it are reworked. Once a table is filled in, any line can be picked by hand.
- **Gazetteer.** The charted systems from your data file, grouped by territory, with stat blocks and Rumour Control folded away for the Game Mother. Search by name, affiliation or resource. "Survey a system like it" starts a survey named after the place.
- **Saved.** Surveys kept in this browser, with backup and restore.
- **Data.** Load your data file, see which tables are filled, download the blank template.

With no data file, every line still rolls: it shows the modified result and where in the core rulebook to read it (`24 on Terrain — Core rulebook ch. 12, pp.331–337`).

The tool loads `model.js` and `app.js` by relative path, so it works under any directory — but as an ES module it needs serving over HTTP, not opening as a file:

    python3 -m http.server 8000
    # then http://localhost:8000/tools/alien-worlds/

## Private data

The tables and the gazetteer are book text. **They are never committed here, and the tool ships with none.** They live in the private `jonathanpay/alien-rpg` repository under `Tools Data/`, as `alien-worlds-data.private.json`, and are loaded in the browser, where they're held in that device's localStorage only. Nothing is fetched from the network.

| Tool | File | Format |
|---|---|---|
| `tools/alien-worlds/` | `alien-worlds-data.private.json` | `alien-worlds-data/1` |

`tools/alien-worlds/alien-worlds-template.json` is the empty skeleton: every table id, its dice, one row per possible result, and no words. It's committed on purpose. `model.js` builds it (`blankTemplate()`), and a test fails if the committed file and the model ever disagree.

### What the page knows, and what it doesn't

The transcriptions in `alien-rpg` give the generator's structure from core rulebook chapter 12 — the tables, their order, most of their dice, and the base counts of a system's bodies (gas giants D6−1, terrestrial D6, ice D6+1, belts D6−3) — but not the table entries. So:

- Tables are one row per result. Where the book gives a result a range, type it into each row of the range or merge the rows by editing `lo` and `hi`.
- Five tables are marked **provisional**, because the transcriptions don't confirm their dice: gas giant features, asteroid belt features, colony size, orbital components and colony allegiance. The Data tab flags them. A pack can set any table's dice, and the page rolls what the pack says.
- The modifiers between tables — what a star type does to the counts, what size does to atmosphere — aren't in the transcriptions either. Each row can carry them as machinery:

```json
{ "lo": 2, "hi": 3, "n": "…", "mod": { "world.atmosphere": -2, "count.gas": 1 } }
{ "lo": 2, "hi": 4, "n": "…", "use": { "world.terrain": "world.terrainIce" } }
{ "lo": 7, "hi": 9, "n": "…", "rolls": { "colony.faction": "D3", "colony.orbital": "1" } }
```

`mod` adds to later rolls on the named tables or body counts. `use` rolls a different table in place of one, which is how a frozen world gets ice terrain. `rolls` sets how many times a colony table is rolled (factions default to one, orbitals to none). A modifier on a D66 table steps along its 36 results, so 36 + 1 is 41.

- The system chart's order — rocky worlds, a belt, giants, then ice — is the page's sketch. The core generator doesn't place bodies, and the page says so.
- *Building Better Worlds* chapter 17 expands the generator (planet position, radiation, colony attributes, initiatives, the colony cycle). The transcription summarises that chapter without its tables, so none of it is here yet.

### The guard

`tests/private-data.test.mjs` fails if a tracked file declares a book-derived format, if a tracked file is named `*.private.*`, if a committed `*-template.json` carries any words or a gazetteer, or if `.gitignore` loses its rules. Add a tool's format to `BOOK_FORMATS` when it gains a data file. It's the Coriolis guard, carried over.

## Tests

    node --test "tests/*.test.mjs"

Node 22 or later, no dependencies. Machinery tests run against `tests/fixtures/alien-worlds.sample.json`, an invented pack: the dice, chaining, modifiers, D66 stepping, `use` and `rolls`, rerolls and picks, gaps, saved-survey validation and Markdown.

One test reads the real pack and skips without it. Point `ALIEN_DATA` at the folder, or keep an `alien-rpg` clone beside this one:

    ALIEN_DATA="../alien-rpg/Tools Data" node --test "tests/*.test.mjs"
