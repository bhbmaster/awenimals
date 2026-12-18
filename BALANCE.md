# Awenimals CPU balance comparison

The v1.3.1 verification run reproduced all four seed blocks below exactly. Across 57,600 CPU rounds, the left side won 50.22% and the average round lasted 31.15 seconds. No rounds timed out. Fighter tuning is unchanged from v1.3.0.

Grumpy Cat’s power went from 0.95 to 0.96 and Harambe’s from 1.02 to 1.03. The gap between the highest and lowest overall win rates narrowed from 5.11 to 4.62 percentage points. The before column uses the [earlier game](https://github.com/bhbmaster/awenimals/tree/347b494). The after column uses the same simulator with those two changes.

The simulator played 57,600 rounds per build, 7,200 per fighter. Each pair faced off 480 times, split evenly between both sides and all three CPU difficulties. The baseline and adjusted builds used the same seed blocks 101–120, 535–554, 700–719 and 810–829. Mirror matches were excluded. Win rates describe individual CPU rounds. Human play and first-to-two battles may produce different results.

|Fighter|Before|After|Change (points)|Wins / 7,200|
|---|---:|---:|---:|---:|
|Micky|52.94%|52.69%|-0.25|3794|
|Harambe|50.65%|51.33%|+0.68|3696|
|Moo Deng|50.51%|50.57%|+0.06|3641|
|Rumi|50.58%|50.51%|-0.07|3637|
|Kitty Cat|50.28%|50.47%|+0.19|3634|
|Bender|50.54%|50.38%|-0.17|3627|
|Honey Badger|50.28%|50.22%|-0.06|3616|
|Pesto|50.28%|50.11%|-0.17|3608|
|Emmy|49.97%|49.72%|-0.25|3580|
|Pop Cat|49.83%|49.67%|-0.17|3576|
|Punch|49.93%|49.67%|-0.26|3576|
|Grumpy Cat|47.83%|49.31%|+1.47|3550|
|Kabosu|49.44%|49.28%|-0.17|3548|
|Enzo|49.19%|49.15%|-0.04|3539|
|Winstony|49.13%|48.85%|-0.28|3517|
|Barkleigh|48.60%|48.07%|-0.53|3461|

Changes in percentage points use unrounded win rates. Average round length changed from 31.21 s to 31.15 s. Neither run had any timeouts.

The closest overall rates can still hide tougher pairings. Micky won 59.38% against Emmy, the largest gap in the adjusted sample. Bender won 57.08% against Kabosu.

## Repeat the test

Run these commands in each checkout after installing dependencies. Each block plays 14,400 rounds. For each fighter, sum the four win counts, divide by 7,200 and multiply by 100.

```sh
for seed in 101 535 700 810; do
  node tools/balance.mjs 20 "$seed" --json > "/tmp/awenimals-$(git rev-parse --short HEAD)-$seed.json"
done
```
