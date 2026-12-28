# BA Sim

A browser simulator for the Barbarian Assault minigame in Old School RuneScape. Play it at
[basim.app](https://basim.app).

This is a fan project for learning and theorycrafting. It isn't affiliated with Jagex.

![Wave 5 from the main attacker's view, with the team played by scripts](docs/screenshot.png)

## What you can do

- Play any role on waves 1-10, alongside teammates played by scripts.
- Pause, step through a wave tick by tick, and rewind.
- Set a wave's conditions, such as the runners' moves and the calls, and share them.
- Watch strats play out, with one or more presets for every wave.
- Write your own scripts for any role.

New to BA's terms? The site has a glossary under Settings > Browse tutorials.

## Writing scripts

A script plays one role. This healer feeds both healers on wave 1:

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
    yield* h.stockPoison();
    // 1 food on the 6s healer
    yield* h.walkTo(tile(43, 43));
    yield* feedUpTo(h, 1, 1);
    // then 1 on the 12s
    yield* h.walkTo(tile(42, 44));
    yield* feedUpTo(h, 2, 1);
  },
});
```

To try it, open the script editor from the Team panel, pick wave 1 and the healer, and click New. Replace the text and
save, which puts the script on your healer.

- The [API docs](https://basim.app/api/) cover everything a script can import, except `ba-sim/presets`. That module
  holds the built-in presets' own code and can change at any time.
- The built-in scripts are in [`src/strategies`](src/strategies), and you can also read them in the editor.

### Breaking changes

Changes to the scripting API that can break existing scripts are listed here, newest first. There are none so far.

## Running it locally

You need Node 22.13 or newer.

```sh
npm install
npm run dev        # local server with hot reload
npm test           # unit tests
npm run lint       # ESLint, including complexity limits
npm run build      # typechecks and builds the site into dist/
```

The game's art isn't in this repo. Local copies load it from `assets.basim.app`, which only allows Vite's default ports,
5173 for `npm run dev` and 4173 for `npm run preview`. If the art can't load, the page draws plain stand-ins.

## Contributing

**Something doesn't match the game?** File an issue with the wave, what happened and what you expected. Two things help
the most:

- the wave's conditions, from the Export button in the Conditions panel
- a clip or a RuneLite log of the real game

**Want to change the code?** File an issue or ask me first, before you open a pull request. [AGENTS.md](AGENTS.md)
explains how the code is laid out, for people and for AI tools.

## Credits and license

This sim builds on years of guides and testing by the BA community. The About page on the site credits them, along with
the libraries it uses.

The code is under the [MIT license](LICENSE). The game's models, interface art and sounds, including those in the
screenshot above, belong to Jagex Limited and aren't covered by it.
