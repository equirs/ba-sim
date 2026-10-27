# BA Sim

A browser simulator for the Old School RuneScape Barbarian Assault minigame. It currently covers a solo
defender on waves 1-9.

## Development

```sh
npm install
npm run dev        # local server with hot reload
npm test           # unit tests
npm run lint       # ESLint, including complexity limits
npm run build      # typecheck and build a static site into dist/
```

## Layout

- `src/sim`: the game state, advanced one 600ms tick at a time. It has no DOM access, so tests run it headless.
- `src/engine`: real-time tick scheduling.
- `src/render`: the 2D canvas renderer.
- `src/ui`: mouse input and the HUD.

## Coordinates

Tiles use region-local coordinates from the game, with y pointing north. BaSim's coordinates are 8 lower in y.

## Collision data

The arena maps in `src/sim/map/data` are collision dumps from the game, logged by the ba-achievements
RuneLite plugin's `CollisionLogger`. To refresh one from a client log:

```sh
npm run import-collision -- ~/.runelite/logs/client.log 7509   # waves 1-9
npm run import-collision -- ~/.runelite/logs/client.log 7508   # wave 10
```
