# Awenimals

[<img src="brand/awenimals.webp" width="520" alt="Awenimals">](https://bhbmaster.github.io/awenimals/)

**[Play in your browser](https://bhbmaster.github.io/awenimals/)** · [Start Screensaver](https://bhbmaster.github.io/awenimals/?m=screensaver) · [Share a matchup](#share-a-matchup) · [Meet the pets](PETS.md) · [Add your pet](CONTRIBUTING.md) · [Animal credits](#animal-credits) · [Game credits](#credits)

Sixteen pets, nine arenas and a high five after the final bell. Emmy uses a hind paw.

**[v1.3.2](https://github.com/bhbmaster/awenimals/tree/v1.3.2)** · Only [Nuzzle](#celebrate-together) ends in a cuddle now. Chase, Jumps and High five finish with the pair standing face to face before the exit. [v1.3.1](https://github.com/bhbmaster/awenimals/tree/v1.3.1) added **Graphics → Show FPS** and [sharing from the address bar](#share-a-matchup) in all six modes.

## New sounds and lighting

[Hear Bender and Micky](https://bhbmaster.github.io/awenimals/?m=training&p1=bender&p2=micky) or [watch Harambe and Punch](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=harambe&p2=punch&arena=zoo). Try **G** for graphics settings. Ray tracing is optional and starts off. [See the balance results](BALANCE.md) for all 16 fighters.

### Compare the graphics

**[Compare all 16 fighters](https://bhbmaster.github.io/awenimals/graphics-lab/compare/)** at Max. Drag each slider to reveal the previous build on the left and the new lighting with screen-space ray tracing on the right. Choose **Side by side** for two full frames. Open a fighter by name and tap **Face** to see the coat and eyes up close.

Choose **New audio** to compare 15 of the 16 fighters with the music off. Switch between **Before** and **Lab** to hear [Kitty Cat’s two refrains](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=kitty) or [Winstony’s four honks](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=winstony). The gallery uses [matched captures](https://github.com/bhbmaster/awenimals/blob/graphics-lab/preview/lab/README.md) so you can compare the same pose and camera even on a phone.

Watch Emmy and Micky at Spring in clear weather. Each link starts a fresh CPU fight. For a closer comparison, pause one fight and open **Graphics** to switch settings without restarting.

| Quality | Ray tracing off | Ray tracing on |
| --- | --- | --- |
| **Max** | [Watch Max · Off](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=max&rt=off) | [Watch Max · On](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=max&rt=on) |
| **Medium** | [Watch Medium · Off](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=medium&rt=off) | [Watch Medium · On](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=medium&rt=on) |
| **Low** | [Watch Low · Off](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=low&rt=off) | [Watch Low · On](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=low&rt=on) |

Look under Micky’s chin as he gets close to Emmy. Max and Medium approximate light bouncing off the ground and the other pet’s coat, then apply a cinematic color grade and a soft glow to highlights. **Ray tracing** adds another pass that traces light through the depth and color visible on screen. Hidden surfaces and objects beyond the frame can’t contribute to that pass. It runs in WebGL 2 without dedicated ray-tracing hardware.

Try [Training with Harambe](https://bhbmaster.github.io/awenimals/?m=training&p1=harambe&p2=emmy&arena=zoo). Reverse direction, then jump. Watch his shoulders settle before his head. These movements use [springs](src/inertia.js) to give the animation weight while preserving hit timing and attack reach.

[Watch Emmy and Micky with the counter on](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&weather=clear&graphics=max&rt=on&fps=1). The counter measures animation frames independently of the combat clock.

The [graphics-lab branch](https://github.com/bhbmaster/awenimals/tree/graphics-lab) keeps its [graphics settings](#graphics), commentary, celebrations and stats separate from the main game.

## Recent releases

**[v1.2.1](https://github.com/bhbmaster/awenimals/tree/v1.2.1)** · [Watch Winstony in Training](https://bhbmaster.github.io/awenimals/?m=training&p1=winstony&p2=bender&arena=spring&weather=clear). Leave him sitting for a few seconds to see his slow blink and relaxed ears.

**[v1.2](https://github.com/bhbmaster/awenimals/tree/v1.2)** · Try the new footwork, meet the remodeled Winstony and Bender, and see if a CPU answers your beam. [Pick a celebration](#celebrate-together) or [watch Emmy high-five Micky](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&preview=highfive).

**[Stats and personal bests](#stats-and-personal-bests)** · Press **Y** on the roster to see your last run, career records and fighter rankings.

[![Winstony’s Hakai meets Rumi’s Laser Eyes on Volcano](preview/clash.jpg)](https://bhbmaster.github.io/awenimals/?m=local&p1=winstony&p2=rumi&arena=volcano)

**Try a beam clash.** [Open Winstony vs Rumi on Volcano](https://bhbmaster.github.io/awenimals/?m=local&p1=winstony&p2=rumi&arena=volcano). On a shared keyboard, press **Left Shift+T** and **Right Shift+L** together when the round begins. The two specials meet in the middle. For hands-free play, [watch the CPUs fight on Volcano](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=winstony&p2=rumi&arena=volcano).

## Updated animal models and lighting

[Compare all 16 pets at Max](https://bhbmaster.github.io/awenimals/realism/compare/) with a separate slider for each animal. Drag the divider, or focus a slider and use the arrow keys. Choose a pet’s name for a larger view. For cats and dogs, select **Previous preview** to isolate the changes in this update.

- [Barkleigh’s original face on her slimmer body](https://bhbmaster.github.io/awenimals/realism/compare/?pet=barkleigh&from=previous) keeps the earlier eyes, muzzle and ears. Enzo, Rumi, Kabosu and Emmy also have their original faces.
- [Micky’s shorter coat](https://bhbmaster.github.io/awenimals/realism/compare/?pet=micky&from=previous) shows the change on his chest and cheeks. All six cats have 80% shorter guard hairs, with the same strand density and a little lift for a soft outline. Choose **Previous preview** to see the long coat on the left and short coat on the right.
- [Compare full matchups](https://bhbmaster.github.io/awenimals/realism/compare/matches.html) to see both pets with the arena and score display. Use **Watch** in the gallery to start the selected matchup in Screensaver mode at Max.

The individual views use matching crops from 2688 × 1512 in-game frames. The full matchups show 1440 × 810 frames. Both use Max graphics.

| Screensaver | What to look for |
| --- | --- |
| [Barkleigh and Rumi at Spring · Max](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=barkleigh&p2=rumi&arena=spring&graphics=max) | Look for the light on Barkleigh’s short coat beside Rumi’s curls. |
| [Enzo and Kabosu on Treasure Island · Medium](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=enzo&p2=kabosu&arena=treasure-island&graphics=medium) | Watch how the ears and chest move as the dogs run. |
| [Micky and Winstony at Spring · Low](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=micky&p2=winstony&arena=spring&graphics=low) | Check the paw placement and weight shifts on a lighter graphics setting. |

The comparison gallery shows the earlier lighting and coat update. Add `&graphics=max`, `&graphics=medium` or `&graphics=low` to a matchup URL to choose the starting quality. Existing links under `/awenimals/realism/` still work.

The Blender edits use the pets’ photos as the primary reference. The [Golden Retriever Club](https://grca.org/about-grca/akc-breed-standard/) and [National Shiba Club](https://www.shibas.org/newstand/judge.html) provide additional landmarks for chest depth, leg length and proportions. Dog model scale is separate from combat size, so the visual changes preserve attack reach and match balance.

The coat shader uses [directional strand highlights](https://shaderwrangler.com/publications/hairsketch/) and approximates light scattering at the tips, informed by [UC San Diego’s fur research](https://today.ucsd.edu/story/fur_real_scientists_improve_computer_rendering_of_animal_fur). Max reuses the arena shadow projection to cast soft shadows across the pets with [filtered depth comparisons](https://developer.nvidia.com/gpugems/gpugems/part-ii-lighting-and-shadows/chapter-11-shadow-map-antialiasing). Medium and Low draw fewer strands and simpler shadows. Changing quality during a match reuses the coat geometry.

![Micky and Kabosu on the fighter selection screen](preview/roster.jpg)

**For Micky.** The biggest cat had the smallest, sweetest meow. Even a big dog couldn’t shake him out of his loaf. Pick Micky, hold guard, and listen for his long purr when he wins.

![Micky and Kabosu by the water in Saratoga Springs](preview/spring.jpg)

## Your first match

Press **Enter** to play as Micky against the computer’s Kabosu at Spring in Saratoga Springs. Use **Tab** to switch between choosing your pet and choosing your opponent. **Q** and **E** cycle through the nine arenas.

Want to practice first? [Train with Micky](https://bhbmaster.github.io/awenimals/?m=training&p1=micky) and select **Demo** to watch **Bonk & Purr** at half speed. Try **J → J → I → L** yourself, pressing each button as the previous hit lands. The panel shows held buttons, your last six actions and each step you land. **Reset** brings both pets back within reach.

**Auto** takes you to the next drill when you land the full sequence. Switch to **Repeat** to keep practicing the same one. Watching a demo always leaves you on the same drill.

Each pet starts with a signature combo. Try other combos, individual moves or any of the eight directional attacks. Press **Q** or **E**, flick the **right stick** left or right, or tap the arrows to go back and forth. To pick a specific move, tap the drill title or open **Pause → Choose drill**.

![Micky completes Bonk & Purr in Training with Auto enabled](preview/training.jpg)

Pick [Barkleigh](https://bhbmaster.github.io/awenimals/?pet=barkleigh) and try **Squirrel Alert**. Start close with a full meter. Press **K**, then **I** as the heavy strike lands. The two barks draw your rival closer. Press **L** on the second bark for **Squirrel Toss**. Facing Barkleigh instead? Double jump or guard to get past all four squirrels in **Squirrel Stampede**.

![Barkleigh in the arena](preview/barkleigh.jpg)

Take [Honey Badger to the Kalahari dunes](https://bhbmaster.github.io/awenimals/?m=solo&p1=badger&arena=desert) or [choose Harambe and Punch at the Zoo](https://bhbmaster.github.io/awenimals/?p1=harambe&p2=punch&arena=zoo). Read [the stories behind their moves](PETS.md#honey-badger-harambe-and-punch) to see how a real escape artist and a stuffed orangutan made it into the game.

| [Tunnel Trouble in the Desert](https://bhbmaster.github.io/awenimals/?m=solo&p1=badger&p2=barkleigh&arena=desert) | [Watch Harambe and Punch at the Zoo](https://bhbmaster.github.io/awenimals/?m=watch&p1=harambe&p2=punch&arena=zoo) |
| --- | --- |
| ![Honey Badger launches Barkleigh above the dunes](preview/desert.jpg) | ![Punch throws a persimmon to Harambe by the waterfall](preview/zoo.jpg) |

Try [Rumi against Enzo at Spring](https://bhbmaster.github.io/awenimals/?pet=rumi). Look for the white curls and red harness. Move into reach and press **I** for **Stuffy Tug**. As Enzo slides closer, tap **L** for **Pick Me Up**. With a full meter, press **Shift+L** to fire four pulses of **Laser Eyes** across the arena.

![Rumi and Enzo at Spring](preview/rumi.jpg)

Start with [Enzo against Micky](https://bhbmaster.github.io/awenimals/?pet=enzo) to try Puppy Eyes, or [Kitty Cat against Enzo](https://bhbmaster.github.io/awenimals/?pet=kitty) for a six-hit dance combo. Both links select **Treasure Island** at dusk, with the Bay Bridge and downtown San Francisco across the water.

![Enzo faces Micky at Treasure Island with San Francisco across the bay](preview/treasure.jpg)

Pull apart to see more of the arena, then dash back in for a close-up. Try reversing direction on the ground. Your pet braces, shifts weight and pushes off the other way. Jump while moving, then release the stick or movement key. The leap carries you forward, and the legs bend on landing. You can still attack or guard the moment you touch down.

Try walking two pets nose to nose. Their heads and bodies make room for each other, while paws can still reach across for a swipe. Jump over a rival and watch the higher pet pass behind the lower one. [See the animal movement references](PETS.md#from-sitting-to-sprinting).

**Win two rounds to take the battle.** Outside Training, each round starts with **1,000 HP**, a full move meter and **90 seconds**. Empty your rival’s health bar or lead when time runs out. An exact tie gives both pets 1 HP and eight more seconds. The tiebreaker repeats until one pet leads.

The gold diamonds beside each name show rounds won. A 1–1 split sends you to the final round. Your fighters and arena stay in place between rounds, while food, boosts, health and meter reset. Both pets [celebrate](#celebrate-together) after the deciding round. The [tally at the bottom](#stats-and-personal-bests) counts whole battles.

**Catch a snack.** Food drops at random during a match. Jump to catch it or walk over it before it disappears. A red apple restores up to **53 HP** to an injured pet. A golden fish boosts attack power by **25% for six seconds**. Watch the countdown under your health bar. Snacks stop dropping in the tiebreaker.

**Second Wind.** Wait until you have **250 HP or less** and trail by **at least 250 HP**. Plant your feet and hold **Guard + Enhance** together for a quarter second. On touch screens you can hold **Second Wind** directly when it appears. You get **80 HP** back immediately. While your aura shines, you have **15% more attack power for four seconds**. Release guard and make those seconds count. You can do this once per round, before overtime. If you catch a golden fish, only the stronger boost applies while both are active.

![Second Wind surrounds Micky with a golden aura](preview/second-wind.jpg)

## Choose a mode

Press **M** on the roster or select **Mode**. Choose a mode, set each player’s device and select **Apply**. If both sides pick the same pet, the second one wears a blue collar with a brass tag. For Punch, look for the blue band on his plush orangutan.

| Mode | How to play |
| --- | --- |
| **Single player** | Play either side against the CPU on Easy, Normal or Hard. Win a battle and **Next rival** starts in five seconds. After a loss, **Rematch** is selected and the game waits for you. |
| **Training** | Practice combos, moves and directional attacks against a dummy with unlimited meter, no clock and no food drops. Health recovers between attempts. |
| **Local versus** | Play together on one screen using two controllers, a controller and keyboard, or one [shared keyboard](#share-a-keyboard). **Next arena** keeps both pets. |
| **CPU vs CPU** | Pick both pets and select **Watch**. After the deciding round, a five-second countdown starts a new matchup in the next arena. Press an arrow key or move the pointer over the result buttons to stop the countdown. Choose **Next fight**, **Rematch** or **Fighter select**. |
| **Tournament** | Choose your pet and select **Climb tower**. Visit five shuffled arenas before facing Micky at Spring, even if you’re playing as Micky. **Retry floor** starts a new battle at 0–0 against the same opponent in the same arena. You keep your cleared floors. **Leave tournament** asks for confirmation. Choose **Keep playing** to return to the same floor or result. |
| **Screensaver** | Pick both pets and the arena for the opening battle. Both CPUs play to two wins. After the celebration, the pets leave together and a new pair drops in. Every pet and arena gets a turn before the rotation repeats. |

**After a solo win**, let the countdown finish to keep your fighter and face a new opponent in the next arena. Press any key or controller button, tap the screen or move the pointer over the choices to stop the countdown. Controls still work immediately. Move right once for **Rematch** or twice for **Change fighters** and your run recap.

**Changing opponents.** Choose **Next rival** in single player, confirm the next floor’s fight in Tournament or advance to the next CPU matchup. The pets leave in a random animation and the next fighters drop in. All ten exits play before one repeats. **Rematch** and **Retry floor** go straight to round one.

**Skip ahead in Screensaver.** During a fight, press **Esc** or tap **Ⅱ**, then choose **Next matchup** to jump straight to the exit animation. Choose **Esc → Roster** to stop.

**Preview an exit.** These links play the animation as soon as the arena loads, then start the next matchup.

| Exit | What happens |
| --- | --- |
| [Dust](https://bhbmaster.github.io/awenimals/?m=screensaver&preview=dust) | Both pets dissolve into specks of dust that drift away. |
| [Black Hole](https://bhbmaster.github.io/awenimals/?m=screensaver&preview=blackhole) | Gravity stretches the pets and arena into ribbons of light until the whole screen goes black. |
| [Hole](https://bhbmaster.github.io/awenimals/?m=screensaver&preview=hole) | The entire scene shrinks to a pinpoint against black. |

**Watch how each CPU fights.** Emmy likes to close the gap in the air. Micky often holds his ground, but give him room with a full meter and he can charge Meowhamehamea. CPUs vary their combo endings, save meter for bigger moves and sometimes back up to line up a shot. If you close the gap, they can abandon the shot and defend.

**Check the balance.** Run [the CPU round robin](#test-the-fighter-balance) to see each pet’s win rate. Both seats play every matchup at all three difficulties.

![The six tournament floors leading to Micky at Spring](preview/tower.jpg)

### Celebrate together

On the roster, open **Mode → Celebration**, cycle to the ending you want and choose **Apply**. Your browser remembers your choice. The default **Shuffle** avoids showing the same ending twice in a row. Training has no final bell, so its celebration control is disabled.

The celebration happens before the exit animation. Only Nuzzle ends in a cuddle. Chase, Jumps and High five finish with the pair standing face to face. For example, the pair can high-five and then run off after a squirrel. Choose a pair below to watch their celebration right away. Screensaver moves on to a new matchup after the preview. It leaves your stats alone.

| Celebration | Watch for | Watch now |
| --- | --- | --- |
| **Nuzzle** | The pair settle cheek to cheek. One pet keeps watch while the other nods off. | [Winstony and Bender](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=winstony&p2=bender&arena=spring&preview=nuzzle) |
| **Chase** | The pets run a lap around each other, taking turns passing close to the camera. | [Rumi and Barkleigh](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=rumi&p2=barkleigh&arena=treasure-island&preview=chase) |
| **Jumps** | The winner springs up first. The other pet follows a beat later, and they go higher on the second jump. | [Punch and Pesto](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=punch&p2=pesto&arena=zoo&preview=jumps) |
| **High five** | The pets meet in the middle for a paw tap. Emmy hops up and uses a hind leg. | [Emmy and Micky](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=emmy&p2=micky&arena=spring&preview=highfive) |

## Stats and personal bests

Win a battle 2–1, pick **Next rival** and lose 0–2. The tally now shows **W 1 · L 1**. **Rematch**, **Next arena** and **Retry floor** also keep the tally going. In Local versus it shows each player’s wins.

Return to the roster or choose **Climb again** to see the whole run. Leaving mid-battle keeps earlier results and drops the unfinished battle. In Training, choose **Pause → Roster** to see how many drills you finished. Completing the same drill three times counts as three completions and one distinct drill. Demos, CPU vs CPU and Screensaver skip tracking.

Select **Stats** on fighter select, press **Y** on the keyboard or click the **right stick** on a controller. Review your last run, career totals and results by pet. Single player and Tournament share career records. Local P1, local P2 and Training each have their own totals.

| Stat | What counts |
| --- | --- |
| Unique moves | Throw the same tennis ball five times and you’ve made five attacks with one move. |
| Attacks and accuracy | Each move you start counts once. If one or more pulses of Micky’s beam land, that’s one hit. Accuracy is hits divided by attacks. |
| Blocked and missed | A guard or parry counts as blocked if no hit lands. An attack that never connects counts as a miss, including an interruption before contact. |
| Damage | Actual HP taken off your rival, including chip damage. A shot returned with Play Fetch can earn you damage without adding another attack. |
| Actions per minute (APM) | Attacks, jumps, dashes and guards you start per minute of active play. Holding a button adds no extra actions. |
| Personal bests | Beat your longest win streak, biggest combo or fastest battle win. Win an entire battle without taking damage for a flawless victory. |

Stats stay in this browser. The offline game and the website keep separate records. If the browser blocks storage, stats last only until you close or reload the page. To forget all records here, choose **Stats → Reset all → Erase stats**. Your game settings stay intact.

## Share a matchup

**Copy the address bar while playing on the web.** A friend gets the same mode, pets, arena and difficulty in a fresh session. HP, time, input history, controllers and records stay local. The game updates one browser history entry as you play. The offline HTML file keeps its local address.

- **Fighter select** uses `setup` after you apply a mode or change a pick. Your friend can edit the picks before pressing Fight. Starting a match changes `setup` to `m`.
- **Single player, Local versus and CPU vs CPU** follow the current matchup, including Next Rival and arena changes. In Single player, `human=2` puts you on the right.
- **Screensaver** follows each new pair. Copy the address during a celebration or exit to open that preview immediately. A P2 celebration includes `winner=2`.
- **Training** follows the current `drill`, including automatic advances. `repeat=1` keeps that drill selected after you land it.
- **Tournament** saves the ladder shuffle in `seed` and the current one-based `floor`. Try [floor three with Emmy](https://bhbmaster.github.io/awenimals/?m=tower&p1=emmy&seed=cat&floor=3). Opening a later floor skips earlier fights. Only a climb from the first floor earns a tower clear.

For a custom link, open [Barkleigh vs Rumi at Spring on Hard](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=barkleigh&p2=rumi&arena=spring&level=hard) in Screensaver, or change the values after each `=` below.

```text
https://bhbmaster.github.io/awenimals/?m=screensaver&p1=barkleigh&p2=rumi&arena=spring&level=hard
```

| Try it | What opens |
| --- | --- |
| [`?m=screensaver`](https://bhbmaster.github.io/awenimals/?m=screensaver) | Two different random pets in a random arena. New matchups follow automatically. |
| [`?m=screensaver&p1=barkleigh&exit=squirrel`](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=barkleigh&exit=squirrel) | Barkleigh faces a random rival. The first battle ends with a squirrel chase. |
| [`?m=solo&p1=barkleigh&p2=rumi&arena=spring&level=easy`](https://bhbmaster.github.io/awenimals/?m=solo&p1=barkleigh&p2=rumi&arena=spring&level=easy) | Play Barkleigh against the CPU’s Rumi at Spring. |
| [`?m=training&p1=micky`](https://bhbmaster.github.io/awenimals/?m=training&p1=micky) | Practice as Micky. Set `p2` to choose your training partner. |
| [`?m=training&p1=micky&drill=beam`](https://bhbmaster.github.io/awenimals/?m=training&p1=micky&drill=beam) | Start with Micky’s **Meowhamehamea**. Press **Shift+O** on the ground. Omit `drill` to start with his signature combo. |
| [`?m=local&p1=micky&p2=winstony&arena=6`](https://bhbmaster.github.io/awenimals/?m=local&p1=micky&p2=winstony&arena=6) | Play Micky vs Winstony at Treasure Island on a [shared keyboard](#share-a-keyboard). |
| [`?m=watch&p1=emmy&p2=kitty&level=normal`](https://bhbmaster.github.io/awenimals/?m=watch&p1=emmy&p2=kitty&level=normal) | Watch a standard CPU battle between Emmy and Kitty Cat in a random arena. |
| [`?m=tower&p1=enzo&level=hard`](https://bhbmaster.github.io/awenimals/?m=tower&p1=enzo&level=hard) | Open Enzo’s tournament ladder. The tower chooses his opponents and arenas. |
| [`?p1=barkleigh&p2=rumi&arena=treasure-island`](https://bhbmaster.github.io/awenimals/?p1=barkleigh&p2=rumi&arena=treasure-island) | Select both pets and Treasure Island on the roster. Press **Enter** when ready. |
| [`?pet=barkleigh`](https://bhbmaster.github.io/awenimals/?pet=barkleigh) | Open the roster with Barkleigh and Rumi at Spring. |

Use lowercase values. With a mode (`m`), the game goes straight into play or opens the tournament ladder. Turn a phone sideways to start. If your browser blocks audio, click or tap once to enable sound. Leave out `m` to stay on the roster.

- **Fighters** (`p1` and `p2`) accept names or IDs. The IDs are `badger` (Honey Badger), `barkleigh`, `bender`, `emmy`, `enzo`, `grumpy`, `harambe`, `kabosu`, `kitty`, `micky`, `moo`, `oatmeal` (Pop Cat), `pesto`, `punch`, `rumi` and `winstony`. Omit both to draw two different pets for a direct match. Pick the same ID twice for a mirror match.
- **Arena** (`arena`) accepts a name or number in order from 1 to 9. Use `neon-heights`, `sakura-steps`, `couch-kingdom`, `moonlit-cove`, `spring`, `treasure-island`, `desert`, `zoo` or `volcano`. Omit it for a random arena in a direct match.
- **Weather** (`weather`) pins a forecast with repeatable timing. Use `?weather=clear`, `?weather=rain` or `?weather=storm` on its own, or add `&weather=storm` to a matchup link. Otherwise, copied links use `sky` for the opening battle and [random weather](#weather-and-arena-effects) after that.
- **Graphics** (`graphics`) accepts `max` (also `best`), `medium` or `low`. A link sets the starting quality for this visit without overwriting your preference. Missing or unknown values use the last setting you selected, defaulting to Max.
- **Ray tracing** (`rt` or `raytracing`) accepts `on` or `off` (also `1` or `0`). Try `?graphics=medium&rt=on`. The link overrides your saved ray tracing choice for this visit. The default is Off.
- **Frame counter** (`fps=1` or `fps=0`) overrides the saved setting for this visit. Graphics, ray tracing and FPS travel with a link when set explicitly in the address or Graphics menu during that visit.
- **CPU difficulty** (`level`) accepts `easy`, `normal` or `hard`.
- **Celebration** (`celebration`) accepts `shuffle`, `nuzzle`, `chase`, `jumps` or `highfive`. Add `&celebration=chase` to watch a lap after each battle for this visit. To see one ending right away, use `?m=screensaver&preview=chase`. Swap `chase` for any of the other three endings.
- **First Screensaver exit** (`exit`) accepts `broom`, `tornado`, `comet`, `fan`, `balloons`, `trampoline`, `squirrel`, `dust`, `blackhole` or `hole`. The first exit plays after the opening battle. Screensaver then cycles through the list in order. Use `preview` in place of `exit` to watch a transition right away.

## Controls

### Choose a fighter

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Match setup | M | View | Create / Share |
| Select a pet | WASD or arrows | Left stick or D-pad | Left stick or D-pad |
| Switch roster side | Tab | Y | Triangle |
| Change arena | Q / E | LB / RB | L1 / R1 |
| Random pet | R | X | Square |
| CPU difficulty | F | Menu | Options |
| Help | H | B | Circle |
| Jump straight to Moves | C | — | — |
| [Graphics](#graphics) | G | Click left stick (LS) | L3 |
| [Stats](#stats-and-personal-bests) | Y | Click right stick (RS) | R3 |
| Credits | V | — | — |
| Fight or confirm | Enter or Space | A | Cross |

Pair your controller, focus the browser tab and press and release a button to connect. A button held while connecting won’t start a match.

Tap the arena picture or name to see all nine previews. Pick a picture to play there, or use **Q** and **E** to cycle through the arenas. Tournament chooses its own arenas.

### Weather and arena effects

Watch Micky and Kabosu at Spring under [clear skies](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=micky&p2=kabosu&arena=spring&weather=clear), in [light showers](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=micky&p2=kabosu&arena=spring&weather=rain) or during [a storm with distant thunder](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=micky&p2=kabosu&arena=spring&weather=storm).

Unless you pin the weather, each outdoor battle gets one forecast for all its rounds. A rematch or new battle draws again. Spring has a **40%** chance of staying clear throughout the battle. Other outdoor arenas have a **30%** chance.

Spring and [Desert](https://bhbmaster.github.io/awenimals/?m=screensaver&p1=badger&arena=desert&weather=storm) storms bring funnel clouds. In the Desert, wind kicks up sand instead of rain. Couch Kingdom is indoors with no weather effects. [Volcano](https://bhbmaster.github.io/awenimals/?m=solo&p1=harambe&arena=volcano&weather=storm) glows in any weather. Weather never changes movement or damage. Turn on **Reduce Motion** on your device to skip lightning and thunder.

### Graphics

On the roster or pause menu, select **Graphics**, press **G** or click the **left stick** (LS / L3). The game starts at **Max** with **Ray tracing** off. Your browser saves each setting independently.

Turn **Show FPS** on to see a yellow counter at the upper left, just below the left health bar in a fight. The first reading takes about a second. It stays visible through menus, announcements, pauses and transitions. Wider screens also show the drawing resolution and, when space permits, quality and ray tracing. The menu and paused readings measure the browser’s animation loop. Check performance during an active fight.

If play feels choppy, turn off ray tracing first. **Medium** uses softer backgrounds and lighter shadows. **Low** lowers the resolution and skips the cinematic effects. You can turn ray tracing on at any quality. Lower presets trace fewer rays.

### On a phone

Turn your phone sideways to play. If the rotation prompt stays on screen, tap **Play sideways** and hold the phone with the top on your left. During a fight the touch controls suppress pinch and double-tap zoom so you can use both thumbs. If the screen switches back to portrait, the game pauses. Turn it sideways again and tap **Resume** when you’re ready.

Slide your left thumb between the arrows to move or duck. Guard and Shift sit just above them. Use your right thumb to jump and attack. Tap **Range** to fire a shot. Emmy, Bender, Pop Cat, Kitty Cat and Punch also get a **Flip** button. To play local versus with one touch screen, set one player to **Touch / keys** and pair a controller for the other.

### Ringside voice

Turn on **Voice** next to the speaker and select Winstony, Micky, Rumi, Barkleigh, Honey Badger, Harambe or Punch to hear their names. Rumi sounds like “roomy” and Barkleigh sounds like “Bark-lee.” Try Winstony’s **Bird Watch** for an occasional reply from the crowd. Turning off Voice leaves the pets’ own lines audible, including Kitty Cat’s dance calls, Micky’s high chant and Winstony’s deep **Hakai**. The speaker button mutes all sound.

Listen for recorded meows, trills and barks on heavy strikes, aerial attacks and ranged shots. [Bender](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=bender) asks “Huh?” once on **L** and twice on **Shift+L**. [Micky](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=micky) squeaks on **Head Bonk** and holds a high meow on **High Note**. His beam chant and purr are unchanged.

At the Zoo, try [Harambe vs Punch](https://bhbmaster.github.io/awenimals/?m=training&p1=harambe&p2=punch&arena=zoo). [Harambe](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=harambe) answers **Chest Beat** with four grunts and bellows during **Silverback Slam**. [Punch](https://bhbmaster.github.io/awenimals/graphics-lab/compare/?pet=punch) chirps on **Branch Hop**, coos on **Plush Bounce** and chatters through **Plush Parade**. See the [recording credits](audio/README.md) for the sources and edits.

Try [Kitty Cat in Training](https://bhbmaster.github.io/awenimals/?m=training&p1=kitty). Press **L** for the meow refrain in **Cat Dance** or **Shift+L** for the dance refrain in **Disco Fever**. Both original refrains run at 140 BPM. Repeat the same move within ten seconds to hear the original shorter line.

### Share a keyboard

In **Local versus**, set both players to **Keyboard** and choose **Apply**. The keys split only during play. The combo examples below use the single-player layout.

| Action | P1 | P2 |
| --- | --- | --- |
| Move / jump / duck | A D / W / S | ← → / ↑ / ↓ |
| Guard / enhance | Space / Left Shift | Enter / Right Shift |
| Light / heavy | F / G | J / K |
| Skill / special | R / T | I / L |
| Range | Y | O |

### In the arena

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Move left or right | A / D or ← / → | Left stick or D-pad | Left stick or D-pad |
| Jump or double jump | W or ↑ | A or up | Cross or up |
| Duck or evade | S or ↓ | Down | Down |
| Guard or parry | Space | LB | L1 |
| Light strike | J | X | Square |
| Heavy strike | K | Y | Triangle |
| Skill | I | RB | R1 |
| Special | L | B | Circle |
| Range | O | RT | R2 |
| [Elemental strike](#elemental-strikes) | S+O | Down + RT | Down + R2 |
| Crouching skill | S+I | Down + RB | Down + R1 |
| Crouching special | S+L | Down + B | Down + Circle |
| Enhance an attack | Hold Shift | Hold LT | Hold L2 |
| Enhanced range | Shift+O | LT + RT | L2 + R2 |
| Second Wind | Shift+Space | LT + LB | L2 + L1 |
| Training · previous / next drill | Q / E | Flick right stick left / right | Flick right stick left / right |
| Training · start or stop demo | T | Press LS | L3 |
| Training · reset | R | Press RS | R3 |
| Pause or resume | Escape | Menu | Options |

- **Move and defend.** Double-tap left or right to dash. Hold duck to slip under high attacks. Duck just before impact to evade one strike, even a mid. Low attacks still connect. Guard just before a hit to parry.
- **Chip damage.** Blocking a special that spends meter costs up to 9 HP per hit and always leaves you at least 1 HP. A parry or Micky’s loaf blocks all chip damage.
- **Play Fetch.** Tap **Guard** just before a projectile like Enzo’s tennis ball reaches you. Start guarding within 142 ms of impact and it flies back 15% faster with 2 extra points of base power (about 9 HP before modifiers). A second perfect guard catches it. Hold **Guard** to block the rest of a volley. During [Micky’s beam chant](#mickys-beam), only a perfect guard works.
- **Beam clash.** Compatible attacks cancel when they meet head-on at a similar height and fire within 0.16 seconds of each other. Both pets recoil without taking damage. Each pays the normal cost of its move. Barkleigh’s **Yappy Hour** is free and Pop Cat’s **Bubble Burst** costs 50 meter. Check **Help → Basics** for your fighter’s compatible moves.
- **Try the timing.** Open [Micky vs Rumi on Volcano](https://bhbmaster.github.io/awenimals/?m=local&p1=micky&p2=rumi&arena=volcano) on a shared keyboard. At the start of the round, charge Micky’s **Meowhamehamea** with **Left Shift+Y**, then trigger Rumi’s **Laser Eyes** with **Right Shift+L** about 1.1 seconds later. In solo play the CPU sometimes answers a visible windup with a wave of its own. It still needs the right move, meter, range and timing.
- **Attack low or launch.** Hold duck and tap light to sweep, or tap heavy for an uppercut. When it lands, jump toward your rival. Hit light in the air, then heavy to dive.
- **Try a combo.** Get close and press **J → J → K → W → J → K**. Press each attack as the previous one lands. Hold toward the other pet when you jump to stay in reach.
- **Open Help.** Choose **Help** on fighter select or the pause menu, or press **H**. **Basics** covers health, defense, meter, food drops and Second Wind. **Modes** explains match rules and transitions. Use left and right to change tabs, up and down to scroll and **Esc** to return.
- **Check your moves.** Press **C** to go straight to **Moves**. **Controls** lists buttons, **Combos** shows how to chain attacks and **Motions** shows directional inputs. Local versus has separate **P1 help** and **P2 help**. With one keyboard and one controller, **C** shows the keyboard player’s fighter during a match. You can also open Help from the tournament bracket and floor results.
- **Take a break.** Press **Esc** or tap **Ⅱ** to pause. Switching tabs pauses standard battles. Losing an assigned controller also pauses the fight. Use **Controllers** to change devices, then **Resume**. **Restart battle** resets both scores and returns you to round one.

### Motion inputs

All 16 pets share eight directional inputs. Each pet has its own attack for each input, for **128 distinct directional attacks**. For example, **↓ + Heavy** always gives you a free uppercut. Facing right, **→ ↓ → Heavy** gives Micky **Tank Takeoff**, Emmy **Aurora Flip** and Winstony **Heron Flight**. Open **Help → Motions** to see your fighter’s move names, meter costs, startup times and tips. Pause mid-fight to see the arrows for the side you’re facing.

Try **↓, → + Light**. On a single keyboard, tap **S**, then **D** and **J** while facing right. Facing left, use **S**, then **A** and **J**. You can also use a shared keyboard, a stick, the D-pad or the touch arrows. With Barkleigh this gives you a bouncing **Acorn Skip**. Winstony sends **Hush Ripple** along the floor and Micky fires **Kitten Whistle** high enough to duck under.

Read each row from left to right. **→** means toward your rival and **←** means away. Press the attack as you finish the last direction. The keyboard examples assume you face right.

| Motion | Single keyboard | Barkleigh’s move | Meter |
| --- | --- | --- | ---: |
| ↓, → + Light | S, D + J | Acorn Skip | 25 |
| ↓, → + Heavy | S, D + K | Park Patrol | 25 |
| ↓, ← + Light | S, A + J | Rope Shake | Free |
| ↓, ← + Heavy | S, A + K | Paws Off | 25 |
| ←, → + Skill | A, D + I | Doorbell Duet | 25 |
| →, ↓, → + Heavy | D, S, D + K | Tree Scramble | 50 |
| ←, ↓, → + Special | A, S, D + L | Backyard Blitz | 75 |
| ←, ↓, → + Range | A, S, D + O | Acorn Avalanche | 75 |
| ↓ + Light | S + J | Sweep | Free |
| ↓ + Heavy | S + K | Acorn Pop (uppercut) | Free |

**Try both endings.** Press **A, S, D + L** to close the gap with three hits of **Backyard Blitz**. Finish the same directions with **O** to send three bouncing shots across the arena with **Acorn Avalanche**. The ordinary **Shift+L** and **Shift+O** still call in **Squirrel Stampede** for 100 meter.

Roll through the directions in one smooth motion. Allow up to 240 ms between directions and 180 ms for the final attack, all within 600 ms. The longest matching motion wins. Jumping, guarding or switching sides clears the sequence. Holding **Enhance** takes priority, so release it before starting a motion.

<details>
<summary>All 128 directional attacks by fighter</summary>

Numbers show meter costs. The cost for **← → Skill** varies by fighter, so it appears beside each move.

| Fighter | ↓ → Light · 25 | ↓ → Heavy · 25 | ↓ ← Light · Free | ↓ ← Heavy · 25 |
| --- | --- | --- | --- | --- |
| Winstony | Hush Ripple | Marsh Stride | Beak Beats | Perch Retreat |
| Emmy | Sugar Spiral | Pixie Skim | Neon Nudge | Afterimage |
| Bender | Question Mark | Huh Again | Puzzled Paw | Wait a Sec |
| Kabosu | Much Sunshine | Such Sprint | Tiny Bonk | Doge Dodge |
| Grumpy Cat | Cold Shoulder | Move Over | Curt Reply | Closed Today |
| Pop Cat | Soap Suds | Pop Goes the Cat | Lip Smack | Bubble Wrap |
| Moo Deng | River Pebble | Hip Check | Ankle Nibble | Mudslide |
| Pesto | Skating Fish | Pack Ice | Fin Slap | Snowplow |
| Micky | Kitten Whistle | Loaf Convoy | Biscuits | Tuck and Bump |
| Enzo | Gold Rush | Welcome Home | Wet Nose | Stay |
| Kitty Cat | Syncopation | Two Step | Jazz Paws | Moonwalk |
| Rumi | Treat Trail | Play Bow | Velcro Pup | Stuffy Shield |
| Barkleigh | Acorn Skip | Park Patrol | Rope Shake | Paws Off |
| Honey Badger | Honeycomb Hop | Burrow Break | Den Digger | Loose Skin |
| Harambe | Leaf Cutter | Knuckle Run | Long Reach | Hold Your Ground |
| Punch | Tangerine Dream | Troop Dash | Pocket Hug | Blanket Hideout |

| Fighter | ← → Skill | → ↓ → Heavy · 50 | ← ↓ → Special · 75 | ← ↓ → Range · 75 |
| --- | --- | --- | --- | --- |
| Winstony | Bird Blind · 25 | Heron Flight | Event Horizon | Binary Honk |
| Emmy | Kaleido Kick · 50 | Aurora Flip | Disco Mirage | Candy Rain |
| Bender | Record Scratch · 25 | Plot Twist | Reality Check | Lost Signal |
| Kabosu | Very Tail · 25 | So Airborne | Moon Mission | Wow Factor |
| Grumpy Cat | Personal Space · 50 | Bad Landing | Last Nerve | Silent Treatment |
| Pop Cat | Bass Drop · 25 | Bottle Rocket | Bubble Bath | Pop Symphony |
| Moo Deng | Wobble Wall · 25 | Water Spout | Cannonball | Flash Flood |
| Pesto | Polar Vortex · 50 | Flight School | Glacier Split | Arctic Front |
| Micky | Motor Purr · 50 | Tank Takeoff | Saratoga Stomp | Little Voice, Big Echo |
| Enzo | Big Sigh · 25 | Dock Jump | Bear Hug | Bay Breeze |
| Kitty Cat | Freeze Frame · 50 | Kick Change | Encore | Key Change |
| Rumi | Pretty Please · 25 | Pick Me First | Rug Wrestle | Starry Eyes |
| Barkleigh | Doorbell Duet · 25 | Tree Scramble | Backyard Blitz | Acorn Avalanche |
| Honey Badger | Hive Dive · 25 | Fence Vault | No Fences | Bee Line |
| Harambe | Quiet Thunder · 50 | Canopy Crash | Forest King | Valley Echo |
| Punch | Tiny Acrobat · 25 | Vine Swing | Best Friends | Orange Orbit |

</details>

## Arcade soundtrack

Press **N** during a round to change the track. On a controller or touch screen, open **Pause** and select **Music** to cycle through the songs and hear a preview. **Off** silences the score while keeping the pets and impact sounds. **Auto** follows the arena. Your choice lasts for the session.

| Arena | Theme | BPM | Listen for |
| --- | --- | ---: | --- |
| Neon Heights | Night Sprint | 156 | A quick chip melody over broken kick patterns |
| Sakura Steps | Petal Pop | 140 | Bright mallets and a bouncing offbeat bass |
| Couch Kingdom | Sofa Bounce | 118 | Swung sixteenths and short funk phrases |
| Moonlit Cove | Riptide | 166 | Glassy sustained notes over a fast breakbeat |
| Spring | Lionheart | 144 | A pulsing lead and an octave bass line for Micky |
| Treasure Island | Bay Lights | 126 | Wide synth chords and a long rising hook |
| Desert | Dune Runner | 150 | A driving pulse wave over a descending bass line |
| Zoo | Canopy Hop | 132 | A swinging call and response on a marimba-like synth |
| Volcano | Cinder Rush | 148 | A climbing synth riff over syncopated bass and rolling toms |

The score runs continuously between rounds. A deciding third round brings in extra percussion and an octave harmony. The browser synthesizes the tracks locally from [the original score](src/score.js), so the offline game includes everything.

Select Honey Badger to hear a hint of a separate funk riff. Press **Shift+L** with a full meter for **Tunnel Trouble** to hear the riff with its four-beat chant.

## Signature moves

The bar below health starts full. Each of the four segments holds 25 points. Land free attacks, guard or time an evade to build meter. Hold **Shift**, **LT** or **L2** to see enhanced moves on the controls strip. Enhanced light gives every pet a two-hit **Flurry** and enhanced heavy gives them an armored **Breaker**. Either costs 25.

| Pet | Skill · free | Special · 100 unless marked | Enhanced skill · 50 | Enhanced special · 100 |
| --- | --- | --- | --- | --- |
| Micky | Head Bonk | High Note | Loaf Roll | Lionheart |
| Winstony | Bird Watch | Whisper Honk · 20 or Honk · 50 | Echo Honk | Hakai |
| Emmy | Hello Hop | Side-Eye Blitz | Double Bounce | Tiny Tornado |
| Bender | Head Tilt | Huh?! | Double Take | Big Question |
| Kabosu | Tail Whip | Much Wow | Such Speed | Very Air |
| Grumpy Cat | Side Glare | Nope. | Vacuum Ride | Hard Pass |
| Pop Cat | Bug Snap | Pop Barrage | Bubble Bounce | Pop Chorus |
| Moo Deng | Knee Nibble | Zoomies | U-Turn | Splash Zone |
| Pesto | Flipper Flick | Belly Flop | Ice Slide | Snow Day |
| Enzo | High Five | Woof | Puppy Eyes | Golden Zoomies |
| Kitty Cat | Groove | Cat Dance | Side Shuffle | Disco Fever |
| Rumi | Stuffy Tug | Pick Me Up | Dexter Dash | Laser Eyes |
| Barkleigh | Yappy Hour | Squirrel Toss | Bone Crunch | Squirrel Stampede |
| Honey Badger | Scrabble | Houdini | Barrel Roll | Tunnel Trouble |
| Harambe | Knuckle Tap | Chest Beat | Shoulder Check | Silverback Slam |
| Punch | Branch Hop | Plush Bounce | Blanket Wrap | Plush Parade |

### Uppercuts, jump attacks and ranged shots

Every pet can launch a rival with **S+K**, attack in the air with **J** or **K**, and spend one segment of meter to fire **O** from the ground or in a jump. Watch the height of the shot. Duck under Winstony’s Star Honk or Grumpy Cat’s Veto. Jump over Enzo’s Fetch Ball or Moo Deng’s Puddle Skip.

| Pet | Uppercut | Jump light | Jump heavy | Range · 25 |
| --- | --- | --- | --- | --- |
| Micky | Loaf Lift | Tiny Tap | Tank Drop | Tiny Mew |
| Winstony | Heron Hook | Wing Tap | Hawk Dive | Star Honk |
| Emmy | Rocket Hop | Nub Bump | Pixie Drop | Prism Pulse |
| Bender | Chin Check | Wait, What? | Double Down | Huh Wave |
| Kabosu | Much Lift | Very Sky | Such Drop | Wow Comet |
| Grumpy Cat | Go Away | As If | Hard No | Veto |
| Pop Cat | Pop Up | Fly Trap | Pop Drop | Fizz Pop |
| Moo Deng | Hippo Heave | Air Nibble | Mud Plunge | Puddle Skip |
| Pesto | Icebreaker | Wing Clip | Polar Plunge | Ice Floe |
| Enzo | Paw Toss | Sky Five | Puppy Pile | Fetch Ball |
| Kitty Cat | Upbeat | Offbeat | Beat Drop | Bass Wave |
| Rumi | Paw Lift | Plush Tap | Puppy Drop | Biscuit Toss |
| Barkleigh | Acorn Pop | Bark Hop | Branch Dive | Fetch |
| Honey Badger | Dig Out | Fence Hop | Burrow Dive | Gravel Toss |
| Harambe | Canopy Lift | Palm Tap | Silver Drop | Melon Roll |
| Punch | Tree Top | Swing By | Treetop Tumble | Persimmon Toss |

**Flips.** Emmy, Bender, Pop Cat, Kitty Cat and Punch can flip with **Shift+W**, **LT+A** on Xbox or **L2+Cross** on PlayStation. Hold away from your rival for a backflip. Only Emmy flips automatically on her second jump.

### Micky’s beam

With a full meter, press **Shift+O** on the ground to charge [**Meowhamehamea**](https://bhbmaster.github.io/awenimals/?m=training&p1=micky&drill=beam). On Xbox use **LT + RT**, on PlayStation **L2 + R2** and on touch **Shift + Range**. Listen for Micky’s high “Kaa Meow Ha Meow Ha!” Every hit he takes during the chant costs HP. Only the first weakens this beam. He still releases it unless he’s knocked out or the beams clash. All four pulses together deal 125 HP at full strength or 44 HP after a hit, before other boosts, armor or combo effects.

**Protect the charge.** You get one attempt per chant. Tap **Guard** in the last **142 ms** before impact. Use **Space** on keyboard, **LB** on Xbox, **L1** on PlayStation or **Guard** on touch. A perfect guard turns the blue shield gold and pushes the attacker back or returns a projectile with **Play Fetch**, keeping the beam at its current power. Tapping early spends the attempt.

**[Try the Beam guard drill](https://bhbmaster.github.io/awenimals/?m=training&p1=micky&drill=beam-guard).** Press **Shift+O** to start the chant. Watch the countdown and tap **Space** at the prompt after **3, 2, 1**. Parry the dummy’s jab and land all four pulses to finish the drill. Choose **Repeat** to try again.

**Facing Micky?** Jump over the beam, hold Guard to block all four pulses, parry just before impact or time a beam clash.

**Shift+L** still gives Micky Lionheart. For every other pet, **Shift+O** triggers their enhanced special. Try it with Winstony to hear his low **Hakai**.

![Micky fires Meowhamehamea across Spring](preview/meowhamehamea.jpg)

### Elemental strikes

Every pet can spend **50 meter** on an elemental strike. On the ground, hold **Down** and tap **Range**. Use **S+O** on keyboard, **↓ + RT** on Xbox, **↓ + R2** on PlayStation or **↓ + Range** on touch. Release **Shift**, **LT** or **L2** first, since enhanced moves take priority.

Pick a move to practice it in Training. To share a drill, add `&drill=element` to any Training link with a `p1` pet.

| Pet | Training drill | What to try |
| --- | --- | --- |
| Winstony | [Cloud Honk](https://bhbmaster.github.io/awenimals/?m=training&p1=winstony&drill=element) | Jump after the gust lifts your rival to start an air combo. |
| Emmy | [Northern Lights](https://bhbmaster.github.io/awenimals/?m=training&p1=emmy&drill=element) | Flip through two arcs of light. The second hit launches your rival. |
| Bender | [Lightning Strike](https://bhbmaster.github.io/awenimals/?m=training&p1=bender&drill=element) | Catch a jumping rival with a bolt that briefly stuns them. |
| Kabosu | [Sun Dog](https://bhbmaster.github.io/awenimals/?m=training&p1=kabosu&drill=element) | Rush forward under a golden halo to intercept a jump. |
| Grumpy Cat | [Rain Check](https://bhbmaster.github.io/awenimals/?m=training&p1=grumpy&drill=element) | Call down rain from midrange and dash in. |
| Pop Cat | [Bubble Burst](https://bhbmaster.github.io/awenimals/?m=training&p1=oatmeal&drill=element) | The first bubble holds your rival close. The second sends them flying. |
| Moo Deng | [Mud Skipper](https://bhbmaster.github.io/awenimals/?m=training&p1=moo&drill=element) | Skid through a puddle to splash a ducking rival. |
| Pesto | [Freeze Strike](https://bhbmaster.github.io/awenimals/?m=training&p1=pesto&drill=element) | Freeze a nearby rival and step in for a follow-up. |
| Micky | [Loaf Quake](https://bhbmaster.github.io/awenimals/?m=training&p1=micky&drill=element) | Armor through a light hit as you raise a ridge of stone. |
| Enzo | [Golden Tide](https://bhbmaster.github.io/awenimals/?m=training&p1=enzo&drill=element) | Push a rival back with a wave to make room for Fetch Ball. |
| Kitty Cat | [Purrcussion](https://bhbmaster.github.io/awenimals/?m=training&p1=kitty&drill=element) | Bounce your rival off the beat and chase with a jump. |
| Rumi | [Static Cling](https://bhbmaster.github.io/awenimals/?m=training&p1=rumi&drill=element) | Charge your curls to pull a rival close. |
| Barkleigh | [Briar Fetch](https://bhbmaster.github.io/awenimals/?m=training&p1=barkleigh&drill=element) | Tangle their paws in vines and step in for a close hit. |
| Honey Badger | [Fire Strike](https://bhbmaster.github.io/awenimals/?m=training&p1=badger&drill=element) | Send flames along the ground to catch a ducking rival. A jump clears them. |
| Harambe | [Dust Recall](https://bhbmaster.github.io/awenimals/?m=training&p1=harambe&drill=element) | Clap to scatter your rival into dust. They reform in place during a 0.78s stun. |
| Punch | [Plush Blossom](https://bhbmaster.github.io/awenimals/?m=training&p1=punch&drill=element) | Squeeze the plush to catch a jumper in a spray of petals. |

### Crouching moves

**Down + Special** also triggers the elemental strike for everyone except Winstony, Emmy and Micky. Those three have their own crouching specials and a free **Down + Skill** move. On touch screens, hold **↓** to see the move names.

| Pet | S+I · free | S+L · 50 |
| --- | --- | --- |
| Winstony | **Observe** counters an incoming hit and fills the meter. If no one attacks, he’s left open. | **Silent Honk** sends a soundless ripple along the ground that hits ducking rivals. Jump to avoid it. |
| Emmy | **Prism Spin** sweeps low with a rainbow trail. | **Rainbow Mirage** slips back, then strikes twice. Jump after the second hit to chase. |
| Micky | **Loaf Ram** pushes through an early hit and charges forward. | **Pillow Fort** plants him in place and halves damage during the windup. Taking a hit strengthens his burst. |

### Signature combos and traits

Press **C** and choose **Combos** for your current input device. The yellow entry belongs to your fighter. Get close, start with full meter and press the next button as the previous move lands. Hold toward the opponent when chasing into the air. Wait for the second hit of **Double Bounce** or **Very Air** before jumping.

![Kitty Cat fights Enzo](preview/kitty.jpg)

| Pet | Keyboard combo | What to try |
| --- | --- | --- |
| Micky | **Bonk & Purr** · J → J → I → L | His loaf stops chip damage and pushback. A clean High Note restores up to 36 HP in eight purrs over two seconds. |
| Winstony | **Honk Twice** · J → J → Shift+I | Tap L for Whisper Honk. Hold L for Honk with at least 50 points of meter. A parry fills his meter for Hakai. |
| Emmy | **Sky Bounce** · Shift+I → W → J → K | On a double jump, land a light strike to unlock a third jump. |
| Bender | **What Now?** · I → K → L | Start with Head Tilt to keep a rival dazed for longer. |
| Kabosu | **Such Air** · J → J → Shift+L → W → J → K | Evade a strike, then jump within a second to bound toward your rival. |
| Grumpy Cat | **Evil Eye** · J → I → K | Block a hit and your next standing heavy starts faster for two seconds. |
| Pop Cat | **Double Snap** · I → W → J → I | Catch a jumping rival with Bug Snap for 15 extra meter. |
| Moo Deng | **Knee Chase** · I → L → W → J → K | Land beside a standing rival to push them back. Guard stops the splash. |
| Pesto | **Snowstorm** · J → I → Shift+L | Double jump to float down, then attack to end the float. |
| Enzo | **Shake on It** · Shift+I → K → I | **Best Friend** pulls a grounded rival close when Puppy Eyes lands. Release Shift, press heavy, then finish with High Five. |
| Kitty Cat | **Dance Break** · J → I → K → W → J → K | Let both taps of Groove land. The third hit activates **On Beat** for one second. Press K to launch your rival and W to follow. |
| Rumi | **Me Too!** · J → I → L → W → J → K | Jump toward your rival as Pick Me Up launches them. Hold guard for 0.2 seconds to activate **Treat Please**. Keep guarding to draw in a nearby snack Rumi can eat. |
| Barkleigh | **Squirrel Alert** · K → I → L | Wait for both barks before Squirrel Toss. Land **Fetch** with O, then press I within two seconds. **Ball Chaser** sends Barkleigh rushing forward as she barks. |
| Honey Badger | **Jailbreak** · J → J → I → Shift+L → W → J → K | With **Escape Artist**, evade one strike, release down, then duck again immediately to slip a second hit. |
| Harambe | **Drumline** · J → I → L | Stay close for all four pulses of Chest Beat. **Chest Echo** gives you 25 meter back. |
| Punch | **Blanket Fort** · J → Shift+I → K → I | Release Shift after Blanket Wrap. When you land Plush Bounce, **Comfort Hug** restores up to 27 HP. |

## Run locally

Use a recent browser with WebGL 2. To build from source, install Node.js 20 or newer with npm. The repository includes the exported models, so Blender is optional.

```sh
npm ci
npm test
npm run build
open dist/index.html
```

**Play offline.** The last command opens the standalone game on macOS. You can also double-click `dist/index.html`. Everything you need is in that one file.

**Host online.** Publish the contents of `dist/web/`, including `assets/`, to [the preview folder](#publishing-to-github-pages). The smaller opening page loads models and artwork as needed. To preview this version locally, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist/web` from the project folder and open [the local game](http://127.0.0.1:8000/).

### Follow a tennis ball through the code

Enzo’s **Fetch Ball** is a small example of how the game fits together. Look for `Fetch Ball` in [arsenal.js](src/arsenal.js) to see its speed and bounce pattern. Then follow these steps.

1. [inputs.js](src/inputs.js) maps a key, gamepad trigger or touch to `range`. [combat.js](src/combat.js) launches the ball when the attack reaches its release time. Each simulation tick moves it by speed × direction × elapsed seconds.
2. A perfect guard swaps the owner and direction. The ball keeps its age so it stays on the same bounce. `returnedAt` gives it a fresh travel distance and tells [arcfx.js](src/arcfx.js) where to start drawing the new trail.
3. [game.js](src/game.js) passes the `fetch` event to the display and sound systems. [clash-fx.js](src/clash-fx.js) draws the paw stamp. The simulation works with the screen off, which is how [the test](tests/fetch.test.js) tries every pet from both sides.

Run `node --test tests/fetch.test.js` from the project folder to see those checks.

### Test the fighter balance

See [all 16 win rates before and after tuning](BALANCE.md) from two runs of 57,600 rounds.

Run the [simulator](tools/balance.mjs) from the repository root with Node.js. It plays individual rounds with food and Second Wind enabled. It uses the same combat rules as the browser.

```sh
# Replay the original 768 rounds on your current code
node tools/balance.mjs

# Check 20 independent sets starting at seed set 101
node tools/balance.mjs 20 101

# Include wins against each opponent in roster order
node tools/balance.mjs 20 101 --json > /tmp/awenimals-rates.json
```

Each set gives a fighter 90 rounds against other pets. Set zero also runs 48 same-pet matchups. The report excludes those from the win rates because the same pet always wins and loses. Compare the same seed sets before and after a change. Save a different set for a final check. CPU results can uncover a missed combo or an overpowered move, but human players can find other strategies.

### Measure beam clashes

Run `node tools/clash-rate.mjs 1 101` to simulate first-to-two battles from seed set 101. [The script](tools/clash-rate.mjs) tests CPU matches and three solo scenarios. The solo player opens each round with Micky’s beam, Winstony’s Hakai or Rumi’s lasers and follows with ordinary strikes. Vary the first number to run more sets or the second to try fresh seeds.

Read **battle %** for the share of full battles with at least one clash. The **all** row includes pairs where a clash is impossible. The **eligible** row counts only pairs where both pets have a compatible attack. A battle with three clashes still counts once.

### Generate all 16 animals in Blender

[`npm run build`](build.mjs) packages the exported models in [`models/`](models/). To see how the animals are made, open [`blender/fighters.py`](blender/fighters.py). It runs inside Blender, builds each body and face, rigs the skeleton and records the animations.

**Back up hand edits first.** This optional command replaces all 16 editable `blender/*.blend` scenes and all 16 `models/*.glb` game models. Git ignores the editable scenes. Run it from the repository root on macOS.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --threads 4 --python-exit-code 1 --python blender/fighters.py -- all
```

To try one fighter, change `-- all` to `-- micky`. Open `blender/micky.blend` and scrub to frame 350 to see him tuck into his tank stance. Run `npm run build` again to play with the new models. The [Blender guide](blender/README.md) lists the fighter IDs and shows where to edit the bodies, coats and poses.

## Publishing to GitHub Pages

**You don’t need to publish after every commit.** [`main`](https://github.com/bhbmaster/awenimals/tree/main) holds the source. The [live game](https://bhbmaster.github.io/awenimals/) changes when we publish a build to [`gh-pages`](https://github.com/bhbmaster/awenimals/tree/gh-pages). Pushing to `main` alone leaves the site unchanged, so you can group several commits into one release.

| Change on `main` | When to publish |
| --- | --- |
| README, credits in Markdown, tests | Skip it. Players already have the same game. |
| Gameplay, menus, lighting, sounds or artwork | Rebuild and publish when you want players to see the change. |
| Blender scripts or local scenes | [Export the affected fighters](blender/README.md) and commit the updated `models/*.glb` first. Then rebuild and publish. |

### Release the game

Run these commands from a clean source checkout. Stop if any step fails. [`build.mjs`](build.mjs) puts the game script, artwork and compressed models in `dist/web/assets/` with a content hash in each filename. The separate `dist/index.html` is for offline play.

The web page links to the [180 × 180 gold cat icon](brand/apple-touch-icon.png) for compact previews in Messages. Keeping the game script and voice samples outside the HTML keeps the page within [Apple’s 1 MB preview limit](https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages).

```sh
git switch main
git pull --ff-only origin main
npm ci
npm test
npm run build
```

Keep a separate local copy of the publishing branch. If you already have one, skip the clone and substitute its path for `../awenimals-pages` below. If your fork has no `gh-pages` branch yet, follow [the first-time setup](#how-the-branch-is-created) instead.

```sh
git clone --single-branch --branch gh-pages "$(git remote get-url origin)" ../awenimals-pages
```

For each release, check that the second folder is clean and on `gh-pages`. Copy the **contents** of the web build into its root. Keep `.nojekyll`, the [realism preview](https://bhbmaster.github.io/awenimals/realism/) and its [comparison gallery](https://bhbmaster.github.io/awenimals/realism/compare/) in place. Older tabs can still request previous assets when someone picks a different fighter, so leave those files in place too.

```sh
git -C ../awenimals-pages status -sb
git -C ../awenimals-pages pull --ff-only
cp -R dist/web/. ../awenimals-pages/
git -C ../awenimals-pages add index.html assets
git -C ../awenimals-pages diff --cached --stat
```

If the diff is empty, you’re done. Otherwise, review the changed files and publish the build.

```sh
git -C ../awenimals-pages commit -m "Publish Awenimals from $(git rev-parse --short HEAD)"
git -C ../awenimals-pages push origin gh-pages
```

GitHub deploys that push automatically. Once the [Pages deployment](https://github.com/bhbmaster/awenimals/actions) finishes, check the [roster](https://bhbmaster.github.io/awenimals/) and [a screensaver match](https://bhbmaster.github.io/awenimals/?m=screensaver).

### How the branch is created

Awenimals already has this set up. Its [first Pages commit](https://github.com/bhbmaster/awenimals/commit/0916729bcc2dd2f424191111907ddfc8eb0a2ba3) started a separate history with `index.html` and `.nojekyll`. The empty `.nojekyll` file tells Pages to serve the built files directly. You only create the branch **once**.

For a new fork without `gh-pages`, build the game first. In the source folder, check that `git remote get-url origin` points to your fork and that `../awenimals-pages` doesn’t exist yet. Then run the following once.

```sh
mkdir ../awenimals-pages
git -C ../awenimals-pages init -b gh-pages
git -C ../awenimals-pages remote add origin "$(git remote get-url origin)"
cp -R dist/web/. ../awenimals-pages/
touch ../awenimals-pages/.nojekyll
git -C ../awenimals-pages add .nojekyll index.html assets
git -C ../awenimals-pages commit -m "Publish the first Awenimals build"
git -C ../awenimals-pages push -u origin gh-pages
```

In the fork’s [GitHub Pages settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), choose **Settings → Pages → Deploy from a branch → gh-pages → / (root)** and save. Future releases reuse that folder and branch.

## Add a pet

The [contribution guide](CONTRIBUTING.md) walks through adapting a Blender rig, painting a portrait, choosing moves and opening a pull request. The [reference notes](PETS.md) pair each animal’s real habits with animation ideas. If you’re using a coding agent, start with [AGENTS.md](AGENTS.md).

The [Blender guide](blender/README.md) shows how Python builds the fighters, how to generate Micky’s editable scene and how to get a model back into the game.

## Credits

Kostia ([bhbmaster](https://github.com/bhbmaster)) created Awenimals. Press **V** or select **Credits** on the roster for a link to the [source code](https://github.com/bhbmaster/awenimals). Choose **License notices** to read the notices even when playing offline.

The game uses Three.js, animated Blender rigs, original stages, edited animal recordings and synthesized music and effects. The recordings are stand-ins for the pets. Micky’s voice mixes a three-week-old kitten’s call with a cat’s meow. The ringside calls, Micky’s beam chant and Winstony’s Hakai use original synthetic voices.

See the [audio credits](audio/README.md) and [art notes](art/PROMPTS.md) for the voices, portraits, coat texture and arena backdrops.

### Animal credits

Thank you to the families, creators and keepers who shared these animals with the world. Awenimals is an unofficial fan project. These credits do not imply endorsement.

| Fighter | Inspiration and credits |
| --- | --- |
| Winstony | Five Crazy Cats on Instagram [@five_crazy_cats](https://www.instagram.com/five_crazy_cats/). His honk and his seagull watch made it into the game. |
| Emmy | [@trashygas1](https://www.instagram.com/trashygas1/) on Instagram, home of Emmy and her unmistakable side-eye. |
| Bender | Nellie Cage and Bender, the Huh Cat, on Instagram [@huhcat_official](https://www.instagram.com/huhcat_official/). [Meet them in Melbourne](https://www.sbs.com.au/news/article/we-met-huh-cat-and-heres-how-the-melbourne-feline-became-a-major-internet-meme/0fyauilgs). |
| Kabosu | Atsuko Sato and [the Shiba Inu behind Doge](https://time.com/6981968/shiba-inu-kabosu-dies-doge-meme/). |
| Grumpy Cat | Tardar Sauce and [her family](https://www.grumpycats.com/about). |
| Pop Cat | Oatmeal and his owner Xavier (@XavierBFB), who shared [the original chirping clip](https://knowyourmeme.com/videos/232595-pop-cat). |
| Moo Deng | [Khao Kheow Open Zoo and her keeper](https://www.theguardian.com/world/2024/sep/13/moo-deng-hippo-tiktok-khao-kheow-open-zoo-thailand-viral) in Thailand. |
| Pesto | The king penguin chick and his keepers at [SEA LIFE Melbourne Aquarium](https://www.visitsealife.com/melbourne/whats-inside/animals/king-and-gentoo-penguins/visit-pesto/). |
| Micky | In loving memory of [Kostia’s fearless cat](PETS.md#in-memory-of-micky). The biggest cat with the sweetest little meow. |
| Enzo | Gabe’s golden retriever. His family photos inspired the soft eyes and the head tilt. |
| Kitty Cat | Steve Ibsen’s [The Kitty Cat Dance](https://www.youtube.com/watch?v=SaA_cs4WZHM). The game uses a new voice and original beat, with no samples from the video. |
| Rumi | Travis’s dog. His family shared his photos and stories about wrestling his stuffy, playing with Dexter and begging to be picked up. |
| Barkleigh | Jeff’s dog. Her family photos and stories inspired her tan eyebrows, teal collar, double bark and love of squirrels. |
| Honey Badger | [Randall’s narration](https://www.youtube.com/watch?v=4r7wHMg5Yjg) (strong language) and [the BBC’s footage of Stoffel](https://www.youtube.com/watch?v=c36UNSoJenI). The game has its own chant and music. |
| Harambe | The western lowland silverback and his keepers at [Cincinnati Zoo’s Gorilla World](https://cincinnatizoo.org/new-rookie-silverback-in-gorilla-world-for-spring-training/). |
| Punch | The young Japanese macaque, his plush orangutan and the keepers at [Ichikawa City Zoo](https://www.city.ichikawa.lg.jp/site/zoo/52657.html). |

[Meet the pets](PETS.md) for more about their real movements, voices and signature moves.

## License

Copyright (c) 2026 bhbmaster (Kostia). The Awenimals source code and documentation are available under the [MIT License](LICENSE). Keep the copyright and permission notices with copies or substantial portions of the software.

The game bundles two libraries with their own MIT notices. You can read both in **Credits → License notices**, even offline.

- **Three.js** draws the 3D animals, arenas and effects in your browser. [Read the Three.js MIT license](third-party/threejs-MIT.txt).
- **fflate** by Arjun Barrett unpacks the compressed animal models if your browser can’t decompress them. [Read the fflate MIT license](third-party/fflate-MIT.txt).

Fonts, audio and reference material have separate terms.

- [Anton](fonts/anton-LICENSE.txt), [Barlow](fonts/barlow-LICENSE.txt), [Barlow Condensed](fonts/barlow-condensed-LICENSE.txt) and [IBM Plex Mono](fonts/ibm-plex-mono-LICENSE.txt) use the SIL Open Font License.
- The [animal recordings and rendered voice clips](audio/README.md) carry a CC0 1.0 dedication.
- The [reference links](PETS.md) credit the original creators. Their photos, videos and songs are outside the project license.
