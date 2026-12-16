# Add your pet to Awenimals

Start with one habit people recognize. In this example Clover, a small dog, spins in a circle before leaping onto the couch. That becomes a spinning pounce and a victory cuddle. Keep every finish gentle enough for both pets to wake up ready for a rematch.

## 1. Start a branch

Fork the repository on GitHub. Use **Code → Local** on your fork to clone it, then open a terminal in the project folder. Install Node.js 20 or newer with npm. The model instructions below use Blender 5.2.1.

```sh
git switch -c pet/clover
npm ci
```

Use a unique lowercase ID like `clover` for the files. Replace that ID throughout the example. The game needs three things to add a tile to the roster.

| File | What to supply |
| --- | --- |
| `art/clover.webp` | One square portrait that also textures the head |
| `models/clover.glb` | An animated model whose clips match the chosen moves |
| [src/pets.js](src/pets.js) | An entry naming the pet, portrait and fighting style |

## 2. Create a portrait

Draw or render your pet facing the viewer, with level eyes and both ears in frame. Aim for the ears and chin to span about four fifths of the picture height. A dark background and bright rim light match the existing portraits. Save the square image as `art/clover.webp`. Leave the shared roster sheets intact. See [the art notes](art/PROMPTS.md).

## 3. Adapt a Blender fighter

Pick a pet with a similar build and gait. Clover starts with Kabosu’s rig and `leap` moves. For a quick local prototype, copy `models/kabosu.glb` to `models/clover.glb` and skip to step 4. Return here to make the model your own.

### Generate an editable scene

Run the following from the project root on macOS. **This replaces `models/kabosu.glb` and `blender/kabosu.blend`.** Start with a clean checkout or back up edits first. On other systems, substitute the path to your Blender executable.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --threads 4 --python blender/fighters.py -- kabosu
open blender/kabosu.blend
```

The last argument is the built-in pet’s ID. Omit `-- kabosu` to generate all sixteen. In Blender, immediately use **Save As** to make `blender/clover.blend`. Keep editable scenes local because they can contain packed images and personal filesystem metadata.

### Shape the pet and preview the motion

- **Body.** Edit the skinned mesh named `Body` and its active vertex colors. Keep the armature named `Rig`, the armature modifier and the existing weights. Use at most four bone influences per vertex. The feet rest on the floor and the pet faces −Y in Blender, which becomes +Z in the game. A standing fighter is roughly two units tall.
- **Head.** Keep the `head` object attached to the `nape` bone. Preserve `head-face`, the `face` material and the eye, ear and jaw pivots. Check the `JawOpen` shape key at both 0 and 1 after changing the muzzle. The body uses `fur` or `skin`. Keep the body’s `Coat` UV map separate from the face UVs.
- **Texture.** The editable scene for Kabosu uses a quadrant of a shared portrait sheet. Replace its face image with your own square WebP. Remap the head and ears to the **whole square** in the UV Editor. Project the front view and align the eyes, nose and ear tips. Check the profile for stray patches of background. The browser assigns the portrait at runtime.
- **Motion.** Scrub the timeline markers in the `Choreography` action. The scene runs at 24 fps. Keep the frame range, keyframes and `timings` custom property on `Rig`. It maps each clip name to a start frame and duration in frames. For Clover, inspect `curl`, `wow`, `leap` and `orbit` as well as `guard`, `duck`, `hug` and `nap`. Check `upper` for the uppercut, `air` for the jumping light and `dive` for the jumping heavy. When changing a gesture, keep the paws planted through the windup and time the contact pose to the move.

The generator splits the work across [head geometry and export](blender/fighters.py), [body, coat and skin weights](blender/anatomy.py), [individual proportions and limb landmarks](blender/conformation.py), [poses and animation timing](blender/actions.py) and [the render groom](blender/groom.py). You can add a fighter without changing the generator.

For a wearable that moves with the body, see [Rumi’s red harness](blender/harness.py). The straps share bone weights with the skin underneath. Check the fit as the dog stretches, twists and lands.

For a different gait, compare [Honey Badger](blender/badger.py), [Harambe](blender/silverback.py) and [Punch](blender/punch.py). Look at how the weight shifts from paw to paw or onto the knuckles. [The research notes](PETS.md#honey-badger-harambe-and-punch) link to the animals and movements behind the poses.

To check the full coat, press **F12** in Blender. The dense `Guard coat`, `Cheek down` and `Studio floor` objects are hidden in the viewport to keep posing responsive. The web version grows lightweight guard hairs directly from the moving skin. Moo Deng uses a wet skin shader.

### Export the browser model

Use **File → Export → glTF 2.0** and save a glTF Binary as `models/clover.glb`. Export the whole rig with these settings.

| Setting | Value |
| --- | --- |
| Include | Visible objects only. Leave the studio floor and dense fur hidden. |
| Transform | +Y Up |
| Data | Meshes, shape keys, UVs, active vertex colors, materials, armature, skin weights and custom properties |
| Animation | Enabled, **Active actions merged**, playback range, sampling every frame |
| Images | None. The game supplies the portrait and coat maps. |
| Cameras and lights | Off. The arena provides both. |

## 4. Add a roster entry

Append an object to the `pets` array in [src/pets.js](src/pets.js). Keep the original order because the built-in portraits, motion and sound cues use roster positions.

```js
{
  id: 'clover',
  name: 'Clover',
  origin: 'Couch acrobat',
  portrait: 'clover.webp',
  eyes: [273, 277, 438, 267, 31, 22],
  style: 'All-rounder',
  physics: { jump: 1.04, airControl: 1.03, gravity: 1, weight: 1, dash: 1.08 },
  tactics: { guard: 0.95, jump: 1.2, retreat: 0.8 },
  combo: { name: 'Couch Flip', keys: ['light', 'light', 'ultimate', 'up', 'light', 'heavy'], cost: 100 },
  color: '#83ecca',
  speed: 3.5,
  power: 1,
  size: 0.98,
  move: 'Couch Pounce',
  kind: 'leap',
  finisher: 'Ear Rubs',
  hint: 'Spin into a high pounce. Start a few steps away.',
},
```

- `id` matches the GLB filename without its extension. `portrait` includes the WebP extension and omits the folder. See [Enzo](https://bhbmaster.github.io/awenimals/?pet=enzo) and [Kitty Cat](https://bhbmaster.github.io/awenimals/?pet=kitty) for examples of individual portraits.
- `eyes` controls blinking and sleep. Enter each eye center in viewer order, left x, left y, right x, right y, then one eye’s horizontal and vertical radii. Measure from the top left on a 627 × 627 grid. For a larger square, multiply every measurement by 627 divided by the image width.
- `move` is the displayed name of the signature move. `kind` chooses its behavior. Reusing a built-in kind gives the new pet that fighter’s skill, enhanced moves and any crouching moves through [src/moves.js](src/moves.js). Match the kind to the rig you adapted. Clover uses Kabosu’s `leap`, so the corresponding clips are already present.
- Optional `physics` values multiply jump speed, air steering, gravity, weight and dash speed. Start each at 1. Heavier pets travel less on impact. Optional `tactics` control the CPU’s willingness to guard, jump or retreat. Set `followSkill: true` for a pet that should try to link its skill into a heavy whenever it lands.
- `power` scales damage for human and CPU players. The game applies attack bonuses, armor and combo scaling in power units, then [converts the result to HP](src/health.js). A hit worth 9 power takes 40 HP off a 1,000 HP bar. Keep move stats in power units so the meter still fills at the same pace. Before changing them, use the [round robin](README.md#test-the-fighter-balance) to check whether the CPU is missing an important follow-up. Check the same matchup by hand too.
- `combo` supplies the highlighted entry in **Combos** and the sequence the CPU attempts. Use `light`, `heavy`, `skill`, `special` and `up` for normal inputs. Use `tech`, `ultimate` and `upper` for enhanced skill, enhanced special and crouching heavy. List the total meter cost and add the expected hits to [the combo tests](tests/routes.test.js). Count every impact. For example, Kitty Cat presses skill once but `groove` appears twice in the expected hits.
- For a unique ability, add a `trait` with `name` and `description` and register a matching ID in [src/traits.js](src/traits.js). Use the jump, land, guard, evade, parry, start, hit or tick events. Keep any state on the individual fighter and cover interruption and expiry in [the trait tests](tests/traits.test.js). Enzo’s **Best Friend** stops drawing the opponent closer when Enzo takes a hit. Kitty Cat’s **On Beat** expires after a second or when the launcher starts.
- Add an optional short CC0 pet call following the [audio guide](audio/README.md). Name the WAV after the fighter ID.

For unique moves, add a matching entry in [src/moves.js](src/moves.js) in roster order. New signature behaviors need matching rules in [src/combat.js](src/combat.js). Keep move names consistent with the Blender timeline and add any custom rendering in [src/fx.js](src/fx.js). The [combat tests](tests/combat.test.js) exercise every roster entry.

New pets get a **Spark** shot using the `heavy` pose. To customize your pet’s attacks, add its ID to `styles` in [src/arsenal.js](src/arsenal.js).

- Give the shared actions `upper`, `air` and `dive` display names. Tune the uppercut’s reach and lift with `upperReach` and `upperLift`. Use `airDrive` for forward movement on a jumping light and `diveSpeed` for downward speed on a jumping heavy.
- Pick three effect colors, set `flip` and choose a `range` shot. Give the shot a unique internal name, a pose on your rig and a flight pattern (`straight`, `wave` or `bounce`). Test its height against a duck and a jump. Enzo’s **Fetch Ball** bounces low, while Winstony’s **Star Honk** flies high enough to duck under.

Every custom kit needs an [elemental strike](README.md#elemental-strikes) (**S+O**, 50 meter). Add your pet’s ID to `elements` in [src/moves.js](src/moves.js) and choose a `clip` on its rig. Try `?m=training&p1=clover&drill=element` with your pet’s ID. The `low: true` property controls whether a strike catches a timed duck, independently of the button combination.

**S+L** also fires the elemental strike unless your kit defines a separate crouching special. See Micky’s fourth and fifth arguments to `kit()` for `lowSkill` (**S+I**, free) and `lowSpecial` (**S+L**, 50 meter). Bender, Pesto and Honey Badger already define their elemental strike in `lowSpecial`, so `elementFor()` reuses it. Keep each strike in one place to avoid duplicate drills.

### Give your pet eight directional attacks

Add your pet’s ID to `styles` in [src/arts.js](src/arts.js). Use `strike()` for contact attacks and `shot()` for projectiles. Each attack needs a unique label, a clip on the fighter’s rig, an effect, a meter cost and seven stats in this order. Set the startup time and total duration in seconds, then reach, base power, stun time, push and lift. Give each input a clear purpose. Clover might duck under a high poke, rush across a gap or catch a jumping rival. Keep the ordinary sweep and uppercut available to everyone.

The keys in [src/motions.js](src/motions.js) use `D` for down, `F` for forward and `B` for back, relative to the opponent. The last letter is the attack button from the single-keyboard layout. For example, `DFJ` means down, forward, light. The other seven keys are `DFK`, `DBJ`, `DBK`, `BFI`, `FDFK`, `BDFL` and `BDFO`. The [Motions guide](src/motionGuide.js) reads the names, costs and startup times directly from the moves.

## 5. Test and share

```sh
npm test
npm run build
open dist/index.html
```

The last command opens the game on a Mac. On other systems open `dist/index.html` in a browser.

The [asset checks](tests/assets.test.js) inspect every fighter’s GLB, skinning, portrait and clip timing. To run just those checks after an export, use `node --test tests/assets.test.js`. For a change to a combo or trait, run `node --test tests/routes.test.js tests/traits.test.js tests/cpu.test.js tests/combat.test.js`. These tests cover the advertised inputs, meter cost, timing and CPU recovery after a block or interruption.

For changes to the score, run `node --test tests/audio.test.js`. Switch themes with **N**, preview another one from Pause, and verify that **Music / Off** still lets you hear the pets.

For [weather](src/weather.js), run `node --test tests/weather.test.js tests/arenaaudio.test.js tests/launch.test.js`. Try `?m=watch&arena=spring&weather=storm` locally. Reload to check the timing, then try `rain` and `clear`. Only storms should bring thunder. With **Reduce Motion** on, expect no lightning or thunder. Remove `weather` and check that rounds share a forecast. Rematches draw again and can repeat the same forecast.

For changes to [controls](src/inputs.js), [motion inputs](src/motions.js), [match modes](src/modes.js), [share links](src/launch.js) or [food](src/food.js), run `node --test tests/inputs.test.js tests/motions.test.js tests/arts.test.js tests/modes.test.js tests/versus.test.js tests/saverPace.test.js tests/launch.test.js tests/food.test.js`.

Check the result in play before sharing it.

- Check that you can reach the new tile with the arrow keys and on a touch screen. Pick your pet on each side in turn. Look for a clean profile, grounded paws and natural blinks. Check the jaw in close-up.
- Try your pet in a [matchup link](README.md#share-a-matchup). Append `?p1=clover&p2=barkleigh&arena=spring` to the local game URL and check the roster. Add `&m=solo` and reload to start the fight.
- Press **C** to see the move list. Test **I**, **L**, **S+I**, **S+L**, **Shift+I** and **Shift+L**. Confirm that **S** ducks and **Space** guards. Check the meter after each attack and try the combo against a guarding rival.
- Launch with **S+K**, chase with **W** and try **J** and **K** in the air. If flips are enabled, check **Shift+W** toward and away from your rival. Fire **O** across the arena and confirm it costs 25 meter. Try **Shift+O** on the ground with a full bar.
- Try all eight [directional attacks](README.md#motion-inputs) from each side. Check the name, meter cost and windup against **Help → Motions**. Verify that back, down, forward plus special and the same directions plus range produce distinct moves. Test **Shift+L** and **Shift+O** separately.
- At 250 HP or less and at least 250 HP behind, hold **Shift+Space** on the ground for a quarter second. Check that **Second Wind** restores 80 HP and shows a four-second aura. Confirm that the attack bonus ends with the aura and that you can’t trigger it twice in one round.
- Cycle through all nine arenas with **Q** or **E**. Check coat and face colors in the daylight at Spring, during its storm and in Volcano’s orange glow. Try a jump at each edge and a close-up. Check the guide and touch buttons in landscape. Rotate a phone upright during a round and verify it pauses. Check that a tablet can play in portrait and a narrow split view.
- Catch a snack in midair. An apple restores up to 53 HP. A golden fish gives the collector 25% extra attack power for six seconds. Pause to check that the timer stops.
- Play a 2–0 sweep, a 2–1 comeback and a rematch. Verify each round opens with 1,000 HP and 90 seconds, and check that the diamonds show the correct winners. The cuddle should begin only after the second win. Check that the sleeping pet’s eyes close.

Press **M** on the roster to check other modes.

- **Training** starts with the same `combo.keys` the CPU uses. Press **T** for a half-speed demo and check that it returns to the same drill. Press **R** to reset. In **Auto**, miss a hit, then land the full sequence. Only the complete attempt should advance, after the last hit of a multi-hit move. Switch to **Repeat** and land it again to verify the drill stays selected.
- **Drill selection.** Try **Q** and **E**, flick the right stick both ways and tap the arrows. Open the list from the drill title and from **Pause → Choose drill**. Check the pet’s combos, individual attacks and eight motions. Load `?m=training&p1=micky&drill=beam` and test **Shift+O**. Run `node --test tests/training.test.js tests/lessons.test.js tests/inputs.test.js tests/help.test.js` to check practice, shortcuts and the guide.
- **Play Fetch and beam clashes** are different rules. Test your ranged shot against a perfect guard from each side. For a new beam, check [clashes.js](src/clashes.js) for eligibility, then try it head-on and at different heights. Run `node --test tests/fetch.test.js tests/clashes.test.js`.
- **Local versus** lets you pick the same pet twice. Check the second pet’s blue collar at rest and in motion. The collar attaches to `nape`. If the default fit clips, add your pet’s measurements in roster order to `fit` in [src/snacks.js](src/snacks.js). Pause with **Esc** and verify both guides against the [shared keyboard layout](README.md#share-a-keyboard).
- **CPU vs CPU** lets you watch the pet from either side. Check how it closes distance, reacts to a jump and mixes in shots and different combo endings. Wait five seconds on the results screen for the next matchup.
- **Next rival** and **Next fight** should play a random exit and drop the fighters into the next arena. Pause during the exit and resume. Check that the clock waits for the fight to begin and that **Rematch** skips both animations.
- **Tournament** ends with Micky at Spring. Confirm each new floor and check for a different exit each time. Losing and choosing **Retry floor** should preserve the current rival and arena without a transition.
- **Screensaver** opens each round with 1,000 HP and 90 seconds. Put your pet on each side in turn and check the transition after the cuddle. Try **Esc → Next matchup** during a fight to test a quick exit. Watch for clipped paws and accessories during the squirrel chase, confirm the next pair lands on the floor and choose **Esc → Roster** to stop. Run `node --test tests/showProps.test.js` after changing a stage prop.
- **Preview transitions** with `?m=screensaver&preview=dust`, `?m=screensaver&preview=blackhole` and `?m=screensaver&preview=hole`. Try Max and Low. Check that Dust carries both pets away and that Black Hole and Hole leave the screen black before the next arena appears. Each preview should lead into a new CPU match. Switch `preview` to `exit` to test the same effect after a battle.

Add a line to [PETS.md](PETS.md) about the habit behind the move. Add the pet to the [animal credits](README.md#animal-credits). Credit the artist and, with permission, the pet’s public account there. Keep these credits out of the game UI. Keep personal details, private links, photos, raw recordings and source footage out of the repository and pull request. A public reference link is enough.

The project uses the [MIT License](LICENSE) for code and documentation. Third-party assets keep their own terms. Include the source, creator and license for anything you reuse, and check that you have permission to distribute it with the game. Follow the [CC0 audio guide](audio/README.md) for pet calls.

Stage the new files and any intentional source edits. Leave generated changes to the template fighter, editable Blender files, build output and dependencies out of the commit.

```sh
git add models/clover.glb art/clover.webp src/pets.js src/arts.js tests/routes.test.js PETS.md
git diff --cached --stat
git commit -m "Add Clover and the couch pounce"
git push -u origin pet/clover
```

On GitHub, open a pull request from your branch to the original project. Describe the signature habit, who made the artwork, what you have permission to share and which tests you ran. A screenshot of the pet in the game helps reviewers check the pose.
