# Lumenfall

Hold the light. The void is eating it, one wave at a time.

Lumenfall is a 2D neon arena-survival game that runs in a desktop browser from
static files — no build step, no network request. You pilot a small light-ship
in a dark arena. Waves of void creatures close in: motes that drift, hunters
that chase, splitters that break apart, weavers that shoot back, and every
fifth wave a gloomlord. Your ship fires on its own at the mouse; you steer,
dash through danger, and collect the light shards the void drops. Clear a
wave and choose one of three boons. Survive 10 waves and the light is held.

## Play it

Serve `game/` with any static file server and open `game/index.html`, or run
`node serve.ts` and open http://localhost:8080.

## Controls

- **W A S D / arrow keys** — move
- **Mouse** — aim (the ship fires on its own)
- **Space / Shift** — dash (briefly invulnerable)
- **P / Esc** — pause
- **1 / 2 / 3 or click** — choose a boon between waves
- **C** — after victory, keep playing in endless mode
- **M** — mute

## Screenshots

The game stages its own scenes for screenshots: open `game/index.html` with
`?shot=start|play|end|upgrade&seed=1`.

## License

MIT. See LICENSE.

## About

Built by Kingsley Uchenna Isichei with an AI agent for the make.fun bounty programme, November 2026.
