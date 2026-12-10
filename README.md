[![make.fun · When the Mountain Calls](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/sensuals/mountain-calls-roguelike-01/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/sensuals/mountain-calls-roguelike-01/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — ASCII Roguelike

An original browser roguelike drawn in ASCII, built for the make.fun
[When the Mountain Calls](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
bounty ($8, free entry).

One adventurer, shown as `@`, crosses a seeded mountain pass of nine
connected regions, one keyboard turn at a time. Each seed sets one quest —
recover a relic, break a curse, or drive out a beast — with a true clue,
gear that opens the way past danger, and a pass that changes on the way
back. Ordinary encounters are the heart of the game: where you stand, what
you carry, and which ground you fight on decide how they end. Death ends
the run and reports its outcome.

## How to play

Open `game/index.html` in a desktop browser, or run `node serve.ts` and
open http://localhost:8080. No network needed, no build step.

- Arrow keys or WASD: move one turn
- Bump a creature to strike it; step onto gear to take it
- `1`–`3`: choose a stance in an encounter
- `R`: new run with a new seed

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to `/output` and writes
`dossier.json` with the kit's vendored library. Locally:
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT. All art is ASCII drawn by the game's own code; no external assets.
