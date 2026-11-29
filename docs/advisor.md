# The accessibility advisor

Tell Marrow what kind of game you are making. It suggests accessibility features that fit your game, keeps them up to date as the game changes, builds the ones you agree to, and checks how the result plays.

The plan works for **any game, in any engine**: it is words. For browser games that use Marrow's patterns (runners, rhythm games, lessons and quizzes, scanning mazes), Marrow can also **build** the plan and **prove** the result.

## 1. Write a brief

```sh
npm run advise -- new apps/my-game/brief.md
```

```
Name: Grave Dash
Genre: runner        (runner, rhythm, platformer, quiz, maze, puzzle, shooter, racing, card, story, other)
Theme: haunted       (haunted, space, forest, underwater, neutral)
Controls: one press
Engine: browser
Players: anyone
Features:
- obstacles to jump
- a boss at the end
- coins to collect
```

Everyday words work: "endless runner" becomes runner, and "spooky graveyard" becomes haunted.

## 2. Get the plan

```sh
npm run advise -- advise apps/my-game/brief.md
```

This writes `accessibility-plan.md` next to the brief. Suggestions are grouped by part of the game: controls, sound, speech and text, sight, difficulty and failure, menus and setup, story and dialogue, and your game's own features. Each one says:

- **what** to add, in your game's terms ("Every boss attack warned with a rising moan and a caption");
- **why** it matters, and **who** it helps, as ways of playing;
- **how**: built into Marrow, built by Marrow from this plan, or yours to build, with a how-to;
- the **guideline** it follows (Game Accessibility Guidelines, Xbox Accessibility Guidelines, WCAG).

Sounds come from your theme's palette, so accessibility adds to the mood instead of breaking it:

| Theme | Cues | Steps | Reward | Danger |
|---|---|---|---|---|
| haunted | a low church bell, a thin glass chime | a creaking board | a music-box ting | a rising moan |
| space | a sonar ping, a bright console blip | a soft servo whirr | a rising power-up chime | a falling alarm sweep |
| forest | a hollow wooden knock, a bird call | leaves underfoot | a woodwind trill | a low growl |
| underwater | a deep bell buoy, a bubble pop | a slow swish of water | a shimmer of light | a low sonar warning |

Every palette is proved: its two cues differ in pitch and timbre, and both stay above the music. `npm run advise -- palette forest` lists a palette in full.

## 3. Decide, and talk it through

Mark `[x]` to accept, `[-]` to reject, or leave `[ ]` to decide later. Write your reason or wish after "Note:". In Kiro, the **accessibility-designer** agent goes through the plan with you. It says how each idea would feel in your game, offers a themed alternative when one clashes with your design, and edits only what you agree to.

## 4. Change the game, keep your decisions

Add a feature or change the idea in `brief.md`, and save it. A Kiro hook (`.kiro/hooks/advise-on-brief.json`) makes the plan again. Every decision and note stays. New ideas are marked **new**. Ideas you had accepted that no longer fit are kept and marked **no longer fits the brief**, so nothing you agreed is lost without a word. Without Kiro, run `npm run advise -- advise-all`.

## 5. Build it

```sh
npm run advise -- build apps/my-game/brief.md
```

This writes `src/accessibility.generated.ts`. Pass it to the kit:

```ts
import { ACCESSIBILITY } from './accessibility.generated';
createGame({ title: 'Grave Dash', objects: [bat, stone], kit: ACCESSIBILITY.kit, assist: ACCESSIBILITY.assistByDefault });
```

It builds the theme's sounds (cues for objects without their own sound, plus jump, landing and fall), the coach, timing help on by default if your note asks for it, and the announce level. Everything you accepted that your code must do is printed as a to-do with its how-to. Nothing is claimed as done that was not. `examples/hello` is built this way.

## 6. Check how it plays

The proof runs on every level before it is served. The quality report adds simulated players: jumps cleared first time with 150 and 250 ms of timing error and by sound only, levels finished clean, a verdict per speed, the longest wait with nothing to do, and the change that would help most. For Ghastly Moves see [quality-ghastly-moves.md](quality-ghastly-moves.md). It is rewritten with `npm run quality --workspace apps/ghastly-moves`. For any game, use the `quality_report` MCP tool.

Bots show whether a game can be finished and how it plays. They cannot tell you whether it is fun. Test with real players, including disabled players.

## Every rule, with its published guideline and ESA tag

The advisor has 40 rules. Each cites the matching item of the [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/) by its exact title, level (basic, intermediate or advanced), area and link, and the matching [ESA Accessible Games Initiative](https://accessiblegames.com/resources-for-tag-implementation/) tag where one fits. Where nothing fits, the rule says so ("no matching guideline item", "no ESA tag covers this yet") instead of guessing. "Also" lists other items the rule answers: more Game Accessibility Guidelines items, the [Xbox Accessibility Guidelines](https://learn.microsoft.com/en-us/gaming/accessibility/guidelines) and two WCAG 2.2 criteria. The plan prints the same lines under every item.

Counts: 35 of 40 rules cite a Game Accessibility Guidelines item; 25 of 40 carry an ESA tag. The five with no matching guideline item are `announce`, `play-by-sound`, `gentle-failure`, `sound-guide` and `voice-speed`. The fifteen with no ESA tag are `themed-cues`, `themed-world`, `announce`, `sound-marker`, `gentle-failure`, `coach`, `replay-lines`, `boss-warning`, `lessons`, and the new `keep-it-simple`, `voice-speed`, `say-it-again`, `where-am-i`, `plain-words` and `gentle-scares`.

The rule list, with the area each one belongs to:

| Area | Rule | Guideline item (level, area) | ESA tag |
|---|---|---|---|
| Controls | `one-switch` | [Provide very simple control schemes that are compatible with assistive technology devices, such as switch or eye tracking](https://gameaccessibilityguidelines.com/provide-very-simple-control-schemes-that-are-compatible-with-assistive-technology-devices-such-as-switch-or-eye-tracking/) (advanced, motor)<br>Also: [Ensure controls are as simple as possible, or provide a simpler alternative](https://gameaccessibilityguidelines.com/ensure-controls-are-as-simple-as-possible-or-provide-a-simpler-alternative/) (basic, motor); [Input](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) | Playable with Buttons Only, Playable with Keyboard Only, Playable with Mouse Only, Playable with Touch Only |
| Controls | `no-holds` | [Avoid / provide alternatives to requiring buttons to be held down](https://gameaccessibilityguidelines.com/avoid-provide-alternatives-to-requiring-buttons-to-be-held-down/) (intermediate, motor)<br>Also: [Avoid repeated inputs (button-mashing/quick time events)](https://gameaccessibilityguidelines.com/avoid-repeated-inputs-button-mashing-quick-time-events/) (intermediate, motor); [Input](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) | Playable without Button Holds, Playable without Rapid Button Presses |
| Controls | `remap` | [Allow controls to be remapped / reconfigured](https://gameaccessibilityguidelines.com/allow-controls-to-be-remapped-reconfigured/) (basic, motor)<br>Also: [Input](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) | Basic Input Remapping, Full Input Remapping |
| Controls | `timing-help` | [Do not make precise timing essential to gameplay – offer alternatives, actions that can be carried out while paused, or a skip mechanism](https://gameaccessibilityguidelines.com/do-not-make-precise-timing-essential-to-gameplay-offer-alternatives-actions-that-can-be-carried-out-while-paused-or-a-skip-mechanism/) (advanced, motor)<br>Also: [Include an option to adjust the game speed](https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/) (basic, motor) | Difficulty Levels |
| Controls | `aim-help` | [Include assist modes such as auto-aim and assisted steering](https://gameaccessibilityguidelines.com/include-assist-modes-such-as-auto-aim-and-assisted-steering/) (intermediate, general)<br>Also: [Input](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) | Difficulty Levels |
| Controls | `drive-help` | [Include assist modes such as auto-aim and assisted steering](https://gameaccessibilityguidelines.com/include-assist-modes-such-as-auto-aim-and-assisted-steering/) (intermediate, general)<br>Also: [Input](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107) | Difficulty Levels |
| Sound | `themed-cues` | [Ensure sound / music choices for each key objects / events are distinct from each other](https://gameaccessibilityguidelines.com/ensure-sound-music-choices-for-each-key-objects-events-are-distinct-from-each-other/) (intermediate, vision)<br>Also: [Audio accessibility](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105) | none (no ESA tag covers this yet) |
| Sound | `themed-world` | [Use distinct sound / music design for all objects and events](https://gameaccessibilityguidelines.com/use-distinct-sound-music-design-for-all-objects-and-events/) (advanced, vision)<br>Also: [Audio accessibility](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105) | none (no ESA tag covers this yet) |
| Sound | `placed-sound` | [Use surround sound](https://gameaccessibilityguidelines.com/use-surround-sound/) (intermediate, vision)<br>Also: [Audio accessibility](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105) | Stereo Sound, Surround Sound |
| Sound | `music-steps-aside` | [Provide separate volume controls or mutes for effects, speech and background / music](https://gameaccessibilityguidelines.com/provide-separate-volume-controls-or-mutes-for-effects-speech-and-background-music/) (basic, hearing)<br>Also: [Keep background noise to minimum during speech](https://gameaccessibilityguidelines.com/keep-background-noise-to-minimum-during-speech/) (intermediate, hearing) | Multiple Volume Controls |
| Sound | `mono` | [Provide a stereo/mono toggle](https://gameaccessibilityguidelines.com/provide-a-stereo-mono-toggle/) (intermediate, hearing)<br>Also: [Audio accessibility](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105) | Mono Sound |
| Sound | `gentle-scares` **new** | [Avoid any sudden unexpected movement or events](https://gameaccessibilityguidelines.com/avoid-any-sudden-unexpected-movement-or-events/) (advanced, cognitive)<br>Also: [Mental health best practices](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/123) | none (no ESA tag covers this yet) |
| Speech and text | `speech` | [Ensure screen reader support, including menus & installers](https://gameaccessibilityguidelines.com/ensure-screenreader-support-including-menus-installers/) (advanced, vision)<br>Also: [Screen narration](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/106) | Narrated Menus |
| Speech and text | `captions` | [Provide captions or visuals for significant background sounds](https://gameaccessibilityguidelines.com/provide-captions-or-visuals-for-significant-background-sounds/) (intermediate, hearing)<br>Also: [Ensure no essential information is conveyed by sounds alone](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-sounds-alone/) (basic, hearing); [Subtitles and captions](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/104) | Large & Clear Subtitles |
| Speech and text | `announce` | none (no matching guideline item) | none (no ESA tag covers this yet) |
| Speech and text | `voice-speed` **new** | none (no matching guideline item)<br>Also: [Screen narration](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/106) | none (no ESA tag covers this yet) |
| Speech and text | `where-am-i` **new** | [Indicate / allow reminder of current objectives during gameplay](https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-current-objectives-during-gameplay/) (intermediate, cognitive)<br>Also: [If using a long overarching narrative, provide summaries of progress](https://gameaccessibilityguidelines.com/if-using-a-long-overarching-narrative-provide-summaries-of-progress/) (intermediate, cognitive); [Indicate / allow reminder of controls during gameplay](https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-controls-during-gameplay/) (intermediate, cognitive); [Objective clarity](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/109) | none (no ESA tag covers this yet) |
| Speech and text | `plain-words` **new** | [Use simple clear language](https://gameaccessibilityguidelines.com/use-simple-clear-language/) (basic, cognitive) | none (no ESA tag covers this yet) |
| Sight | `sound-marker` | [Ensure no essential information is conveyed by sounds alone](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-sounds-alone/) (basic, hearing)<br>Also: [Provide captions or visuals for significant background sounds](https://gameaccessibilityguidelines.com/provide-captions-or-visuals-for-significant-background-sounds/) (intermediate, hearing); [Additional channels for visual and audio cues](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103) | none (no ESA tag covers this yet) |
| Sight | `contrast-text` | [Provide high contrast between text/UI and background](https://gameaccessibilityguidelines.com/provide-high-contrast-between-text-ui-and-background/) (basic, vision)<br>Also: [Ensure no essential information is conveyed by a fixed colour alone](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/) (basic, vision); [Allow the font size to be adjusted](https://gameaccessibilityguidelines.com/allow-the-font-size-to-be-adjusted/) (advanced, vision); [1.4.3 Contrast (Minimum) (Level AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html); [1.4.11 Non-text Contrast (Level AA)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html); [Text display](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101); [Contrast](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) | Clear Text, Large Text, Color Alternatives |
| Sight | `motion-flash` | [Avoid flickering images and repetitive patterns](https://gameaccessibilityguidelines.com/avoid-flickering-images-and-repetitive-patterns/) (basic, cognitive)<br>Also: [Provide an option to turn off / hide background movement](https://gameaccessibilityguidelines.com/provide-an-option-to-turn-off-hide-background-movement/) (intermediate, cognitive); [2.3.1 Three Flashes or Below Threshold (Level A)](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html); [Photosensitivity](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118); [Visual distractions and motion settings](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117) | Camera Comfort |
| Sight | `play-by-sound` | none (no matching guideline item)<br>Also: [Use distinct sound / music design for all objects and events](https://gameaccessibilityguidelines.com/use-distinct-sound-music-design-for-all-objects-and-events/) (advanced, vision); [Ensure screen reader support, including menus & installers](https://gameaccessibilityguidelines.com/ensure-screenreader-support-including-menus-installers/) (advanced, vision) | Narrated Menus |
| Difficulty and failure | `gentle-failure` | none (no matching guideline item)<br>Also: [Include a means of practicing without failure, such as a practice level or sandbox mode](https://gameaccessibilityguidelines.com/include-a-means-of-practicing-without-failure-such-as-a-practice-level-or-sandbox-mode/) (intermediate, cognitive) | none (no ESA tag covers this yet) |
| Difficulty and failure | `speed` | [Include an option to adjust the game speed](https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/) (basic, motor) | Difficulty Levels |
| Difficulty and failure | `coach` | [Include contextual in-game help / guidance / tips](https://gameaccessibilityguidelines.com/include-contextual-in-game-helpguidancetips/) (intermediate, cognitive)<br>Also: [Indicate / allow reminder of current objectives during gameplay](https://gameaccessibilityguidelines.com/indicate-allow-reminder-of-current-objectives-during-gameplay/) (intermediate, cognitive); [Objective clarity](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/109) | none (no ESA tag covers this yet) |
| Difficulty and failure | `finishable` | [Include some people with impairments amongst play-testing participants](https://gameaccessibilityguidelines.com/include-some-people-with-impairments-amongst-play-testing-participants/) (intermediate, general) | Playable with Buttons Only |
| Difficulty and failure | `checkpoints` | [Provide an autosave feature](https://gameaccessibilityguidelines.com/provide-an-autosave-feature/) (intermediate, general)<br>Also: [Provide a manual save feature](https://gameaccessibilityguidelines.com/provide-a-manual-save-feature/) (intermediate, general); [Include a means of practicing without failure, such as a practice level or sandbox mode](https://gameaccessibilityguidelines.com/include-a-means-of-practicing-without-failure-such-as-a-practice-level-or-sandbox-mode/) (intermediate, cognitive) | Save Anytime |
| Difficulty and failure | `keep-it-simple` **new** | [Ensure controls are as simple as possible, or provide a simpler alternative](https://gameaccessibilityguidelines.com/ensure-controls-are-as-simple-as-possible-or-provide-a-simpler-alternative/) (basic, motor)<br>Also: [Use simple clear language](https://gameaccessibilityguidelines.com/use-simple-clear-language/) (basic, cognitive); [Offer a wide choice of difficulty levels](https://gameaccessibilityguidelines.com/offer-a-wide-choice-of-difficulty-levels/) (basic, general); [Game difficulty options](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/108) | none (no ESA tag covers this yet) |
| Menus and setup | `setup` | [Provide details of accessibility features in-game](https://gameaccessibilityguidelines.com/provide-details-of-accessibility-features-in-game/) (basic, general)<br>Also: [Ensure that all settings are saved/remembered](https://gameaccessibilityguidelines.com/ensure-that-all-settings-are-saved-remembered/) (basic, general); [Allow the game to be started without the need to navigate through multiple levels of menus](https://gameaccessibilityguidelines.com/allow-the-game-to-be-started-without-the-need-to-navigate-through-multiple-levels-of-menus/) (basic, cognitive) | Narrated Menus |
| Menus and setup | `sound-guide` | none (no matching guideline item)<br>Also: [Ensure sound / music choices for each key objects / events are distinct from each other](https://gameaccessibilityguidelines.com/ensure-sound-music-choices-for-each-key-objects-events-are-distinct-from-each-other/) (intermediate, vision) | Narrated Menus |
| Story and dialogue | `speaker-names` | [Provide a visual indication of who is currently speaking](https://gameaccessibilityguidelines.com/provide-a-visual-indication-of-who-is-currently-speaking/) (intermediate, hearing)<br>Also: [Subtitles and captions](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/104) | Large & Clear Subtitles |
| Story and dialogue | `replay-lines` | [Allow all narrative and instructions to be replayed](https://gameaccessibilityguidelines.com/allow-all-narrative-and-instructions-to-be-replayed/) (advanced, cognitive)<br>Also: [Allow players to progress through text prompts at their own pace](https://gameaccessibilityguidelines.com/allow-players-to-progress-through-text-prompts-at-their-own-pace/) (basic, cognitive) | none (no ESA tag covers this yet) |
| Story and dialogue | `character-voices` **new** | [Provide a visual indication of who is currently speaking](https://gameaccessibilityguidelines.com/provide-a-visual-indication-of-who-is-currently-speaking/) (intermediate, hearing)<br>Also: [Ensure sound / music choices for each key objects / events are distinct from each other](https://gameaccessibilityguidelines.com/ensure-sound-music-choices-for-each-key-objects-events-are-distinct-from-each-other/) (intermediate, vision); [Subtitles and captions](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/104) | Large & Clear Subtitles |
| Story and dialogue | `say-it-again` **new** | [Allow all narrative and instructions to be replayed](https://gameaccessibilityguidelines.com/allow-all-narrative-and-instructions-to-be-replayed/) (advanced, cognitive)<br>Also: [Allow players to progress through text prompts at their own pace](https://gameaccessibilityguidelines.com/allow-players-to-progress-through-text-prompts-at-their-own-pace/) (basic, cognitive); [Screen narration](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/106) | none (no ESA tag covers this yet) |
| Your game's own features | `boss-warning` | [Avoid any sudden unexpected movement or events](https://gameaccessibilityguidelines.com/avoid-any-sudden-unexpected-movement-or-events/) (advanced, cognitive)<br>Also: [Ensure that all important supplementary information (eg. the direction you are being shot from) conveyed by audio is replicated in text / visuals](https://gameaccessibilityguidelines.com/ensure-that-all-important-supplementary-information-eg-the-direction-you-are-being-shot-from-conveyed-by-audio-is-replicated-in-text-visuals/) (intermediate, hearing); [Additional channels for visual and audio cues](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103) | none (no ESA tag covers this yet) |
| Your game's own features | `timer` | [Include an option to adjust the game speed](https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/) (basic, motor)<br>Also: [Do not make precise timing essential to gameplay – offer alternatives, actions that can be carried out while paused, or a skip mechanism](https://gameaccessibilityguidelines.com/do-not-make-precise-timing-essential-to-gameplay-offer-alternatives-actions-that-can-be-carried-out-while-paused-or-a-skip-mechanism/) (advanced, motor); [Time limits](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/116) | Difficulty Levels |
| Your game's own features | `pickups` | [Use surround sound](https://gameaccessibilityguidelines.com/use-surround-sound/) (intermediate, vision)<br>Also: [Use distinct sound / music design for all objects and events](https://gameaccessibilityguidelines.com/use-distinct-sound-music-design-for-all-objects-and-events/) (advanced, vision); [Audio accessibility](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105) | Stereo Sound |
| Your game's own features | `lessons` | [Use simple clear language](https://gameaccessibilityguidelines.com/use-simple-clear-language/) (basic, cognitive)<br>Also: [Include interactive tutorials](https://gameaccessibilityguidelines.com/include-interactive-tutorials/) (basic, cognitive) | none (no ESA tag covers this yet) |
| Your game's own features | `multiplayer-chat` | [Realtime text <-> speech transcription](https://gameaccessibilityguidelines.com/realtime-text-speech-transcription/) (advanced, general)<br>Also: [Support text chat as well as voice for multiplayer](https://gameaccessibilityguidelines.com/support-text-chat-as-well-as-voice-for-multiplayer/) (intermediate, hearing); [Communication experiences](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/120) | Chat Speech-to-Text & Text-to-Speech |
| Your game's own features | `hints` | [Include contextual in-game help / guidance / tips](https://gameaccessibilityguidelines.com/include-contextual-in-game-helpguidancetips/) (intermediate, cognitive) | Difficulty Levels |

### Why the new rules cite what they do

- **Keep it simple.** The closest item is "Ensure controls are as simple as possible, or provide a simpler alternative". It is a single way of playing, so it does not earn the ESA tag Difficulty Levels, which asks for several named presets and a description of how they differ.
- **Distinct character voices.** The item is "Provide a visual indication of who is currently speaking": the caption carries the name. The tag Large & Clear Subtitles asks to "identify who's speaking or make that an option", and this is the one new rule that carries a tag. The tag asks for much more (size, background, a plainer font), so the plan lists it as a tag the feature helps toward, not one it earns alone.
- **Voice speed.** The Game Accessibility Guidelines have an item for the speed of the game, but none for the speed of speech, so the rule says "none" and points to Xbox guideline 106, Screen narration, which asks for an adjustable speaking rate. The Narrated Menus tag has no rate requirement.
- **Say that again.** "Allow all narrative and instructions to be replayed". The Narrated Menus tag only suggests that players can repeat a narration, as good practice, so no tag is claimed.
- **Where am I / What next.** "Indicate / allow reminder of current objectives during gameplay".
- **Plain words.** "Use simple clear language".
- **Gentle scares.** "Avoid any sudden unexpected movement or events". The tag Camera Comfort is about camera effects, not scares, so no tag is claimed.

### What was checked, and what was not

- **Game Accessibility Guidelines.** Each title, level and area was read from the full list at <https://gameaccessibilityguidelines.com/full-list/> on 2026-11-29, and each item's own page heading was compared with it (44 items, all matched). A few items sit in more than one area at different levels; the area in the table is the one cited.
- **ESA tags.** The 24 tags and what each asks for come from <https://accessiblegames.com/resources-for-tag-implementation/>. The nine rules that had no tag were rechecked against it, and all still have none. The official list calls one tag "Stick Inversions"; this repository's list, in `skeleton/src/report/index.ts`, calls it "Stick Inversion". No advisor rule uses that tag.
- **Xbox Accessibility Guidelines.** Titles read from the numbered pages 101 to 123 under <https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/>.
- **WCAG 2.2.** The titles of 1.4.3, 1.4.11 and 2.3.1 read from the "Understanding" pages on w3.org.
- **Not checked.** Whether a rule fully meets a guideline. A citation says which published item the rule answers, not that the item is satisfied. Whether a real player finds a rule helpful is not checked either: nobody other than the author has tried the new features.
## For any engine

The Level Forge MCP server (in the Kiro power) has `advise_game`, `sound_palette` and `quality_report`. A Unity or Godot developer gets the same plan; anything Marrow cannot build there is marked as theirs, with the how-to. Marrow has no proof pattern yet for platformers, shooters or card games, and the plan says so.
