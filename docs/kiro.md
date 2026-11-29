# How Marrow was built with Kiro

One page. The full, task-by-task history is in [kiro-usage-log.md](kiro-usage-log.md).

Marrow was built from 30 October 2026 in Kiro: the IDE for specs, hooks and agents, the CLI for long headless runs, and Kiro Crew to run several workers in parallel on separate parts of the repo. Everything lives in [`/.kiro`](../.kiro) and [`/power`](../power).

| Kiro feature | What it does in Marrow |
|---|---|
| **Specs (5)** | Requirements-first, in EARS form: [`marrow-core`](../.kiro/specs/marrow-core) (the kit), [`marrow-advisor`](../.kiro/specs/marrow-advisor), [`ghastly-rhythm-v2`](../.kiro/specs/ghastly-rhythm-v2), [`seance-runs`](../.kiro/specs/seance-runs), [`simple-and-voices`](../.kiro/specs/simple-and-voices). Each has `requirements.md`, `design.md` and `tasks.md`; tasks were ticked as they were built, with a note on what was not done. |
| **Steering (6)** | Always on: `product.md`, `tech.md` (the timing model and every proof property), `structure.md` (two app folders, apps use the public API only), `accessibility.md` (rules treated as bugs). Manual: `game-feel.md` (the pillars for both games), `kiroween-rules.md`. |
| **Hooks (8, in 7 files)** | `wire-new-object`: a new file in `src/objects/` is wired into the registry, tests and docs, then proved; a failing object gets a plain-English reason. `proof-on-object-save`: the proof runs when a stage, kit, track or scene changes. `core-change-tests`: skeleton tests on every core change. `store-list-report`: regenerates the accessibility feature list. `no-fully-accessible`: blocks over-claiming in any doc or page. `advise-on-brief`: re-plans accessibility when a game's brief changes. `usage-log-after-task`: appends to the usage log after each spec task. |
| **Custom agents (4)** | `level-designer` (adds objects the small way and proves them), `accessibility-designer` (turns a game brief into a themed plan), `accessibility-reviewer`, `playtester` (drives the bot players). |
| **MCP server (9 tools)** | [`mcp/level-forge`](../mcp/level-forge), hand-written, no SDK: `generate_level`, `prove_level`, `prove_many`, `simulate_persona`, `prove_house`, `review_level`, `advise_game`, `sound_palette`, `quality_report`. Kiro proves a level or a house from chat before anything is served. |
| **Power** | [`power/marrow`](../power/marrow): 4 skills (build an accessible game, add an object, prove and review levels, write the accessibility report), the Level Forge server as one file, hook and agent templates, and the skeleton source. Install it and a new game comes out accessible and proven. |
| **Property-based testing** | fast-check, 63 property tests in 28 files, checking numbered domain properties: timing (1 to 6: every obstacle jumpable, reachable, unambiguous countdowns, fourth beat clears), safety (7 no unsafe flashing, 27 no sudden loudness), presentation (9 contrast, 10 no hold or chord, 11 every line recordable, 12 a repair never changes anyone else's level), songs (15 to 23: rests are rests, portals warn, beat lock, instant retry, bosses readable by sound), houses (201 to 207: escapable, fair start, ritual safe, run length), and the Keep it simple promises (24 to 26). A failure gives a plain-English counterexample, and the game refuses to serve that level. |

## The moments where Kiro did the heavy lifting

- **The broken crypt.** Adding an obstacle that is too wide to jump makes the hook run the proof: *"Level 17, obstacle 4 (crypt, 1.00 s wide): no take-off point clears it. One jump covers only 0.73 s."* Fix the width, and it goes green.
- **Parallel workers.** Kiro Crew ran two to three workers at once on separate files (for example stages 2 to 4 and 5 to 7 of Ghastly Moves), each with a written brief, file ownership and a verify step; the parent re-ran every suite before each pull request.
- **Proofs found real bugs.** Property 13 caught music covering a countdown beep in one boss fight at Slow; property 26 caught spoken gate numbers running past the beat at half voice speed; property 207 showed no house could last 5 to 8 minutes at every voice speed. Each was fixed in the game, never by weakening the proof.

## Numbers

- 16 pull requests, CI on every one. Tests: skeleton 675, Ghastly Moves 190, Séance Escape 119, Level Forge 47, hello 3.
- **Power benchmark:** three prompts that never mention accessibility, each built by Kiro (CLI 3.0.0, headless, one attempt, no hand fixes) without and with the power, scored by the same 14-check black-box audit. **Without: 4, 5 and 4 of 14. With: 14 of 14 all three times.** In the runner build, Kiro ran `prove_many` unasked, found its fences too wide to jump, narrowed them and proved again. Results: [benchmark/results/results.md](../benchmark/results/results.md); logs: [benchmark/logs](../benchmark/logs). The audit counts what a simulated browser can observe (sound, speech, live text), so a "without" game that only moves pixels scores low on some checks; it is a floor, not a verdict.
- Human play tests so far: **[fill in]**.

## Honest limits

The proofs show a level can be finished and its cues are clear; they do not show it is fun or easy to understand. Only players can test that. Marrow does not make a game "fully accessible"; it lists what it supports.
