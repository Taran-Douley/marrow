# Proof report: Ghastly Moves

Made by a test, never by hand. `npm run proof-report --workspace apps/ghastly-moves` rewrites it, and the test fails if it is out of date.

**2800 of 2800 generated levels passed every property.** The game refuses to serve any level that does not.

Properties checked: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 101, 103, 104.

Every level is also proved with speech at voice speeds 0.5x, 1x and 2x (property 26), and the same 2800 seeds made for a Keep it simple player ask one thing at a time at every speed (property 24): 8400 of 8400 levels. With Gentle scares on, a sample level of each stage and every event rise no more than 12 dB in 200 ms (property 27). Every pair of characters differs in two ways or more (property 25).

Smallest take-off window across all levels: **717 ms at Slow, 538 ms at Medium, 430 ms at Fast.** The floors are 650 ms at Slow and 400 ms at Fast.

| Stage | Name | Levels proved | Smallest window, ms (slow / medium / fast) | Jumps cleared first try, 150 ms timing error (slow / fast) |
|---|---|---|---|---|
| 1 | Pumpkin Patch | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 1 boss | The Pumpkin King | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 2 | Crypt Steps | 200 of 200 | 717 / 538 / 430 | 100% / 92% |
| 2 boss | The Bone Warden | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 3 | Whispering Woods | 200 of 200 | 717 / 538 / 430 | 100% / 93% |
| 3 boss | The Moss Witch | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 4 | The Old Gate | 200 of 200 | 717 / 538 / 430 | 100% / 93% |
| 4 boss | The Gatekeeper | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 5 | Haunted Mill | 200 of 200 | 884 / 663 / 530 | 100% / 95% |
| 5 boss | The Spider Miller | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 6 | The Hollow | 200 of 200 | 717 / 538 / 430 | 100% / 94% |
| 6 boss | The Hollow Wraith | 200 of 200 | 717 / 538 / 430 | 99% / 90% |
| 7 | Midnight Manor | 200 of 200 | 717 / 538 / 430 | 100% / 93% |
| 7 boss | Count Vexar | 200 of 200 | 717 / 538 / 430 | 99% / 90% |

The last column comes from simulated players, not people. It estimates; it does not replace testing with disabled players.
