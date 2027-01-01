# BA Sim

A free and open source browser simulator for the Barbarian Assault minigame in Old School RuneScape. Hosted at
[basim.app](https://basim.app).

This is not a full OSRS engine or a private server; for the foreseeable future, I'm keeping it a static site.
This is a fan-made project unaffiliated with Jagex. All of the 3D assets and some 2D interfaces are Jagex property
(and are not hosted here).

![Wave 5 main attacker POV](docs/screenshot.png)

## Features

- All roles playable in real time or by manually stepping through ticks
- Freely switchable POVs during the wave
- Scripted teammates for automating nearly every common strategy (in duo attacker)
- Replayable timeline that can be paused, stepped through, or rewound (can also go back in time and redo actions)
- Customizable conditions: runner moves, healer wander behavior, etc. Can repro waves exactly with exported conditions
- Documented scripting API with an in-browser editor, with hooks that mark progress and highlight tiles during replays
- Tutorial system that displays explanatory info during the wave, built into the scripting API
- 2D view mode that can be used to play without any Jagex art

## Unmodeled stuff

- **Penance Queen:** wave 10 ends after the normal penance die. Wave 10 scenery used for the queen does nothing.
- **Full rounds:** the sim plays one wave at a time starting from inside the wave. There are no lobbies or rewards points.
- **Scenery:** ladder, horn of glory, and penance caves are clickable but do nothing.
- **Teammate health + medic calls:** the interface isn't drawn and the Medic option on the horn does nothing.
- **Gear for non-attackers:** only attackers wear equipment with combat bonuses. Some equipment isn't available,
  particularly the weapons used only in solo attacker strats.
- **Run energy:** never drains. Teams shouldn't come close to exhausting run energy if playing efficiently.
- **Auto retaliate:** always off. I would recommend not using auto-retal in BA.
- **Emotes:** only Zombie Hand, Skill Cape and Uri transform work. Some emote-performing items (like marionettes) are absent.
- **Non-divine potions:** other stat-boosting potions, prayer regeneration potions, and goading potions are missing.

## Scripts

Scripted teammates can perform any legal action in any role. Everything from basic commands or raw clicks to
sophisticated routines reading and responding to different game states is possible. The API is just TypeScript,
so you can make custom scripts as complex as your heart desires.

Scripts **cannot cheat**: earlier versions of the API exposed information that wasn't visible in the game client
(exact npc hp and indices, internal states and targeting, things outside of render distance). The current API does not
allow any of this and returns only what the client can see in its `View`s. A good script will try to estimate things
(like which player a healer is lured onto) using the `ba-sim` utils package.

Here is a basic but functional healer script for wave 1:

```ts
import { healerScript, tile } from "ba-sim";
import { feedUpTo } from "ba-sim/utils/healer";

export default healerScript({
  id: "my-healer",
  name: "My healer",
  role: "healer",
  waves: [1],
  formats: ["DuoAtt"],
  *run(h) {
    // make horn calls for the rest of the wave
    h.keepCalling();
    yield* h.stock();
    // 1 food on the 6s healer
    yield* h.walkTo(tile(43, 43));
    yield* feedUpTo(h, 1, 1);
    // then 1 on the 12s
    yield* h.walkTo(tile(42, 44));
    yield* feedUpTo(h, 2, 1);
  },
});
```

- The [API docs](https://basim.app/api/) cover everything importable by scripts, except `ba-sim/presets`: that module
  holds the built-in presets' shared code and is subject to change at any time.
- The built-in scripts are in [`src/strategies`](src/strategies). These are view-only in the browser editor.
- The API can still change during pre-release. After that, changes that can break existing scripts will be listed in
  [Breaking changes](docs/breaking-changes.md).

## Running locally

Requires Node 22.13 or newer.

```sh
npm install
npm run dev        # local server with hot reload
npm test           # all tests: test:unit for how the code and scripts behave, test:strats for the strats' results
npm run coverage   # unit tests, with a coverage report in coverage/index.html
npm run lint       # ESLint, including complexity limits
npm run build      # typechecks and builds the site into dist/
```

The game's art isn't shared in this repo. Local copies load it from `assets.basim.app`. The sim is still usable in 2D
without any of the proprietary assets.

## Code layout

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

## Releasing

Versions are `0.x.y` during pre-release. Raise `x` for new features or changes that can break scripts, and `y` for fixes.

```sh
npm version minor        # or patch: raises the version, commits it and tags the commit, e.g. v0.2.0
git push --follow-tags
npm run deploy           # stops unless the commit has its version's tag and nothing is uncommitted
```

Then publish a release from the tag on GitHub, which the version on the site links to.

## Contributing

If something doesn't match the game: File an issue with the wave, what happened and what you expected.
It would be extra helpful if you included:

- the wave's conditions using the Export button in the Conditions panel
- a screenshot, video clip or RuneLite log of the real game

If you want to contribute: Create an issue or ask me first before you start working on something and open a PR.
[AGENTS.md](AGENTS.md) explains where to make changes, how to test them, and what's easy to get wrong.

## Credits and license

This sim wouldn't exist without help from many others in BA community. I'm a scrub and am not that knowledgeable or competent.
See the About page on the site for credits.

The code is under the [MIT license](LICENSE). The game's models, interface art and sounds, including those in the
screenshot above, belong to Jagex Limited and aren't covered by it.
