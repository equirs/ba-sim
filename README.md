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

## Game art

The 3D view and the client's interface use art from the game, which isn't in this repo. `VITE_ASSET_URL` sets where it
loads from, and the page draws plain stand-ins without it. Override it in `.env.development.local`.

## GitHub link

The side panel links to the source code once `VITE_REPO_URL` is set in `.env`.

## Layout

- `src/sim`: the game state, advanced one 600ms tick at a time. It has no DOM access, so tests run it headless.
- `src/engine`: real-time tick scheduling.
- `src/render`: the 2D canvas renderer.
- `src/ui`: mouse input and the HUD.

## Coordinates

Tiles use region-local coordinates from the game, with y pointing north. BaSim's coordinates are 8 lower in y.

## Collision data

The arena maps in `src/sim/map/data` are collision dumps from the game (regions 7509 and 7508), logged by the
ba-achievements RuneLite plugin's `CollisionLogger`.
