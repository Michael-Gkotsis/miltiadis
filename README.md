# Miltiadis

Miltiadis is an offline tactical planning, simulation and after-action review tool for platoon level. It is a planning and analysis aid, not a game.

Status: milestone M1, offline map (`docs/plans/M01-offline-map.md`): the application opens a terrain pack and measures on it, with no network. There is no planning with forces yet. Current state: `docs/progress/STATUS.md`. Changes: [CHANGELOG.md](CHANGELOG.md). What it shows: [docs/demos/M1-demo.md](docs/demos/M1-demo.md), and before it [M0](docs/demos/M0-demo.md).

- `docs/build-plan/`: the approved build plan (M0 to M14, accuracy, performance, sources).
- `docs/plans/`: one technical plan per milestone; `00-shared-decisions.md` is binding on all of them.
- `docs/progress/`: delivery status and one tasks file per milestone.
- `docs/design/`: the design system and the mockup generators, with links to both pages.
- `.claude/`: settings, hooks, rules, skills and the reviewer agent used by coding agents.

There is no hosted CI: every check and build runs on the agent's machine, `pnpm check` for each task and `pnpm check:full` before a merge ([ADR-0043](docs/decisions/0043-run-every-check-and-build-without-hosted-ci.md)).
