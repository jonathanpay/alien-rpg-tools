# ALIEN tools

Browser-based prep tools for *ALIEN: The Roleplaying Game*. Unofficial and unaffiliated — bring your own books. Everything runs in the browser, and what you save stays in it.

Built on the same pattern as `jonathanpay/coriolis-tools`: the page owns the machinery, a private data file owns the words.

## The tools

| Path | What it does |
|---|---|
| `tools/alien-worlds/` | Survey. Rolls a star system, its main world and the colony on it, by the core rules or *Building Better Worlds*, line by line, with every modifier carried down the chain. Keeps a gazetteer of charted space. Saves surveys, copies them as Markdown, prints. |
| `tools/alien-colony/` | Colony Cycle. Keeps a colony campaign in the *Building Better Worlds* style: the colony's six attributes, its command team and its initiatives, and the End of Cycle every six months of game time. Founds a colony from a Survey. |
| `tools/alien-mission/` | Mission Briefing. Rolls a Colonial Marines mission the core rulebook's way (job, mission, objective, complications, reward, and a plot twist if you want one), set on a world from Survey or one you name. Then the debrief: downtime for the squad and for each Marine spending XP. |
| `tools/alien-marine/` | Marine Builder. Builds a squad of Colonial Marines the *Colonial Marines Operations Manual* way: specialty, attributes, skills, a talent, field events, rank, personal details and gear, checked against the build rules as you go. Prints a sheet per Marine and hands the squad to Mission Briefing. |
| `tools/alien-sheets/` | Sheets. Editable, printable sheets for characters, NPCs, ships, colonies and creatures. Brings a Marine in from Marine Builder, and a colony from Survey or Colony Cycle. Data file (optional): `alien-sheets-data/1`, the core rulebook's careers, talents and gear. |

### Survey

Four tabs.

- **Survey.** Two rule sets, picked per survey.
  - **Building Better Worlds** (the default): the stars (a binary or trinary rolls each, and only the orbited star moves the composition), the counts of gas giants, terrestrial planets, ice planets and belts, then the planet's position, radiation, size, atmosphere, climate, hydrosphere, day length, global features and axial tilt; seven regions, each with a terrain and a resource potential; a personality; and the colony's sponsors, primary mission, settled region (the best resources unless you choose), six starting attributes and development level.
  - **Core rulebook:** the star, the counts of gas giants, terrestrial planets, ice planets and asteroid belts, the features of each giant and belt, the main world (size, atmosphere, temperature, geosphere, terrain) and the colony (size, mission, orbital components, factions, allegiance, scenario hooks).
  Reroll any line and the rest keep their dice; the modifiers below it are reworked. Once a table is filled in, any line can be picked by hand.
- **Gazetteer.** The charted systems from your data file, grouped by territory, with stat blocks and Rumour Control folded away for the Game Mother. Search by name, affiliation or resource. "Survey a system like it" starts a survey named after the place.
- **Saved.** Surveys kept in this browser, with backup and restore.
- **Data.** Load your data file, see which tables are filled, download the blank template.

With no data file, every line still rolls: it shows the modified result and where in the book to read it (`24 on Terrain — Core rulebook ch. 12, pp.331–337`).

The tool loads `model.js` and `app.js` by relative path, so it works under any directory — but as an ES module it needs serving over HTTP, not opening as a file:

    python3 -m http.server 8000
    # then http://localhost:8000/tools/alien-worlds/

### Colony Cycle

Five tabs.

- **Colony.** The colony's name, world, sponsors, mission, settled region and hazards; its six attributes and development level; the command team (seven posts, each with the attribute it answers for, its key skill, a name, PC or NPC, and its dice); and the initiatives running now. **From a survey** founds a colony from a Building Better Worlds survey saved in Survey in the same browser: names, mission, sponsors, region, starting attributes, and hazards counted from the data file.
- **End of Cycle.** The four phases, worked out as you go and kept until you close the Cycle:
  1. **Incidents:** a D66, one more for each hazard, keeping the highest.
  2. **The command team:** each officer rolls their dice. A six is a success; none drops their attribute, one holds it, two or more raise it. The Supervisor moves two random attributes instead.
     - Assistance adds up to three dice, and installations add theirs.
     - Successes rolled at the table can be typed in.
     - An officer with no dice holds an empty post and doesn't roll.
  3. **Grow or decline:** the level before and after, and failure if an attribute reaches zero.
  4. **Initiatives:** choose those for the Cycle to come, against what the level allows.

  Any line can be rerolled. Installations that pay out every Cycle, reroll an incident or push a roll do so here.
- **Initiatives.** Every policy, installation and project in your data file, by attribute, with **Commission now** for founding the colony or when the GM allows one mid-Cycle.
- **Log.** Every closed Cycle: what happened, attributes before and after, and the level.
- **Data.** Load the data file; download the blank template.

How initiatives are applied is a reading of the rules worth knowing:
- A policy's or project's attribute changes apply once, when it's commissioned, and are not repeated each Cycle.
- An installation pays its one-off cost when it's built. After that its effect is always on.
- Policies hold their slot for two Cycles, projects for one, installations for good.

Colonies save in this browser as you go. Export and restore a backup from the side panel.

### Mission Briefing

Three tabs.

- **Briefing.** An operation name (the page's own two-word list, or type one), the site, and the mission.
  - **Site:** taken from a survey saved in Survey in the same browser, or named by hand. A survey's named results are copied in, so the briefing keeps them if the survey changes.
  - **The mission:** the job, the mission type (with its write-up from the *Colonial Marines Operations Manual*, where the data file has it), the objective, the complications, the reward, and a plot twist if ticked.
  - The job row sets how many complications to roll and the pay dice. Without a job table, choose 0–3 complications yourself.
  - Every line can be rerolled or picked by hand. **Roll it all again** keeps the site, the squad and the notes.
- **Debrief.** The squad roster. Marines not spending XP share one squad downtime event (2D6). Each Marine spending XP rolls a personal one (D6). A new briefing carries the squad over.
- **Data.** Load the data file; download the blank template; see which tables it fills.

Any table the data file leaves out still rolls, and shows the number and the page to read it on. Briefings save in this browser as you go, with backups from the side panel.

### Marine Builder

Three tabs.

- **Build.** Seven steps, each checked as you go. A box at the top lists whatever breaks the rules, or says the Marine is built to them.
  1. **Marine and specialty.** Name, specialty (MOS), rank, and whether this is the unit commander.
  2. **Attributes.** 14 points, 2 to 4 each, up to 5 in the specialty's key attribute.
  3. **Skills.** 10 points. At least 1 in Close Combat, Stamina, Ranged Combat, Mobility and both specialty skills; up to 4 in specialty skills, 3 in the rest.
  4. **Talent.** One from the specialty's list. An NCO may take an Officer talent instead.
  5. **Field events.** Enlisted Marines roll on table A. NCOs (the unit commander, or a Lance Corporal and up) roll A and B. Pilots and crew chiefs roll C instead. Any +1, talent, item or signature item the event gives goes onto the sheet. Two Marines in a squad can't share an event, and an event that would lift a score past 5 isn't applied: both are flagged to roll again.
  6. **Personal.** Appearance, personal agenda, Buddy and Rival from the squad, signature item.
  7. **Gear.** The basic kit, the specialty kit (or swap in the NCO, Officer or Pilot kit), one item from List A, one from List B, and starting cash.
  - **Random Marine** and **Randomise the rest** roll a legal Marine; adjust from there.
- **Sheets.** A card per Marine with the totals worked out: Health (Strength, plus talents such as Tough), carrying capacity, talents with their text, field events and gear. **Print sheets** prints these alone.
- **Data.** Load the data file; download the blank template; see what it fills.

Without a data file you describe your own specialty (key attribute and two skills), name your talent, and field events roll as numbers with the page to read them on. Squads save in this browser as you go, with backups from the side panel. **To Mission Briefing** writes the squad into the open briefing's debrief roster.

### Sheets

Five kinds of sheet, each kept in this browser, exported, backed up and printed on A4, black on white:

- **Character.** Name, career, human or synthetic, rank or post, buddy, rival, signature item, appearance and personal agenda. The four attributes, each with its three skills. Health now, Health from talents, stress level (gone for a synthetic) and rads, permanent ones among them. The four conditions and four consumables. Armour, weapons and gear with sizes, talents, critical injuries, experience, story points and cash.
- **NPCs.** A cast of up to a hundred, each with attributes, Health, skills, talents and gear.
- **Ship.** The stat line (length, crew, FTL rating, signature, thrusters, Hull, Armour rating, cost), hull damage, running silent, sensors or engines down, the crew posts of space combat, armaments, modules, component damage and cargo.
- **Colony.** Who, where and for whom; the world; the six Building Better Worlds attributes if it has them; who runs it, factions, what's in orbit, hooks and places.
- **Creature.** Speed, Health, Armour rating, skills, special abilities and a D6 table of signature attacks.

The sheets do the core rulebook's arithmetic. A character's Health is Strength plus whatever talents add. The carry limit is twice Strength, and anything over it is over-encumbered, up to four times Strength. Heavy items take two slots (or three or four), light ones half and tiny ones none. Food and water weigh one item for 1–4 points of supply, two for 5–8, and one more for every four beyond. An item with no size isn't counted, and the sheet says how many are like that. A ship's signature drops one step with its sensors down and two with its engines down, and a jump takes parsecs times its FTL rating in days. Attributes outside 1–5 (8 for a synthetic) and skills outside 0–5 get a warning, not a block.

**Bring in** copies from the other tools in the same browser:

- **Marine Builder:** a Marine becomes a Character, with field events, talent and kit already applied, and buddy and rival by name.
- **Survey:** a survey becomes a Colony. Every result its data file names goes into the world's notes, and the colony's allegiance, size, mission, factions, orbital components, hooks, sponsors and attributes go into their fields.
- **Colony Cycle:** a colony comes across with its attributes, development level and command team.

**The data file** (`alien-sheets-data/1`, optional) holds the core rulebook's nine careers, its talents and its gear. Load it on the Data file card and the sheet gains drop-downs. Picking a career marks its key attribute and key skills with ◆ and shows its talents, cash, gear choices, personal agendas, signature items and typical names. Picking a talent, weapon, armour or item fills the rest of its row (text, damage, range, rating, size) without overwriting anything you've typed. Career gear is shown as text only, since the career lists name items differently from the gear tables. Marine Builder's pack, if loaded, adds its weapons and talents to the same lists. `alien-sheets-data-template.json` is the empty shape.

These are copies: change the sheet and the other tool keeps its own. The page imports the other tools' `model.js` by relative path, so this only works with them beside it, as on the site.

Storage: `alien-sheets-v1`. Backups are `alien-sheets-backup/1`, checked in full before anything is added, with new ids and only plain strings, numbers and booleans accepted. The data file is kept under `alien-sheets-data`. The other tools' keys are only read.

## Private data

The tables and the gazetteer are book text. **They are never committed here, and the tool ships with none.** They live in the private `jonathanpay/alien-rpg` repository under `Tools Data/`, as `alien-worlds-data.private.json`, and are loaded in the browser, where they're held in that device's localStorage only. Colony Cycle's is `alien-colony-data.private.json` (format `alien-colony-data/1`), from the same folder: the development levels, the incident table, all 72 initiatives with their effects, and the Survey results that count as hazards. Nothing is fetched from the network.

| Tool | File | Format |
|---|---|---|
| `tools/alien-worlds/` | `alien-worlds-data.private.json` | `alien-worlds-data/1` |
| `tools/alien-colony/` | `alien-colony-data.private.json` | `alien-colony-data/1` |
| `tools/alien-mission/` | `alien-mission-data.private.json` | `alien-mission-data/1` |
| `tools/alien-marine/` | `alien-marine-data.private.json` | `alien-marine-data/1` |
| `tools/alien-sheets/` | `alien-sheets-data.private.json` | `alien-sheets-data/1` |

`tools/alien-worlds/alien-worlds-template.json` is the empty skeleton: every table id, its dice, one row per possible result, and no words. It's committed on purpose. `model.js` builds it (`blankTemplate()`), and a test fails if the committed file and the model ever disagree.

### What the page knows, and what it doesn't

The transcriptions in `alien-rpg` give the generator's structure from core rulebook chapter 12 — the tables, their order, most of their dice, and the base counts of a system's bodies (gas giants D6−1, terrestrial D6, ice D6+1, belts D6−3) — but not the table entries. So:

- Tables are one row per result. Where the book gives a result a range, type it into each row of the range or merge the rows by editing `lo` and `hi`.
- Three tables are marked **provisional**, because the transcriptions don't confirm their dice: star type (the book lists six types but gives no roll), colony size and orbital components. The Data tab flags them. A pack can set any table's dice, and the page rolls what the pack says.
- The modifiers between tables — what a star type does to the counts, what size does to atmosphere — aren't in the transcriptions either. Each row can carry them as machinery:

```json
{ "lo": 2, "hi": 3, "n": "…", "mod": { "world.atmosphere": -2, "count.gas": 1 } }
{ "lo": 2, "hi": 4, "n": "…", "use": { "world.terrain": "world.terrainIce" } }
{ "lo": 7, "hi": 9, "n": "…", "rolls": { "colony.faction": "D3", "colony.orbital": "1" } }
```

`mod` adds to later rolls on the named tables or body counts. `use` rolls a different table in place of one, which is how a frozen world gets ice terrain. `rolls` sets how many times a colony table is rolled (factions default to one, orbitals to none). A modifier on a D66 table steps along its 36 results, so 36 + 1 is 41.

- The system chart's order — rocky worlds, a belt, giants, then ice — is the page's sketch. The core generator doesn't place bodies, and the page says so.
- The *Building Better Worlds* tables (`bbw.*`) are filled in the private pack from the book's full-text appendix by `Tools Data/build/build-bbw.mjs` in `alien-rpg`. They use a little more machinery:

```json
{ "lo": 4, "hi": 7, "n": "…", "then": "3D6*2", "unit": "hours" }
{ "lo": 2, "hi": 3, "n": "…", "at": "moon", "mod": { "bbw.world.size": -4 } }
{ "lo": 11, "hi": 16, "n": "…", "mod": { "attr.potential": 2, "attr.spirit": -2 } }
```

  `then` is a follow-up roll the page makes and shows (dice multiplied together; `D666` reads three dice as digits). `at` places the main world on the chart: `moon` beside a gas giant, or its number out from the star. Regional terrain and resource potential take their modifiers on the tens die, so +1 turns 34 into 44 and results run past 66; each region's terrain moves only its own resource roll. A modifier of 50 or more forces the first row and shows as "set by an earlier result", which is how a tidally locked world gets no tilt. The colony's six attributes are D3+1, moved by `attr.*` modifiers from the mission and the settled region and never below 1, and the development level is looked up by their total (`"dice": "total"`).
- The command team, initiatives and the colony cycle aren't in Survey: they're Colony Cycle's.

### The guard

`tests/private-data.test.mjs` fails if a tracked file declares a book-derived format, if a tracked file is named `*.private.*`, if a committed `*-template.json` carries any words, a gazetteer, initiatives, hazards, careers or gear, or if `.gitignore` loses its rules. Add a tool's format to `BOOK_FORMATS` when it gains a data file. It's the Coriolis guard, carried over.

## Tests

    node --test "tests/*.test.mjs"

Node 22 or later, no dependencies. Machinery tests run against `tests/fixtures/alien-worlds.sample.json`, an invented pack: the dice, chaining, modifiers, D66 stepping, `use` and `rolls`, rerolls and picks, gaps, saved-survey validation and Markdown. The Building Better Worlds machinery, all of Colony Cycle's (phases, officers, installations, closing and failing a Cycle, saved colonies), Mission Briefing's (job, pay, complications, picks, downtime, saved briefings, Markdown), and Marine Builder's (every build rule, NCO and crew event tables, event modifiers and the cap at 5, duplicate events, Health and carrying, random Marines, saved squads, Markdown) are tested against invented packs inside the test files.

Five tests read the real packs and skip without them. One founds a colony from a Survey and plays fifty Cycles; another briefs fifty missions on a surveyed world; another rolls thirty random squads and checks every Marine is legal. Point `ALIEN_DATA` at the folder, or keep an `alien-rpg` clone beside this one:

    ALIEN_DATA="../alien-rpg/Tools Data" node --test "tests/*.test.mjs"
