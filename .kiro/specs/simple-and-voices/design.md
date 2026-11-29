# Design: simple and voices

Tasks 2, 5 and 6 are written up as built below; tasks 3, 4, 1 and 7 are built as tasks.md says, and their sections here are the design they were built from.

## 2. Character voices (built)

### The small API

```ts
createKit({
  characters: {
    narrator: {},
    mabel: { name: 'Mabel', voices: ['Libby', 'Sonia'], pitch: 1.3, rate: 1.02, pan: -0.5,
             signature: { hz: 880, hzTo: 1175, wave: 'sine', ms: 180 } },
  },
  events: { 'walk-hint': { say: '{line}', speaker: 'mabel', caption: '{line}' } },
});
```

- `characters` is a table by id. Every field but the ones a character needs is optional. The id `narrator` speaks every line with no `speaker`.
- `speaker` on an event names the character. It may use a slot (`'{boss}'`), so one event serves seven bosses.
- `also` on an event adds later lines by other speakers ("the narrator, then the boss, then the narrator"). A part whose slots the event does not fill is left out.
- Code: `skeleton/src/speech/index.ts` (validation, the time a signature adds, the "differ in two" check, the countdown check), `skeleton/src/channels/index.ts` (the speaker on each speech command, the name in captions), `skeleton/src/adapters/web/speech.ts` and `index.ts` (the signature before the voice, the voice choice, the live text).

### What happens when a character speaks

1. The speech channel gives the command a `speaker` (id, name, voices, pitch, rate, position, signature) and a `tone` of its pitch and rate.
2. The caption gets "Name: ". The live region gets "Name: line" as the line is said. The browser voice says the line only, not the name, because the voice and the signature already say who.
3. When it is the line's turn, the adapter plays the signature through Web Audio (placed by its position, centred in mono), then the voice starts 80 ms after it ends. A line that waits in the queue plays its signature when it begins, not when it was queued.
4. The browser voice is chosen from the character's own list first, then the game's list, then the best natural voice. Its pitch and rate are the character's, relative to the player's own.
5. With the built-in voice off, the signature still plays and the live text still has the name. With one system voice, every character uses it, at its own pitch and rate.
6. If the signature cannot play, the line is still said.

Nothing is done to the words: no filter, echo or reverb. Only the signature is a synthesised sound.

### Time

`spokenMs(command)` is `speechMs(text)` plus the signature (ms) plus an 80 ms pause. `totalSpokenMs(commands)` sums them. Both games' waits on words (`wordsMs` in Ghastly Moves, `spokenMs` in Séance Escape) and the Ghastly tests that measure words use it. The narrator has no signature, so every existing line takes the time it took before.

### Characters

A game declares a narrator and the characters below. The narrator is the game itself: it is unnamed, its pitch and rate are 1, and it has no signature. It speaks menus, numbers, tells, coach lines and the room names. A signature there would delay lines that sit right beside the countdowns and the scanning.

| Game | Character | Name shown | Pitch | Rate | Position | Signature |
|---|---|---|---|---|---|---|
| Séance | narrator | none | 1 | 1 | 0 | none |
| Séance | Mabel | Mabel | 1.3 | 1.02 | -0.5 | sine 880 to 1175 Hz, 180 ms |
| Ghastly | narrator | none | 1 | 1 | 0 | none |
| Ghastly | The Pumpkin King | yes | 0.7 | 0.9 | -0.7 | triangle 140 to 100 Hz, 240 ms |
| Ghastly | The Bone Warden | yes | 0.85 | 1.12 | 0.7 | square 520 Hz, 90 ms |
| Ghastly | The Moss Witch | yes | 1.4 | 0.95 | -0.35 | sine 400 to 700 Hz, 260 ms |
| Ghastly | The Gatekeeper | yes | 0.6 | 0.85 | 0.35 | square 90 Hz, 200 ms |
| Ghastly | The Spider Miller | yes | 1.2 | 1.25 | 1 | triangle 1500 to 1900 Hz, 120 ms |
| Ghastly | The Hollow Wraith | yes | 0.95 | 0.8 | -1 | sine 300 to 180 Hz, 290 ms |
| Ghastly | Count Vexar | yes | 1.1 | 1.0 | 0.1 | triangle 220 to 330 Hz, 160 ms |

Decided by reading the event tables:

- **Séance Escape.** Mabel says whole events: `intro`, `walk-relic`, `walk-ritual`, `walk-sealed`, `walk-hint`. The phantom does not speak. Its call ("Phantom left, near") is the game reading out where it is, so it is the narrator's.
- **Ghastly Moves.** A boss speaks one thing: its taunt, in `stage-clear`, as the narrator, then the boss, then the narrator. Boss tells (`boss-tell-*`) are cues placed before the countdown and are the narrator's: a signature there would break property 23 (the tell clear of the countdown). `boss-intro`, `boss-won` and `boss-lost` are the narrator describing the fight. The coach is the narrator too: its line is placed up to 250 ms before the first beep and a signature could not fit (property 17).
- Why a signature never meets a countdown in Ghastly Moves: only `stage-clear` has a signature, and it is said when the level is over. `signaturesOutsideWindows` can check any level's commands against the countdown windows, and a test checks the rendered level has none.

### Not done in task 2

- A line that mixes speakers is still one line. In Séance Escape the first visit to a room says "Library. A whisper: ..." or "Library. Mabel: ..." as one narrator line, and a search that finds a relic says Mabel's hint inside the narrator's line (`walk-room`, `walk-search`, `room-event` are built in `apps/seance-escape/src/main.ts` and the walk). Splitting them needs a second event from there, and that file is under change by the relic perks work. Until then, the aside carries "Mabel:" inside the text.
- The default clip player plays a recorded clip with an audio element, which cannot be panned. A clip player that takes the position (the third argument) can.
- The relative loudness of a signature is a guess, not tuned by ear.
- Characters are proved apart by the simple check in `charactersTooAlike`. The full proof (property, counterexample) is task 6.

## 3. Voice speed (design)

Profile gets `voiceSpeed` (0.5 to 2.0, default 1, parsed defensively). The scanned settings menu offers 0.5, 0.75, 1.0, 1.25, 1.5, 2.0. The adapter multiplies the player's rate by it. `speechMs(text, speed = 1)` divides by it; `spokenMs` divides the words but not the signature. Every caller passes the profile's speed: `wordsMs`, `spokenMs`, `proveRunLength`, the coach and the song proofs. The run-length proof (207) reads the speed and is re-run at 0.5, 1 and 2.

## 4. Say that again, and where am I (design)

Two entries at the top of every scanned menu and one in play: "Say that again", "Where am I?". The speaker remembers the last command it said, with its speaker; repeating replays it through the same path. "Where am I / What next?" is built from the game's state in one line: in Ghastly, the stage, the next obstacle and the move; in Séance, the room, relics found, and the way to the nearest goal. Neither writes to the run, and neither takes a turn in a walk.

## 1. Keep it simple (design)

A profile flag `simple`. In first-run setup it is one more way to play, combinable with the others, with no condition named. Changes while on:

- **One thing at a time (Ghastly).** The level generator for a song keeps every gate at least 2.5 s (at the chosen speed, in real time) from every other jump or gate; `generateSong` moves or drops one that is too close, and the proof checks the result.
- **Maths matched to the player (Ghastly).** The lesson's range narrows to its easy end after misses and widens after a run of successes, never past the stage's own range. Counted in a short history in the log.
- **Séance.** Each stop offers one choice; "What next?" is always offered; the phantom moves one step in two; at most one phantom; a free hint after one catch.
- **Plain words.** The strings table gets a `simple` column, written as short sentences with no idioms. The kit uses it when the flag is on.
- **Quieter.** Music and ambience volume are cut; speech ducks everything else while it is said.

## 5. Gentle scares (built)

Profile flag `gentleScares` (default off). Turning Keep it simple on turns it on (the scanned setting, the first-run setup, both page forms), and a profile saved with `simple` but before this flag existed reads it as on. It is its own entry in the scanned settings menu ("Gentle scares") and its own box in both page forms, so it can be turned off again.

While it is on (code: `skeleton/src/gentle/index.ts`, `adapters/web/sound.ts`, `channels/`):

- **Frights are softer.** An event marked `scare: true` plays its sound at no more than 0.4 of full gain and through a low-pass at 900 Hz or under (`softSound`). Séance: the catch, the phantom's shriek, its hunt, its search, its moan, "right behind you", the ritual sting, thunder and every scary room event (door slam and the rest). Ghastly: the boss laugh, the boss's arrival rumble, the lost-fight sting. Both: the fall bonk. The words, the caption and the vibration are left exactly as they were (R5.4), and nothing moves in time (R5.5).
- **No sound rises more than 12 dB within 200 ms.** Every sound goes through one gain on a master bus, `GentleBus`, before a limiter (a compressor at -14 dB, ratio 10). The bus follows the total of everything scheduled and holds it down wherever it would rise too fast: the level it lets out is at most 11.5 dB over the quietest it let out in the 200 ms before, counting anything under -24 dBFS as -24 dBFS (the quiet of a room). It works on 5 ms steps; the 0.5 dB in hand covers what happens between them. One shared gain means the beeps keep their lead over everything under them. The proof runs the same class.
- **No sudden full-screen change.** Séance: the red wash when caught fades in over 0.7 s (`screenChangeShare`), and the lights guttering only sink and recover, half as far, with no wavering. Ghastly has no full-screen fright (no lightning, no arena slam: it was checked, and nothing flashes), so nothing there needed changing.
- **How it combines with Séance's Fright setting.** Fright stays (full, gentle, off). Gentle scares means at most "gentle": with Fright on full, the game plays as if it were on gentle (the softer room lines and the softer stings), and then softens the scares again and limits the loudness. Fright off still removes the stings. So: Fright decides how much of a scare there is; Gentle scares decides that none of it is sudden.

Limits: the browser voice cannot go through Web Audio, so it is not limited (it speaks at a steady level, and no scare is spoken loudly). The music bus is routed through the gentle bus only if Gentle scares was on when the game first played music; turning it on later limits every other sound at once, and the music after the page is loaded again.

## 6. Proofs (built)

Each is a property with a plain-English counterexample that names the level or house, what broke and by how much. New ids: 24 to 27.

- **24 One thing at a time.** Levels: `oneThingAtATime` / `kit.proveSimple` (any two decisions, a gate and a jump alike, closer than 2500 ms of real time at the speed). Houses: `oneThingInHouse` walks the house with Keep it simple as the quickest possible player (presses the moment the first option is read, every line taking no time) at every speed and dwell (1500, 2200, 4000 ms), and fails if a choice is asked within 2.5 s of the one before or a stop offers more than which way to go. Tests: 200 seeds per speed for every Ghastly stage, boss and free-practice table (`apps/ghastly-moves/test/promises.test.ts`); 200 served houses (`apps/seance-escape/test/promises.test.ts`).
- **25 Characters apart.** `charactersApart`: every pair differs in at least two of: pitch by 0.1 or more, pace by 0.08 or more, position by 0.3 or more, signature (one has none, another wave, or one pitch at least 1.25 times the other, about four semitones). The counterexample gives each gap and what it needs. Property test over random characters (300 runs) in `skeleton/test/promises.test.ts`.
- **26 Timing at every voice speed.** `timingAtEveryVoiceSpeed` re-runs a set of properties with every speech estimate at 0.5x, 1x and 2x and names the speed and property that broke. For a level (`kit.proveVoiceSpeeds`): every property of `kit.prove` (104 gate words, 23 tells, 20 retry, the rest) and 17 the coach at a 3 s lead at every game speed. For a house (`housePromises` in `apps/seance-escape/src/runs.ts`): 207 run length with and without the perk line, and 102 every option heard.
  - **The 0.5x gate problem, and the fix.** At half speed "97 or 98?" takes about 1970 ms to say (by the kit's estimate); the countdown at Fast with a 0.36 s beat is 1080 ms. The level and the timing model are not changed. Instead, below normal voice speed a gate is read in a short form, "97, 98" (`gateShort`, in the strings table and the line script), and never slower than 0.75x (`minSpeed` on the speech command; the adapter and every estimate honour it). The caption still shows "Stay 97 · Switch 98" from the first beep. Property 104 checks that reading. A boss tell sits in one bar of rest, so it is never read slower than 1x (`TELL_MIN_VOICE_SPEED`). The Voice speed setting says so: "Half speed. Countdown words stay quicker", and the page forms have the same note.
  - **Run length.** A run is mostly speech (40 to 70 percent), so no house can take 5 to 8 minutes at both half and double voice speed. 207 keeps 5 to 8 minutes at normal speed, unchanged. At another voice speed the band is the normal one with its speech part scaled by the voice speed (`runBandAt`): about 7 to 14 minutes at half speed, about 3 to 6.5 minutes at twice. The generator lays a house out again until it fits all three, so served houses are proved at each.
- **27 Gentle loudness.** `gentleLoudness` turns every sound command into the envelope the player gives it (`plannedSounds`, `envelopeOf`, with the master and music bus gains the player uses and Keep it simple's quieter music), puts them all through `GentleBus`, and measures the level it lets out again from scratch: no rise over 12 dB within 200 ms. It also fails if the bus holds any sound but music or ambience more than 12 dB under its loudness, since it could then hide what the sound tells. `kit.proveGentle` checks a level at every speed and every event the game can emit on its own. Property tests: random sounds (200 runs) and the bus being order-free and never louder than asked (200 runs).

Wiring: `kit.refuseIfFailing(level, label, { simpleAt, gentleAt, profile })` refuses a level that fails 25 or 26 for anyone, and 24 or 27 for a player with Keep it simple or Gentle scares; Ghastly passes the player's profile. `serveHouse(seed, size, onSkip, { simple })` skips a house that fails 26, or 24 with Keep it simple. `kit.provePresentation` now includes 25 and 27. Level Forge: `prove_level` takes `promises` (25, 26, 27) and `simpleAt` (24); `prove_house` takes `promises` (24, and 26 with `runLength`). The proof reports and accessibility reports list them.

Not done: 24 for a house is played by a scripted quickest player for three minutes (45 s in the proof report), not every possible route; the gentle bus is tuned by numbers, not by ear.

## 7. Advisor (design)

Rules in `skeleton/src/advisor/suggestions.ts` for the seven features. Each gets a `guideline` (item name and link from gameaccessibilityguidelines.com) and an `esa` tag. Each guideline is looked up on the site when written. No name is written from memory.

## 8. Report and docs (design)

`accessibilityReport` gets the new features and proofs. The docs, README and `docs/kiro-usage-log.md` are updated.
