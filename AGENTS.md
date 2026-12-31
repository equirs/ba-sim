# Working on BA Sim

A guide to the code for people and AI tools. The [README](README.md) covers what the project is and how to run it. File
an issue or ask the owner before you open a pull request.

## Layout

| Folder                                         | Contents                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/ba-sim`                                   | The public scripting API: `core`, `mechanics`, `tiles`, `utils` and `presets` |
| `src/sim`                                      | The game's state and rules, advanced one 0.6 second tick at a time            |
| `src/scripting`                                | Runs scripts, sandboxes them, and limits what each player sees                |
| `src/strategies`                               | The built-in scripts by wave, and `catalog.ts`, which lists the presets       |
| `src/script-library`                           | Scripts that users save or import                                             |
| `src/editor`                                   | The script editor page                                                        |
| `src/render`                                   | The 2D and 3D views of the arena                                              |
| `src/gui`                                      | The game client's interface, drawn on a canvas                                |
| `src/ui`                                       | The page around the game: panels, settings, plugins, tutorials                |
| `src/restart`                                  | Plays restarted waves in a Web Worker                                         |
| `src/engine`, `markers`, `metronome`, `assets` | Real-time ticks, tile markers, metronome sounds, art loading                  |
| `src/api-docs`                                 | The TypeDoc plugin for the API reference                                      |
| `tools`                                        | Command line tools                                                            |

`src/main.ts` starts the page. `index.html` is put together from the `.html` partials next to the code that uses them.

Imports go one way: `ba-sim` imports nothing outside its folder, `sim` only imports `ba-sim`, and `scripting` builds on
both. Tests can break this rule. `sim` never touches the DOM, so tests and workers run it without a page.

## Where to make a change

- **A game mechanic:** `src/sim`. Numbers that scripts also need go in `src/ba-sim/mechanics.ts`. Read the file's
  entries in [docs/sources.md](docs/sources.md) first, since most values come from logs or tests in the real game. Add
  an entry with your evidence.
- **A strat:** `src/strategies/w<wave>`. Code shared by a preset's scripts goes in `src/ba-sim/presets`.
- **A strat's tests:** results go in `*.strat.test.ts` (e.g. the wave ends at 42.0). What a script does goes in
  `*.test.ts` (e.g. the healer stays out of sight), even if the test checks it by an end time.
  Play these with `playFixed`, which takes each runner's moves, healer's targets and calls instead of a seed. To find the
  choices for a situation, run `npm run fix-seed -- Standard 9 1-60 --note "led healers around"`.
- **A helper for any strat:** `src/ba-sim/utils`, exported from its package file (e.g. `utils/healer.ts`).
- **An API function:** `src/ba-sim/core` declares it, and `src/scripting/api` implements it. Once the site is deployed, add
  changes that can break scripts to [docs/breaking-changes.md](docs/breaking-changes.md).
- **A plugin's settings:** one partial for each in `src/ui/plugins/panels`.
- **A BA term:** `src/ui/tutorials/glossary.html` for terms a player might look up, or "BA terms" below for basics that
  every player knows.

## Easy to get wrong

- Script steps need `yield*`. A call like `d.walkTo(tile(45, 35))` does nothing without it. A lint rule catches this.
- Built-in scripts can only import the modules in `SCRIPT_MODULES` (`src/scripting/sandbox/script-module.ts`). A sibling
  import works in some tests but breaks the page.
- Scripts only get what a real player could see or work out: penance in render distance, calls they heard, teammates'
  chat. Don't pass them the sim's own state.
- An npc's target is a guess from the way it faces (`likelyTarget` in `src/ba-sim/utils/penance`). It's usually right,
  but use `watchTargets` or `checkFollowsMe` where a wrong one would cost a lot.
- Dropped food only shows to the player who dropped it, so `runner.target` is null for the defender's teammates. They
  guess with `runnerFood`, from the tiles the script passes to `expectFood`. A new preset needs its list in
  `src/ba-sim/presets/food-spots.ts`.
- Times are in seconds unless the name ends in `Tick`, `Ticks` or `On`. A strat's time is when the player clicks, and
  the click takes effect a tick later.
- Tiles use the game's coordinates within its map region, with y pointing north. BaSim's y is 8 lower.
- The arenas in `src/sim/map/data` are collision dumps from the game: region 7509 for waves 1-9 and 7508 for wave 10.
- Seeds give the same wave each time, but a small change to a script or to the order of random rolls changes the
  outcome. Judge a strat over many seeds, not one.
- Vitest can miss a new file in `src/strategies` or `src/ba-sim`. Run `npx vitest --clearCache` if a test can't find it.

## BA terms

These are the basics that the site's glossary leaves out since they're obvious to players, but may not be to AI models.
Read `src/ui/tutorials/glossary.html` too before you work on strats.

**Team and waves**

- **att, def, coll, heal:** attacker, defender, collector and healer. Attackers kill fighters and rangers, defenders
  kill runners, collectors pick up and load eggs, and healers poison the penance healers.
- **Penance:** the monsters, which are runners, healers, fighters and rangers. "Healer player" is the role, where it
  could be confused with a penance healer.
- **Preset:** a built-in team of scripts that plays one strat.
- **Tick:** one game turn, 0.6 seconds. 30.6 is a tick after 30.0.
- **6s, 12s, 18s:** penance by spawn time, e.g. the 18s healer spawns 18 seconds in. With no penance type given, it
  usually means a healer.
- **Call:** what a role's partner announces with their horn: a food for the defender and healer, an attack style for the
  attackers, an egg color for the collector.
- **Call change:** when the calls switch, first at 30.6 and then every 30 seconds. A stall holds it back.
- **First, second, last call:** the stretches between call changes. The wave ends in the last call.
- **Wave end check:** the spawn check that ends the wave, once every penance is dead.
- **Lobby walk:** walking as the wave ends, so the player is already moving in the next lobby.

**Runners and the trap**

- **Good food, bad food:** food that matches the call, or doesn't. A runner says "Chomp" after good food and "Blughhh"
  after bad. Bad food sends it off for a while before it looks for food again.
- **Trap:** kills runners that eat good food next to it. A repair takes logs and a hammer, and lasts for 2 runners, or
  more if they eat together. "Logs" is also the spot north-west of the trap where they spawn.
- **Trap food:** the food next to the trap that runners die on, usually north or north-west of it. Center food is on the
  trap's own tile.
- **Distraction food:** food away from the trap that keeps a stack of runners busy while one of them dies, or draws
  crashed runners off a trap food tile.
- **Standing on trap food** makes runners wait beside it instead of eating. **Stepping off** at the right tick lets them
  eat.
- **Stack:** several runners on the same tile, or walking together.
- **Reverse trail:** trail food for runners that come from the other way, e.g. 3 north of the cannon on W3 Eggless.

**Healers**

- **Poison:** each food hits for 4. Then the poison hits every 3 seconds, from 4 down, dropping by 1 after every 5 hits.
- **Loop:** when the defender leads a healer around and loses it back in the northeast, e.g. the 12s on Blue 9 or the 6s
  on W8 X. It isn't a term for runners.
- **Wandering, narnia:** a healer with no target and no runner near it, often far to the west. The two words are mostly
  interchangeable. Don't call it "crashed", which is only for runners.
- **3x left click restock:** taking the called food 3 times, then left-clicking to stock. A "5x restock" is takes only.

**Eggs**

- **Red** hits its target for 3 and penance near it for 1 or 0. A direct red is aimed at the healer itself, not splashed
  onto it.
- **Green** poisons. One on a clean healer hits once, and a second one keeps going.
- **Blue** stuns. On a runner or healer that just died, it makes a zombie.
- **Convert:** to change an egg's color at the converter, from blue to green or green to red. Eggs can break.
- **Hopper:** where eggs are loaded. The hoppers share a limit of 5 eggs of each color.

**Attacking**

- **Claw spec:** the dragon claws' special attack, used on fighters and rangers as they spawn.
- **Dark bow:** slow but hits hard, for finishing the last fighter or ranger.
- **msb:** the magic shortbow (i). Its special attack fires two arrows.
- **Venator bounce:** the venator bow's arrow jumps to penance within 2 tiles of the one it hits.
- **Run-up:** the path north at the start of the wave, usually along the west side.
- **Safe zone:** a spot by the cannon that's out of the healer spawn's sight.
- **Wrong style:** attacking against the call. It deals no damage and hits the attacker for 2.
- **Break:** when a hit, a loaded egg or a death closes the scroller's interface.

## Before you finish

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
```

After a change to a mechanic, a helper or a strat, compare every preset's wave ends with a run from before it:

```sh
npm run baseline -- before.json 100               # before the change
npm run baseline -- after.json 100 before.json    # after it
```

Save the JSON files outside the repo.

## Style

- Keep files under 300 lines. Functions should be simple and under 60 lines, which ESLint checks.
- Split up folders that get crowded.
- Prefer clear names over redundant comments. Comment on what would surprise a reader, in a sentence or two.
- Write in plain, active American English, and keep sentences under 35 words. Skip em dashes, metaphors and
  personification.
- Don't describe what the code used to do, and don't cite where a rule came from. The latter belongs in `docs/sources.md`.
- In built-in scripts, write to the player, in BA shorthand (e.g. "stand on trap food until 30.0"). API docs use full
  terms.
- Style new UI with the shared controls and colors in `src/ui/base.css`.
