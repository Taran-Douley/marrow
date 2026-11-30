# Tasks: Ghastly Moves, rhythm v2

Staged. Only what is built is ticked. Stage 1 is done 2026-11-19; not yet tried by a real player.

## Stage 1: the Pumpkin Patch and the Pumpkin King (pillars 1, 2, 4, 5, and graphics)

Stage 1 has no portals by design: it teaches the beat. Portals already exist per song part in stages 2 to 7 (property 16).

- [x] 1. Locked to the song: property 19, over 250 seeds for every stage song and the boss fight (Req 1)
- [x] 2. Instant retry: `fallPause` and `restartLead` cut, `explainOnce`, short reasons, `fallAttempt`, no hold on a repeat fall (Req 2.1 to 2.3)
- [x] 3. Property 20 and a headless test of repeat-fall retries at slow, medium and fast (Req 2.8)
- [x] 4. Progress, attempt and best on the canvas; the best saved per stage and boss; new-best sound, caption and words; stats in the live region (Req 2.4 to 2.7)
- [x] 5. Beat pulses: `pulseAt`, property 21 (Req 4.1 to 4.5)
- [x] 6. Graphics: gradient sky, glowing moon, three drifting layers, textured ground, soft ghost, glowing lantern, map sky (Req 4.6, 4.7)
- [x] 7. The Pumpkin King's pattern: two throw kinds with their own sounds, a tell before each volley, the fight as a song (Req 5.1 to 5.8)
- [x] 8. Properties 22 and 23 and their tests
- [x] 9. Stage 1 checks: skeleton tests, game tests, build, public API check

## Later stages

- [x] 10. Patterns for the other six bosses, each with its own throws, sounds and tells. Done 2026-11-19 in `src/patterns.ts`: two kinds for the Bone Warden and the Moss Witch, three for the other four, 6 to 9 volleys each; proofs 15, 19, 20, 22, 23 pass on 250 seeds each. Not tried by ear.
- [x] 11. A seen portal gate: a gate drawn on the way, so a change of move is seen before it is heard (pillar 3). Done: `drawPortalGate` in `art.ts`, drawn by `scene.ts` at each portal of the level, with the new mode in words and a mark that differs by mode.
- [x] 12. Beat pulses on the obstacles, and a pulse per stage look. Done: `PULSE_LOOK` in `art.ts` (a colour and a sky, horizon or ground wash for each place) and a halo behind every obstacle, all at most `PULSE_MAX_ALPHA`, none with reduced motion. No extra scenery layers: the existing three per place already match each Scenery.
- [x] 13. Per-stage best on the story map. Done: the map, the stage list and the scanning menu say "Best run 62%. Boss best 40%." (`bestWords` in `progress.ts`).
- [ ] 14. Tune the songs, tells and bomb pitches with real players, including blind players

## Stage 1 redo

- [x] 15. Music engine in code: plucked string, keys, pad, sub, choir, synthesised drums, owl and creak, reverb send, music bus with muffle and duck, stems that join with the streak, boss phase 2 (`skeleton/src/adapters/web/sound.ts`, `channels/track.ts`, `channels/audio.ts`); Stage 1 track in A minor, i-VI-III-VII, plus a heavier Pumpkin King version (`src/tracks.ts`). Tests in `skeleton/test/band.test.ts`. Not tried by ear.
- [x] 16. Stage 1 art: five layers, fog, moon shafts, particles, rim light, foreground silhouettes, vignette, cached layers (`src/patch.ts`, `src/gfx.ts`); stone and ghost reworked with rim light and soft shadow; obstacle halo.
- [x] 17. The Pumpkin King designed and drawn, with poses tied to the tells, and the arena (`src/king.ts`; design note in design.md).
- [ ] 18. Later: bring-your-own licensed tracks per stage (beat map, preservesPitch, cues above, offline cache, licence file). See design.md. Not built.
- [ ] 19. Play Stage 1 and tune: colours, the King's proportions, the mix. Stages 2 to 7 follow after the user plays it.

## Stages 2 to 4 redo

- [x] 20. Stage 2, Crypt Steps and the Bone Warden: art (`src/places/crypt.ts`), boss (`src/bosses/bone-warden.ts`), swing-jazz track and heavier boss version (`src/music/crypt.ts`). Not tried by ear or by a player.
- [x] 21. Stage 3, Whispering Woods and the Moss Witch: art (`src/places/woods.ts`), boss (`src/bosses/moss-witch.ts`), lo-fi track and heavier boss version (`src/music/woods.ts`). Not tried by ear or by a player.
- [x] 22. Stage 4, The Old Gate and the Gatekeeper: art (`src/places/gate.ts`), boss (`src/bosses/gatekeeper.ts`), dark-march track and heavier boss version (`src/music/gate.ts`). Not tried by ear or by a player.

## Stages 5 to 7 redo

- [x] 23. Stage 5, Haunted Mill and the Spider Miller: art (`src/places/mill.ts`), boss (`src/bosses/spider-miller.ts`), electro-swing track and heavier boss version (`src/music/mill.ts`). Not tried by ear or by a player.
- [x] 24. Stage 6, The Hollow and the Hollow Wraith: art (`src/places/hollow.ts`), boss (`src/bosses/hollow-wraith.ts`), trip-hop track and heavier boss version (`src/music/hollow.ts`). Not tried by ear or by a player.
- [x] 25. Stage 7, Midnight Manor and Count Vexar: art (`src/places/manor.ts`), boss (`src/bosses/count-vexar.ts`), gothic-waltz track and heavier boss version (`src/music/manor.ts`). Not tried by ear or by a player.

## Music and voice

- [x] 26. Music plainly heard: default music 0.85 (Quiet 0.6 kept), music bus 1.6 with a limiter, layers 1.5 times louder between countdowns, speech ducks by 6 dB; bed, drums, bass, chords and melody from the first bar, the streak brings them to full and adds the pluck. Properties 13 and 14 pass. Not tried by ear.
- [x] 27. A doom layer for each of the 7 bosses (drone, brass or organ pad, war drums, cluster, toll, riser into phase 2), silent under every countdown, each differing from the others. Not tried by ear.
- [x] 28. `npm run voice` (scripts/voice-clips.mjs): ElevenLabs clips and manifest for both games, narrator Elowen, `--mabel`, `--boss` with grunt/hurt/laugh; the games load the manifest by themselves and the offline copy keeps the clips. Tests mock the network.
- [ ] 29. Record the clips with the user's ElevenLabs key, fill in `apps/<game>/public/voice/LICENCE.md`, and listen.

- [x] 30. The story map redrawn as an ink map of Grimsby Hollow (places, lantern markers, boss crests, padlocks, road travelled and ahead, compass, cartouche, parchment card) and the seven items as medallions with an items view; pointer, menu and one-switch paths. Not tried by a player.

## Electronic music and the screen on the beat

- [x] 31. Electronic voices in the web player (supersaw, chip pulse, wobble, reese, 808, snap, clap, open hat, impact, saw riser, downlifter) and the sidechain pump; TrackSpec fields for them; a build and an impact into each drop. Properties 13, 14 and 27 pass. Not tried by ear.
- [x] 32. Seven electronic stage tracks (chiptune, electro swing, liquid drum and bass, dubstep, synthwave, dark trap, hardstyle) and their heavier boss versions with a phase change at half health. `npm run music-demo -w apps/ghastly-moves` (add `-- --boss`) writes `private/music/<stage>.wav` and a note table. Not tried by ear.
- [x] 33. Beat-synced screen bump and vignette pulse, stronger in boss fights and drops, still at a take-off, off with reduced motion; a Screen shake setting and an optional gamepad rumble; property 28. Screenshots `private/screens/shake-boss-*.png`. Not tried by a player.
