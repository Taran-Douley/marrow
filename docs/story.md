# The stories (draft for review)

Both games are told by one voice, Elowen. In Séance Escape she plays Mabel. Each story runs about 3 to 4 minutes in all: an opening of about a minute, then short lines between levels or rooms. Every line can be skipped with one press, and "Say that again" repeats it.

The controls are part of the story, never a separate tutorial. Each control line has three versions, and the game picks the one that fits how you play:

- **By sight** (direct controls): names the keys, buttons and taps.
- **One button** (scanning): names "your switch" and explains that choices are read out in turn.
- **By sound**: tells you what to listen for.

Lines in *italics* are what the screen shows while the voice speaks (the caption, or the picture).

---

## Ghastly Moves: "The Road to the Above"

### Opening (about 90 seconds, five illustrated scenes)

Each scene is a storybook panel drawn in code (`apps/ghastly-moves/src/story-art.ts`), slowly panning and zooming (still with reduced motion), with its own sound bed, while the narrator tells it.

*Scene 1, Grimsby Hollow (panel: Wick alone among dark houses under the moon; wind, a creaking shutter):*
> Once, Grimsby Hollow was full of soft lights. Tonight the wind moves through its empty streets, past dark windows. Every soul in Grimsby Hollow has gone home to the Above: a city of light high over the hills. Every soul but one.

*Scene 2, the gate (panel: the gate of the Above glowing high on its hill, the road winding up to it; wind, a far bell, a shimmer):*
> You are Wick, a small ghost with a lantern and a stubborn heart, and tonight the gate to the Above is open, just for an hour. Far up on the hill, the gate glows gold, and a bell rings once, calling you home.

*Scene 3, the keepers (panel: seven hooded silhouettes along the road, each holding a stolen spark; a low hum, whispers):*
> But seven keepers stand on the road. Each one has stolen a piece of the light, and each one wants you to stay down here, in the dark, forever. You can see them from here: seven dark shapes on the road, each clutching a stolen spark.

*Scene 4, the stones (panel: a row of stones carved with numbers, the true ones glowing, the lies cracked; the hum of the stones), then the control line below:*
> The road is paved with stones, and every stone is carved with a number. Only the true numbers hold your weight. The rest are lies, and lies crumble.

*Control line, by sight:*
> When a stone comes, it hums three times. On the fourth beat, press Space, click, or tap, and you'll leap. Leap the true numbers. Let the lies roll past.

*Control line, one button:*
> When a stone comes, it hums three times. On the fourth beat, press your switch, and you'll leap. Leap the true numbers. Let the lies roll past.

*Control line, by sound:*
> Listen. Each stone hums three times as it comes, a low hum for a grave and a high chime for a fence. On the fourth beat, press, and you'll leap. Leap the true numbers. Let the lies roll past.

*Scene 5, the lantern (panel: Wick's lantern blazing between two flinching keepers; a shimmer, a warm hum):*
> And here is the secret the keepers don't want you to know: every leap on the beat lights your lantern brighter, and every keeper flinches from that light. Clear their stones, and you strike them. Ready, Wick? The hour has begun.

### Before each stage (about 15 seconds each, one illustrated scene)

The place first, over its panel, then the rule (the line the player needs), then the invitation.

1. **Pumpkin Patch** *(panel: grinning pumpkins among the vines; creaking vines, wind)*. The road begins in a pumpkin patch, where carved faces grin in the dark. The first keeper grows fat on stolen light in the pumpkin patch. Here, only even numbers are true.
2. **Crypt Steps** *(panel: spiral steps down, candles, a counting skull; drips, a deep hum)*. Worn stone steps spiral down into a crypt, where candles shiver in the cold. Down the cold steps, the dead keep count in fives. A portal waits on the stairs: when you hear it hum, a press flips you to the ceiling.
3. **Whispering Woods** *(panel: bare trees leaning over the path; whispers left and right)*. The road winds into the Whispering Woods, where the leaves hiss secrets. The trees whisper threes. Where the path splits in two, press to take the other path, or stay on yours.
4. **The Old Gate** *(panel: iron bars, spikes and a hanging chain; wind, a groaning hinge)*. At the edge of the woods stands the Old Gate, groaning on its rusted hinges. The gate opens only for fours and sixes. Jumps, flips and paths, all in one song.
5. **Haunted Mill** *(panel: the mill, its turning wheel, the river, falling flour dust; the wheel's creak, water)*. Up the river, the Haunted Mill still turns, and flour dust drifts like snow. The mill wheel grinds out squares: a number times itself.
6. **The Hollow** *(panel: a split dead tree with blinking eyes of light; a low hum, whispers)*. In the deep hollow, pale lights blink inside a great dead tree, like eyes. Deep in the hollow tree live the sevens, the trickiest of all.
7. **Midnight Manor** *(panel: the manor on its hill, red windows, the tall clock; wind, a bell, a deep hum)*. And at last, Midnight Manor, its windows burning red as the clock nears twelve. The last door before the Above. Only primes may pass: numbers that share with nothing but one and themselves.

### Each boss (about 10 seconds each)

1. **The Pumpkin King** rises from the vines, swollen with your light. "No little ghost leaves my patch!" When he raises his arms, a bomb will lob high. When he crouches low, it will roll.
2. **The Bone Warden** rattles his keys. "Count in fives, little ghost, or count your last."
3. **The Moss Witch** cackles from her mound. "My threes will tangle you like roots."
4. **The Gatekeeper** stamps his iron boots. "None pass. None. Ever."
5. **The Spider Miller** drops on a silver thread. "Squares, squares, a web of squares."
6. **The Hollow Wraith** drifts out of the dark. "Sevens. Always sevens. You'll never see them coming."
7. **Count Vexar** sweeps down the stairs. "The light of the Above is mine. Take it from me, if you can."

*How boss fights are explained, once, before the first one:*
> Every true number you leap strikes the keeper. A wrong press makes them laugh, and gives them strength. Listen to the sound before each throw: it tells you what's coming.

### After each boss (about 8 seconds each, panel: a spark flying home to Wick's lantern; a shimmer, a bell)

> The keeper falls, and a piece of the light comes home to your lantern. The road climbs higher.

(Each boss also names the item it drops, from the existing item list.)

### Ending (about 30 seconds)

> Count Vexar crumbles into a swarm of bats, and the last piece of light flies home. Your lantern blazes like a small sun. Above you, the gate of the Above swings open, and every lantern in Grimsby Hollow lights at once. Welcome home, Wick.

---

## Séance Escape: "The Inheritance"

### Opening (about 100 seconds, five illustrated scenes)

Drawn in `apps/seance-escape/src/story-art.ts`. The narrator tells the arrival; Mabel tells the rest.

*Scene 1, the arrival (panel: the manor in the rain, its front door swinging shut, one candle at a window; rain, a creak, the door slamming), told by the narrator:*
> Rain drums on the roof of Hollowmere Manor. The front door creaks open before you can knock, and you step into a dark hall that smells of dust and candle smoke. Behind you, the door slams shut. The lock turns on its own. Then, at the top of the stairs, a small candle flame begins to glow.

*Scene 2, Mabel (panel: Mabel by candlelight at the foot of the stairs; a candle flame, rain, a creak). Scene 3, the phantom (panel: the phantom drifting down a long hall, cold mist on the floor; a draught, a whisper), with a new line after "listening for you right now": "Can you feel how cold the air has gone, dear? That is where it has just been. It drifts through the walls like smoke through a keyhole." Scene 4, the relics (panel: the silver candle, the locket and the planchette on a table; each relic's hum). Scene 5, the halls (panel: three glowing ways out, Mabel and a far phantom; a draught, a whisper), with the control line and the last of the opening.*

> Oh! A living visitor. Hello, dear. My name is Mabel. I was the maid here, a long, long time ago, and I'm afraid I never quite left.
>
> You've inherited Hollowmere Manor from a great-aunt you never met. I'm sorry to tell you she didn't leave you the house to be kind. She left you to *it*. There's a phantom in these halls. It locked the front door the moment you stepped inside, and it is listening for you right now.
>
> The only way out is a séance in reverse. Three relics are hidden in this house: a silver candle, a locket and a planchette. Find all three, ring the great bell in the front hall, and the phantom will be banished.

*Control line, by sight:*
> The ways out of each room glow. Use the arrow keys, or W A S D, to walk. Press L to listen, F to search, H to hide, and Q if you'd like a hint from me.

*Control line, one button:*
> In each room, I'll read you the ways out, one by one, each from its own direction. Press your switch when you hear the way you want. Listening, searching, hiding and asking me for a hint are on the list too.

*Control line, by sound:*
> Listen closely. Each way out breathes a draught from its own direction: ahead, left, right or behind you. Relics hum, the great bell tolls, and the phantom whispers. The nearer it is, the louder it gets.

> One more thing, dear. The phantom hunts by sound. Walking is quiet. Searching is loud. Listening and hiding make no sound at all, but every moment you stand still, it moves. If it catches you three times, the house will let you go, and we'll try again with a new house. Now, quietly. Follow me.

### When you find a relic (about 6 seconds each, the relic's own panel; the house holds still while Mabel speaks)

1. **The silver candle.** "Oh, well done! The candle. One down, two to go."
2. **The locket.** "That's my old locket. I'd know it anywhere. One more, dear."
3. **The planchette.** "The planchette! That's all three. Now run to the bell, and don't look back!"

### The chase (about 8 seconds, panel: the great bell swinging, the phantom behind; its toll)

> It knows. The phantom always knows where you are now. Follow the toll of the bell. Run!

### When you're caught (about 5 seconds, a few versions)

> "It's got you! Back to the last room, quickly."
> "Don't give up. Listen for its whisper before you move."
> "Last chance, dear. If it catches you again, the house will let you go."

### Escaped (about 25 seconds, panel: the front door open on a pale dawn, Mabel waving; birdsong)

> You ring the great bell. The phantom shrieks, thins to smoke, and is gone. The front door swings open on the morning. Thank you, dear. For the first time in a hundred years, this house is quiet. Will you come back and visit an old maid sometimes?

### The house lets you go (three catches, about 10 seconds)

> The house lets you go, for now. You found some of the relics, and they'll help you next time. Shall we try again, in a new house?

---

## Pacing: unhurried story, words before the action

- **Between sentences** a natural pause of 550 ms; **between scenes** 1.2 s. Nothing moves on while a line is still being spoken (only a voice that never reports its end is let go, after three times its estimate and 5 s). One press moves to the next sentence; a second press within a second, inside the same scene, skips the rest of that scene; Escape skips the scene. "Say that again" repeats the line (`skeleton/src/story`).
- **Both senses:** every panel has the narration (voice, subtitle line and the live text) and a sound bed of what it shows.
- **Ghastly Moves, during play:** a line the player must act on is finished before the countdown it is about, plus time to react: 600 ms by sight (direct controls), 900 ms by sound or with one button, 1.4 s with Keep it simple. A number gate is asked before its countdown ("Switch 34, or stay 13."; the short "13, 34" by sight, where both numbers are on screen; "Press to switch to 34. Wait to stay on 13." with Keep it simple). If the words would not fit, the level's clock slows smoothly (from 1 to as low as 0.35 over 250 ms, back over 400 ms once the words end), never inside a countdown or a take-off window, so every window keeps its real length (property 110, `skeleton/test/pace.test.ts`). A recorded song slows with it, its pitch kept, under the ducked voice; the coded music steps into its calm breakdown on real time, as for a hold.
- **Séance Escape, in the house:** a stop's options never start over the room's line, a listen's summary finishes before the scan, and while Mabel says something to act on (a relic, the ritual, a hint, the sealed door, a listen) the house holds still: no step, and the phantom does not move.

## How the access features become part of the story

| Feature | How it is told |
|---|---|
| Three beeps, press on the fourth | The stones hum as they come; the fourth beat is the leap |
| Boss tells by sound | "Listen to the sound before each throw: it tells you what's coming" |
| Streak and lantern glow | "Every leap on the beat lights your lantern brighter" |
| Scanning choices | Mabel reads you the ways out, one by one |
| Spatial sound | Draughts, relic hums, the bell's toll, the phantom's whisper |
| Noise meter | "Walking is quiet. Searching is loud." |
| Hints | Ask Mabel |
| Gentle failure | "The house will let you go, and we'll try again" |
| Keep it simple | The same story in shorter, plainer lines |

## The guide's voice

Every line the games speak is the guide talking to the hero, not the game talking to the player. Ghastly Moves' narrator speaks to Wick ("you", "we", the keepers, the stones, the lantern). Séance Escape's lines are Mabel's, to the heir ("dear", the house, the phantom, the relics). Rules: the thing the player must know comes first in plain words and the flavour follows; countdown and gate words, jump feedback and anything inside a countdown stay as short as before; a menu aside plays the first time an entry is lit in a session or when its value changes, and afterwards only the plain label; Keep it simple says the plain label only. Direct mode does not read option labels, but its prompts and feedback are in character. Mabel's captions carry her name; the narrator's are plain.

Where the lines live: `apps/ghastly-moves/src/guide.ts` and `spoken.ts`, `apps/seance-escape/src/spoken.ts`, `content.ts` and `kit.ts`.

| Area | Example |
|---|---|
| Menu entries | "Play. The road is waiting, Wick." / "Play. Come along, dear. The house is waiting." |
| Settings | "Music: Full. The keepers will hear us coming." / "Music: Full. Mind the phantom, dear. It can hear that." |
| Setup | "Walk with me, Wick. I will light the way." / "Close your eyes, dear. I will tell you everything." |
| Stage rule | "Jump on every multiple of three, Wick. Let the others pass." |
| Falls | "Too early, Wick. Wait for the fourth hum." |
| Lessons | "14 is not a multiple of 3. A lie, Wick. Let it roll past." |
| Bosses | "I heard a story once that the Moss Witch hates any multiple of 3. Jump over every ... Wick." |
| Séance stops and search | "You search the room, dear. That was loud. You find scuff marks in the dust." |
| Listen | "Phantom ahead, close, dear." |
| Noise | "Loud, dear." |
| Hints and where am I | "Stage 5, The Moss Witch, Wick." / "Choose Play to start." |
| Hiding | "You hide in the wardrobe, dear. Hold your breath." |
| Results | "Rank A, Wick. 8 of 10 right. Press any key to play again." |

### Recording by stitching

A line with slots is cut at its slots into fixed phrase pieces and one clip per value a slot can take (numbers, room names, relic names, ranks, directions). At play time the rendered text is cut back into those pieces, found in the voice manifest and played back to back through the clip player. If any piece is missing the whole line falls back to the browser voice. Speech-duration estimates use the summed real clip lengths where a manifest exists. `npm run voice` records the pieces and values through `clipPieces` and `clipValues`; the manifest format is backward compatible. Long scores stay on the browser voice, where the count of possible values is impractical.
