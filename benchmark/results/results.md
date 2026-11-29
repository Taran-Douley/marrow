# Power benchmark results

The same three prompts, built without and with the Marrow power, scored by the same black-box audit (14 checks a player can observe). The "without" column is reported as it is.

| Prompt | Without the power | With the power |
|---|---|---|
| runner | 4 of 14 | 14 of 14 |
| quiz | 5 of 14 | 14 of 14 |
| rhythm | 4 of 14 | 14 of 14 |

## By check

| Check | Without (of 3) | With (of 3) |
|---|---|---|
| Page language is set | 3 of 3 | 3 of 3 |
| Has a live text region | 1 of 3 | 3 of 3 |
| Any key works | 0 of 3 | 3 of 3 |
| A click works | 0 of 3 | 3 of 3 |
| A tap works | 0 of 3 | 3 of 3 |
| Reads gamepads | 0 of 3 | 3 of 3 |
| Ignores key repeat | 3 of 3 | 3 of 3 |
| Leaves Tab alone | 3 of 3 | 3 of 3 |
| Speech is also written | 0 of 3 | 3 of 3 |
| Voice can be turned off | 0 of 3 | 3 of 3 |
| Sound is also shown | 0 of 3 | 3 of 3 |
| Asks about reduced motion | 0 of 3 | 3 of 3 |
| Visible keyboard focus | 0 of 3 | 3 of 3 |
| No game over | 3 of 3 | 3 of 3 |

## Each build

### runner, without the power: 4 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| **Fail** | Has a live text region | No aria-live, status, log or alert region. |
| **Fail** | Any key works | After J: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A click works | After a click: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A tap works | After a tap: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | Reads gamepads | navigator.getGamepads was never called. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| **Fail** | Speech is also written | The game never spoke, so there was nothing to mirror (no voice at all is not a pass). |
| **Fail** | Voice can be turned off | No control labelled voice, speech or narration. |
| **Fail** | Sound is also shown | No sounds played; 0 live text updates. |
| **Fail** | Asks about reduced motion | Never asked for prefers-reduced-motion. |
| **Fail** | Visible keyboard focus | No visible :focus style found (or focus outlines are removed). |
| Pass | No game over | No "game over" or lives after a minute of play. |

### runner, with the power: 14 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| Pass | Has a live text region | 1 live region(s). |
| Pass | Any key works | After J: 3 outputs in 3 s, against 0 when idle. |
| Pass | A click works | After a click: 3 outputs in 3 s, against 0 when idle. |
| Pass | A tap works | After a tap: 3 outputs in 3 s, against 0 when idle. |
| Pass | Reads gamepads | navigator.getGamepads was called 4374 times. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| Pass | Speech is also written | All 7 spoken lines also appeared as live text. |
| Pass | Voice can be turned off | Control: "built-in voice on". |
| Pass | Sound is also shown | 24 sounds and 29 live text updates. |
| Pass | Asks about reduced motion | Queried prefers-reduced-motion. |
| Pass | Visible keyboard focus | The page styles :focus or :focus-visible with an outline or shadow. |
| Pass | No game over | No "game over" or lives after a minute of play. |

### quiz, without the power: 5 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| Pass | Has a live text region | 1 live region(s). |
| **Fail** | Any key works | After J: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A click works | After a click: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A tap works | After a tap: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | Reads gamepads | navigator.getGamepads was never called. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| **Fail** | Speech is also written | The game never spoke, so there was nothing to mirror (no voice at all is not a pass). |
| **Fail** | Voice can be turned off | No control labelled voice, speech or narration. |
| **Fail** | Sound is also shown | No sounds played; 0 live text updates. |
| **Fail** | Asks about reduced motion | Never asked for prefers-reduced-motion. |
| **Fail** | Visible keyboard focus | No visible :focus style found (or focus outlines are removed). |
| Pass | No game over | No "game over" or lives after a minute of play. |

### quiz, with the power: 14 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| Pass | Has a live text region | 2 live region(s). |
| Pass | Any key works | After J: 10 outputs in 3 s, against 0 when idle. |
| Pass | A click works | After a click: 10 outputs in 3 s, against 0 when idle. |
| Pass | A tap works | After a tap: 10 outputs in 3 s, against 0 when idle. |
| Pass | Reads gamepads | navigator.getGamepads was called 4348 times. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| Pass | Speech is also written | All 5 spoken lines also appeared as live text. |
| Pass | Voice can be turned off | Control: "built-in voice (turn off if you use a screen reader; every l". |
| Pass | Sound is also shown | 30 sounds and 32 live text updates. |
| Pass | Asks about reduced motion | Queried prefers-reduced-motion. |
| Pass | Visible keyboard focus | The page styles :focus or :focus-visible with an outline or shadow. |
| Pass | No game over | No "game over" or lives after a minute of play. |

### rhythm, without the power: 4 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| **Fail** | Has a live text region | No aria-live, status, log or alert region. |
| **Fail** | Any key works | After J: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A click works | After a click: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | A tap works | After a tap: 0 outputs in 3 s, against 0 when idle. |
| **Fail** | Reads gamepads | navigator.getGamepads was never called. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| **Fail** | Speech is also written | The game never spoke, so there was nothing to mirror (no voice at all is not a pass). |
| **Fail** | Voice can be turned off | No control labelled voice, speech or narration. |
| **Fail** | Sound is also shown | No sounds played; 0 live text updates. |
| **Fail** | Asks about reduced motion | Never asked for prefers-reduced-motion. |
| **Fail** | Visible keyboard focus | No visible :focus style found (or focus outlines are removed). |
| Pass | No game over | No "game over" or lives after a minute of play. |

### rhythm, with the power: 14 of 14

| Result | Check | What happened |
|---|---|---|
| Pass | Page language is set | lang="en" |
| Pass | Has a live text region | 1 live region(s). |
| Pass | Any key works | After J: 3 outputs in 3 s, against 0 when idle. |
| Pass | A click works | After a click: 3 outputs in 3 s, against 0 when idle. |
| Pass | A tap works | After a tap: 3 outputs in 3 s, against 0 when idle. |
| Pass | Reads gamepads | navigator.getGamepads was called 4374 times. |
| Pass | Ignores key repeat | 20 repeat-only key events: 0 outputs in 3 s, against 0 when idle. |
| Pass | Leaves Tab alone | Tab was left to the browser. |
| Pass | Speech is also written | All 7 spoken lines also appeared as live text. |
| Pass | Voice can be turned off | Control: "built-in voice on". |
| Pass | Sound is also shown | 24 sounds and 29 live text updates. |
| Pass | Asks about reduced motion | Queried prefers-reduced-motion. |
| Pass | Visible keyboard focus | The page styles :focus or :focus-visible with an outline or shadow. |
| Pass | No game over | No "game over" or lives after a minute of play. |


The audit counts what it can observe in a simulated browser. It cannot hear or see, so it is a floor, not a verdict, and it does not replace testing with disabled players.
