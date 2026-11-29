# Proof report: Séance Escape

Made by a test, never by hand. `npm run proof-report --workspace apps/seance-escape` rewrites it, and the test fails if it is out of date.

**Every house the game serves passes every property.** Properties checked: 8, 9, 10, 11, 24, 25, 26, 27, 201, 202, 203, 204, 205, 206.

| House size | Houses proved | Seeds with no fair house at this size | Fewest steps to escape, on average |
|---|---|---|---|
| small (6 by 6) | 168 of 200 | 32 | 49 |
| medium (8 by 8) | 200 of 200 | 0 | 80 |
| large (10 by 10) | 200 of 200 | 0 | 113 |

A house that cannot be proved is never served. For a seed with no fair house, the game says so and asks for a bigger house.

Every house is also walked with Keep it simple at every speed and dwell, for its first 45 seconds here (three minutes for the houses the game serves), by the quickest possible player, who is never asked twice within 2.5 seconds (property 24), and its options can be heard at voice speeds 0.5x, 1x and 2x (property 26). A medium house served for a run also fits its run length at those voice speeds: 5 to 8 minutes at normal speed, longer at a slower voice and shorter at a faster one (see `runBandAt`). Every event, with Gentle scares on, rises no more than 12 dB in 200 ms (property 27), and Mabel and the narrator differ in two ways or more (property 25).
