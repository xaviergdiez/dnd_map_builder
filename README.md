# D&D Battle Map Builder

A battle map builder for 5e, run from a browser and projected under physical
miniatures. Build a dungeon by stamping tiles or painting squares (or generate
one), lay doors, cover, hazards and fog, then pick **a weapon or a spell** and
the map casts what it does: range bands and disadvantage for a longbow, the
20-foot burst of a Fireball, the cone of Burning Hands, the line of a Lightning
Bolt, the aura of Spirit Guardians — trimmed by the walls and doors between.

Nothing is drawn for a combatant. The miniatures on the table are the
combatants; the map shows what a model cannot.

## Run it

```sh
npm install
npm run dev          # http://localhost:5173
```

Maps and generated grounds are kept in your browser's `localStorage`. There is
no account and no server for them. **Project in a window** opens the map in a
second window for a projector; **H** hides the toolbars and **F** / **P** take
that window full screen.

Image generation for grounds, and reading a photographed sketch, are the only
things that need a server:

```sh
npm i -g vercel
GEMINI_API_KEY=... vercel dev
```

It has no sign-in, so deploy it only where the people who can reach it are the
people you would hand your key to. Uploading a floor of your own works without
it. See [TEXTURES.md](TEXTURES.md).

## Deploy

Vite preset, nothing to override: build `npm run build`, output `dist`. The one
function, `api/generate-texture.js`, is picked up from `api/` and allowed 60 s
by `vercel.json` (an image call can outlast the 10 s default).

Set `GEMINI_API_KEY` in the project's environment variables to turn on image
generation, and **protect the deployment first** (Settings → Deployment
Protection): the endpoint has no sign-in of its own, so on a public URL anyone
could spend your key. Leave the variable unset and the rest of the app works
unchanged.

## Build and play

The toolbar has two tabs. **Build** draws the map: tiles, floor, doors, cover,
hazards, foliage and the **starting room** (the flag tool). **Play** runs it:
turn the fog on and the map opens on the starting room, everything else dark.
Click a door on the map to open it, jam it or shut it; opening one lights the
room beyond, and shutting it hides that room again, not the way back, as if the
party had fallen back and pulled it to.

**Right-click** any square for what it can be given without picking a tool:
a door of any kind, fire, poison or acid, a cloud of fog or foliage (1×1 to
7×7), a marker, or the monster named in the Contacts bar. The same menu sets
the door under the pointer to open, closed or jammed, and starts the overlay
(cast or fire from here, aim at here, with the range band read out), so it all
works with the toolbars hidden for the projector. A click with the Fog, Hazard
or Marker tool lifts whatever is on the square.

## Sketch a map

The **Sketch** tool (first on Build) lets you draw what you mean instead of
rolling seeds. Pick a pen over the map:

- **Room**: draw a loop. One that fills its corners is a room, a rounder one a
  chamber or cave of exactly the squares inside the line.
- **Passage**: a line from one room to another, with doors or open.
- **Wall**: a line across a room to split it, laid on the nearest grid lines.
- **Mark**: touch a room for the start, an objective, a hazard or a feature
  (treasure, trap); across a passage for a lock; on a wall for a door in it.
- **Eraser**: click a stroke to take it off.

The panel under the map says how the sketch was read. **Generate from sketch**
builds the map: rooms where you drew them, corridors routed along your lines,
doors where they meet. **Add to the map** builds the sketch into the map as it
is, keeping everything on it. Two layouts: **Dungeon** (straight corridors,
wooden doors) and **Caverns** (the same rooms worn into caves, wandering
tunnels, narrow passages where they meet). The sketch and its seed stay with
the map, so the same sketch makes the same map again.

**From a picture**, folded under the sketch panel, lays a photograph of a paper
plan (or a map from a book or a game) under the sketch to trace with the pens.
**Read it** sends the picture to Gemini, which reads its rooms, the ways between
them, starts, objectives, locks, hazards, treasure and traps into strokes for you
to check and correct before generating. Moving the picture moves the sketch
with it. The picture itself is never kept with the map. Reading uses the same
server function and `GEMINI_API_KEY` as ground generation, so the same warning
about protecting the deployment applies.

**Grow from an example**, folded under the sketch panel, grows a whole map from
a few rooms: paint them (up to 24 squares a side) and take what is painted, or
pick a stock example (goblin warren, ruined halls). It copies the texture of the
example, room sizes, wall thickness and how doors sit, using wave function
collapse, then joins islands with corridors and merges rooms too small to be
worth a fog click. Good for warrens and ruins; for a map with a shape in mind,
sketch it.

The **Generate** panel has a new style, **Natural caves**: real caves grown by
cellular automaton and cut into caverns at their narrow necks, each neck a
narrow passage the fog stops at.

## Thin walls

The **Thin wall** tool puts a wall on a grid line between two squares that are
both floor: a partition across a hall, or the wall between two rooms drawn side
by side. Click a line to put one up or take it down, drag for a run. The fog,
line of sight and spell areas all stop at it, and a door placed against it
stands in it as its doorway.

## How it looks

Walls are drawn as structure, the way the Rogue Trader builder draws them: each
ground has its own wall material (dressed stone, crypt marble, tavern timber,
hedge, ice), lit from the top left with a pale edge, a dark edge and an accent
trim, and they cast a soft shadow onto the floor. Partitions are thinner than
outer walls. Each room lays the floor tile its own way round, so the repeat of a
big map disappears, and a faint grime breaks it up further. Under **Grid, scale
and light**, **Walls** draws the outer wall square, with cut corners, or worn
into rock; caves (Natural caves, or a sketch in the Caverns layout) pick rock on
their own. It is only the picture: every rule stays on the squares.

## Trigger zones

The **Trigger zones** tool (on both tabs) paints squares that do something when
the party gets there: a pit, a glyph of warding, an alarm, the room where the
ambush waits. On **Build**, paint a zone and fill it in, by hand or from a
ready-made trap (hidden pit, alarm, glyph of warding, poison gas room, ambush,
darkness, portcullis, collapsing roof, fire jets). A zone goes off **when the
party steps in** (the square you reveal as where they stand) or **when the party
first sees it**, and can:

- lift the fog off its room, and bring out the contacts waiting in it
- slam its room's doors, lock them, or open them
- change its room's light (darkness falls, and the room is drawn dark)
- set a hazard on its own squares, or fill its room with fog or smoke
- make a noise, which pings what is hidden within earshot
- show you a note: what happened and what to roll

Zones are drawn on your screen only, never on the projected window, and the
note appears on your screen too. On **Play**, click a zone (or right-click it)
to spring it by hand. Starting play from the starting room arms every trap again.
The DCs follow the DMG's trap guidance for levels 1 to 4; anything that is the
table's own number says **House**.

## What the overlay knows

| Picks | Draws |
| :-- | :-- |
| A melee weapon | its reach: 5 ft, or 10 ft with the Reach property |
| A ranged or thrown weapon | normal and long range rings; long range is **disadvantage**, past it **no attack** |
| A spell with a range | a ring to its reach, and the lane to the target |
| A spell with an area | a **sphere** (burst at the target, or an aura on the caster), a **cone** with the 5e flat end, a **cube** or a **line** |

On every lane it reports the distance in feet, the band, what stands in the
way (a shut door, a pillar, fog) and the target's **cover** — half (+2),
three-quarters (+5) or total — from a low wall, a barrel stack or a pillar.
Distance is the straight line between square centres (the PHB's true-distance
variant), and a square is 5 ft unless you say otherwise under **Grid, scale
and light**.

**Rules data** comes from [dnd-data](https://github.com/nick-aschenbach/dnd-data):
the Player's Handbook weapons, the Wizards of the Coast monsters (for contacts) and spells (one row per
spell, however many books print it), reduced to the geometry above plus save and
damage. Descriptions are deliberately left
out; the map is not a rules reference. Regenerate with `npm run rules`.

**What is house, not 5e:** noise radii, how far sight reaches into fog and
foliage (5e has only "lightly" and "heavily obscured"), and the 30 ft sense
sweep. They are plain tables in `src/awareness.js` and `src/battlemap.js` that a
table can edit.

## Layout

```
src/rules.js         the 5e rules: range bands, cover, what an overlay is
src/battlemap.js     the map: themes, tiles, doors, cover, geometry, templates
src/mapgen.js        dungeon, catacomb and cavern generator (seeded)
src/sketchplan.js    the sketch: pens, marks, layouts, and the plan it is read into
src/sketchread.js    reading strokes (or a picture's reading) into a plan
src/plandeck.js      building a map from a plan: rooms, routed corridors, doors
src/caverns.js       caves cut into caverns at their necks (Caverns layout, Natural caves)
src/wfc.js           growing a map from a painted example (wave function collapse)
src/maplook.js       how the map looks: wall materials, room-turned floors, grime, outlines
lib/sketchprompt.js  reading a photographed sketch into a plan (prompt + reader)
src/sketchpicture.js the picture under the sketch, shrunk and sent to be read
src/triggers.js      trigger zones: the record and the ready-made traps
src/triggerfire.js   springing a trigger: what changes on the map
src/terrain.js       procedural ground from a sentence ("a swamp with a river")
src/BattleMap.jsx    the canvas and the controls
src/data/*.json      weapons and spells, written by scripts/build-rules.mjs
scripts/             rules build, texture generator, texture installer
lib/mapprompt.js     the fixed clauses wrapped around a ground description
api/                 the one serverless function (image generation, sketch reading)
```

Each module has a `*.check.mjs` beside it. `npm run check` runs them all.

## Scripts

| | |
| :-- | :-- |
| `npm run dev` / `build` | the app |
| `npm run check` | every self-check |
| `npm run rules` | rebuild the weapon and spell tables from `dnd-data` |
| `npm run textures` | rebuild the ten built-in floors |
